import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { NUM_POSE_KEYPOINTS } from "@/lib/yolo/constants";
import type { Detection, Keypoint } from "@/lib/yolo/types";
import { OVERLAY_COLORS, RECORDED_VIDEO_TIMING } from "./constants";
import { drawTrainerOverlay, type TrainerCanvasContext } from "./overlay";
import { startCalibration, stepTrainerFrame } from "./trainer";

interface RecordedCall {
  type: "strokeRect" | "fillRect" | "fillText" | "arc" | "moveTo" | "lineTo" | "setLineDash";
  args: readonly unknown[];
  strokeStyle: string;
  fillStyle: string;
}

function createMockContext(): {
  ctx: TrainerCanvasContext;
  calls: RecordedCall[];
} {
  const calls: RecordedCall[] = [];
  const ctx: TrainerCanvasContext = {
    lineWidth: 1,
    strokeStyle: "",
    fillStyle: "",
    font: "",
    textBaseline: "alphabetic",
    textAlign: "left",
    measureText(text: string) {
      return { width: text.length * 8 };
    },
    strokeRect(x, y, w, h) {
      calls.push({
        type: "strokeRect",
        args: [x, y, w, h],
        strokeStyle: String(this.strokeStyle),
        fillStyle: String(this.fillStyle),
      });
    },
    fillRect(x, y, w, h) {
      calls.push({
        type: "fillRect",
        args: [x, y, w, h],
        strokeStyle: String(this.strokeStyle),
        fillStyle: String(this.fillStyle),
      });
    },
    fillText(text, x, y) {
      calls.push({
        type: "fillText",
        args: [text, x, y],
        strokeStyle: String(this.strokeStyle),
        fillStyle: String(this.fillStyle),
      });
    },
    beginPath() {},
    moveTo(x, y) {
      calls.push({
        type: "moveTo",
        args: [x, y],
        strokeStyle: String(this.strokeStyle),
        fillStyle: String(this.fillStyle),
      });
    },
    lineTo(x, y) {
      calls.push({
        type: "lineTo",
        args: [x, y],
        strokeStyle: String(this.strokeStyle),
        fillStyle: String(this.fillStyle),
      });
    },
    arc(x, y, radius, startAngle, endAngle, counterclockwise) {
      calls.push({
        type: "arc",
        args: [x, y, radius, startAngle, endAngle, counterclockwise],
        strokeStyle: String(this.strokeStyle),
        fillStyle: String(this.fillStyle),
      });
    },
    stroke() {},
    fill() {},
    save() {},
    restore() {},
    setLineDash(segments) {
      calls.push({
        type: "setLineDash",
        args: [[...segments]],
        strokeStyle: String(this.strokeStyle),
        fillStyle: String(this.fillStyle),
      });
    },
  };

  return { ctx, calls };
}

function makeSquatAthlete(kneeDeg: number, hipDeg: number): Detection {
  const kps: Keypoint[] = Array.from({ length: NUM_POSE_KEYPOINTS }, () => ({
    x: 200,
    y: 200,
    score: 0.1,
  }));
  const hip = { x: 200, y: 210 };
  const knee = { x: 200, y: 310 };
  const kneeRad = (kneeDeg * Math.PI) / 180;
  const ankle = {
    x: knee.x + Math.sin(kneeRad) * 100,
    y: knee.y - Math.cos(kneeRad) * 100,
  };
  const hipRad = (hipDeg * Math.PI) / 180;
  const shoulder = {
    x: hip.x + Math.sin(hipRad) * 100,
    y: hip.y + Math.cos(hipRad) * 100,
  };
  kps[5] = { ...shoulder, score: 0.95 };
  kps[11] = { ...hip, score: 0.95 };
  kps[13] = { ...knee, score: 0.95 };
  kps[15] = { ...ankle, score: 0.95 };

  return {
    id: 1,
    box: [140, 70, 140, 340],
    classIndex: 0,
    label: "person",
    score: 0.91,
    keypoints: kps,
  };
}

function makeBystander(): Detection {
  const kps: Keypoint[] = Array.from({ length: NUM_POSE_KEYPOINTS }, () => ({
    x: 520,
    y: 240,
    score: 0.95,
  }));
  return {
    id: 2,
    box: [470, 100, 120, 280],
    classIndex: 0,
    label: "person",
    score: 0.88,
    keypoints: kps,
  };
}

