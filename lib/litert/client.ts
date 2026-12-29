import { fetchModelBytesWithCache } from "@/lib/yolo/model-cache";
import type {
  Accelerator,
  InferenceConfig,
  InferenceResult,
  ModelDefinition,
  ModelRuntimeState,
} from "@/lib/yolo/types";
import type { LiteRtEngine } from "./engine";
import type {
  LoadModelSummary,
  ValidatedModelInfo,
  WorkerResponse,
} from "./protocol";

export type LiteRtExecutionMode = "worker" | "main-thread";

export interface LoadModelParams {
  model: ModelDefinition;
  accelerator: Accelerator;
  forceReload?: boolean;
  onStatus?: (message: string) => void;
}

export interface LoadModelOutcome {
  state: ModelRuntimeState;
  fellBackToWasm: boolean;
}

export interface InferParams {
  rgbaBuffer: ArrayBuffer;
  srcWidth: number;
  srcHeight: number;
  overlayWidth: number;
  overlayHeight: number;
  config: InferenceConfig;
}

export interface InferOutcome {
  result: InferenceResult;
  originalBuffer: ArrayBuffer;
}

export class InferError extends Error {
  readonly originalBuffer: ArrayBuffer;
  readonly aborted: boolean;

  constructor(message: string, originalBuffer: ArrayBuffer, aborted: boolean) {
    super(message);
    this.name = "InferError";
    this.originalBuffer = originalBuffer;
    this.aborted = aborted;
  }
}

class WorkerLoadAttemptError extends Error {
  readonly shouldFallbackToWasm: boolean;
  readonly modelBytes?: ArrayBuffer;

  constructor(
    message: string,
    shouldFallbackToWasm: boolean,
    modelBytes?: ArrayBuffer
  ) {
    super(message);
    this.name = "WorkerLoadAttemptError";
    this.shouldFallbackToWasm = shouldFallbackToWasm;
    this.modelBytes = modelBytes;
  }
}

interface PendingLoadRequest {
  kind: "load-model";
  resolve: (summary: LoadModelSummary) => void;
  reject: (error: Error) => void;
  onStatus?: (message: string) => void;
}

interface PendingInferRequest {
  kind: "infer";
  resolve: (outcome: InferOutcome) => void;
  reject: (error: Error) => void;
}

interface PendingValidateRequest {
  kind: "validate-model";
  resolve: (validation: ValidatedModelInfo) => void;
  reject: (error: Error) => void;
}

type PendingRequest =
  | PendingLoadRequest
  | PendingInferRequest
  | PendingValidateRequest;

type RuntimeStateListener = (state: ModelRuntimeState) => void;

function getOrigin(): string {
  return typeof window !== "undefined" ? window.location.origin : "";
}

function formatErrorMessage(error: unknown, fallback: string): string {
  if (error instanceof Error && error.message.trim().length > 0) {
    return error.message;
  }
  return fallback;
}

function classesSignature(classes: readonly string[]): string {
  return `${classes.length}:${classes[0] ?? ""}:${classes[classes.length - 1] ?? ""}`;
}

export class LiteRtClient {
  private worker: Worker | null = null;
  private executionMode: LiteRtExecutionMode = "worker";
  private mainThreadEngine: LiteRtEngine | null = null;
  private mainThreadQueue: Promise<void> = Promise.resolve();
  private nextRequestId = 1;
  private readonly pending = new Map<number, PendingRequest>();

  private runtimeState: ModelRuntimeState = { status: "idle" };
  private readonly listeners = new Set<RuntimeStateListener>();
  private loadedKey: string | null = null;
  private inFlightLoadKey: string | null = null;
  private inFlightLoadPromise: Promise<LoadModelOutcome> | null = null;
  private loadGeneration = 0;
  private webgpuRuntimeFailed = false;

  getRuntimeState(): ModelRuntimeState {
    return this.runtimeState;
  }

  getExecutionMode(): LiteRtExecutionMode {
    return this.executionMode;
  }

  hasWebGpuRuntimeFailed(): boolean {
    return this.webgpuRuntimeFailed;
  }

  subscribeRuntimeState(listener: RuntimeStateListener): () => void {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  }

  private setRuntimeState(next: ModelRuntimeState): void {
    this.runtimeState = next;
    for (const listener of this.listeners) {
      listener(next);
    }
  }

