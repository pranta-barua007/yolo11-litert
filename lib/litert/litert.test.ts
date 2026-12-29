import assert from "node:assert/strict";
import { describe, it } from "node:test";
import type {
  CompileOptions,
  DType,
  LoadLiteRtOptions,
  TensorDetails,
} from "@litertjs/core";
import { normalizeBasePath, withBasePath } from "@/lib/base-path";
import { BUILT_IN_MODELS } from "@/lib/yolo/catalog";
import { InferError, LiteRtClient } from "./client";
import {
  type LiteRtCompiledModelLike,
  LiteRtEngine,
  type LiteRtRuntimeAdapter,
  type LiteRtTensorLike,
  ModelLoadError,
  ensureLiteRtLoaded,
  resolveWasmDir,
} from "./engine";
import type { WorkerRequest, WorkerResponse } from "./protocol";

class FakeTensor implements LiteRtTensorLike {
  readonly shape: number[];
  private deletedFlag = false;
  private readonly values: Float32Array;

  constructor(data: Float32Array, shape: number[]) {
    this.shape = [...shape];
    this.values = new Float32Array(data);
  }

  get deleted(): boolean {
    return this.deletedFlag;
  }

  async data(): Promise<Float32Array> {
    if (this.deletedFlag) {
      throw new Error("Tensor already deleted.");
    }
    return new Float32Array(this.values);
  }

  delete(): void {
    this.deletedFlag = true;
  }
}

interface FakeCompiledModelConfig {
  accelerator: "webgpu" | "wasm";
  isFullyAccelerated?: boolean;
  inputDetails: TensorDetails[];
  outputDetails: TensorDetails[];
  onRun: () => FakeTensor[];
  failNextRun?: Error;
}

class FakeCompiledModel implements LiteRtCompiledModelLike {
  readonly options: { readonly accelerator: "webgpu" | "wasm" };
  readonly isFullyAccelerated: boolean;
  private deletedFlag = false;
  private readonly inputDetails: TensorDetails[];
  private readonly outputDetails: TensorDetails[];
  private readonly onRun: () => FakeTensor[];
  private failNextRun?: Error;

  constructor(config: FakeCompiledModelConfig) {
    this.options = { accelerator: config.accelerator };
    this.isFullyAccelerated =
      config.isFullyAccelerated ?? config.accelerator === "webgpu";
    this.inputDetails = config.inputDetails;
    this.outputDetails = config.outputDetails;
    this.onRun = config.onRun;
    this.failNextRun = config.failNextRun;
  }

  get deleted(): boolean {
    return this.deletedFlag;
  }

  getInputDetails(): readonly TensorDetails[] {
    return this.inputDetails;
  }

  getOutputDetails(): readonly TensorDetails[] {
    return this.outputDetails;
  }

  async run(): Promise<LiteRtTensorLike[]> {
    if (this.failNextRun) {
      const error = this.failNextRun;
      this.failNextRun = undefined;
      throw error;
    }
    return this.onRun();
  }

  delete(): void {
    this.deletedFlag = true;
  }
}

function makeDetail(
  name: string,
  index: number,
  dtype: DType,
  shape: number[]
): TensorDetails {
  return {
    name,
    index,
    dtype,
    shape: new Int32Array(shape),
    supportedBufferTypes: new Set(),
  };
}

function createFakeRuntime(options?: {
  relaxedSimd?: boolean;
  jspi?: boolean;
  compile?: (
    model: Uint8Array,
    compileOptions?: CompileOptions
  ) => FakeCompiledModel;
}) {
  const createdTensors: FakeTensor[] = [];
  const compiledModels: FakeCompiledModel[] = [];
  const loadLiteRtCalls: Array<{ path: string; options?: LoadLiteRtOptions }> =
    [];
  const loadAndCompileCalls: Array<{
    byteLength: number;
    options?: CompileOptions;
  }> = [];
  let loadedPromise: Promise<unknown> | undefined;

  const createDetectModel = (accelerator: "webgpu" | "wasm") =>
    new FakeCompiledModel({
      accelerator,
      inputDetails: [makeDetail("images", 0, "float32", [1, 640, 640, 3])],
      outputDetails: [makeDetail("output0", 0, "float32", [1, 84, 1])],
      onRun: () => {
        const det = new Float32Array(84);
        det[0] = 320;
        det[1] = 320;
        det[2] = 100;
        det[3] = 120;
        det[4] = 0.92;
        const tensor = new FakeTensor(det, [1, 84, 1]);
        createdTensors.push(tensor);
        return [tensor];
      },
    });

  const adapter: LiteRtRuntimeAdapter = {
    getGlobalLiteRtPromise: () => loadedPromise,
    supportsFeature: async (feature) => {
      if (feature === "relaxedSimd") return options?.relaxedSimd ?? true;
      return options?.jspi ?? true;
    },
    loadLiteRt: async (path, loadOptions) => {
      loadLiteRtCalls.push({ path, options: loadOptions });
      loadedPromise = Promise.resolve({ loaded: true });
      return loadedPromise;
    },
    loadAndCompile: async (model, compileOptions) => {
      loadAndCompileCalls.push({
        byteLength: model.byteLength,
        options: compileOptions,
      });
      const compiled = options?.compile
        ? options.compile(model, compileOptions)
        : createDetectModel(
            compileOptions?.accelerator === "wasm" ? "wasm" : "webgpu"
          );
      compiledModels.push(compiled);
      return compiled;
    },
    createTensor: (data, shape) => {
      const tensor = new FakeTensor(data, shape);
      createdTensors.push(tensor);
      return tensor;
    },
  };

  return {
    adapter,
    createdTensors,
    compiledModels,
    loadLiteRtCalls,
    loadAndCompileCalls,
  };
}

