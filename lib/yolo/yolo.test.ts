import assert from "node:assert/strict";
import { afterEach, describe, it } from "node:test";
import {
  BUILT_IN_MODELS,
  CAPABILITY_META,
  DEFAULT_MODEL_ID,
  POSE_MODEL_ID,
  detectInputSpec,
  findModelById,
  inferModelTask,
} from "./catalog";
import {
  COCO_CLASSES,
  COCO_KEYPOINT_GROUPS,
  COCO_KEYPOINT_NAMES,
  COCO_SKELETON_PAIRS,
  ULTRALYTICS_PALETTE,
  getClassColor,
  getClassRgb,
} from "./coco-classes";
import {
  CUSTOM_MODELS_STORAGE_KEY,
  DEFAULT_INFERENCE_CONFIG,
  MODEL_CACHE_NAME,
} from "./constants";
import {
  deleteCachedModelBytes,
  fetchModelBytesWithCache,
  getCachedModelBytes,
  loadCustomModels,
  putCachedModelBytes,
  saveCustomModels,
} from "./model-cache";
import {
  applyClassAwareNms,
  calculateIou,
  generateMaskOverlay,
  postProcessYolo,
} from "./postprocess";
import { rgbaToFloatTensor } from "./preprocess";
import {
  computeShortestArc,
  drawDetectionsOverlay,
  type OverlayCanvasContext,
} from "./render";
import { extractUltralyticsMetadata } from "./tflite-metadata";
import type {
  BuiltInModelDefinition,
  CustomModelDefinition,
  Detection,
  Keypoint,
  OutputTensorData,
} from "./types";

function assertClose(actual: number, expected: number, epsilon = 1e-4): void {
  assert.ok(
    Math.abs(actual - expected) <= epsilon,
    `Expected ${actual} to be within ${epsilon} of ${expected}`
  );
}

function buildZipArchive(
  entries: Array<{ name: string; data: Uint8Array; compressionMethod?: 0 | 8 }>,
  options: { prefixBytes?: Uint8Array; absoluteOffsets?: boolean } = {}
): Uint8Array {
  const prefix = options.prefixBytes ?? new Uint8Array(0);
  const offsetBase = options.absoluteOffsets ? prefix.length : 0;
  const encoder = new TextEncoder();

  const localParts: Uint8Array[] = [];
  const cdParts: Uint8Array[] = [];
  let localCursor = 0;

  for (const entry of entries) {
    const nameBytes = encoder.encode(entry.name);
    const method = entry.compressionMethod ?? 0;
    const localHeader = new Uint8Array(30 + nameBytes.length);
    const lv = new DataView(localHeader.buffer);
    lv.setUint32(0, 0x04034b50, true);
    lv.setUint16(4, 20, true);
    lv.setUint16(8, method, true);
    lv.setUint32(18, entry.data.length, true);
    lv.setUint32(22, entry.data.length, true);
    lv.setUint16(26, nameBytes.length, true);
    localHeader.set(nameBytes, 30);

    const localOffset = offsetBase + localCursor;
    localParts.push(localHeader, entry.data);
    localCursor += localHeader.length + entry.data.length;

    const cdHeader = new Uint8Array(46 + nameBytes.length);
    const cv = new DataView(cdHeader.buffer);
    cv.setUint32(0, 0x02014b50, true);
    cv.setUint16(4, 20, true);
    cv.setUint16(6, 20, true);
    cv.setUint16(10, method, true);
    cv.setUint32(20, entry.data.length, true);
    cv.setUint32(24, entry.data.length, true);
    cv.setUint16(28, nameBytes.length, true);
    cv.setUint32(42, localOffset, true);
    cdHeader.set(nameBytes, 46);
    cdParts.push(cdHeader);
  }

  const cdSize = cdParts.reduce((sum, part) => sum + part.length, 0);
  const eocd = new Uint8Array(22);
  const ev = new DataView(eocd.buffer);
  ev.setUint32(0, 0x06054b50, true);
  ev.setUint16(8, entries.length, true);
  ev.setUint16(10, entries.length, true);
  ev.setUint32(12, cdSize, true);
  ev.setUint32(16, offsetBase + localCursor, true);

  const totalLen = prefix.length + localCursor + cdSize + eocd.length;
  const result = new Uint8Array(totalLen);
  let pos = 0;
  result.set(prefix, pos);
  pos += prefix.length;
  for (const part of localParts) {
    result.set(part, pos);
    pos += part.length;
  }
  for (const part of cdParts) {
    result.set(part, pos);
    pos += part.length;
  }
  result.set(eocd, pos);
  return result;
}

