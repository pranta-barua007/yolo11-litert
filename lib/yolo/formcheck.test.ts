import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  EXERCISES,
  EXERCISE_LIST,
  buildAngleAnnotations,
  computeJointAngle,
  createInitialSessionState,
  getJointAngle,
  stepFormCheckSession,
} from "./formcheck";
import type { Keypoint } from "./types";

function assertClose(actual: number, expected: number, epsilon = 1e-3): void {
  assert.ok(
    Math.abs(actual - expected) <= epsilon,
    `Expected ${actual} to be within ${epsilon} of ${expected}`
  );
}

function makeKeypoints(): Keypoint[] {
  return Array.from({ length: 17 }, () => ({ x: 0, y: 0, score: 0.95 }));
}

function setJointAngle(
  keypoints: Keypoint[],
  indices: readonly [number, number, number],
  angleDeg: number,
  vertex = { x: 100, y: 100 },
  length = 100,
  score = 0.95
): void {
  const rad = (angleDeg * Math.PI) / 180;
  keypoints[indices[0]] = { x: vertex.x + length, y: vertex.y, score };
  keypoints[indices[1]] = { x: vertex.x, y: vertex.y, score };
  keypoints[indices[2]] = {
    x: vertex.x + Math.cos(rad) * length,
    y: vertex.y + Math.sin(rad) * length,
    score,
  };
}

function makeSquatPose(kneeDeg: number, hipDeg: number): Keypoint[] {
  const kps = makeKeypoints();
  const hip = { x: 200, y: 200 };
  const knee = { x: 200, y: 300 };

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

  setJointAngle(kps, [12, 14, 16], kneeDeg, { x: 260, y: 300 });
  return kps;
}

function makeShoulderPressPose(
  elbowDeg: number,
  shoulderDeg: number
): Keypoint[] {
  const kps = makeKeypoints();
  const shoulder = { x: 200, y: 200 };
  const hip = { x: 200, y: 320 };

  const shoulderRad = (shoulderDeg * Math.PI) / 180;
  const elbow = {
    x: shoulder.x + Math.sin(shoulderRad) * 100,
    y: shoulder.y + Math.cos(shoulderRad) * 100,
  };

  const toShoulderX = shoulder.x - elbow.x;
  const toShoulderY = shoulder.y - elbow.y;
  const baseAngle = Math.atan2(toShoulderY, toShoulderX);
  const elbowRad = (elbowDeg * Math.PI) / 180;
  const wrist = {
    x: elbow.x + Math.cos(baseAngle + elbowRad) * 100,
    y: elbow.y + Math.sin(baseAngle + elbowRad) * 100,
  };

  kps[11] = { ...hip, score: 0.95 };
  kps[5] = { ...shoulder, score: 0.95 };
  kps[7] = { ...elbow, score: 0.95 };
  kps[9] = { ...wrist, score: 0.95 };
  setJointAngle(kps, [6, 8, 10], elbowDeg, { x: 300, y: 200 });
  return kps;
}

describe("formcheck geometry", () => {
  it("computes accurate joint angles and handles degenerate vectors", () => {
    assertClose(
      computeJointAngle({ x: 1, y: 0 }, { x: 0, y: 0 }, { x: 0, y: 1 }),
      90
    );
    assertClose(
      computeJointAngle({ x: -1, y: 0 }, { x: 0, y: 0 }, { x: 1, y: 0 }),
      180
    );
    assertClose(
      computeJointAngle({ x: 1, y: 0 }, { x: 0, y: 0 }, { x: 2, y: 0 }),
      0
    );
    assert.equal(
      computeJointAngle({ x: 5, y: 5 }, { x: 5, y: 5 }, { x: 10, y: 5 }),
      0
    );
  });

  it("gates getJointAngle by confidence threshold", () => {
    const kps = makeKeypoints();
    setJointAngle(kps, [11, 13, 15], 90);
    const angle = getJointAngle(kps, [11, 13, 15], 0.5);
    assert.ok(angle !== null);
    assertClose(angle, 90);

    kps[13] = { ...kps[13], score: 0.49 };
    assert.equal(getJointAngle(kps, [11, 13, 15], 0.5), null);
    assert.equal(getJointAngle(undefined, [11, 13, 15]), null);
  });
});

