import { LiteRtEngine, ModelLoadError } from "./engine";
import type { WorkerRequest, WorkerResponse } from "./protocol";

interface WorkerScope {
  addEventListener(
    type: "message",
    listener: (event: MessageEvent<WorkerRequest>) => void
  ): void;
  postMessage(message: WorkerResponse, transfer?: Transferable[]): void;
}

const workerScope = self as unknown as WorkerScope;
const engine = new LiteRtEngine();
const queue: WorkerRequest[] = [];
let processing = false;

function formatError(error: unknown, fallback: string): string {
  if (error instanceof Error && error.message.trim().length > 0) {
    return error.message;
  }
  return fallback;
}

function dropStaleQueuedRequestsForLoad(): void {
  const retained: WorkerRequest[] = [];

  for (const job of queue) {
    if (job.type === "infer") {
      workerScope.postMessage(
        {
          type: "infer-error",
          id: job.id,
          message: "Inference cancelled due to model reload.",
          aborted: true,
          originalBuffer: job.rgbaBuffer,
        },
        [job.rgbaBuffer]
      );
      continue;
    }

    if (job.type === "load-model") {
      const transferables: Transferable[] =
        job.modelBytes.byteLength > 0 ? [job.modelBytes] : [];
      workerScope.postMessage(
        {
          type: "load-model-error",
          id: job.id,
          message: "Superseded by a newer model load request.",
          shouldFallbackToWasm: false,
          ...(job.modelBytes.byteLength > 0
            ? { modelBytes: job.modelBytes }
            : {}),
        },
        transferables
      );
      continue;
    }

    retained.push(job);
  }

  queue.length = 0;
  queue.push(...retained);
}

async function handleRequest(request: WorkerRequest): Promise<void> {
  if (request.type === "load-model") {
    try {
      const summary = await engine.loadModel({
        modelId: request.modelId,
        modelBytes: new Uint8Array(request.modelBytes),
        accelerator: request.accelerator,
        classes: request.classes,
        origin: request.origin,
        onStatus: (message) => {
          workerScope.postMessage({
            type: "status",
            id: request.id,
            message,
          });
        },
      });

      workerScope.postMessage({
        type: "load-model-result",
        id: request.id,
        ...summary,
      });
    } catch (error: unknown) {
      const shouldFallbackToWasm =
        error instanceof ModelLoadError && error.shouldFallbackToWasm;
      const canReturnBytes = request.modelBytes.byteLength > 0;
      const transferables: Transferable[] = canReturnBytes
        ? [request.modelBytes]
        : [];
      workerScope.postMessage(
        {
          type: "load-model-error",
          id: request.id,
          message: formatError(error, "Failed to load LiteRT model."),
          shouldFallbackToWasm,
          ...(canReturnBytes ? { modelBytes: request.modelBytes } : {}),
        },
        transferables
      );
    }
    return;
  }

  if (request.type === "infer") {
    try {
      const result = await engine.infer({
        rgba: new Uint8ClampedArray(request.rgbaBuffer),
        srcWidth: request.srcWidth,
        srcHeight: request.srcHeight,
        overlayWidth: request.overlayWidth,
        overlayHeight: request.overlayHeight,
        config: request.config,
      });

      const transferables: Transferable[] = [request.rgbaBuffer];
      if (result.maskPixels && result.maskPixels.buffer.byteLength > 0) {
        transferables.push(result.maskPixels.buffer);
      }

      workerScope.postMessage(
        {
          type: "infer-result",
          id: request.id,
          result,
          originalBuffer: request.rgbaBuffer,
        },
        transferables
      );
    } catch (error: unknown) {
      workerScope.postMessage(
        {
          type: "infer-error",
          id: request.id,
          message: formatError(error, "Inference failed."),
          aborted: false,
          originalBuffer: request.rgbaBuffer,
        },
        [request.rgbaBuffer]
      );
    }
    return;
  }

  try {
    const validation = await engine.validateModel({
      modelBytes: new Uint8Array(request.modelBytes),
      origin: request.origin,
      classes: request.classes,
    });
    workerScope.postMessage({
      type: "validate-model-result",
      id: request.id,
      validation,
    });
  } catch (error: unknown) {
    workerScope.postMessage({
      type: "validate-model-error",
      id: request.id,
      message: formatError(error, "Model validation failed."),
    });
  }
}

async function drainQueue(): Promise<void> {
  if (processing) return;
  processing = true;

  try {
    while (queue.length > 0) {
      const next = queue.shift();
      if (!next) continue;
      await handleRequest(next);
    }
  } finally {
    processing = false;
  }
}

workerScope.addEventListener("message", (event) => {
  const request = event.data;
  if (request.type === "load-model") {
    dropStaleQueuedRequestsForLoad();
  }
  queue.push(request);
  void drainQueue();
});
