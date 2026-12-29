import { withBasePath } from "../base-path";
import { COCO_CLASSES } from "./coco-classes";
import {
  NUM_BOX_ATTRS,
  POSE_KEYPOINT_CHANNELS,
  POSE_TOTAL_CHANNELS,
} from "./constants";
import type {
  BuiltInModelDefinition,
  BuiltInModelId,
  ModelCapability,
  ModelDefinition,
  TensorLayout,
  YoloTask,
} from "./types";

export const DEFAULT_MODEL_ID: BuiltInModelId = "yolo11n-seg";

export const POSE_MODEL_ID: BuiltInModelId = "yolo11n-pose";

export interface CapabilityMeta {
  code: ModelCapability;
  label: string;
  description: string;
}

export const CAPABILITY_META: Record<ModelCapability, CapabilityMeta> = {
  D: {
    code: "D",
    label: "Detection",
    description: "Bounding-box object localization and classification.",
  },
  S: {
    code: "S",
    label: "Segmentation",
    description: "Per-instance pixel segmentation masks.",
  },
  P: {
    code: "P",
    label: "Pose",
    description: "17-keypoint human skeleton estimation.",
  },
  Q: {
    code: "Q",
    label: "Quantized",
    description: "Reduced-precision weights for smaller footprint.",
  },
};

export const BUILT_IN_MODELS: readonly BuiltInModelDefinition[] = [
  {
    source: "builtin",
    id: "yolo11n-seg",
    name: "YOLO11 Nano Seg",
    label: "YOLO11 Nano Seg",
    description: "Fast instance segmentation across 80 COCO classes.",
    url: withBasePath("/models/yolo11n-seg.tflite"),
    classes: COCO_CLASSES,
    capabilities: ["D", "S"],
  },
  {
    source: "builtin",
    id: "yolo11n-pose",
    name: "YOLO11 Nano Pose",
    label: "YOLO11 Nano Pose",
    description: "17-keypoint human pose estimation.",
    url: withBasePath("/models/yolo11n-pose.tflite"),
    classes: ["person"],
    capabilities: ["D", "P"],
  },
  {
    source: "builtin",
    id: "yolo11s",
    name: "YOLO11 Small",
    label: "YOLO11 Small",
    description: "Higher-accuracy object detection across 80 COCO classes.",
    url: withBasePath("/models/yolo11s.tflite"),
    classes: COCO_CLASSES,
    capabilities: ["D"],
  },
];

export function findModelById(
  id: string,
  customModels: readonly ModelDefinition[] = []
): ModelDefinition | undefined {
  return (
    BUILT_IN_MODELS.find((model) => model.id === id) ??
    customModels.find((model) => model.id === id)
  );
}

export interface InputTensorSpec {
  layout: TensorLayout;
  width: number;
  height: number;
}

export function detectInputSpec(shape: readonly number[]): InputTensorSpec {
  if (
    shape.length !== 4 ||
    shape.some((dim) => !Number.isInteger(dim) || dim <= 0)
  ) {
    throw new Error(
      `Unsupported input tensor shape [${shape.join(", ")}]: expected 4 positive integer dimensions.`
    );
  }

  const [batch, d1, d2, d3] = shape;
  if (batch !== 1) {
    throw new Error(
      `Unsupported input batch size ${batch} in shape [${shape.join(", ")}]: expected batch size 1.`
    );
  }

  const isNchw = d1 === 3 && d3 !== 3;
  const isNhwc = d3 === 3 && d1 !== 3;

  if (isNchw) {
    return { layout: "nchw", height: d2, width: d3 };
  }

  if (isNhwc) {
    return { layout: "nhwc", height: d1, width: d2 };
  }

  throw new Error(
    `Unable to determine RGB tensor layout from shape [${shape.join(", ")}]: expected [1, 3, H, W] or [1, H, W, 3].`
  );
}

export interface ModelTaskSpec {
  task: YoloTask;
  capabilities: ModelCapability[];
  detOutputIndex: number;
  protoOutputIndex: number | null;
  protoLayout: TensorLayout | null;
  numMaskWeights: number;
}

function inferProtoLayout(
  protoShape: readonly number[],
  detShape: readonly number[],
  numClasses: number
): { protoLayout: TensorLayout; numMaskWeights: number } {
  const [, p1, p2, p3] = protoShape;
  const [, d1, d2] = detShape;

  const nchwMatchesDet =
    d1 === NUM_BOX_ATTRS + numClasses + p1 ||
    d2 === NUM_BOX_ATTRS + numClasses + p1;
  const nhwcMatchesDet =
    d1 === NUM_BOX_ATTRS + numClasses + p3 ||
    d2 === NUM_BOX_ATTRS + numClasses + p3;

  if (nchwMatchesDet && !nhwcMatchesDet) {
    return { protoLayout: "nchw", numMaskWeights: p1 };
  }

  if (nhwcMatchesDet && !nchwMatchesDet) {
    return { protoLayout: "nhwc", numMaskWeights: p3 };
  }

  if (p1 === p2 && p3 !== p1) {
    return { protoLayout: "nhwc", numMaskWeights: p3 };
  }

  if (p2 === p3 && p1 !== p2) {
    return { protoLayout: "nchw", numMaskWeights: p1 };
  }

  if (p3 < p1 && p3 < p2) {
    return { protoLayout: "nhwc", numMaskWeights: p3 };
  }

  return { protoLayout: "nchw", numMaskWeights: p1 };
}

export function inferModelTask(
  outputs: readonly { shape: readonly number[] }[],
  numClasses: number
): ModelTaskSpec {
  if (outputs.length === 0) {
    throw new Error("Model has no output tensors.");
  }

  const detOutputIndex = outputs.findIndex(
    (output) => output.shape.length === 3
  );
  if (detOutputIndex === -1) {
    throw new Error(
      `Unsupported output tensor ranks [${outputs.map((o) => o.shape.length).join(", ")}]: expected a 3D detection tensor.`
    );
  }

  const protoOutputIndex = outputs.findIndex(
    (output) => output.shape.length === 4
  );

  if (protoOutputIndex !== -1) {
    const protoShape = outputs[protoOutputIndex].shape;
    const detShape = outputs[detOutputIndex].shape;
    const { protoLayout, numMaskWeights } = inferProtoLayout(
      protoShape,
      detShape,
      numClasses
    );

    return {
      task: "segment",
      capabilities: ["D", "S"],
      detOutputIndex,
      protoOutputIndex,
      protoLayout,
      numMaskWeights,
    };
  }

  const detShape = outputs[detOutputIndex].shape;
  const [, d1, d2] = detShape;
  const detectChannels = NUM_BOX_ATTRS + numClasses;
  const poseChannels = detectChannels + POSE_KEYPOINT_CHANNELS;

  const isExactDetect = d1 === detectChannels || d2 === detectChannels;
  const isPose =
    d1 === poseChannels ||
    d2 === poseChannels ||
    (!isExactDetect &&
      (d1 === POSE_TOTAL_CHANNELS || d2 === POSE_TOTAL_CHANNELS));

  if (isPose) {
    return {
      task: "pose",
      capabilities: ["D", "P"],
      detOutputIndex,
      protoOutputIndex: null,
      protoLayout: null,
      numMaskWeights: 0,
    };
  }

  return {
    task: "detect",
    capabilities: ["D"],
    detOutputIndex,
    protoOutputIndex: null,
    protoLayout: null,
    numMaskWeights: 0,
  };
}