describe("LiteRtEngine", () => {
  it("loads WASM runtime with JSPI when supported, configures Module.locateFile, and omits threads", async () => {
    const fake = createFakeRuntime({ relaxedSimd: true, jspi: true });

    await ensureLiteRtLoaded("https://example.test/", fake.adapter);

    assert.equal(fake.loadLiteRtCalls.length, 1);
    assert.deepEqual(fake.loadLiteRtCalls[0], {
      path: "https://example.test/wasm/",
      options: { jspi: true },
    });

    const globalScope = globalThis as unknown as {
      Module?: { locateFile: (file: string) => string };
    };
    assert.equal(
      globalScope.Module?.locateFile("litert_wasm_jspi_internal.wasm"),
      "https://example.test/wasm/litert_wasm_jspi_internal.wasm"
    );
  });

  it("compiles WebGPU with fp16, deletes every tensor, and disposes prior compiled models on reload", async () => {
    const fake = createFakeRuntime();
    const engine = new LiteRtEngine(fake.adapter);
    const bytes = new Uint8Array([1, 2, 3, 4]);

    const summary = await engine.loadModel({
      modelId: "yolo11s",
      modelBytes: bytes,
      accelerator: "webgpu",
      classes: BUILT_IN_MODELS[2].classes,
      origin: "https://example.test",
    });

    assert.equal(summary.accelerator, "webgpu");
    assert.equal(summary.inputWidth, 640);
    assert.equal(summary.inputHeight, 640);
    assert.equal(summary.layout, "nhwc");
    assert.equal(summary.task, "detect");
    assert.deepEqual(fake.loadAndCompileCalls[0]?.options, {
      accelerator: "webgpu",
      gpuOptions: { precision: "fp16" },
    });
    assert.ok(fake.createdTensors.length > 0);
    assert.ok(fake.createdTensors.every((tensor) => tensor.deleted));

    const rgba = new Uint8ClampedArray(640 * 640 * 4);
    const result = await engine.infer({
      rgba,
      srcWidth: 640,
      srcHeight: 640,
      overlayWidth: 640,
      overlayHeight: 640,
      config: { scoreThreshold: 0.5, iouThreshold: 0.45 },
    });

    assert.equal(result.detections.length, 1);
    assert.equal(result.detections[0]?.label, "person");
    assert.ok(fake.createdTensors.every((tensor) => tensor.deleted));
    assert.equal(fake.compiledModels[0]?.deleted, false);

    await engine.loadModel({
      modelId: "yolo11s",
      modelBytes: bytes,
      accelerator: "wasm",
      classes: BUILT_IN_MODELS[2].classes,
      origin: "https://example.test",
    });

    assert.equal(fake.compiledModels[0]?.deleted, true);
    assert.deepEqual(fake.loadAndCompileCalls[1]?.options, {
      accelerator: "wasm",
    });
    engine.dispose();
  });

  it("rejects quantized int8 I/O models without requesting WASM fallback", async () => {
    const fake = createFakeRuntime({
      compile: () =>
        new FakeCompiledModel({
          accelerator: "webgpu",
          inputDetails: [makeDetail("images", 0, "int8", [1, 640, 640, 3])],
          outputDetails: [makeDetail("output0", 0, "float32", [1, 84, 1])],
          onRun: () => [],
        }),
    });
    const engine = new LiteRtEngine(fake.adapter);

    let caught: unknown = null;
    try {
      await engine.loadModel({
        modelId: "custom-int8",
        modelBytes: new Uint8Array([1, 2, 3]),
        accelerator: "webgpu",
        classes: ["person"],
        origin: "https://example.test",
      });
    } catch (error) {
      caught = error;
    }

    assert.ok(caught instanceof ModelLoadError);
    assert.equal(caught.shouldFallbackToWasm, false);
    assert.match(caught.message, /int8/);
    assert.equal(fake.compiledModels[0]?.deleted, true);
  });

  it("signals WASM fallback when WebGPU compilation fails", async () => {
    const fake = createFakeRuntime({
      compile: () => {
        throw new Error("WebGPU adapter unavailable");
      },
    });
    const engine = new LiteRtEngine(fake.adapter);

    let caught: unknown = null;
    try {
      await engine.loadModel({
        modelId: "yolo11s",
        modelBytes: new Uint8Array([1, 2, 3]),
        accelerator: "webgpu",
        classes: BUILT_IN_MODELS[2].classes,
        origin: "https://example.test",
      });
    } catch (error) {
      caught = error;
    }

    assert.ok(caught instanceof ModelLoadError);
    assert.equal(caught.shouldFallbackToWasm, true);
  });

  it("validates candidate models on WASM and deletes them without disturbing the active model", async () => {
    let callIndex = 0;
    const fake = createFakeRuntime({
      compile: () => {
        callIndex += 1;
        if (callIndex === 1) {
          return new FakeCompiledModel({
            accelerator: "wasm",
            inputDetails: [
              makeDetail("images", 0, "float32", [1, 640, 640, 3]),
            ],
            outputDetails: [makeDetail("output0", 0, "float32", [1, 84, 1])],
            onRun: () => [new FakeTensor(new Float32Array(84), [1, 84, 1])],
          });
        }
        return new FakeCompiledModel({
          accelerator: "wasm",
          inputDetails: [makeDetail("images", 0, "float32", [1, 3, 320, 320])],
          outputDetails: [makeDetail("output0", 0, "float32", [1, 56, 2100])],
          onRun: () => [],
        });
      },
    });
    const engine = new LiteRtEngine(fake.adapter);

    await engine.loadModel({
      modelId: "yolo11s",
      modelBytes: new Uint8Array([1, 2, 3]),
      accelerator: "wasm",
      classes: BUILT_IN_MODELS[2].classes,
      origin: "https://example.test",
    });

    const validation = await engine.validateModel({
      modelBytes: new Uint8Array([9, 8, 7]),
      origin: "https://example.test",
    });

    assert.equal(validation.task, "pose");
    assert.deepEqual(validation.capabilities, ["D", "P"]);
    assert.equal(validation.layout, "nchw");
    assert.equal(validation.inputWidth, 320);
    assert.equal(validation.inputHeight, 320);
    assert.equal(fake.compiledModels[0]?.deleted, false);
    assert.equal(fake.compiledModels[1]?.deleted, true);

    engine.dispose();
  });
});

