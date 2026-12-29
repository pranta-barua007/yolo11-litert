import type { ModelTaskSpec } from "./catalog";
import { getClassRgb } from "./coco-classes";
import {
  DEFAULT_MASK_THRESHOLD,
  KEYPOINT_STRIDE,
  MASK_OVERLAY_ALPHA,
  NORMALIZED_COORD_LIMIT,
  NUM_BOX_ATTRS,
  NUM_POSE_KEYPOINTS,
  POSE_TOTAL_CHANNELS,
} from "./constants";
import type {
  Detection,
  InferenceConfig,
  Keypoint,
  OutputTensorData,
  TensorLayout,
} from "./types";

export function calculateIou(
  a: readonly [number, number, number, number],
  b: readonly [number, number, number, number]
): number {
  const [x1, y1, w1, h1] = a;
  const [x2, y2, w2, h2] = b;

  if (w1 <= 0 || h1 <= 0 || w2 <= 0 || h2 <= 0) {
    return 0;
  }

  const ix1 = Math.max(x1, x2);
  const iy1 = Math.max(y1, y2);
  const ix2 = Math.min(x1 + w1, x2 + w2);
  const iy2 = Math.min(y1 + h1, y2 + h2);

  if (ix2 <= ix1 || iy2 <= iy1) {
    return 0;
  }

  const intersection = (ix2 - ix1) * (iy2 - iy1);
  const union = w1 * h1 + w2 * h2 - intersection;
  return union > 0 ? intersection / union : 0;
}

export function applyClassAwareNms<
  T extends {
    box: readonly [number, number, number, number];
    classIndex: number;
    score: number;
  },
>(candidates: readonly T[], iouThreshold: number): T[] {
  const count = candidates.length;
  if (count <= 1) {
    return [...candidates];
  }

  const order = Array.from({ length: count }, (_, index) => index);
  order.sort((a, b) => candidates[b].score - candidates[a].score);

  const suppressed = new Uint8Array(count);
  const kept: T[] = [];

  for (let i = 0; i < count; i++) {
    if (suppressed[i]) continue;

    const current = candidates[order[i]];
    kept.push(current);

    for (let j = i + 1; j < count; j++) {
      if (suppressed[j]) continue;

      const other = candidates[order[j]];
      if (other.classIndex !== current.classIndex) continue;

      if (calculateIou(current.box, other.box) > iouThreshold) {
        suppressed[j] = 1;
      }
    }
  }

  return kept;
}

export interface MaskCandidate {
  box: readonly [number, number, number, number];
  classIndex: number;
  maskWeights: Float32Array;
}

export interface GenerateMaskOverlayParams {
  detections: readonly MaskCandidate[];
  proto: OutputTensorData;
  protoLayout: TensorLayout;
  overlayWidth: number;
  overlayHeight: number;
  maskThreshold?: number;
}