async function deflateRaw(input: Uint8Array): Promise<Uint8Array> {
  const stream = new CompressionStream("deflate-raw");
  const writer = stream.writable.getWriter();
  const reader = stream.readable.getReader();
  const writePromise = writer
    .write(input.slice().buffer as ArrayBuffer)
    .then(() => writer.close());

  const chunks: Uint8Array[] = [];
  let total = 0;
  while (true) {
    const { value, done } = await reader.read();
    if (done) break;
    if (value) {
      chunks.push(value);
      total += value.byteLength;
    }
  }
  await writePromise;

  const out = new Uint8Array(total);
  let offset = 0;
  for (const chunk of chunks) {
    out.set(chunk, offset);
    offset += chunk.byteLength;
  }
  return out;
}

function createMockCanvasContext() {
  const calls: Array<{
    op: string;
    args: unknown[];
    style: { strokeStyle: unknown; fillStyle: unknown; lineWidth: number };
  }> = [];

  const ctx: OverlayCanvasContext = {
    lineWidth: 1,
    strokeStyle: "#000000",
    fillStyle: "#000000",
    font: "14px sans-serif",
    textBaseline: "alphabetic",
    textAlign: "left",
    measureText: (text: string) => ({ width: text.length * 8 }),
    strokeRect: (x, y, w, h) =>
      calls.push({
        op: "strokeRect",
        args: [x, y, w, h],
        style: {
          strokeStyle: ctx.strokeStyle,
          fillStyle: ctx.fillStyle,
          lineWidth: ctx.lineWidth,
        },
      }),
    fillRect: (x, y, w, h) =>
      calls.push({
        op: "fillRect",
        args: [x, y, w, h],
        style: {
          strokeStyle: ctx.strokeStyle,
          fillStyle: ctx.fillStyle,
          lineWidth: ctx.lineWidth,
        },
      }),
    fillText: (text, x, y) =>
      calls.push({
        op: "fillText",
        args: [text, x, y],
        style: {
          strokeStyle: ctx.strokeStyle,
          fillStyle: ctx.fillStyle,
          lineWidth: ctx.lineWidth,
        },
      }),
    beginPath: () =>
      calls.push({
        op: "beginPath",
        args: [],
        style: {
          strokeStyle: ctx.strokeStyle,
          fillStyle: ctx.fillStyle,
          lineWidth: ctx.lineWidth,
        },
      }),
    moveTo: (x, y) =>
      calls.push({
        op: "moveTo",
        args: [x, y],
        style: {
          strokeStyle: ctx.strokeStyle,
          fillStyle: ctx.fillStyle,
          lineWidth: ctx.lineWidth,
        },
      }),
    lineTo: (x, y) =>
      calls.push({
        op: "lineTo",
        args: [x, y],
        style: {
          strokeStyle: ctx.strokeStyle,
          fillStyle: ctx.fillStyle,
          lineWidth: ctx.lineWidth,
        },
      }),
    arc: (x, y, r, start, end, ccw) =>
      calls.push({
        op: "arc",
        args: [x, y, r, start, end, ccw],
        style: {
          strokeStyle: ctx.strokeStyle,
          fillStyle: ctx.fillStyle,
          lineWidth: ctx.lineWidth,
        },
      }),
    stroke: () =>
      calls.push({
        op: "stroke",
        args: [],
        style: {
          strokeStyle: ctx.strokeStyle,
          fillStyle: ctx.fillStyle,
          lineWidth: ctx.lineWidth,
        },
      }),
    fill: () =>
      calls.push({
        op: "fill",
        args: [],
        style: {
          strokeStyle: ctx.strokeStyle,
          fillStyle: ctx.fillStyle,
          lineWidth: ctx.lineWidth,
        },
      }),
    save: () =>
      calls.push({
        op: "save",
        args: [],
        style: {
          strokeStyle: ctx.strokeStyle,
          fillStyle: ctx.fillStyle,
          lineWidth: ctx.lineWidth,
        },
      }),
    restore: () =>
      calls.push({
        op: "restore",
        args: [],
        style: {
          strokeStyle: ctx.strokeStyle,
          fillStyle: ctx.fillStyle,
          lineWidth: ctx.lineWidth,
        },
      }),
  };

  return { ctx, calls };
}