  private rejectAllPending(reason: string): void {
    const entries = Array.from(this.pending.values());
    this.pending.clear();
    for (const entry of entries) {
      if (entry.kind === "infer") {
        entry.reject(new InferError(reason, new ArrayBuffer(0), true));
      } else {
        entry.reject(new Error(reason));
      }
    }
  }

  private handleWorkerMessage(message: WorkerResponse): void {
    const entry = this.pending.get(message.id);
    if (!entry) return;

    if (message.type === "status") {
      if (entry.kind === "load-model") {
        entry.onStatus?.(message.message);
      }
      return;
    }

    this.pending.delete(message.id);

    switch (message.type) {
      case "load-model-result":
        if (entry.kind === "load-model") {
          entry.resolve({
            modelId: message.modelId,
            accelerator: message.accelerator,
            warmupMs: message.warmupMs,
            inputWidth: message.inputWidth,
            inputHeight: message.inputHeight,
            layout: message.layout,
            task: message.task,
            capabilities: message.capabilities,
            isFullyAccelerated: message.isFullyAccelerated,
          });
        }
        return;

      case "load-model-error":
        if (entry.kind === "load-model") {
          entry.reject(
            new WorkerLoadAttemptError(
              message.message,
              message.shouldFallbackToWasm,
              message.modelBytes
            )
          );
        }
        return;

      case "infer-result":
        if (entry.kind === "infer") {
          entry.resolve({
            result: message.result,
            originalBuffer: message.originalBuffer,
          });
        }
        return;

      case "infer-error":
        if (entry.kind === "infer") {
          entry.reject(
            new InferError(
              message.message,
              message.originalBuffer,
              message.aborted
            )
          );
        }
        return;

      case "validate-model-result":
        if (entry.kind === "validate-model") {
          entry.resolve(message.validation);
        }
        return;

      case "validate-model-error":
        if (entry.kind === "validate-model") {
          entry.reject(new Error(message.message));
        }
        return;
    }
  }

  private ensureWorker(): Worker | null {
    if (this.executionMode === "main-thread") {
      return null;
    }
    if (this.worker) {
      return this.worker;
    }
    if (typeof Worker === "undefined") {
      console.warn(
        "[LiteRT] Web Worker is unavailable in this environment; using main-thread execution."
      );
      this.executionMode = "main-thread";
      return null;
    }

    try {
      const worker = new Worker(
        new URL("./inference.worker.ts", import.meta.url)
      );
      worker.addEventListener("message", (event: MessageEvent<WorkerResponse>) => {
        this.handleWorkerMessage(event.data);
      });
      worker.addEventListener("error", (event: ErrorEvent) => {
        const message =
          event.message || "LiteRT inference worker encountered a fatal error.";
        worker.terminate();
        if (this.worker === worker) {
          this.worker = null;
        }
        this.loadedKey = null;
        this.rejectAllPending(message);
      });
      this.worker = worker;
      this.executionMode = "worker";
      return worker;
    } catch (error: unknown) {
      if (error instanceof TypeError) {
        console.warn(
          "[LiteRT] Classic Web Worker initialization threw TypeError; falling back to main-thread execution.",
          error.message
        );
        this.executionMode = "main-thread";
        return null;
      }
      throw error;
    }
  }

  private async getMainThreadEngine(): Promise<LiteRtEngine> {
    if (!this.mainThreadEngine) {
      const { LiteRtEngine: EngineCtor } = await import("./engine");
      this.mainThreadEngine = new EngineCtor();
    }
    return this.mainThreadEngine;
  }

  private enqueueMainThread<T>(task: () => Promise<T>): Promise<T> {
    const resultPromise = this.mainThreadQueue.then(task, task);
    this.mainThreadQueue = resultPromise.then(
      () => undefined,
      () => undefined
    );
    return resultPromise;
  }

  private dispatchLoadAttempt(
    model: ModelDefinition,
    modelBytes: ArrayBuffer,
    accelerator: Accelerator,
    onStatus?: (message: string) => void
  ): Promise<LoadModelSummary> {
    const worker = this.ensureWorker();
    const origin = getOrigin();

    if (worker) {
      const id = this.nextRequestId++;
      return new Promise<LoadModelSummary>((resolve, reject) => {
        this.pending.set(id, {
          kind: "load-model",
          resolve,
          reject,
          onStatus,
        });
        worker.postMessage(
          {
            type: "load-model",
            id,
            modelId: model.id,
            modelBytes,
            accelerator,
            classes: model.classes,
            origin,
          },
          [modelBytes]
        );
      });
    }

    return this.enqueueMainThread(async () => {
      const engine = await this.getMainThreadEngine();
      try {
        return await engine.loadModel({
          modelId: model.id,
          modelBytes: new Uint8Array(modelBytes),
          accelerator,
          classes: model.classes,
          origin,
          onStatus,
        });
      } catch (error: unknown) {
        const { ModelLoadError } = await import("./engine");
        const shouldFallbackToWasm =
          error instanceof ModelLoadError && error.shouldFallbackToWasm;
        throw new WorkerLoadAttemptError(
          formatErrorMessage(error, "Failed to load LiteRT model."),
          shouldFallbackToWasm,
          modelBytes
        );
      }
    });
  }