export function generateMaskOverlay(
  params: GenerateMaskOverlayParams
): Uint8ClampedArray | null {
  const {
    detections,
    proto,
    protoLayout,
    overlayWidth,
    overlayHeight,
    maskThreshold = DEFAULT_MASK_THRESHOLD,
  } = params;

  if (
    detections.length === 0 ||
    overlayWidth <= 0 ||
    overlayHeight <= 0 ||
    proto.shape.length !== 4
  ) {
    return null;
  }

  const maskChannels =
    protoLayout === "nchw" ? proto.shape[1] : proto.shape[3];
  const maskH = protoLayout === "nchw" ? proto.shape[2] : proto.shape[1];
  const maskW = protoLayout === "nchw" ? proto.shape[3] : proto.shape[2];

  if (maskChannels <= 0 || maskH <= 0 || maskW <= 0) {
    return null;
  }

  const maskPixels = new Uint8ClampedArray(overlayWidth * overlayHeight * 4);
  const protoData = proto.data;
  const protoPlaneSize = maskH * maskW;
  const scaleX = maskW / overlayWidth;
  const scaleY = maskH / overlayHeight;

  for (const det of detections) {
    const [bx, by, bw, bh] = det.box;
    const ox0 = Math.max(0, Math.floor(bx));
    const oy0 = Math.max(0, Math.floor(by));
    const ox1 = Math.min(overlayWidth, Math.ceil(bx + bw));
    const oy1 = Math.min(overlayHeight, Math.ceil(by + bh));

    if (ox1 <= ox0 || oy1 <= oy0) continue;

    const weights = det.maskWeights;
    const activeChannels = Math.min(maskChannels, weights.length);
    if (activeChannels === 0) continue;

    const mxMin = Math.max(0, Math.floor(ox0 * scaleX) - 1);
    const myMin = Math.max(0, Math.floor(oy0 * scaleY) - 1);
    const mxMax = Math.min(maskW - 1, Math.ceil(ox1 * scaleX) + 1);
    const myMax = Math.min(maskH - 1, Math.ceil(oy1 * scaleY) + 1);

    const roiProtoW = mxMax - mxMin + 1;
    const roiProtoH = myMax - myMin + 1;
    const roiProbs = new Float32Array(roiProtoW * roiProtoH);

    if (protoLayout === "nhwc") {
      for (let my = myMin; my <= myMax; my++) {
        const roiRow = (my - myMin) * roiProtoW;
        const protoRow = my * maskW;
        for (let mx = mxMin; mx <= mxMax; mx++) {
          const base = (protoRow + mx) * maskChannels;
          let sum = 0;
          for (let c = 0; c < activeChannels; c++) {
            sum += weights[c] * protoData[base + c];
          }
          roiProbs[roiRow + (mx - mxMin)] = 1 / (1 + Math.exp(-sum));
        }
      }
    } else {
      for (let my = myMin; my <= myMax; my++) {
        const roiRow = (my - myMin) * roiProtoW;
        const spatialRow = my * maskW;
        for (let mx = mxMin; mx <= mxMax; mx++) {
          const spatialIndex = spatialRow + mx;
          let sum = 0;
          for (let c = 0; c < activeChannels; c++) {
            sum += weights[c] * protoData[c * protoPlaneSize + spatialIndex];
          }
          roiProbs[roiRow + (mx - mxMin)] = 1 / (1 + Math.exp(-sum));
        }
      }
    }

    const roiOverlayW = ox1 - ox0;
    const x0Table = new Int32Array(roiOverlayW);
    const x1Table = new Int32Array(roiOverlayW);
    const fxTable = new Float32Array(roiOverlayW);

    for (let i = 0; i < roiOverlayW; i++) {
      const ox = ox0 + i;
      const px = Math.min(
        mxMax,
        Math.max(mxMin, (ox + 0.5) * scaleX - 0.5)
      );
      const x0 = Math.floor(px);
      x0Table[i] = x0 - mxMin;
      x1Table[i] = Math.min(x0 + 1, mxMax) - mxMin;
      fxTable[i] = px - x0;
    }

    const [r, g, b] = getClassRgb(det.classIndex);

    for (let oy = oy0; oy < oy1; oy++) {
      const py = Math.min(
        myMax,
        Math.max(myMin, (oy + 0.5) * scaleY - 0.5)
      );
      const y0 = Math.floor(py);
      const y1 = Math.min(y0 + 1, myMax);
      const fy = py - y0;
      const iy = 1 - fy;

      const row0 = (y0 - myMin) * roiProtoW;
      const row1 = (y1 - myMin) * roiProtoW;
      const dstRow = oy * overlayWidth;

      for (let i = 0; i < roiOverlayW; i++) {
        const lx0 = x0Table[i];
        const lx1 = x1Table[i];
        const fx = fxTable[i];
        const ix = 1 - fx;

        const prob =
          roiProbs[row0 + lx0] * (iy * ix) +
          roiProbs[row0 + lx1] * (iy * fx) +
          roiProbs[row1 + lx0] * (fy * ix) +
          roiProbs[row1 + lx1] * (fy * fx);

        if (prob > maskThreshold) {
          const dst = (dstRow + ox0 + i) * 4;
          maskPixels[dst] = r;
          maskPixels[dst + 1] = g;
          maskPixels[dst + 2] = b;
          maskPixels[dst + 3] = MASK_OVERLAY_ALPHA;
        }
      }
    }
  }

  return maskPixels;
}

export interface PostProcessParams {
  outputs: readonly OutputTensorData[];
  taskSpec: ModelTaskSpec;
  inputWidth: number;
  inputHeight: number;
  overlayWidth: number;
  overlayHeight: number;
  classes: readonly string[];
  config: InferenceConfig;
}

export interface PostProcessResult {
  detections: Detection[];
  maskPixels: Uint8ClampedArray | null;
  maskWidth: number;
  maskHeight: number;
}

interface RawCandidate {
  cx: number;
  cy: number;
  bw: number;
  bh: number;
  classIndex: number;
  score: number;
  maskWeights?: Float32Array;
  rawKeypoints?: Keypoint[];
}

interface ScaledCandidate {
  box: [number, number, number, number];
  classIndex: number;
  score: number;
  maskWeights?: Float32Array;
  keypoints?: Keypoint[];
}