describe("coco-classes", () => {
  it("exports all 80 COCO labels, 17 keypoints, 19 skeleton pairs, and 20 palette colors", () => {
    assert.equal(COCO_CLASSES.length, 80);
    assert.equal(COCO_CLASSES[0], "person");
    assert.equal(COCO_CLASSES[78], "hair drier");
    assert.equal(COCO_CLASSES[79], "toothbrush");

    assert.equal(COCO_KEYPOINT_NAMES.length, 17);
    assert.equal(COCO_SKELETON_PAIRS.length, 19);
    for (const [a, b] of COCO_SKELETON_PAIRS) {
      assert.ok(a >= 0 && a < 17);
      assert.ok(b >= 0 && b < 17);
    }

    const covered = COCO_KEYPOINT_GROUPS.flatMap((g) => [...g.indices]);
    assert.deepEqual(
      covered,
      Array.from({ length: 17 }, (_, i) => i)
    );

    assert.equal(ULTRALYTICS_PALETTE.length, 20);
    assert.equal(getClassColor(0, 0.5), "rgba(4, 42, 255, 0.5)");
    assert.equal(getClassColor(20, 0.5), "rgba(4, 42, 255, 0.5)");
    assert.equal(getClassColor(-1, 1), getClassColor(19, 1));
  });
});

describe("catalog", () => {
  it("defines built-in models, defaults, and capability metadata", () => {
    assert.equal(DEFAULT_MODEL_ID, "yolo11n-seg");
    assert.equal(POSE_MODEL_ID, "yolo11n-pose");
    assert.deepEqual(DEFAULT_INFERENCE_CONFIG, {
      scoreThreshold: 0.55,
      iouThreshold: 0.25,
    });
    assert.deepEqual(
      BUILT_IN_MODELS.map((m) => m.id),
      ["yolo11n-seg", "yolo11n-pose", "yolo11s"]
    );
    assert.deepEqual(findModelById("yolo11n-pose")?.classes, ["person"]);
    assert.deepEqual(Object.keys(CAPABILITY_META).sort(), [
      "D",
      "P",
      "Q",
      "S",
    ]);
  });

  it("detects NCHW and NHWC input specs and rejects invalid shapes", () => {
    assert.deepEqual(detectInputSpec([1, 3, 480, 640]), {
      layout: "nchw",
      height: 480,
      width: 640,
    });
    assert.deepEqual(detectInputSpec([1, 480, 640, 3]), {
      layout: "nhwc",
      height: 480,
      width: 640,
    });
    assert.throws(() => detectInputSpec([3, 640, 640]));
    assert.throws(() => detectInputSpec([2, 3, 640, 640]));
    assert.throws(() => detectInputSpec([1, 4, 640, 640]));
    assert.throws(() => detectInputSpec([1, 3, 0, 640]));
  });

  it("infers detect, pose, and segment tasks across standard and reversed output orders", () => {
    assert.deepEqual(inferModelTask([{ shape: [1, 84, 8400] }], 80), {
      task: "detect",
      capabilities: ["D"],
      detOutputIndex: 0,
      protoOutputIndex: null,
      protoLayout: null,
      numMaskWeights: 0,
    });

    assert.deepEqual(inferModelTask([{ shape: [1, 8400, 56] }], 1), {
      task: "pose",
      capabilities: ["D", "P"],
      detOutputIndex: 0,
      protoOutputIndex: null,
      protoLayout: null,
      numMaskWeights: 0,
    });

    assert.equal(inferModelTask([{ shape: [1, 56, 8400] }], 80).task, "pose");

    assert.deepEqual(
      inferModelTask(
        [{ shape: [1, 160, 160, 32] }, { shape: [1, 116, 8400] }],
        80
      ),
      {
        task: "segment",
        capabilities: ["D", "S"],
        detOutputIndex: 1,
        protoOutputIndex: 0,
        protoLayout: "nhwc",
        numMaskWeights: 32,
      }
    );

    assert.deepEqual(
      inferModelTask(
        [{ shape: [1, 116, 8400] }, { shape: [1, 32, 160, 160] }],
        80
      ),
      {
        task: "segment",
        capabilities: ["D", "S"],
        detOutputIndex: 0,
        protoOutputIndex: 1,
        protoLayout: "nchw",
        numMaskWeights: 32,
      }
    );

    assert.throws(() => inferModelTask([], 80));
    assert.throws(() => inferModelTask([{ shape: [1, 32, 160, 160] }], 80));
  });
});