describe("trainer overlay renderer", () => {
  const width = 640;
  const height = 480;

  it("draws locked athlete skeleton and angle labels without bounding boxes or detection text, and draws dashed bystander corners", () => {
    const standing = makeSquatAthlete(172, 170);
    const active = stepTrainerFrame({
      state: startCalibration("squat"),
      athlete: standing,
      frameWidth: width,
      frameHeight: height,
      nowMs: 1000,
      timing: RECORDED_VIDEO_TIMING,
    }).state;
    assert.equal(active.status, "active");

    const { ctx, calls } = createMockContext();
    drawTrainerOverlay(
      ctx,
      {
        session: active,
        athlete: standing,
        bystanders: [makeBystander()],
        mirrored: false,
      },
      width,
      height
    );

    const strokeRects = calls.filter((c) => c.type === "strokeRect");
    assert.equal(strokeRects.length, 0);

    const texts = calls
      .filter((c) => c.type === "fillText")
      .map((c) => String(c.args[0]));
    assert.ok(texts.length >= 2);
    assert.ok(texts.every((t) => /^\d+°$/.test(t)));
    assert.ok(texts.every((t) => !t.includes("person")));

    const dashCalls = calls.filter((c) => c.type === "setLineDash");
    assert.ok(
      dashCalls.some(
        (c) =>
          Array.isArray(c.args[0]) &&
          (c.args[0] as number[]).length === 2
      )
    );
    assert.deepEqual(dashCalls[dashCalls.length - 1].args[0], []);

    const bystanderArcs = calls.filter(
      (c) => c.type === "arc" && Math.abs(Number(c.args[0]) - 520) < 1
    );
    assert.equal(bystanderArcs.length, 0);
  });

  it("mirrors skeleton and arc coordinates across the horizontal axis while keeping degree labels upright", () => {
    const standing = makeSquatAthlete(170, 170);
    const active = stepTrainerFrame({
      state: startCalibration("squat"),
      athlete: standing,
      frameWidth: width,
      frameHeight: height,
      nowMs: 1000,
      timing: RECORDED_VIDEO_TIMING,
    }).state;

    const normal = createMockContext();
    drawTrainerOverlay(
      normal.ctx,
      { session: active, athlete: standing, mirrored: false },
      width,
      height
    );

    const mirrored = createMockContext();
    drawTrainerOverlay(
      mirrored.ctx,
      { session: active, athlete: standing, mirrored: true },
      width,
      height
    );

    const normalKneeArc = normal.calls.find(
      (c) => c.type === "arc" && Number(c.args[1]) === 310 && Number(c.args[2]) > 10
    );
    const mirroredKneeArc = mirrored.calls.find(
      (c) => c.type === "arc" && Number(c.args[1]) === 310 && Number(c.args[2]) > 10
    );
    assert.ok(normalKneeArc !== undefined);
    assert.ok(mirroredKneeArc !== undefined);
    assert.equal(Number(normalKneeArc.args[0]), 200);
    assert.equal(Number(mirroredKneeArc.args[0]), width - 200);

    const mirroredLabels = mirrored.calls
      .filter((c) => c.type === "fillText")
      .map((c) => String(c.args[0]));
    assert.ok(mirroredLabels.includes("170°"));
  });

  it("draws framing brackets during calibrating and colors violated joints in active warning state", () => {
    const calibrating = startCalibration("squat");
    const calDraw = createMockContext();
    drawTrainerOverlay(
      calDraw.ctx,
      { session: calibrating, athlete: null },
      width,
      height
    );
    const bracketMoves = calDraw.calls.filter(
      (c) =>
        c.type === "moveTo" && c.strokeStyle === OVERLAY_COLORS.calibrating
    );
    assert.equal(bracketMoves.length, 4);

    const standing = makeSquatAthlete(172, 170);
    let session = stepTrainerFrame({
      state: startCalibration("squat"),
      athlete: standing,
      frameWidth: width,
      frameHeight: height,
      nowMs: 1000,
      timing: RECORDED_VIDEO_TIMING,
    }).state;
    const leaning = makeSquatAthlete(85, 55);
    for (let i = 1; i <= 10; i++) {
      session = stepTrainerFrame({
        state: session,
        athlete: leaning,
        frameWidth: width,
        frameHeight: height,
        nowMs: 1000 + i * 60,
      }).state;
    }
    assert.equal(session.status, "active");
    assert.equal(session.metrics.currentQuality, "warning");

    const warnDraw = createMockContext();
    drawTrainerOverlay(
      warnDraw.ctx,
      { session, athlete: leaning },
      width,
      height
    );
    assert.ok(
      warnDraw.calls.some(
        (c) => c.type === "fillText" && c.fillStyle === OVERLAY_COLORS.warning
      )
    );
  });
});
