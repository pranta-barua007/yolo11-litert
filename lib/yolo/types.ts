export type Accelerator = "webgpu" | "wasm";

export type ModelCapability = "D" | "S" | "P" | "Q";

export type YoloTask = "detect" | "segment" | "pose";

export type TensorLayout = "nchw" | "nhwc";

export type BuiltInModelId = "yolo11n-seg" | "yolo11n-pose" | "yolo11s";

interface ModelDefinitionBase {
  id: string;
  name: string;
  label: string;
  description: string;
  classes: readonly string[];
  capabilities: readonly ModelCapability[];
  sizeHint?: string;
}

export interface BuiltInModelDefinition extends ModelDefinitionBase {
  source: "builtin";
  id: BuiltInModelId;
  url: string;
}

export interface CustomModelDefinition extends ModelDefinitionBase {
  source: "custom";
  cacheKey: string;
}

export type ModelDefinition = BuiltInModelDefinition | CustomModelDefinition;

export type ModelRuntimeState =
  | { status: "idle" }
  | {
      status: "loading";
      message: string;
      accelerator: Accelerator;
      modelId: string;
    }
  | {
      status: "ready";
      accelerator: Accelerator;
      modelId: string;
      warmupMs: number;
      inputWidth: number;
      inputHeight: number;
      layout: TensorLayout;
      task: YoloTask;
      isFullyAccelerated: boolean;
    }
  | {
      status: "error";
      message: string;
      accelerator: Accelerator;
      modelId: string;
    };

export interface Point2D {
  x: number;
  y: number;
}

export interface Keypoint extends Point2D {
  score: number;
}

export interface Detection {
  id: number;
  box: [number, number, number, number];
  classIndex: number;
  label: string;
  score: number;
  keypoints?: Keypoint[];
}

export interface InferenceMetrics {
  inferenceMs: number;
  totalMs: number;
}

export interface InferenceResult {
  detections: Detection[];
  maskPixels: Uint8ClampedArray | null;
  maskWidth: number;
  maskHeight: number;
  metrics: InferenceMetrics;
}

export interface InferenceConfig {
  scoreThreshold: number;
  iouThreshold: number;
}

export interface OutputTensorData {
  data: Float32Array;
  shape: readonly number[];
}

export interface AngleAnnotation {
  a: Point2D;
  vertex: Point2D;
  c: Point2D;
  angleDeg: number;
  label?: string;
  color?: string;
}
