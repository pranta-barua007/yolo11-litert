import {
  type CompileOptions,
  type LoadLiteRtOptions,
  Tensor,
  type TensorDetails,
  type TypedArray,
  getGlobalLiteRtPromise,
  loadAndCompile,
  loadLiteRt,
  supportsFeature,
} from "@litertjs/core";
import { BASE_PATH, withBasePath } from "@/lib/base-path";
import {
  type InputTensorSpec,
  type ModelTaskSpec,
  detectInputSpec,
  inferModelTask,
} from "@/lib/yolo/catalog";
import { COCO_CLASSES } from "@/lib/yolo/coco-classes";
import { WARMUP_TIMEOUT_MS } from "@/lib/yolo/constants";
import { postProcessYolo } from "@/lib/yolo/postprocess";
import { rgbaToFloatTensor } from "@/lib/yolo/preprocess";
import { extractUltralyticsMetadata } from "@/lib/yolo/tflite-metadata";
import type {
  Accelerator,
  InferenceConfig,
  InferenceResult,
  OutputTensorData,
} from "@/lib/yolo/types";
import type { LoadModelSummary, ValidatedModelInfo } from "./protocol";

interface EmscriptenModuleConfig {
  locateFile: (file: string) => string;
}

interface GlobalWithEmscriptenModule {
  Module?: EmscriptenModuleConfig;
}

export interface LiteRtTensorLike {
  readonly shape: Int32Array | number[];
  readonly deleted: boolean;
  data(): Promise<TypedArray>;
  delete(): void;
}

export interface LiteRtCompiledModelLike {
  readonly options: { readonly accelerator?: string };
  readonly isFullyAccelerated: boolean;
  readonly deleted: boolean;
  getInputDetails(): readonly TensorDetails[];
  getOutputDetails(): readonly TensorDetails[];
  run(input: LiteRtTensorLike): Promise<LiteRtTensorLike[]>;
  delete(): void;
}

export interface LiteRtRuntimeAdapter {
  getGlobalLiteRtPromise: () => Promise<unknown> | undefined;
  supportsFeature: (feature: "relaxedSimd" | "jspi") => Promise<boolean>;
  loadLiteRt: (path: string, options?: LoadLiteRtOptions) => Promise<unknown>;
  loadAndCompile: (
    model: Uint8Array,
    options?: CompileOptions
  ) => Promise<LiteRtCompiledModelLike>;
  createTensor: (
    data: Float32Array,
    shape: [number, number, number, number]
  ) => LiteRtTensorLike;
}

const DEFAULT_RUNTIME_ADAPTER: LiteRtRuntimeAdapter = {
  getGlobalLiteRtPromise,
  supportsFeature,
  loadLiteRt,
  loadAndCompile: (model, options) =>
    loadAndCompile(model, options) as Promise<LiteRtCompiledModelLike>,
  createTensor: (data, shape) => new Tensor(data, shape),
};

interface ActiveSession {
  modelId: string;
  accelerator: Accelerator;
  compiledModel: LiteRtCompiledModelLike;
  inputSpec: InputTensorSpec;
  inputShape: [number, number, number, number];
  inputBuffer: Float32Array;
  taskSpec: ModelTaskSpec;
  classes: readonly string[];
  isFullyAccelerated: boolean;
}

export class ModelValidationError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "ModelValidationError";
  }
}

export class ModelLoadError extends Error {
  readonly shouldFallbackToWasm: boolean;

  constructor(message: string, shouldFallbackToWasm: boolean) {
    super(message);
    this.name = "ModelLoadError";
    this.shouldFallbackToWasm = shouldFallbackToWasm;
  }
}

export interface EngineLoadParams {
  modelId: string;
  modelBytes: Uint8Array;
  accelerator: Accelerator;
  classes: readonly string[];
  origin: string;
  onStatus?: (message: string) => void;
}

export interface EngineInferParams {
  rgba: Uint8ClampedArray | Uint8Array;
  srcWidth: number;
  srcHeight: number;
  overlayWidth: number;
  overlayHeight: number;
  config: InferenceConfig;
}

export interface EngineValidateParams {
  modelBytes: Uint8Array;
  origin: string;
  classes?: readonly string[];
}

let runtimeInitPromise: Promise<void> | null = null;

