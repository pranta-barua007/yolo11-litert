import type { InferenceConfig } from "./types";

export const NUM_BOX_ATTRS = 4;
export const NUM_POSE_KEYPOINTS = 17;
export const KEYPOINT_STRIDE = 3;
export const POSE_KEYPOINT_CHANNELS = NUM_POSE_KEYPOINTS * KEYPOINT_STRIDE;
export const POSE_TOTAL_CHANNELS =
  NUM_BOX_ATTRS + 1 + POSE_KEYPOINT_CHANNELS;
export const NORMALIZED_COORD_LIMIT = 2.0;

export const DEFAULT_SCORE_THRESHOLD = 0.55;
export const DEFAULT_IOU_THRESHOLD = 0.25;
export const DEFAULT_MASK_THRESHOLD = 0.5;
export const DEFAULT_KEYPOINT_CONFIDENCE = 0.5;

export const SCORE_THRESHOLD_MIN = 0.05;
export const SCORE_THRESHOLD_MAX = 0.95;
export const SCORE_THRESHOLD_STEP = 0.05;

export const DEFAULT_INFERENCE_CONFIG: InferenceConfig = {
  scoreThreshold: DEFAULT_SCORE_THRESHOLD,
  iouThreshold: DEFAULT_IOU_THRESHOLD,
};

export const MASK_OVERLAY_ALPHA = 153;
export const BOX_ACTIVE_ALPHA = 0.8;
export const BOX_DIMMED_ALPHA = 0.15;

export const WARMUP_TIMEOUT_MS = 30_000;

export const MODEL_CACHE_NAME = "yolo-litert-models-v1";
export const CUSTOM_MODELS_STORAGE_KEY = "yolo-litert-custom-models";