describe("preprocess", () => {
  it("packs RGB/255 directly on same-size fast path for NHWC and NCHW", () => {
    const rgba = new Uint8ClampedArray([255, 0, 51, 255, 0, 255, 102, 128]);

    const nhwc = rgbaToFloatTensor(rgba, 2, 1, 2, 1, "nhwc");
    assert.deepEqual(
      Array.from(nhwc).map((v) => Number(v.toFixed(2))),
      [1, 0, 0.2, 0, 1, 0.4]
    );

    const reused = new Float32Array(6);
    const nchw = rgbaToFloatTensor(rgba, 2, 1, 2, 1, "nchw", reused);
    assert.equal(nchw, reused);
    assert.deepEqual(
      Array.from(nchw).map((v) => Number(v.toFixed(2))),
      [1, 0, 0, 1, 0.2, 0.4]
    );
  });

  it("resizes using pixel-center bilinear interpolation without OpenCV", () => {
    const rgba = new Uint8ClampedArray([0, 0, 0, 255, 255, 255, 255, 255]);

    const nhwc = rgbaToFloatTensor(rgba, 2, 1, 4, 1, "nhwc");
    assertClose(nhwc[0], 0);
    assertClose(nhwc[3], 0.25);
    assertClose(nhwc[6], 0.75);
    assertClose(nhwc[9], 1);

    const nchw = rgbaToFloatTensor(rgba, 2, 1, 4, 1, "nchw");
    assertClose(nchw[0], 0);
    assertClose(nchw[1], 0.25);
    assertClose(nchw[2], 0.75);
    assertClose(nchw[3], 1);
    assertClose(nchw[4], 0);
    assertClose(nchw[7], 1);
  });

  it("throws RangeError on invalid dimensions or undersized buffers", () => {
    assert.throws(
      () => rgbaToFloatTensor(new Uint8ClampedArray(4), 0, 1, 1, 1, "nhwc"),
      RangeError
    );
    assert.throws(
      () => rgbaToFloatTensor(new Uint8ClampedArray(4), 2, 2, 2, 2, "nhwc"),
      RangeError
    );
    assert.throws(
      () =>
        rgbaToFloatTensor(
          new Uint8ClampedArray(16),
          2,
          2,
          2,
          2,
          "nhwc",
          new Float32Array(3)
        ),
      RangeError
    );
  });
});