function resolveDetectionLayout(
  shape: readonly number[],
  taskSpec: ModelTaskSpec,
  numClasses: number
): { channels: number; numPredictions: number; isTransposed: boolean } {
  if (shape.length !== 3) {
    throw new Error(
      `Invalid detection tensor shape [${shape.join(", ")}]: expected 3 dimensions.`
    );
  }

  const [, d1, d2] = shape;
  const expectedChannels =
    taskSpec.task === "pose"
      ? POSE_TOTAL_CHANNELS
      : taskSpec.task === "segment"
        ? NUM_BOX_ATTRS + numClasses + taskSpec.numMaskWeights
        : NUM_BOX_ATTRS + numClasses;

  if (d1 === expectedChannels && d2 !== expectedChannels) {
    return { channels: d1, numPredictions: d2, isTransposed: false };
  }

  if (d2 === expectedChannels && d1 !== expectedChannels) {
    return { channels: d2, numPredictions: d1, isTransposed: true };
  }

  if (taskSpec.task === "pose") {
    if (d1 === POSE_TOTAL_CHANNELS) {
      return { channels: d1, numPredictions: d2, isTransposed: false };
    }
    if (d2 === POSE_TOTAL_CHANNELS) {
      return { channels: d2, numPredictions: d1, isTransposed: true };
    }
  }

  if (d1 <= d2) {
    return { channels: d1, numPredictions: d2, isTransposed: false };
  }

  return { channels: d2, numPredictions: d1, isTransposed: true };
}