  async loadModel(params: LoadModelParams): Promise<LoadModelOutcome> {
    const { model, accelerator, forceReload = false, onStatus } = params;
    const targetKey = `${model.id}::${accelerator}::${classesSignature(model.classes)}`;

    if (
      !forceReload &&
      this.runtimeState.status === "ready" &&
      this.loadedKey === targetKey
    ) {
      return { state: this.runtimeState, fellBackToWasm: false };
    }

    if (
      !forceReload &&
      this.inFlightLoadPromise &&
      this.inFlightLoadKey === targetKey
    ) {
      return this.inFlightLoadPromise;
    }

    const generation = ++this.loadGeneration;
    this.inFlightLoadKey = targetKey;

    const reportStatus = (message: string, activeAccel: Accelerator) => {
      if (generation !== this.loadGeneration) return;
      this.setRuntimeState({
        status: "loading",
        message,
        accelerator: activeAccel,
        modelId: model.id,
      });
      onStatus?.(message);
    };

    const loadPromise = (async (): Promise<LoadModelOutcome> => {
      reportStatus(`Preparing ${model.label}...`, accelerator);

      let fetchedBytes: ArrayBuffer;
      try {
        const fetched = await fetchModelBytesWithCache({
          model,
          forceReload,
          onStatus: (message) => reportStatus(message, accelerator),
        });
        fetchedBytes = fetched.bytes;
      } catch (error: unknown) {
        const errorState: ModelRuntimeState = {
          status: "error",
          message: formatErrorMessage(
            error,
            `Failed to load bytes for ${model.label}.`
          ),
          accelerator,
          modelId: model.id,
        };
        if (generation === this.loadGeneration) {
          this.loadedKey = null;
          this.setRuntimeState(errorState);
        }
        return { state: errorState, fellBackToWasm: false };
      }

      if (generation !== this.loadGeneration) {
        return { state: this.runtimeState, fellBackToWasm: false };
      }

      let activeAccelerator: Accelerator = accelerator;
      let fellBackToWasm = false;
      let summary: LoadModelSummary;

      try {
        summary = await this.dispatchLoadAttempt(
          model,
          fetchedBytes,
          accelerator,
          (message) => reportStatus(message, accelerator)
        );
        if (accelerator === "webgpu" && summary.accelerator === "wasm") {
          fellBackToWasm = true;
          this.webgpuRuntimeFailed = true;
        }
      } catch (error: unknown) {
        const shouldFallback =
          accelerator === "webgpu" &&
          error instanceof WorkerLoadAttemptError &&
          error.shouldFallbackToWasm;

        if (!shouldFallback) {
          const errorState: ModelRuntimeState = {
            status: "error",
            message: formatErrorMessage(error, "Failed to load LiteRT model."),
            accelerator,
            modelId: model.id,
          };
          if (generation === this.loadGeneration) {
            this.loadedKey = null;
            this.setRuntimeState(errorState);
          }
          return { state: errorState, fellBackToWasm: false };
        }

        if (generation !== this.loadGeneration) {
          return { state: this.runtimeState, fellBackToWasm: false };
        }

        this.webgpuRuntimeFailed = true;
        activeAccelerator = "wasm";
        fellBackToWasm = true;
        reportStatus("WebGPU failed; falling back to WASM...", "wasm");

        let retryBytes =
          error.modelBytes && error.modelBytes.byteLength > 0
            ? error.modelBytes
            : null;
        if (!retryBytes) {
          try {
            const refetched = await fetchModelBytesWithCache({
              model,
              forceReload: false,
            });
            retryBytes = refetched.bytes;
          } catch (refetchError: unknown) {
            const errorState: ModelRuntimeState = {
              status: "error",
              message: formatErrorMessage(
                refetchError,
                "Failed to reload model bytes for WASM fallback."
              ),
              accelerator: "wasm",
              modelId: model.id,
            };
            if (generation === this.loadGeneration) {
              this.loadedKey = null;
              this.setRuntimeState(errorState);
            }
            return { state: errorState, fellBackToWasm: true };
          }
        }

        try {
          summary = await this.dispatchLoadAttempt(
            model,
            retryBytes,
            "wasm",
            (message) => reportStatus(message, "wasm")
          );
        } catch (wasmError: unknown) {
          const errorState: ModelRuntimeState = {
            status: "error",
            message: formatErrorMessage(
              wasmError,
              "WASM fallback failed to load model."
            ),
            accelerator: "wasm",
            modelId: model.id,
          };
          if (generation === this.loadGeneration) {
            this.loadedKey = null;
            this.setRuntimeState(errorState);
          }
          return { state: errorState, fellBackToWasm: true };
        }
      }

      const readyState: ModelRuntimeState = {
        status: "ready",
        accelerator: summary.accelerator,
        modelId: summary.modelId,
        warmupMs: summary.warmupMs,
        inputWidth: summary.inputWidth,
        inputHeight: summary.inputHeight,
        layout: summary.layout,
        task: summary.task,
        isFullyAccelerated: summary.isFullyAccelerated,
      };

      if (generation === this.loadGeneration) {
        const effectiveKey = `${model.id}::${summary.accelerator}::${classesSignature(model.classes)}`;
        this.loadedKey = effectiveKey;
        if (activeAccelerator === "webgpu" && summary.accelerator === "webgpu") {
          this.webgpuRuntimeFailed = false;
        }
        this.setRuntimeState(readyState);
      }

      return { state: readyState, fellBackToWasm };
    })().finally(() => {
      if (this.inFlightLoadPromise === loadPromise) {
        this.inFlightLoadPromise = null;
        this.inFlightLoadKey = null;
      }
    });

    this.inFlightLoadPromise = loadPromise;
    return loadPromise;
  }