describe("postprocess", () => {
  it("computes IoU and applies class-aware NMS without suppressing other classes", () => {
    assertClose(calculateIou([0, 0, 10, 10], [0, 0, 10, 10]), 1);
    assert.equal(calculateIou([0, 0, 10, 10], [20, 20, 10, 10]), 0);
    assertClose(calculateIou([0, 0, 10, 10], [5, 0, 10, 10]), 50 / 150);

    const kept = applyClassAwareNms(
      [
        { box: [10, 10, 50, 50] as const, classIndex: 0, score: 0.9 },
        { box: [12, 12, 50, 50] as const, classIndex: 0, score: 0.7 },
        { box: [10, 10, 50, 50] as const, classIndex: 1, score: 0.8 },
      ],
      0.25
    );

    assert.equal(kept.length, 2);
    assert.equal(kept[0].classIndex, 0);
    assert.equal(kept[0].score, 0.9);
    assert.equal(kept[1].classIndex, 1);
    assert.equal(kept[1].score, 0.8);
  });

  it("decodes both [1, C, N] pixel-space and [1, N, C] normalized detection outputs", () => {
    const classes = ["cat", "dog"];
    const taskSpec = inferModelTask([{ shape: [1, 6, 3] }], classes.length);

    const cFirst = new Float32Array(6 * 3);
    cFirst[0 * 3 + 0] = 320;
    cFirst[1 * 3 + 0] = 320;
    cFirst[2 * 3 + 0] = 160;
    cFirst[3 * 3 + 0] = 320;
    cFirst[4 * 3 + 0] = 0.9;
    cFirst[5 * 3 + 0] = 0.1;

    cFirst[0 * 3 + 1] = 100;
    cFirst[1 * 3 + 1] = 100;
    cFirst[2 * 3 + 1] = 40;
    cFirst[3 * 3 + 1] = 40;
    cFirst[4 * 3 + 1] = 0.2;
    cFirst[5 * 3 + 1] = 0.3;

    const pixelRes = postProcessYolo({
      outputs: [{ data: cFirst, shape: [1, 6, 3] }],
      taskSpec,
      inputWidth: 640,
      inputHeight: 640,
      overlayWidth: 1280,
      overlayHeight: 720,
      classes,
      config: { scoreThreshold: 0.55, iouThreshold: 0.25 },
    });

    assert.equal(pixelRes.detections.length, 1);
    assert.equal(pixelRes.detections[0].label, "cat");
    assertClose(pixelRes.detections[0].box[0], 480);
    assertClose(pixelRes.detections[0].box[1], 180);
    assertClose(pixelRes.detections[0].box[2], 320);
    assertClose(pixelRes.detections[0].box[3], 360);

    const transposedTask = inferModelTask(
      [{ shape: [1, 2, 6] }],
      classes.length
    );
    const nFirst = new Float32Array([
      0.5, 0.5, 0.25, 0.5, 0.1, 0.85, 0.5, 0.5, 0.25, 0.5, 0.8, 0.1,
    ]);

    const normRes = postProcessYolo({
      outputs: [{ data: nFirst, shape: [1, 2, 6] }],
      taskSpec: transposedTask,
      inputWidth: 640,
      inputHeight: 640,
      overlayWidth: 1280,
      overlayHeight: 720,
      classes,
      config: { scoreThreshold: 0.55, iouThreshold: 0.25 },
    });

    assert.equal(normRes.detections.length, 2);
    assert.equal(normRes.detections[0].label, "dog");
    assert.equal(normRes.detections[1].label, "cat");
    assertClose(normRes.detections[0].box[0], 480);
    assertClose(normRes.detections[0].box[1], 180);
  });

  it("auto-detects normalized vs pixel coordinates independently for pose boxes and keypoints", () => {
    const taskSpec = inferModelTask([{ shape: [1, 56, 1] }], 1);
    const data = new Float32Array(56);
    data[0] = 320;
    data[1] = 320;
    data[2] = 200;
    data[3] = 400;
    data[4] = 0.92;
    for (let k = 0; k < 17; k++) {
      data[5 + k * 3] = 0.25;
      data[5 + k * 3 + 1] = 0.5;
      data[5 + k * 3 + 2] = 0.95;
    }

    const res = postProcessYolo({
      outputs: [{ data, shape: [1, 56, 1] }],
      taskSpec,
      inputWidth: 640,
      inputHeight: 640,
      overlayWidth: 800,
      overlayHeight: 600,
      classes: ["person"],
      config: { scoreThreshold: 0.5, iouThreshold: 0.25 },
    });

    assert.equal(res.detections.length, 1);
    assertClose(res.detections[0].box[0], 275);
    assertClose(res.detections[0].box[2], 250);
    assert.equal(res.detections[0].keypoints?.length, 17);
    assertClose(res.detections[0].keypoints![0].x, 200);
    assertClose(res.detections[0].keypoints![0].y, 300);
  });

  it("generates segmentation mask overlays for both NHWC and NCHW protos and reversed output order", () => {
    const protoNhwc = new Float32Array(4 * 4 * 2);
    for (let y = 0; y < 4; y++) {
      for (let x = 0; x < 4; x++) {
        const idx = (y * 4 + x) * 2;
        protoNhwc[idx] = x < 2 ? 6 : -6;
        protoNhwc[idx + 1] = 0;
      }
    }

    const detData = new Float32Array(8);
    detData[0] = 0.5;
    detData[1] = 0.5;
    detData[2] = 0.5;
    detData[3] = 0.5;
    detData[4] = 0.9;
    detData[5] = 0.1;
    detData[6] = 1.0;
    detData[7] = 0.0;

    const outputs: OutputTensorData[] = [
      { data: protoNhwc, shape: [1, 4, 4, 2] },
      { data: detData, shape: [1, 8, 1] },
    ];
    const taskSpec = inferModelTask(outputs, 2);

    const res = postProcessYolo({
      outputs,
      taskSpec,
      inputWidth: 8,
      inputHeight: 8,
      overlayWidth: 8,
      overlayHeight: 8,
      classes: ["person", "car"],
      config: { scoreThreshold: 0.5, iouThreshold: 0.25 },
    });

    assert.ok(res.maskPixels !== null);
    const mask = res.maskPixels!;
    const [r, g, b] = getClassRgb(0);

    const insideLeftOffset = (3 * 8 + 2) * 4;
    assert.deepEqual(
      [
        mask[insideLeftOffset],
        mask[insideLeftOffset + 1],
        mask[insideLeftOffset + 2],
        mask[insideLeftOffset + 3],
      ],
      [r, g, b, 153]
    );

    const insideRightOffset = (3 * 8 + 5) * 4;
    assert.equal(mask[insideRightOffset + 3], 0);
    assert.equal(mask[3], 0);

    const protoNchw = new Float32Array(2 * 4 * 4);
    for (let y = 0; y < 4; y++) {
      for (let x = 0; x < 4; x++) {
        protoNchw[y * 4 + x] = 6;
      }
    }
    const nchwMask = generateMaskOverlay({
      detections: [
        {
          box: [2, 2, 4, 4],
          classIndex: 1,
          maskWeights: new Float32Array([1, 0]),
        },
      ],
      proto: { data: protoNchw, shape: [1, 2, 4, 4] },
      protoLayout: "nchw",
      overlayWidth: 8,
      overlayHeight: 8,
    });
    assert.ok(nchwMask !== null);
    assert.equal(nchwMask![(4 * 8 + 4) * 4 + 3], 153);
    assert.equal(nchwMask![3], 0);
  });
});