export function postProcessYolo(params: PostProcessParams): PostProcessResult {
  const {
    outputs,
    taskSpec,
    inputWidth,
    inputHeight,
    overlayWidth,
    overlayHeight,
    classes,
    config,
  } = params;

  const detTensor = outputs[taskSpec.detOutputIndex];
  if (!detTensor) {
    throw new Error(
      `Detection output index ${taskSpec.detOutputIndex} is out of bounds.`
    );
  }

  const { channels, numPredictions, isTransposed } = resolveDetectionLayout(
    detTensor.shape,
    taskSpec,
    classes.length
  );
  const data = detTensor.data;
  if (data.length < channels * numPredictions) {
    throw new Error(
      `Detection tensor length ${data.length} is smaller than ${channels * numPredictions}.`
    );
  }

  const read = isTransposed
    ? (channel: number, anchor: number) => data[anchor * channels + channel]
    : (channel: number, anchor: number) =>
        data[channel * numPredictions + anchor];

  const rawCandidates: RawCandidate[] = [];
  const scoreThreshold = config.scoreThreshold;

  if (taskSpec.task === "pose") {
    for (let i = 0; i < numPredictions; i++) {
      const score = read(4, i);
      if (score <= 0 || score < scoreThreshold) continue;

      const rawKeypoints: Keypoint[] = new Array(NUM_POSE_KEYPOINTS);
      for (let kp = 0; kp < NUM_POSE_KEYPOINTS; kp++) {
        const baseChannel = 5 + kp * KEYPOINT_STRIDE;
        rawKeypoints[kp] = {
          x: read(baseChannel, i),
          y: read(baseChannel + 1, i),
          score: read(baseChannel + 2, i),
        };
      }

      rawCandidates.push({
        cx: read(0, i),
        cy: read(1, i),
        bw: read(2, i),
        bh: read(3, i),
        classIndex: 0,
        score,
        rawKeypoints,
      });
    }
  } else {
    const numMaskWeights =
      taskSpec.task === "segment" ? taskSpec.numMaskWeights : 0;
    const effectiveNumClasses = Math.max(
      1,
      channels - NUM_BOX_ATTRS - numMaskWeights
    );
    const maskChannelOffset = NUM_BOX_ATTRS + effectiveNumClasses;

    if (!isTransposed) {
      const maxScores = new Float32Array(numPredictions);
      const maxClassIndices = new Int32Array(numPredictions).fill(-1);

      for (let c = 0; c < effectiveNumClasses; c++) {
        const rowOffset = (NUM_BOX_ATTRS + c) * numPredictions;
        for (let i = 0; i < numPredictions; i++) {
          const score = data[rowOffset + i];
          if (score > maxScores[i]) {
            maxScores[i] = score;
            maxClassIndices[i] = c;
          }
        }
      }

      for (let i = 0; i < numPredictions; i++) {
        const score = maxScores[i];
        if (score <= 0 || score < scoreThreshold) continue;

        let maskWeights: Float32Array | undefined;
        if (numMaskWeights > 0) {
          maskWeights = new Float32Array(numMaskWeights);
          for (let m = 0; m < numMaskWeights; m++) {
            maskWeights[m] = data[(maskChannelOffset + m) * numPredictions + i];
          }
        }

        rawCandidates.push({
          cx: data[i],
          cy: data[numPredictions + i],
          bw: data[numPredictions * 2 + i],
          bh: data[numPredictions * 3 + i],
          classIndex: maxClassIndices[i],
          score,
          maskWeights,
        });
      }
    } else {
      for (let i = 0; i < numPredictions; i++) {
        const base = i * channels;
        let maxScore = 0;
        let bestClass = -1;

        for (let c = 0; c < effectiveNumClasses; c++) {
          const score = data[base + NUM_BOX_ATTRS + c];
          if (score > maxScore) {
            maxScore = score;
            bestClass = c;
          }
        }

        if (maxScore <= 0 || maxScore < scoreThreshold) continue;

        let maskWeights: Float32Array | undefined;
        if (numMaskWeights > 0) {
          maskWeights = new Float32Array(numMaskWeights);
          for (let m = 0; m < numMaskWeights; m++) {
            maskWeights[m] = data[base + maskChannelOffset + m];
          }
        }

        rawCandidates.push({
          cx: data[base],
          cy: data[base + 1],
          bw: data[base + 2],
          bh: data[base + 3],
          classIndex: bestClass,
          score: maxScore,
          maskWeights,
        });
      }
    }
  }

  if (rawCandidates.length === 0) {
    return {
      detections: [],
      maskPixels: null,
      maskWidth: overlayWidth,
      maskHeight: overlayHeight,
    };
  }

  let maxBoxCoord = 0;
  let maxKpCoord = 0;
  let hasScoredKeypoint = false;

  for (const cand of rawCandidates) {
    maxBoxCoord = Math.max(
      maxBoxCoord,
      Math.abs(cand.cx),
      Math.abs(cand.cy),
      Math.abs(cand.bw),
      Math.abs(cand.bh)
    );

    if (cand.rawKeypoints) {
      for (const kp of cand.rawKeypoints) {
        if (kp.score > 0) {
          hasScoredKeypoint = true;
          maxKpCoord = Math.max(maxKpCoord, Math.abs(kp.x), Math.abs(kp.y));
        }
      }
    }
  }

  if (!hasScoredKeypoint && taskSpec.task === "pose") {
    for (const cand of rawCandidates) {
      if (!cand.rawKeypoints) continue;
      for (const kp of cand.rawKeypoints) {
        maxKpCoord = Math.max(maxKpCoord, Math.abs(kp.x), Math.abs(kp.y));
      }
    }
  }

  const boxesNormalized = maxBoxCoord <= NORMALIZED_COORD_LIMIT;
  const boxScaleX = boxesNormalized
    ? overlayWidth
    : overlayWidth / inputWidth;
  const boxScaleY = boxesNormalized
    ? overlayHeight
    : overlayHeight / inputHeight;

  const keypointsNormalized = maxKpCoord <= NORMALIZED_COORD_LIMIT;
  const kpScaleX = keypointsNormalized
    ? overlayWidth
    : overlayWidth / inputWidth;
  const kpScaleY = keypointsNormalized
    ? overlayHeight
    : overlayHeight / inputHeight;

  const scaledCandidates: ScaledCandidate[] = [];

  for (const cand of rawCandidates) {
    const w = cand.bw * boxScaleX;
    const h = cand.bh * boxScaleY;
    if (w <= 0 || h <= 0) continue;

    const x = cand.cx * boxScaleX - w * 0.5;
    const y = cand.cy * boxScaleY - h * 0.5;

    let keypoints: Keypoint[] | undefined;
    if (cand.rawKeypoints) {
      keypoints = cand.rawKeypoints.map((kp) => ({
        x: kp.x * kpScaleX,
        y: kp.y * kpScaleY,
        score: kp.score,
      }));
    }

    scaledCandidates.push({
      box: [x, y, w, h],
      classIndex: cand.classIndex,
      score: cand.score,
      maskWeights: cand.maskWeights,
      keypoints,
    });
  }

  const kept = applyClassAwareNms(scaledCandidates, config.iouThreshold);

  const detections: Detection[] = kept.map((item, idx) => ({
    id: idx,
    box: item.box,
    classIndex: item.classIndex,
    label: classes[item.classIndex] ?? `class_${item.classIndex}`,
    score: item.score,
    ...(item.keypoints ? { keypoints: item.keypoints } : {}),
  }));

  let maskPixels: Uint8ClampedArray | null = null;
  if (
    taskSpec.task === "segment" &&
    taskSpec.protoOutputIndex !== null &&
    taskSpec.protoLayout !== null &&
    kept.length > 0
  ) {
    const proto = outputs[taskSpec.protoOutputIndex];
    if (proto) {
      const maskCandidates: MaskCandidate[] = [];
      for (const item of kept) {
        if (item.maskWeights) {
          maskCandidates.push({
            box: item.box,
            classIndex: item.classIndex,
            maskWeights: item.maskWeights,
          });
        }
      }
      maskPixels = generateMaskOverlay({
        detections: maskCandidates,
        proto,
        protoLayout: taskSpec.protoLayout,
        overlayWidth,
        overlayHeight,
      });
    }
  }

  return {
    detections,
    maskPixels,
    maskWidth: overlayWidth,
    maskHeight: overlayHeight,
  };
}