  async infer(params: InferParams): Promise<InferOutcome> {
    const worker = this.ensureWorker();

    if (worker) {
      const id = this.nextRequestId++;
      return new Promise<InferOutcome>((resolve, reject) => {
        this.pending.set(id, {
          kind: "infer",
          resolve,
          reject,
        });
        worker.postMessage(
          {
            type: "infer",
            id,
            rgbaBuffer: params.rgbaBuffer,
            srcWidth: params.srcWidth,
            srcHeight: params.srcHeight,
            overlayWidth: params.overlayWidth,
            overlayHeight: params.overlayHeight,
            config: params.config,
          },
          [params.rgbaBuffer]
        );
      });
    }

    return this.enqueueMainThread(async () => {
      const engine = await this.getMainThreadEngine();
      try {
        const result = await engine.infer({
          rgba: new Uint8ClampedArray(params.rgbaBuffer),
          srcWidth: params.srcWidth,
          srcHeight: params.srcHeight,
          overlayWidth: params.overlayWidth,
          overlayHeight: params.overlayHeight,
          config: params.config,
        });
        return { result, originalBuffer: params.rgbaBuffer };
      } catch (error: unknown) {
        throw new InferError(
          formatErrorMessage(error, "Inference failed."),
          params.rgbaBuffer,
          false
        );
      }
    });
  }

  async validateModel(
    bytes: ArrayBuffer | Uint8Array,
    classes?: readonly string[]
  ): Promise<ValidatedModelInfo> {
    const clonedBuffer =
      bytes instanceof Uint8Array
        ? bytes.slice().buffer
        : bytes.slice(0);
    const worker = this.ensureWorker();
    const origin = getOrigin();

    if (worker) {
      const id = this.nextRequestId++;
      return new Promise<ValidatedModelInfo>((resolve, reject) => {
        this.pending.set(id, {
          kind: "validate-model",
          resolve,
          reject,
        });
        worker.postMessage(
          {
            type: "validate-model",
            id,
            modelBytes: clonedBuffer,
            origin,
            classes,
          },
          [clonedBuffer]
        );
      });
    }

    return this.enqueueMainThread(async () => {
      const engine = await this.getMainThreadEngine();
      return engine.validateModel({
        modelBytes: new Uint8Array(clonedBuffer),
        origin,
        classes,
      });
    });
  }
}

let singletonClient: LiteRtClient | null = null;

export function getLiteRtClient(): LiteRtClient {
  if (!singletonClient) {
    singletonClient = new LiteRtClient();
  }
  return singletonClient;
}
