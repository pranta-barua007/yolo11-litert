import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { NUM_POSE_KEYPOINTS } from "@/lib/yolo/constants";
import type { Detection, Keypoint } from "@/lib/yolo/types";
import { EXERCISES } from "./exercises";
import { detectActiveSide, evaluateReadiness } from "./readiness";
import type { BodySide } from "./types";

function blankKeypoints(score = 0.1): Keypoint[] {
  return Array.from({ length: NUM_POSE_KEYPOINTS }, () => ({
    x: 320,
    y: 240,
    score,
  }));
}

function makeDetection(
  keypoints: Keypoint[],
  box: [number, number, number, number]
): Detection {
  return {
    id: 1,
    box,
    classIndex: 0,
    label: "person",
    score: 0.95,
    keypoints,
  };
}

function buildSquatKeypoints(
  side: BodySide,
  kneeDeg: number,
  hipDeg: number,
  sideScore = 0.95,
  otherSideScore = 0.2
): Keypoint[] {
  const kps = blankKeypoints(otherSideScore);
  const hip = { x: 320, y: 210 };
  const knee = { x: 320, y: 310 };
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

  const [sIdx, hIdx, kIdx, aIdx] =
    side === "left" ? [5, 11, 13, 15] : [6, 12, 14, 16];
  kps[sIdx] = { ...shoulder, score: sideScore };
  kps[hIdx] = { ...hip, score: sideScore };
  kps[kIdx] = { ...knee, score: sideScore };
  kps[aIdx] = { ...ankle, score: sideScore };
  return kps;
}

function buildPushupKeypoints(
  side: BodySide,
  elbowDeg: number,
  bodyLineDeg: number,
  sideScore = 0.95
): Keypoint[] {
  const kps = blankKeypoints(0.15);
  const hip = { x: 320, y: 280 };
  const shoulder = { x: 180, y: 250 };
  const toShoulderAngle = Math.atan2(shoulder.y - hip.y, shoulder.x - hip.x);
  const bodyRad = (bodyLineDeg * Math.PI) / 180;
  const ankle = {
    x: hip.x + Math.cos(toShoulderAngle + bodyRad) * 150,
    y: hip.y + Math.sin(toShoulderAngle + bodyRad) * 150,
  };

  const elbow = { x: 180, y: 325 };
  const elbowToShoulder = Math.atan2(
    shoulder.y - elbow.y,
    shoulder.x - elbow.x
  );
  const elbowRad = (elbowDeg * Math.PI) / 180;
  const wrist = {
    x: elbow.x + Math.cos(elbowToShoulder + elbowRad) * 75,
    y: elbow.y + Math.sin(elbowToShoulder + elbowRad) * 75,
  };

  const [sIdx, eIdx, wIdx, hIdx, aIdx] =
    side === "left" ? [5, 7, 9, 11, 15] : [6, 8, 10, 12, 16];
  kps[sIdx] = { ...shoulder, score: sideScore };
  kps[eIdx] = { ...elbow, score: sideScore };
  kps[wIdx] = { ...wrist, score: sideScore };
  kps[hIdx] = { ...hip, score: sideScore };
  kps[aIdx] = { ...ankle, score: sideScore };
  return kps;
}

function buildShoulderPressKeypoints(
  side: BodySide,
  elbowDeg: number,
  shoulderDeg: number,
  hipDeg: number,
  sideScore = 0.95
): Keypoint[] {
  const kps = blankKeypoints(0.15);
  const hip = { x: 320, y: 290 };
  const knee = { x: 320, y: 390 };
  const hipRad = (hipDeg * Math.PI) / 180;
  const shoulder = {
    x: hip.x + Math.sin(hipRad) * 110,
    y: hip.y + Math.cos(hipRad) * 110,
  };

  const toHipAngle = Math.atan2(hip.y - shoulder.y, hip.x - shoulder.x);
  const shoulderRad = (shoulderDeg * Math.PI) / 180;
  const elbow = {
    x: shoulder.x + Math.cos(toHipAngle - shoulderRad) * 80,
    y: shoulder.y + Math.sin(toHipAngle - shoulderRad) * 80,
  };

  const toShoulderAngle = Math.atan2(
    shoulder.y - elbow.y,
    shoulder.x - elbow.x
  );
  const elbowRad = (elbowDeg * Math.PI) / 180;
  const wrist = {
    x: elbow.x + Math.cos(toShoulderAngle + elbowRad) * 75,
    y: elbow.y + Math.sin(toShoulderAngle + elbowRad) * 75,
  };

  const [sIdx, eIdx, wIdx, hIdx, kIdx] =
    side === "left" ? [5, 7, 9, 11, 13] : [6, 8, 10, 12, 14];
  kps[sIdx] = { ...shoulder, score: sideScore };
  kps[eIdx] = { ...elbow, score: sideScore };
  kps[wIdx] = { ...wrist, score: sideScore };
  kps[hIdx] = { ...hip, score: sideScore };
  kps[kIdx] = { ...knee, score: sideScore };
  return kps;
}