describe("LiteRtClient", () => {
  it("falls back from WebGPU to WASM, reuses cached ready state, recycles buffers, and preserves caller bytes during validation", async () => {
    const originalWorker = globalThis.Worker;
    const originalFetch = globalThis.fetch;

    const postedMessages: WorkerRequest[] = [];
    let failFirstWebGpuLoad = true;

    class FakeWorker {
      private listeners = new Map<string, Set<(event: unknown) => void>>();

      addEventListener(
        type: string,
        listener: (event: unknown) => void
      ): void {
        const set = this.listeners.get(type) ?? new Set();
        set.add(listener);
        this.listeners.set(type, set);
      }

      postMessage(message: WorkerRequest): void {
        postedMessages.push(message);
        queueMicrotask(() => {
          if (message.type === "load-model") {
            if (message.accelerator === "webgpu" && failFirstWebGpuLoad) {
              failFirstWebGpuLoad = false;
              this.emit({
                type: "load-model-error",
                id: message.id,
                message: "WebGPU shader compile error",
                shouldFallbackToWasm: true,
                modelBytes: message.modelBytes,
              });
              return;
            }
            this.emit({
              type: "load-model-result",
              id: message.id,
              modelId: message.modelId,
              accelerator: message.accelerator,
              warmupMs: 12.5,
              inputWidth: 640,
              inputHeight: 640,
              layout: "nhwc",
              task: "detect",
              capabilities: ["D"],
              isFullyAccelerated: message.accelerator === "webgpu",
            });
            return;
          }

          if (message.type === "infer") {
            if (message.srcWidth === 1) {
              this.emit({
                type: "infer-error",
                id: message.id,
                message: "Simulated inference failure",
                aborted: false,
                originalBuffer: message.rgbaBuffer,
              });
              return;
            }
            this.emit({
              type: "infer-result",
              id: message.id,
              result: {
                detections: [],
                maskPixels: null,
                maskWidth: message.overlayWidth,
                maskHeight: message.overlayHeight,
                metrics: { inferenceMs: 5, totalMs: 8 },
              },
              originalBuffer: message.rgbaBuffer,
            });
            return;
          }

          this.emit({
            type: "validate-model-result",
            id: message.id,
            validation: {
              capabilities: ["D", "S"],
              task: "segment",
              inputWidth: 640,
              inputHeight: 640,
              layout: "nhwc",
              embeddedMetadata: null,
            },
          });
        });
      }

      terminate(): void {}

      private emit(data: WorkerResponse): void {
        for (const listener of this.listeners.get("message") ?? []) {
          listener({ data });
        }
      }
    }

    globalThis.Worker = FakeWorker as unknown as typeof Worker;
    globalThis.fetch = (async () =>
      new Response(new Uint8Array([1, 2, 3, 4]))) as unknown as typeof fetch;

    try {
      const client = new LiteRtClient();
      const model = BUILT_IN_MODELS[2];

      const outcome = await client.loadModel({
        model,
        accelerator: "webgpu",
      });

      assert.equal(client.getExecutionMode(), "worker");
      assert.equal(outcome.fellBackToWasm, true);
      assert.equal(outcome.state.status, "ready");
      if (outcome.state.status === "ready") {
        assert.equal(outcome.state.accelerator, "wasm");
      }
      assert.equal(client.hasWebGpuRuntimeFailed(), true);

      const loadCountBeforeCacheHit = postedMessages.filter(
        (m) => m.type === "load-model"
      ).length;
      const cachedOutcome = await client.loadModel({
        model,
        accelerator: "wasm",
      });
      assert.equal(cachedOutcome.state.status, "ready");
      assert.equal(
        postedMessages.filter((m) => m.type === "load-model").length,
        loadCountBeforeCacheHit
      );

      const rgba = new ArrayBuffer(16);
      const inferOutcome = await client.infer({
        rgbaBuffer: rgba,
        srcWidth: 2,
        srcHeight: 2,
        overlayWidth: 2,
        overlayHeight: 2,
        config: { scoreThreshold: 0.5, iouThreshold: 0.45 },
      });
      assert.equal(inferOutcome.originalBuffer, rgba);

      let inferCaught: unknown = null;
      try {
        await client.infer({
          rgbaBuffer: rgba,
          srcWidth: 1,
          srcHeight: 1,
          overlayWidth: 1,
          overlayHeight: 1,
          config: { scoreThreshold: 0.5, iouThreshold: 0.45 },
        });
      } catch (err) {
        inferCaught = err;
      }
      assert.ok(inferCaught instanceof InferError);
      assert.equal(inferCaught.originalBuffer, rgba);

      const callerBytes = new ArrayBuffer(8);
      const validation = await client.validateModel(callerBytes);
      assert.equal(validation.task, "segment");
      assert.equal(callerBytes.byteLength, 8);
    } finally {
      globalThis.Worker = originalWorker;
      globalThis.fetch = originalFetch;
    }
  });
});

describe("GitHub Pages basePath resolution", () => {
  it("normalizes base paths and prefixes public model, image, and WASM URLs", () => {
    assert.equal(normalizeBasePath(undefined), "");
    assert.equal(normalizeBasePath("/"), "");
    assert.equal(normalizeBasePath("yolo11-litert/"), "/yolo11-litert");
    assert.equal(normalizeBasePath("/yolo11-litert/"), "/yolo11-litert");

    assert.equal(withBasePath("/ex1.jpg", ""), "/ex1.jpg");
    assert.equal(
      withBasePath("/ex1.jpg", "/yolo11-litert"),
      "/yolo11-litert/ex1.jpg"
    );
    assert.equal(
      withBasePath("/yolo11-litert/ex1.jpg", "/yolo11-litert"),
      "/yolo11-litert/ex1.jpg"
    );
    assert.equal(
      resolveWasmDir("https://example.github.io", ""),
      "https://example.github.io/wasm/"
    );
    assert.equal(
      resolveWasmDir("https://example.github.io/", "/yolo11-litert"),
      "https://example.github.io/yolo11-litert/wasm/"
    );
  });
});