function formatErrorMessage(error: unknown, fallback: string): string {
  if (error instanceof Error && error.message.trim().length > 0) {
    return error.message;
  }
  if (typeof error === "string" && error.trim().length > 0) {
    return error;
  }
  return fallback;
}

export function resolveWasmDir(
  origin: string,
  basePath: string = BASE_PATH
): string {
  const fallbackOrigin =
    typeof self !== "undefined" && "location" in self && self.location?.origin
      ? self.location.origin
      : "";
  const normalizedOrigin = (origin || fallbackOrigin).replace(/\/+$/, "");
  const wasmPath = withBasePath("/wasm/", basePath);
  return normalizedOrigin ? `${normalizedOrigin}${wasmPath}` : wasmPath;
}

export async function ensureLiteRtLoaded(
  origin: string,
  runtime: LiteRtRuntimeAdapter = DEFAULT_RUNTIME_ADAPTER
): Promise<void> {
  const existingGlobal = runtime.getGlobalLiteRtPromise();
  if (existingGlobal) {
    await existingGlobal;
    return;
  }

  const useSharedGuard = runtime === DEFAULT_RUNTIME_ADAPTER;
  if (useSharedGuard && runtimeInitPromise) {
    await runtimeInitPromise;
    return;
  }

  const runInit = async () => {
    const wasmDir = resolveWasmDir(origin);
    const useJspi =
      (await runtime.supportsFeature("relaxedSimd")) &&
      (await runtime.supportsFeature("jspi"));

    const pendingGlobal = runtime.getGlobalLiteRtPromise();
    if (pendingGlobal) {
      await pendingGlobal;
      return;
    }

    const globalScope = globalThis as unknown as GlobalWithEmscriptenModule;
    globalScope.Module = {
      locateFile: (file: string) => `${wasmDir}${file.replace(/^\/+/, "")}`,
    };

    await runtime.loadLiteRt(wasmDir, useJspi ? { jspi: true } : undefined);
  };

  if (!useSharedGuard) {
    await runInit();
    return;
  }

  runtimeInitPromise = runInit().catch((error: unknown) => {
    runtimeInitPromise = null;
    throw error;
  });

  await runtimeInitPromise;
}

function buildCompileOptions(accelerator: Accelerator): CompileOptions {
  if (accelerator === "webgpu") {
    return {
      accelerator: "webgpu",
      gpuOptions: { precision: "fp16" },
    };
  }
  return { accelerator: "wasm" };
}

function validateTensorDetails(
  inputDetails: readonly TensorDetails[],
  outputDetails: readonly TensorDetails[],
  numClasses: number
): { inputSpec: InputTensorSpec; taskSpec: ModelTaskSpec } {
  if (inputDetails.length === 0) {
    throw new ModelValidationError("Model has no input tensors.");
  }

  const primaryInput = inputDetails[0];
  if (primaryInput.dtype !== "float32") {
    throw new ModelValidationError(
      `Unsupported input tensor dtype "${primaryInput.dtype}". Only float32 I/O models are supported because @litertjs/core does not expose quantization scale and zero-point parameters. Export the model with float32 input and output tensors.`
    );
  }

  if (outputDetails.length === 0) {
    throw new ModelValidationError("Model has no output tensors.");
  }

  for (const output of outputDetails) {
    if (output.dtype !== "float32") {
      throw new ModelValidationError(
        `Unsupported output tensor "${output.name}" dtype "${output.dtype}". Only float32 I/O models are supported because @litertjs/core does not expose quantization scale and zero-point parameters. Export the model with float32 input and output tensors.`
      );
    }
  }

  try {
    const inputSpec = detectInputSpec(Array.from(primaryInput.shape));
    const taskSpec = inferModelTask(
      outputDetails.map((detail) => ({ shape: Array.from(detail.shape) })),
      numClasses
    );
    return { inputSpec, taskSpec };
  } catch (error: unknown) {
    throw new ModelValidationError(
      formatErrorMessage(error, "Unsupported YOLO tensor shape.")
    );
  }
}

function toFloat32Array(data: TypedArray): Float32Array {
  if (data instanceof Float32Array) {
    return data;
  }
  throw new Error(
    `Expected Float32Array output tensor data, received ${data.constructor.name}.`
  );
}