describe("render", () => {
  it("computes shortest interior arc <= 180 degrees across angle wrap-around", () => {
    const vertex = { x: 100, y: 100 };
    const a = {
      x: 100 + Math.cos((170 * Math.PI) / 180) * 50,
      y: 100 + Math.sin((170 * Math.PI) / 180) * 50,
    };
    const c = {
      x: 100 + Math.cos((-170 * Math.PI) / 180) * 50,
      y: 100 + Math.sin((-170 * Math.PI) / 180) * 50,
    };

    const arc = computeShortestArc(a, vertex, c);
    assertClose(Math.abs(arc.delta), (20 * Math.PI) / 180);
    assert.ok(Math.abs(arc.delta) <= Math.PI);
    assert.equal(arc.counterclockwise, false);

    const reversed = computeShortestArc(c, vertex, a);
    assertClose(Math.abs(reversed.delta), (20 * Math.PI) / 180);
    assert.equal(reversed.counterclockwise, true);
  });

  it("flips label below box at top edge, dims unselected boxes, and draws pose and angle arcs synchronously", () => {
    const keypoints: Keypoint[] = Array.from({ length: 17 }, (_, i) => ({
      x: 50 + i * 5,
      y: 80 + i * 5,
      score: i < 12 ? 0.9 : 0.2,
    }));

    const detections: Detection[] = [
      {
        id: 0,
        box: [20, 0, 120, 200],
        classIndex: 0,
        label: "person",
        score: 0.91,
        keypoints,
      },
      {
        id: 1,
        box: [200, 120, 80, 80],
        classIndex: 2,
        label: "car",
        score: 0.84,
      },
    ];

    const { ctx, calls } = createMockCanvasContext();
    drawDetectionsOverlay(ctx, detections, {
      width: 640,
      height: 480,
      selectedDetectionIndex: 0,
      selectedKeypointIndex: 5,
      angleAnnotations: [
        {
          a: { x: 100, y: 50 },
          vertex: { x: 100, y: 100 },
          c: { x: 150, y: 100 },
          angleDeg: 90,
          label: "90°",
          color: "#10b981",
        },
      ],
    });

    const strokeRects = calls.filter((c) => c.op === "strokeRect");
    assert.equal(strokeRects.length, 2);
    assert.ok(String(strokeRects[1].style.strokeStyle).includes("0.15"));

    const labelFillTexts = calls.filter((c) => c.op === "fillText");
    assert.deepEqual(
      labelFillTexts.map((c) => c.args[0]),
      ["person 0.91", "90°"]
    );

    const labelRect = calls.find((c) => c.op === "fillRect");
    assert.equal(labelRect?.args[1], 1);

    const arcs = calls.filter((c) => c.op === "arc");
    const angleArc = arcs[arcs.length - 1];
    assert.equal(angleArc.args[0], 100);
    assert.equal(angleArc.args[1], 100);
    assertClose(
      Math.abs((angleArc.args[4] as number) - (angleArc.args[3] as number)),
      Math.PI / 2
    );
  });
});