describe("readiness side detection", () => {
  it("auto-selects left or right side and enforces hysteresis margin", () => {
    const squat = EXERCISES.squat;

    const rightClear = buildSquatKeypoints("right", 170, 170, 0.92, 0.25);
    assert.equal(detectActiveSide(rightClear, squat, null), "right");

    const leftClear = buildSquatKeypoints("left", 170, 170, 0.9, 0.3);
    assert.equal(detectActiveSide(leftClear, squat, null), "left");

    const slightRightLead = buildSquatKeypoints("right", 170, 170, 0.85, 0.75);
    assert.equal(detectActiveSide(slightRightLead, squat, "left"), "left");

    const clearRightLead = buildSquatKeypoints("right", 170, 170, 0.95, 0.7);
    assert.equal(detectActiveSide(clearRightLead, squat, "left"), "right");

    assert.equal(detectActiveSide(undefined, squat, null), null);
    assert.equal(detectActiveSide(blankKeypoints(0), squat, null), null);
  });
});

describe("readiness pose validation", () => {
  const frameWidth = 640;
  const frameHeight = 480;

  it("fails athlete_detected when no athlete is present", () => {
    const report = evaluateReadiness({
      athlete: null,
      exercise: EXERCISES.squat,
      frameWidth,
      frameHeight,
      previousSide: null,
    });

    assert.equal(report.isReady, false);
    assert.equal(report.activeSide, null);
    assert.equal(report.checks[0].id, "athlete_detected");
    assert.equal(report.checks[0].passed, false);
    assert.equal(report.primaryPrompt, report.checks[0].guidance);
    assert.equal(report.holdProgress, 0);
  });

  it("validates vertical framing, edge clipping, exact missing joints, and squat posture for both sides", () => {
    const squat = EXERCISES.squat;
    const rightStanding = makeDetection(
      buildSquatKeypoints("right", 172, 170),
      [250, 70, 140, 340]
    );

    const ready = evaluateReadiness({
      athlete: rightStanding,
      exercise: squat,
      frameWidth,
      frameHeight,
      previousSide: null,
      holdProgress: 0.5,
    });
    assert.equal(ready.isReady, true);
    assert.equal(ready.activeSide, "right");
    assert.equal(ready.primaryPrompt, "Hold steady…");
    assert.equal(ready.holdProgress, 0.5);

    const tooFar = makeDetection(
      buildSquatKeypoints("left", 172, 170),
      [280, 180, 80, 120]
    );
    const tooFarReport = evaluateReadiness({
      athlete: tooFar,
      exercise: squat,
      frameWidth,
      frameHeight,
      previousSide: null,
    });
    assert.equal(tooFarReport.isReady, false);
    assert.equal(tooFarReport.checks[1].id, "framing");
    assert.equal(tooFarReport.checks[1].passed, false);
    assert.match(tooFarReport.primaryPrompt, /closer/i);

    const clippedKps = buildSquatKeypoints("left", 172, 170);
    clippedKps[15] = { x: 320, y: 476, score: 0.95 };
    const clippedReport = evaluateReadiness({
      athlete: makeDetection(clippedKps, [250, 70, 140, 340]),
      exercise: squat,
      frameWidth,
      frameHeight,
      previousSide: null,
    });
    assert.equal(clippedReport.checks[1].passed, false);
    assert.match(clippedReport.primaryPrompt, /center your full body/i);

    const missingAnkleKps = buildSquatKeypoints("left", 172, 170);
    missingAnkleKps[15] = { ...missingAnkleKps[15], score: 0.12 };
    const missingAnkle = evaluateReadiness({
      athlete: makeDetection(missingAnkleKps, [250, 70, 140, 340]),
      exercise: squat,
      frameWidth,
      frameHeight,
      previousSide: null,
    });
    assert.equal(missingAnkle.checks[2].id, "joints_visible");
    assert.equal(missingAnkle.checks[2].passed, false);
    assert.equal(
      missingAnkle.primaryPrompt,
      "Step back to show your left ankle."
    );

    const missingTwoKps = buildSquatKeypoints("right", 172, 170);
    missingTwoKps[14] = { ...missingTwoKps[14], score: 0.12 };
    missingTwoKps[16] = { ...missingTwoKps[16], score: 0.12 };
    const missingTwo = evaluateReadiness({
      athlete: makeDetection(missingTwoKps, [250, 70, 140, 340]),
      exercise: squat,
      frameWidth,
      frameHeight,
      previousSide: "right",
    });
    assert.equal(missingTwo.checks[2].passed, false);
    assert.equal(
      missingTwo.primaryPrompt,
      "Step back to show your right knee and ankle."
    );

    const missingThreeKps = buildSquatKeypoints("right", 172, 170);
    missingThreeKps[12] = { ...missingThreeKps[12], score: 0.12 };
    missingThreeKps[14] = { ...missingThreeKps[14], score: 0.12 };
    missingThreeKps[16] = { ...missingThreeKps[16], score: 0.12 };
    const missingThree = evaluateReadiness({
      athlete: makeDetection(missingThreeKps, [250, 70, 140, 340]),
      exercise: squat,
      frameWidth,
      frameHeight,
      previousSide: "right",
    });
    assert.equal(missingThree.checks[2].passed, false);
    assert.equal(
      missingThree.primaryPrompt,
      "Step back to bring your body into view."
    );

    const bentKnees = makeDetection(
      buildSquatKeypoints("right", 125, 165),
      [250, 70, 140, 340]
    );
    const bentReport = evaluateReadiness({
      athlete: bentKnees,
      exercise: squat,
      frameWidth,
      frameHeight,
      previousSide: "right",
    });
    assert.equal(bentReport.checks[2].passed, true);
    assert.equal(bentReport.checks[3].id, "starting_posture");
    assert.equal(bentReport.checks[3].passed, false);
    assert.match(bentReport.primaryPrompt, /knees straight/i);
  });

  it("validates horizontal framing and plank start posture for push-ups", () => {
    const pushup = EXERCISES.pushup;
    const validPlank = makeDetection(
      buildPushupKeypoints("left", 168, 172),
      [110, 220, 420, 110]
    );
    const ready = evaluateReadiness({
      athlete: validPlank,
      exercise: pushup,
      frameWidth,
      frameHeight,
      previousSide: null,
    });
    assert.equal(ready.isReady, true);
    assert.equal(ready.activeSide, "left");

    const narrowPlank = makeDetection(
      buildPushupKeypoints("left", 168, 172),
      [220, 220, 200, 110]
    );
    const narrowReport = evaluateReadiness({
      athlete: narrowPlank,
      exercise: pushup,
      frameWidth,
      frameHeight,
      previousSide: null,
    });
    assert.equal(narrowReport.checks[1].passed, false);

    const saggingPlank = makeDetection(
      buildPushupKeypoints("right", 168, 138),
      [110, 220, 420, 110]
    );
    const sagReport = evaluateReadiness({
      athlete: saggingPlank,
      exercise: pushup,
      frameWidth,
      frameHeight,
      previousSide: null,
    });
    assert.equal(sagReport.checks[3].passed, false);
    assert.match(sagReport.primaryPrompt, /straight plank/i);
  });

  it("validates upright torso and rack elbow angle for shoulder press", () => {
    const press = EXERCISES.shoulder_press;
    const rackPose = makeDetection(
      buildShoulderPressKeypoints("right", 92, 85, 172),
      [210, 110, 220, 290]
    );
    const ready = evaluateReadiness({
      athlete: rackPose,
      exercise: press,
      frameWidth,
      frameHeight,
      previousSide: null,
    });
    assert.equal(ready.isReady, true);
    assert.equal(ready.activeSide, "right");

    const armsAlreadyUp = makeDetection(
      buildShoulderPressKeypoints("right", 168, 165, 172),
      [210, 70, 220, 330]
    );
    const armsUpReport = evaluateReadiness({
      athlete: armsAlreadyUp,
      exercise: press,
      frameWidth,
      frameHeight,
      previousSide: "right",
    });
    assert.equal(armsUpReport.checks[3].passed, false);
    assert.match(armsUpReport.primaryPrompt, /shoulder height/i);

    const leaningBack = makeDetection(
      buildShoulderPressKeypoints("left", 92, 85, 135),
      [210, 110, 220, 290]
    );
    const leanReport = evaluateReadiness({
      athlete: leaningBack,
      exercise: press,
      frameWidth,
      frameHeight,
      previousSide: null,
    });
    assert.equal(leanReport.checks[3].passed, false);
    assert.match(leanReport.primaryPrompt, /core braced/i);
  });

  it("keeps every live exercise start-pose and coaching message within 45 characters", () => {
    for (const exercise of Object.values(EXERCISES)) {
      for (const req of exercise.startPose) {
        assert.ok(
          req.instruction.length <= 45,
          `${exercise.id} startPose exceeded 45 chars: ${req.instruction}`
        );
      }
      assert.ok(
        exercise.partialRepMessage.length <= 45,
        `${exercise.id} partialRepMessage exceeded 45 chars`
      );
      for (const rule of exercise.rules) {
        assert.ok(
          rule.message.length <= 45,
          `${exercise.id} rule exceeded 45 chars: ${rule.message}`
        );
      }
    }
  });
});