async function runWarmupWithTimeout(
  compiledModel: LiteRtCompiledModelLike,
  inputShape: [number, number, number, number],
  timeoutMs: number,
  createTensor: LiteRtRuntimeAdapter["createTensor"]
): Promise<number> {
  const numElements =
    inputShape[0] * inputShape[1] * inputShape[2] * inputShape[3];
  const zeros = new Float32Array(numElements);

  const runOnce = async (): Promise<number> => {
    let inputTensor: LiteRtTensorLike | null = null;
    let outputTensors: LiteRtTensorLike[] = [];
    try {
      inputTensor = createTensor(zeros, inputShape);
      const start = performance.now();
      outputTensors = await compiledModel.run(inputTensor);
      for (const tensor of outputTensors) {
        await tensor.data();
      }
      return performance.now() - start;
    } finally {
      if (inputTensor && !inputTensor.deleted) {
        inputTensor.delete();
      }
      for (const tensor of outputTensors) {
        if (!tensor.deleted) {
          tensor.delete();
        }
      }
    }
  };

  let timerId: ReturnType<typeof setTimeout> | undefined;
  const timeoutPromise = new Promise<never>((_, reject) => {
    timerId = setTimeout(() => {
      reject(
        new Error(
          `Model warmup timed out after ${Math.round(timeoutMs / 1000)}s.`
        )
      );
    }, timeoutMs);
  });

  const warmupPromise = runOnce();
  warmupPromise.catch(() => {});

  try {
    return await Promise.race([warmupPromise, timeoutPromise]);
  } finally {
    if (timerId !== undefined) {
      clearTimeout(timerId);
    }
  }
}

export class LiteRtEngine {
  private readonly runtime: LiteRtRuntimeAdapter;
  private activeSession: ActiveSession | null = null;

  constructor(runtime: LiteRtRuntimeAdapter = DEFAULT_RUNTIME_ADAPTER) {
    this.runtime = runtime;
  }

  dispose(): void {
    const previous = this.activeSession;
    this.activeSession = null;
    if (previous && !previous.compiledModel.deleted) {
      previous.compiledModel.delete();
    }
  }

  async loadModel(params: EngineLoadParams): Promise<LoadModelSummary> {
    const { modelId, modelBytes, accelerator, classes, origin, onStatus } =
      params;

    onStatus?.("Initializing LiteRT WASM runtime...");
    try {
      await ensureLiteRtLoaded(origin, this.runtime);
    } catch (error: unknown) {
      throw new ModelLoadError(
        formatErrorMessage(error, "Failed to initialize LiteRT runtime."),
        false
      );
    }

    this.dispose();

    const acceleratorLabel = accelerator === "webgpu" ? "WebGPU" : "WASM";
    onStatus?.(`Compiling model on ${acceleratorLabel}...`);

    let compiledModel: LiteRtCompiledModelLike | null = null;
    try {
      compiledModel = await this.runtime.loadAndCompile(
        modelBytes,
        buildCompileOptions(accelerator)
      );
    } catch (error: unknown) {
      throw new ModelLoadError(
        formatErrorMessage(
          error,
          `Failed to compile model on ${acceleratorLabel}.`
        ),
        accelerator === "webgpu"
      );
    }

    let inputSpec: InputTensorSpec;
    let taskSpec: ModelTaskSpec;
    try {
      const validated = validateTensorDetails(
        compiledModel.getInputDetails(),
        compiledModel.getOutputDetails(),
        classes.length
      );
      inputSpec = validated.inputSpec;
      taskSpec = validated.taskSpec;
    } catch (error: unknown) {
      if (!compiledModel.deleted) {
        compiledModel.delete();
      }
      throw new ModelLoadError(
        formatErrorMessage(error, "Model tensor validation failed."),
        false
      );
    }

    const inputShape: [number, number, number, number] =
      inputSpec.layout === "nchw"
        ? [1, 3, inputSpec.height, inputSpec.width]
        : [1, inputSpec.height, inputSpec.width, 3];

    const effectiveAccelerator: Accelerator =
      compiledModel.options.accelerator === "wasm" ? "wasm" : "webgpu";

    onStatus?.("Running warmup inference...");
    let warmupMs: number;
    try {
      warmupMs = await runWarmupWithTimeout(
        compiledModel,
        inputShape,
        WARMUP_TIMEOUT_MS,
        this.runtime.createTensor
      );
    } catch (error: unknown) {
      if (!compiledModel.deleted) {
        compiledModel.delete();
      }
      throw new ModelLoadError(
        formatErrorMessage(error, "Model warmup failed."),
        effectiveAccelerator === "webgpu"
      );
    }

    const isFullyAccelerated = compiledModel.isFullyAccelerated;
    const inputBuffer = new Float32Array(
      inputSpec.width * inputSpec.height * 3
    );

    this.activeSession = {
      modelId,
      accelerator: effectiveAccelerator,
      compiledModel,
      inputSpec,
      inputShape,
      inputBuffer,
      taskSpec,
      classes: [...classes],
      isFullyAccelerated,
    };

    return {
      modelId,
      accelerator: effectiveAccelerator,
      warmupMs,
      inputWidth: inputSpec.width,
      inputHeight: inputSpec.height,
      layout: inputSpec.layout,
      task: taskSpec.task,
      capabilities: taskSpec.capabilities,
      isFullyAccelerated,
    };
  }