describe("tflite-metadata", () => {
  it("extracts stored Ultralytics metadata.json with both relative and absolute ZIP offsets", async () => {
    const prefix = new TextEncoder().encode("0000TFL3_FLATBUFFER_PAYLOAD");
    const metaBytes = new TextEncoder().encode(
      JSON.stringify({
        task: "detect",
        imgsz: [640, 640],
        names: { "1": "dog", "0": "cat" },
      })
    );

    const relativeBytes = buildZipArchive(
      [{ name: "metadata.json", data: metaBytes, compressionMethod: 0 }],
      { prefixBytes: prefix, absoluteOffsets: false }
    );
    assert.deepEqual(await extractUltralyticsMetadata(relativeBytes), {
      names: ["cat", "dog"],
      task: "detect",
      imgsz: [640, 640],
    });

    const absoluteBytes = buildZipArchive(
      [{ name: "metadata.json", data: metaBytes, compressionMethod: 0 }],
      { prefixBytes: prefix, absoluteOffsets: true }
    );
    assert.deepEqual(await extractUltralyticsMetadata(absoluteBytes), {
      names: ["cat", "dog"],
      task: "detect",
      imgsz: [640, 640],
    });
  });

  it("extracts deflated temp_meta.txt and returns null on non-ZIP or unsafe entries", async () => {
    const rawMeta = new TextEncoder().encode(
      JSON.stringify({
        task: "segment",
        imgsz: 320,
        names: ["helmet", "vest"],
      })
    );
    const compressed = await deflateRaw(rawMeta);
    const deflatedZip = buildZipArchive([
      { name: "temp_meta.txt", data: compressed, compressionMethod: 8 },
    ]);

    assert.deepEqual(await extractUltralyticsMetadata(deflatedZip), {
      names: ["helmet", "vest"],
      task: "segment",
      imgsz: [320, 320],
    });

    assert.equal(
      await extractUltralyticsMetadata(new Uint8Array([0, 1, 2, 3, 4, 5])),
      null
    );

    const traversalZip = buildZipArchive([
      { name: "../metadata.json", data: rawMeta, compressionMethod: 0 },
    ]);
    assert.equal(await extractUltralyticsMetadata(traversalZip), null);
  });
});