describe("formcheck session reducer", () => {
  it("exposes squat, pushup, and shoulder_press exercise catalogs", () => {
    assert.deepEqual(
      EXERCISE_LIST.map((e) => e.id),
      ["squat", "pushup", "shoulder_press"]
    );
  });

  it("counts a clean squat rep with hysteresis and preserves immutability", () => {
    const squat = EXERCISES.squat;
    let state = createInitialSessionState();
    const initialSnapshot = structuredClone(state);

    state = stepFormCheckSession(state, makeSquatPose(170, 170), squat, 1000);
    assert.equal(state.phase, "up");
    assert.equal(state.repCount, 0);

    state = stepFormCheckSession(state, makeSquatPose(120, 120), squat, 1200);
    assert.equal(state.phase, "up");

    state = stepFormCheckSession(state, makeSquatPose(85, 95), squat, 1500);
    assert.equal(state.phase, "down");
    assert.equal(state.currentQuality, "good");
    assert.equal(state.activeViolations.length, 0);

    state = stepFormCheckSession(state, makeSquatPose(135, 130), squat, 1800);
    assert.equal(state.phase, "down");
    assert.equal(state.repCount, 0);

    state = stepFormCheckSession(state, makeSquatPose(168, 170), squat, 2500);
    assert.equal(state.phase, "up");
    assert.equal(state.repCount, 1);
    assert.equal(state.goodRepCount, 1);
    assert.equal(state.formScore, 100);
    assert.deepEqual(state.repHistory[0], {
      repNumber: 1,
      quality: "good",
      minPrimaryAngle: 85,
      maxPrimaryAngle: 168,
      durationMs: 1000,
      completedAtMs: 2500,
      feedback: [],
    });

    assert.deepEqual(initialSnapshot, createInitialSessionState());
  });

  it("flags bad knee depth and warning torso lean on squats and deduplicates per-rep feedback", () => {
    const squat = EXERCISES.squat;
    let state = createInitialSessionState();

    state = stepFormCheckSession(state, makeSquatPose(170, 170), squat, 100);
    state = stepFormCheckSession(state, makeSquatPose(55, 65), squat, 400);
    assert.equal(state.phase, "down");
    assert.equal(state.currentQuality, "bad");
    assert.deepEqual(
      state.activeViolations.map((v) => v.joint).sort(),
      ["left_hip", "left_knee"]
    );

    state = stepFormCheckSession(state, makeSquatPose(52, 62), squat, 600);
    state = stepFormCheckSession(state, makeSquatPose(170, 170), squat, 1000);

    assert.equal(state.repCount, 1);
    assert.equal(state.goodRepCount, 0);
    assert.equal(state.repHistory[0].quality, "bad");
    assert.deepEqual(state.repHistory[0].feedback, [
      "Too deep. Stop at parallel to protect your knees.",
      "Keep your chest up. Avoid leaning too far forward.",
    ]);
    assert.ok(state.formScore < 50);
  });

  it("evaluates push-up depth and elbow warning rule", () => {
    const pushup = EXERCISES.pushup;
    let state = createInitialSessionState();

    const makePushup = (elbowDeg: number) => {
      const kps = makeKeypoints();
      setJointAngle(kps, [5, 7, 9], elbowDeg);
      setJointAngle(kps, [6, 8, 10], elbowDeg);
      return kps;
    };

    state = stepFormCheckSession(state, makePushup(165), pushup, 0);
    state = stepFormCheckSession(state, makePushup(45), pushup, 500);
    assert.equal(state.phase, "down");
    assert.equal(state.currentQuality, "warning");
    assert.equal(
      state.activeViolations[0].message,
      "Elbows too tight. Stop around 90°."
    );

    state = stepFormCheckSession(state, makePushup(160), pushup, 1200);
    assert.equal(state.repCount, 1);
    assert.equal(state.goodRepCount, 0);
    assert.equal(state.repHistory[0].quality, "warning");
  });

  it("evaluates shoulder press overhead extension rule during the up phase", () => {
    const press = EXERCISES.shoulder_press;
    let state = createInitialSessionState();

    state = stepFormCheckSession(
      state,
      makeShoulderPressPose(90, 90),
      press,
      0
    );
    assert.equal(state.phase, "down");

    state = stepFormCheckSession(
      state,
      makeShoulderPressPose(168, 120),
      press,
      900
    );
    assert.equal(state.phase, "up");
    assert.equal(state.repCount, 1);
    assert.equal(state.goodRepCount, 0);
    assert.equal(state.repHistory[0].quality, "warning");
    assert.deepEqual(state.repHistory[0].feedback, [
      "Press arms overhead toward full extension.",
    ]);

    state = stepFormCheckSession(
      state,
      makeShoulderPressPose(85, 85),
      press,
      1400
    );
    state = stepFormCheckSession(
      state,
      makeShoulderPressPose(170, 165),
      press,
      2100
    );
    assert.equal(state.repCount, 2);
    assert.equal(state.goodRepCount, 1);
    assert.equal(state.repHistory[1].quality, "good");
  });

  it("keeps session stable when primary keypoints are occluded", () => {
    const squat = EXERCISES.squat;
    let state = createInitialSessionState();
    state = stepFormCheckSession(state, makeSquatPose(170, 170), squat, 0);
    state = stepFormCheckSession(state, makeSquatPose(85, 95), squat, 500);

    const occluded = makeSquatPose(85, 95);
    occluded[13] = { ...occluded[13], score: 0.1 };
    const next = stepFormCheckSession(state, occluded, squat, 700);
    assert.equal(next.phase, "down");
    assert.equal(next.repCount, 0);
    assert.equal(next.jointAngles.left_knee, null);
    assert.deepEqual(next.activeViolations, []);
  });

  it("builds angle annotations with rule-aware severity colors", () => {
    const squat = EXERCISES.squat;
    const badSquat = makeSquatPose(50, 65);
    const annotations = buildAngleAnnotations(badSquat, squat, {
      phase: "down",
    });

    assert.equal(annotations.length, 3);
    assert.equal(annotations[0].color, "#ef4444");
    assert.equal(annotations[0].label, "50°");
    assert.equal(annotations[1].color, "#38bdf8");
    assert.equal(annotations[2].color, "#f59e0b");

    badSquat[16] = { ...badSquat[16], score: 0.1 };
    assert.equal(
      buildAngleAnnotations(badSquat, squat, { phase: "down" }).length,
      2
    );
  });
});