  async infer(params: EngineInferParams): Promise<InferenceResult> {
    const session = this.activeSession;
    if (!session || session.compiledModel.deleted) {
      throw new Error("No compiled LiteRT model is currently loaded.");
    }

    const totalStart = performance.now();
    rgbaToFloatTensor(
      params.rgba,
      params.srcWidth,
      params.srcHeight,
      session.inputSpec.width,
      session.inputSpec.height,
      session.inputSpec.layout,
      session.inputBuffer
    );

    let inputTensor: LiteRtTensorLike | null = null;
    let outputTensors: LiteRtTensorLike[] = [];
    const outputs: OutputTensorData[] = [];
    let inferenceMs = 0;

    try {
      inputTensor = this.runtime.createTensor(
        session.inputBuffer,
        session.inputShape
      );
      const inferStart = performance.now();
      outputTensors = await session.compiledModel.run(inputTensor);
      for (const tensor of outputTensors) {
        const rawData = await tensor.data();
        outputs.push({
          data: toFloat32Array(rawData),
          shape: Array.from(tensor.shape),
        });
      }
      inferenceMs = performance.now() - inferStart;
    } finally {
      if (inputTensor && !inputTensor.deleted) {
        inputTensor.delete();
      }
      for (const tensor of outputTensors) {
        if (!tensor.deleted) {
          tensor.delete();
        }
      }
    }

    const post = postProcessYolo({
      outputs,
      taskSpec: session.taskSpec,
      inputWidth: session.inputSpec.width,
      inputHeight: session.inputSpec.height,
      overlayWidth: params.overlayWidth,
      overlayHeight: params.overlayHeight,
      classes: session.classes,
      config: params.config,
    });

    const totalMs = performance.now() - totalStart;

    return {
      detections: post.detections,
      maskPixels: post.maskPixels,
      maskWidth: post.maskWidth,
      maskHeight: post.maskHeight,
      metrics: {
        inferenceMs,
        totalMs,
      },
    };
  }

  async validateModel(
    params: EngineValidateParams
  ): Promise<ValidatedModelInfo> {
    const { modelBytes, origin, classes } = params;

    await ensureLiteRtLoaded(origin, this.runtime);

    const embeddedMetadata = await extractUltralyticsMetadata(modelBytes);
    const numClasses =
      embeddedMetadata?.names?.length ??
      (classes && classes.length > 0 ? classes.length : COCO_CLASSES.length);

    let tempModel: LiteRtCompiledModelLike | null = null;
    try {
      tempModel = await this.runtime.loadAndCompile(modelBytes, {
        accelerator: "wasm",
      });
      const { inputSpec, taskSpec } = validateTensorDetails(
        tempModel.getInputDetails(),
        tempModel.getOutputDetails(),
        numClasses
      );

      return {
        capabilities: taskSpec.capabilities,
        task: taskSpec.task,
        inputWidth: inputSpec.width,
        inputHeight: inputSpec.height,
        layout: inputSpec.layout,
        embeddedMetadata,
      };
    } finally {
      if (tempModel && !tempModel.deleted) {
        tempModel.delete();
      }
    }
  }
}