describe("model-cache", () => {
  const originalCaches = globalThis.caches;
  const originalFetch = globalThis.fetch;
  const originalWindow = globalThis.window;

  afterEach(() => {
    Object.defineProperty(globalThis, "caches", {
      value: originalCaches,
      configurable: true,
      writable: true,
    });
    Object.defineProperty(globalThis, "fetch", {
      value: originalFetch,
      configurable: true,
      writable: true,
    });
    Object.defineProperty(globalThis, "window", {
      value: originalWindow,
      configurable: true,
      writable: true,
    });
  });

  it("caches built-in fetches, supports forceReload on built-in models, and never deletes custom models on reload", async () => {
    const backing = new Map<string, ArrayBuffer>();
    const deleteCalls: string[] = [];
    const fetchCalls: string[] = [];

    const mockCache = {
      match: async (key: string) => {
        const buf = backing.get(key);
        return buf ? new Response(buf.slice(0)) : undefined;
      },
      put: async (key: string, response: Response) => {
        backing.set(key, await response.arrayBuffer());
      },
      delete: async (key: string) => {
        deleteCalls.push(key);
        return backing.delete(key);
      },
    };

    Object.defineProperty(globalThis, "caches", {
      value: {
        open: async (name: string) => {
          assert.equal(name, MODEL_CACHE_NAME);
          return mockCache;
        },
      },
      configurable: true,
      writable: true,
    });

    Object.defineProperty(globalThis, "fetch", {
      value: async (url: string) => {
        fetchCalls.push(url);
        return new Response(new Uint8Array([1, 2, 3, 4]));
      },
      configurable: true,
      writable: true,
    });

    const builtIn: BuiltInModelDefinition = BUILT_IN_MODELS[0];
    const first = await fetchModelBytesWithCache({ model: builtIn });
    assert.equal(first.fromCache, false);
    assert.deepEqual(new Uint8Array(first.bytes), new Uint8Array([1, 2, 3, 4]));
    assert.equal(fetchCalls.length, 1);

    const second = await fetchModelBytesWithCache({ model: builtIn });
    assert.equal(second.fromCache, true);
    assert.equal(fetchCalls.length, 1);

    const reloaded = await fetchModelBytesWithCache({
      model: builtIn,
      forceReload: true,
    });
    assert.equal(reloaded.fromCache, false);
    assert.deepEqual(deleteCalls, [builtIn.url]);
    assert.equal(fetchCalls.length, 2);

    const custom: CustomModelDefinition = {
      source: "custom",
      id: "custom-1",
      name: "Custom",
      label: "Custom",
      description: "Uploaded",
      cacheKey: "/custom-models/custom-1",
      classes: ["widget"],
      capabilities: ["D"],
    };

    await putCachedModelBytes(custom.cacheKey, new Uint8Array([9, 8, 7]));
    const customLoad = await fetchModelBytesWithCache({
      model: custom,
      forceReload: true,
    });
    assert.equal(customLoad.fromCache, true);
    assert.deepEqual(
      new Uint8Array(customLoad.bytes),
      new Uint8Array([9, 8, 7])
    );
    assert.ok(!deleteCalls.includes(custom.cacheKey));

    assert.equal(await deleteCachedModelBytes(custom.cacheKey), true);
    assert.equal(await getCachedModelBytes(custom.cacheKey), null);
    await assert.rejects(() => fetchModelBytesWithCache({ model: custom }));
  });

  it("persists and validates custom models in localStorage and degrades safely during SSR", async () => {
    const store = new Map<string, string>();
    Object.defineProperty(globalThis, "window", {
      value: {
        localStorage: {
          getItem: (k: string) => store.get(k) ?? null,
          setItem: (k: string, v: string) => store.set(k, v),
        },
      },
      configurable: true,
      writable: true,
    });

    const validCustom: CustomModelDefinition = {
      source: "custom",
      id: "c1",
      name: "My Detector",
      label: "My Detector",
      description: "Custom detector",
      cacheKey: "/custom-models/c1",
      classes: ["apple", "orange"],
      capabilities: ["D"],
    };

    saveCustomModels([validCustom]);
    assert.deepEqual(loadCustomModels(), [validCustom]);

    store.set(
      CUSTOM_MODELS_STORAGE_KEY,
      JSON.stringify([
        validCustom,
        { source: "builtin", id: "bad" },
        { source: "custom", id: "missing-fields" },
        { ...validCustom, capabilities: ["INVALID"] },
      ])
    );
    assert.deepEqual(loadCustomModels(), [validCustom]);

    store.set(CUSTOM_MODELS_STORAGE_KEY, "{not valid json");
    assert.deepEqual(loadCustomModels(), []);

    Object.defineProperty(globalThis, "window", {
      value: undefined,
      configurable: true,
      writable: true,
    });
    Object.defineProperty(globalThis, "caches", {
      value: undefined,
      configurable: true,
      writable: true,
    });
    assert.deepEqual(loadCustomModels(), []);
    assert.equal(await getCachedModelBytes("/models/yolo11s.tflite"), null);
  });
});
