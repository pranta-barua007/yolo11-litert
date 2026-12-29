import type {
  Accelerator,
  InferenceConfig,
  InferenceResult,
  ModelCapability,
  TensorLayout,
  YoloTask,
} from "@/lib/yolo/types";
import type { UltralyticsMetadata } from "@/lib/yolo/tflite-metadata";

export interface ValidatedModelInfo {
  capabilities: ModelCapability[];
  task: YoloTask;
  inputWidth: number;
  inputHeight: number;
  layout: TensorLayout;
  embeddedMetadata: UltralyticsMetadata | null;
}

export interface LoadModelSummary {
  modelId: string;
  accelerator: Accelerator;
  warmupMs: number;
  inputWidth: number;
  inputHeight: number;
  layout: TensorLayout;
  task: YoloTask;
  capabilities: ModelCapability[];
  isFullyAccelerated: boolean;
}

export interface LoadModelRequest {
  type: "load-model";
  id: number;
  modelId: string;
  modelBytes: ArrayBuffer;
  accelerator: Accelerator;
  classes: readonly string[];
  origin: string;
}

export interface InferRequest {
  type: "infer";
  id: number;
  rgbaBuffer: ArrayBuffer;
  srcWidth: number;
  srcHeight: number;
  overlayWidth: number;
  overlayHeight: number;
  config: InferenceConfig;
}

export interface ValidateModelRequest {
  type: "validate-model";
  id: number;
  modelBytes: ArrayBuffer;
  origin: string;
  classes?: readonly string[];
}

export type WorkerRequest =
  | LoadModelRequest
  | InferRequest
  | ValidateModelRequest;

export interface StatusResponse {
  type: "status";
  id: number;
  message: string;
}

export interface LoadModelResultResponse extends LoadModelSummary {
  type: "load-model-result";
  id: number;
}

export interface LoadModelErrorResponse {
  type: "load-model-error";
  id: number;
  message: string;
  shouldFallbackToWasm: boolean;
  modelBytes?: ArrayBuffer;
}

export interface InferResultResponse {
  type: "infer-result";
  id: number;
  result: InferenceResult;
  originalBuffer: ArrayBuffer;
}

export interface InferErrorResponse {
  type: "infer-error";
  id: number;
  message: string;
  aborted: boolean;
  originalBuffer: ArrayBuffer;
}

export interface ValidateModelResultResponse {
  type: "validate-model-result";
  id: number;
  validation: ValidatedModelInfo;
}

export interface ValidateModelErrorResponse {
  type: "validate-model-error";
  id: number;
  message: string;
}

export type WorkerResponse =
  | StatusResponse
  | LoadModelResultResponse
  | LoadModelErrorResponse
  | InferResultResponse
  | InferErrorResponse
  | ValidateModelResultResponse
  | ValidateModelErrorResponse;
