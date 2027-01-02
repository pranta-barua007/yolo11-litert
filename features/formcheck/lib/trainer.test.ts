import assert from "node:assert/strict";
import { afterEach, describe, it } from "node:test";
import { NUM_POSE_KEYPOINTS } from "@/lib/yolo/constants";
import type { Detection, Keypoint } from "@/lib/yolo/types";
import { createTrainerAudioCoach, getAudioCapabilities } from "./audio";
import {
  ACTIVE_LOST_PAUSE_MS,
  CUE_COOLDOWN_MS,
  LIVE_CAMERA_TIMING,
  MAX_VIDEO_FILE_BYTES,
  PARTIAL_REP_DISPLAY_MS,
  READINESS_HOLD_MS,
  READINESS_PROMPT_DWELL_MS,
  RECORDED_VIDEO_TIMING,
} from "./constants";
import {
  EXERCISES,
  EXERCISE_LIST,
  computeJointAngle,
  getJointAngle,
  measureExerciseJointAngles,
} from "./exercises";
import {
  createSelectingState,
  finishSession,
  pauseSession,
  resumeSession,
  skipCountdown,
  startCalibration,
  stepTrainerFrame,
} from "./trainer";
import type { BodySide, TrainerEvent, TrainerSessionState } from "./types";
import { validateWorkoutVideoFile } from "./video";

const FRAME_W = 640;
const FRAME_H = 480;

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
    score: 0.94,
    keypoints,
  };
}

function squatPose(
  side: BodySide,
  kneeDeg: number,
  hipDeg: number
): Detection {
  const kps = blankKeypoints(0.15);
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
  kps[sIdx] = { ...shoulder, score: 0.95 };
  kps[hIdx] = { ...hip, score: 0.95 };
  kps[kIdx] = { ...knee, score: 0.95 };
  kps[aIdx] = { ...ankle, score: 0.95 };
  return makeDetection(kps, [240, 70, 150, 340]);
}

function pushupPose(
  side: BodySide,
  elbowDeg: number,
  bodyLineDeg: number
): Detection {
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
  const toShoulder = Math.atan2(shoulder.y - elbow.y, shoulder.x - elbow.x);
  const elbowRad = (elbowDeg * Math.PI) / 180;
  const wrist = {
    x: elbow.x + Math.cos(toShoulder + elbowRad) * 75,
    y: elbow.y + Math.sin(toShoulder + elbowRad) * 75,
  };
  const [sIdx, eIdx, wIdx, hIdx, aIdx] =
    side === "left" ? [5, 7, 9, 11, 15] : [6, 8, 10, 12, 16];
  kps[sIdx] = { ...shoulder, score: 0.95 };
  kps[eIdx] = { ...elbow, score: 0.95 };
  kps[wIdx] = { ...wrist, score: 0.95 };
  kps[hIdx] = { ...hip, score: 0.95 };
  kps[aIdx] = { ...ankle, score: 0.95 };
  return makeDetection(kps, [110, 220, 420, 110]);
}

function shoulderPressPose(
  side: BodySide,
  elbowDeg: number,
  shoulderDeg: number,
  hipDeg: number
): Detection {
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
  const toShoulder = Math.atan2(shoulder.y - elbow.y, shoulder.x - elbow.x);
  const elbowRad = (elbowDeg * Math.PI) / 180;
  const wrist = {
    x: elbow.x + Math.cos(toShoulder + elbowRad) * 75,
    y: elbow.y + Math.sin(toShoulder + elbowRad) * 75,
  };
  const [sIdx, eIdx, wIdx, hIdx, kIdx] =
    side === "left" ? [5, 7, 9, 11, 13] : [6, 8, 10, 12, 14];
  kps[sIdx] = { ...shoulder, score: 0.95 };
  kps[eIdx] = { ...elbow, score: 0.95 };
  kps[wIdx] = { ...wrist, score: 0.95 };
  kps[hIdx] = { ...hip, score: 0.95 };
  kps[kIdx] = { ...knee, score: 0.95 };
  return makeDetection(kps, [210, 100, 220, 300]);
}

function stepRepeated(
  initialState: TrainerSessionState,
  athlete: Detection | null,
  startMs: number,
  frames: number,
  stepMs: number
): { state: TrainerSessionState; events: TrainerEvent[]; endMs: number } {
  let state = initialState;
  const events: TrainerEvent[] = [];
  let now = startMs;
  for (let i = 0; i < frames; i++) {
    now += stepMs;
    const out = stepTrainerFrame({
      state,
      athlete,
      frameWidth: FRAME_W,
      frameHeight: FRAME_H,
      nowMs: now,
    });
    state = out.state;
    events.push(...out.events);
  }
  return { state, events, endMs: now };
}

function startActiveImmediately(
  exerciseId: "squat" | "pushup" | "shoulder_press",
  readyPose: Detection,
  nowMs = 1000
): TrainerSessionState {
  const calibrating = startCalibration(exerciseId);
  const out = stepTrainerFrame({
    state: calibrating,
    athlete: readyPose,
    frameWidth: FRAME_W,
    frameHeight: FRAME_H,
    nowMs,
    timing: RECORDED_VIDEO_TIMING,
  });
  assert.equal(out.state.status, "active");
  assert.deepEqual(out.events, [{ type: "set_started" }]);
  return out.state;
}

describe("trainer session lifecycle", () => {
  it("runs selecting -> calibrating -> countdown -> active with hold reset on posture break", () => {
    const selecting = createSelectingState();
    assert.equal(selecting.status, "selecting");
    const unchanged = stepTrainerFrame({
      state: selecting,
      athlete: squatPose("left", 172, 170),
      frameWidth: FRAME_W,
      frameHeight: FRAME_H,
      nowMs: 100,
    });
    assert.equal(unchanged.state.status, "selecting");
    assert.deepEqual(unchanged.events, []);

    const standing = squatPose("right", 172, 170);
    let state = startCalibration("squat");

    state = stepTrainerFrame({
      state,
      athlete: standing,
      frameWidth: FRAME_W,
      frameHeight: FRAME_H,
      nowMs: 1000,
      timing: LIVE_CAMERA_TIMING,
    }).state;
    assert.equal(state.status, "calibrating");
    assert.equal(state.readiness.isReady, true);
    assert.equal(state.readiness.holdProgress, 0);

    state = stepTrainerFrame({
      state,
      athlete: standing,
      frameWidth: FRAME_W,
      frameHeight: FRAME_H,
      nowMs: 1600,
    }).state;
    assert.equal(state.status, "calibrating");
    assert.equal(state.readiness.holdProgress, 0.5);

    const broke = stepRepeated(state, squatPose("right", 115, 165), 1600, 5, 50);
    assert.equal(broke.state.status, "calibrating");
    assert.equal(broke.state.holdStartMs, null);
    assert.equal(broke.state.readiness.isReady, false);

    const reAligned = stepRepeated(broke.state, standing, 2000, 8, 50);
    assert.equal(reAligned.state.status, "calibrating");
    assert.equal(reAligned.state.readiness.isReady, true);
    const holdStart = reAligned.state.holdStartMs;
    assert.ok(holdStart !== null);

    const locked = stepTrainerFrame({
      state: reAligned.state,
      athlete: standing,
      frameWidth: FRAME_W,
      frameHeight: FRAME_H,
      nowMs: holdStart + READINESS_HOLD_MS,
    });
    assert.equal(locked.state.status, "countdown");
    assert.equal(locked.state.secondsRemaining, 3);
    assert.deepEqual(locked.events, [
      { type: "ready_locked" },
      { type: "countdown_tick", secondsLeft: 3 },
    ]);

    const t1 = stepTrainerFrame({
      state: locked.state,
      athlete: standing,
      frameWidth: FRAME_W,
      frameHeight: FRAME_H,
      nowMs: holdStart + READINESS_HOLD_MS + 1000,
    });
    assert.equal(t1.state.status, "countdown");
    assert.equal(t1.state.secondsRemaining, 2);
    assert.deepEqual(t1.events, [{ type: "countdown_tick", secondsLeft: 2 }]);

    const t2 = stepTrainerFrame({
      state: t1.state,
      athlete: standing,
      frameWidth: FRAME_W,
      frameHeight: FRAME_H,
      nowMs: holdStart + READINESS_HOLD_MS + 2000,
    });
    assert.equal(t2.state.status, "countdown");
    assert.equal(t2.state.secondsRemaining, 1);
    assert.deepEqual(t2.events, [{ type: "countdown_tick", secondsLeft: 1 }]);

    const started = stepTrainerFrame({
      state: t2.state,
      athlete: standing,
      frameWidth: FRAME_W,
      frameHeight: FRAME_H,
      nowMs: holdStart + READINESS_HOLD_MS + 3000,
    });
    assert.equal(started.state.status, "active");
    assert.equal(started.state.activeSide, "right");
    assert.deepEqual(started.events, [{ type: "set_started" }]);
  });

  it("drops back to calibrating if athlete breaks stance during countdown and supports skipCountdown", () => {
    const standing = squatPose("left", 172, 170);
    let state = startCalibration("squat");
    state = stepTrainerFrame({
      state,
      athlete: standing,
      frameWidth: FRAME_W,
      frameHeight: FRAME_H,
      nowMs: 0,
    }).state;
    state = stepTrainerFrame({
      state,
      athlete: standing,
      frameWidth: FRAME_W,
      frameHeight: FRAME_H,
      nowMs: READINESS_HOLD_MS,
    }).state;
    assert.equal(state.status, "countdown");

    const dropped = stepTrainerFrame({
      state,
      athlete: null,
      frameWidth: FRAME_W,
      frameHeight: FRAME_H,
      nowMs: READINESS_HOLD_MS + 400,
    });
    assert.equal(dropped.state.status, "calibrating");
    assert.equal(dropped.state.holdStartMs, null);

    let reLocked = stepTrainerFrame({
      state: dropped.state,
      athlete: standing,
      frameWidth: FRAME_W,
      frameHeight: FRAME_H,
      nowMs: 3000,
    }).state;
    reLocked = stepTrainerFrame({
      state: reLocked,
      athlete: standing,
      frameWidth: FRAME_W,
      frameHeight: FRAME_H,
      nowMs: 3000 + READINESS_HOLD_MS,
    }).state;
    assert.equal(reLocked.status, "countdown");

    const skipped = skipCountdown(reLocked, 4500);
    assert.equal(skipped.state.status, "active");
    assert.deepEqual(skipped.events, [{ type: "set_started" }]);
  });

  it("holds failing readiness prompts during promptDwellMs while promoting ready state immediately", () => {
    const standing = squatPose("right", 172, 170);
    const tooFar = makeDetection(standing.keypoints!, [280, 180, 80, 120]);
    const missingAnkleKps = standing.keypoints!.map((kp, idx) =>
      idx === 16 ? { ...kp, score: 0.1 } : kp
    );
    const missingAnkle = makeDetection(missingAnkleKps, [240, 70, 150, 340]);

    let state = startCalibration("squat");

    state = stepTrainerFrame({
      state,
      athlete: tooFar,
      frameWidth: FRAME_W,
      frameHeight: FRAME_H,
      nowMs: 1000,
      timing: LIVE_CAMERA_TIMING,
    }).state;
    assert.equal(state.status, "calibrating");
    assert.equal(
      state.readiness.primaryPrompt,
      "Move closer to fill more of the frame."
    );

    state = stepTrainerFrame({
      state,
      athlete: missingAnkle,
      frameWidth: FRAME_W,
      frameHeight: FRAME_H,
      nowMs: 1000 + READINESS_PROMPT_DWELL_MS - 50,
      timing: LIVE_CAMERA_TIMING,
    }).state;
    assert.equal(state.status, "calibrating");
    assert.equal(
      state.readiness.primaryPrompt,
      "Move closer to fill more of the frame."
    );

    state = stepTrainerFrame({
      state,
      athlete: missingAnkle,
      frameWidth: FRAME_W,
      frameHeight: FRAME_H,
      nowMs: 1000 + READINESS_PROMPT_DWELL_MS,
      timing: LIVE_CAMERA_TIMING,
    }).state;
    assert.equal(state.status, "calibrating");
    assert.equal(
      state.readiness.primaryPrompt,
      "Step back to show your right ankle."
    );

    state = stepTrainerFrame({
      state,
      athlete: standing,
      frameWidth: FRAME_W,
      frameHeight: FRAME_H,
      nowMs: 1000 + READINESS_PROMPT_DWELL_MS + 30,
      timing: LIVE_CAMERA_TIMING,
    }).state;
    assert.equal(state.status, "calibrating");
    assert.equal(state.readiness.isReady, true);
    assert.equal(state.readiness.primaryPrompt, "Hold steady…");

    const fileCal = stepTrainerFrame({
      state: startCalibration("squat"),
      athlete: tooFar,
      frameWidth: FRAME_W,
      frameHeight: FRAME_H,
      nowMs: 0,
      timing: RECORDED_VIDEO_TIMING,
    }).state;
    const fileSwitched = stepTrainerFrame({
      state: fileCal,
      athlete: missingAnkle,
      frameWidth: FRAME_W,
      frameHeight: FRAME_H,
      nowMs: 40,
      timing: RECORDED_VIDEO_TIMING,
    }).state;
    assert.equal(fileSwitched.status, "calibrating");
    assert.equal(
      fileSwitched.readiness.primaryPrompt,
      "Step back to show your right ankle."
    );
  });
});

describe("trainer exercise biomechanics", () => {
  it("computes joint angles accurately, gates by confidence, and lists all exercises", () => {
    assert.deepEqual(
      EXERCISE_LIST.map((e) => e.id),
      ["squat", "pushup", "shoulder_press"]
    );
    assert.ok(
      Math.abs(
        computeJointAngle({ x: 1, y: 0 }, { x: 0, y: 0 }, { x: 0, y: 1 }) - 90
      ) < 1e-6
    );
    assert.ok(
      Math.abs(
        computeJointAngle({ x: -1, y: 0 }, { x: 0, y: 0 }, { x: 1, y: 0 }) - 180
      ) < 1e-6
    );
    assert.equal(
      computeJointAngle({ x: 5, y: 5 }, { x: 5, y: 5 }, { x: 10, y: 5 }),
      0
    );

    const pose = squatPose("right", 90, 120);
    const measured = measureExerciseJointAngles(
      pose.keypoints,
      EXERCISES.squat,
      "right"
    );
    assert.ok(measured.knee !== null && Math.abs(measured.knee - 90) < 1e-3);
    assert.ok(measured.hip !== null && Math.abs(measured.hip - 120) < 1e-3);
    assert.equal(getJointAngle(pose.keypoints, [11, 13, 15], 0.5), null);
  });

  it("rewards full-depth squats below 60 degrees as good, flags hip lean warning with cooldown, and reports partial reps", () => {
    const state = startActiveImmediately(
      "squat",
      squatPose("left", 172, 170),
      1000
    );

    const deepBottom = stepRepeated(
      state,
      squatPose("left", 52, 95),
      1000,
      10,
      60
    );
    assert.equal(deepBottom.state.status, "active");
    assert.equal(deepBottom.state.metrics.repPhase, "down");
    assert.equal(deepBottom.state.metrics.currentQuality, "good");
    assert.equal(deepBottom.state.metrics.activeViolations.length, 0);

    const standUp = stepRepeated(
      deepBottom.state,
      squatPose("left", 172, 170),
      deepBottom.endMs,
      10,
      80
    );
    assert.equal(standUp.state.status, "active");
    assert.equal(standUp.state.metrics.repCount, 1);
    assert.equal(standUp.state.metrics.goodRepCount, 1);
    assert.equal(standUp.state.metrics.formScore, 100);
    assert.equal(standUp.state.metrics.repHistory[0].quality, "good");
    assert.ok(standUp.events.some((e) => e.type === "rep_completed"));

    const shallowDip = stepRepeated(
      standUp.state,
      squatPose("left", 118, 125),
      standUp.endMs,
      8,
      60
    );
    const shallowReturn = stepRepeated(
      shallowDip.state,
      squatPose("left", 172, 170),
      shallowDip.endMs,
      8,
      60
    );
    assert.equal(shallowReturn.state.status, "active");
    assert.equal(shallowReturn.state.metrics.repCount, 1);
    assert.ok(
      shallowReturn.events.some(
        (e) =>
          e.type === "partial_rep" &&
          e.message === "Go lower to hit parallel depth."
      )
    );
    assert.equal(
      shallowReturn.state.metrics.partialRepHint,
      "Go lower to hit parallel depth."
    );

    const afterHintExpires = stepTrainerFrame({
      state: shallowReturn.state,
      athlete: squatPose("left", 172, 170),
      frameWidth: FRAME_W,
      frameHeight: FRAME_H,
      nowMs: shallowReturn.endMs + PARTIAL_REP_DISPLAY_MS + 100,
    });
    assert.equal(afterHintExpires.state.status, "active");
    assert.equal(afterHintExpires.state.metrics.partialRepHint, null);

    const leaningSquat = stepRepeated(
      afterHintExpires.state,
      squatPose("left", 85, 55),
      shallowReturn.endMs + PARTIAL_REP_DISPLAY_MS + 100,
      10,
      60
    );
    const formCues = leaningSquat.events.filter((e) => e.type === "form_cue");
    assert.equal(formCues.length, 1);
    assert.equal(
      formCues[0].violation.message,
      "Keep your chest up and torso upright."
    );

    const cueAfterCooldown = stepTrainerFrame({
      state: leaningSquat.state,
      athlete: squatPose("left", 85, 55),
      frameWidth: FRAME_W,
      frameHeight: FRAME_H,
      nowMs: leaningSquat.endMs + CUE_COOLDOWN_MS + 50,
    });
    assert.ok(cueAfterCooldown.events.some((e) => e.type === "form_cue"));

    const finishLeanRep = stepRepeated(
      cueAfterCooldown.state,
      squatPose("left", 172, 170),
      leaningSquat.endMs + CUE_COOLDOWN_MS + 50,
      10,
      60
    );
    assert.equal(finishLeanRep.state.status, "active");
    assert.equal(finishLeanRep.state.metrics.repCount, 2);
    assert.equal(finishLeanRep.state.metrics.goodRepCount, 1);
    assert.equal(finishLeanRep.state.metrics.repHistory[1].quality, "warning");
    assert.deepEqual(finishLeanRep.state.metrics.repHistory[1].feedback, [
      "Keep your chest up and torso upright.",
    ]);
  });

  it("evaluates push-up reps, partial rep cue, hip sag warning, and collapsed bottom warning across both sides", () => {
    const state = startActiveImmediately(
      "pushup",
      pushupPose("right", 168, 172),
      1000
    );

    const cleanBottom = stepRepeated(
      state,
      pushupPose("right", 85, 172),
      1000,
      10,
      70
    );
    const cleanUp = stepRepeated(
      cleanBottom.state,
      pushupPose("right", 168, 172),
      cleanBottom.endMs,
      10,
      70
    );
    assert.equal(cleanUp.state.status, "active");
    assert.equal(cleanUp.state.metrics.repCount, 1);
    assert.equal(cleanUp.state.metrics.goodRepCount, 1);

    const sagBottom = stepRepeated(
      cleanUp.state,
      pushupPose("right", 40, 140),
      cleanUp.endMs,
      12,
      70
    );
    assert.equal(sagBottom.state.status, "active");
    assert.equal(sagBottom.state.metrics.currentQuality, "warning");
    assert.ok(
      sagBottom.state.metrics.activeViolations.some(
        (v) => v.message === "Brace your core and keep your hips level."
      )
    );
    assert.ok(
      sagBottom.state.metrics.activeViolations.some(
        (v) => v.message === "Control the bottom of each rep."
      )
    );

    const sagUp = stepRepeated(
      sagBottom.state,
      pushupPose("right", 168, 170),
      sagBottom.endMs,
      10,
      70
    );
    assert.equal(sagUp.state.status, "active");
    assert.equal(sagUp.state.metrics.repCount, 2);
    assert.equal(sagUp.state.metrics.goodRepCount, 1);
    assert.equal(sagUp.state.metrics.repHistory[1].quality, "warning");

    const leftActive = startActiveImmediately(
      "pushup",
      pushupPose("left", 168, 172),
      1000
    );
    const shallow = stepRepeated(
      leftActive,
      pushupPose("left", 120, 172),
      1000,
      8,
      60
    );
    const returned = stepRepeated(
      shallow.state,
      pushupPose("left", 168, 172),
      shallow.endMs,
      8,
      60
    );
    assert.equal(returned.state.status, "active");
    assert.equal(returned.state.metrics.repCount, 0);
    assert.ok(
      returned.events.some(
        (e) =>
          e.type === "partial_rep" &&
          e.message === "Lower your chest closer to the floor."
      )
    );
  });

  it("tracks shoulder press startPhase=down rack-to-overhead reps, partial press cue, incomplete lockout, and back arch across both sides", () => {
    const state = startActiveImmediately(
      "shoulder_press",
      shoulderPressPose("left", 92, 85, 172),
      1000
    );
    assert.equal(state.status, "active");
    assert.equal(state.metrics.repPhase, "down");

    const partialPress = stepRepeated(
      state,
      shoulderPressPose("left", 142, 130, 172),
      1000,
      8,
      70
    );
    const backToRack = stepRepeated(
      partialPress.state,
      shoulderPressPose("left", 90, 85, 172),
      partialPress.endMs,
      8,
      70
    );
    assert.equal(backToRack.state.status, "active");
    assert.equal(backToRack.state.metrics.repCount, 0);
    assert.ok(
      backToRack.events.some(
        (e) =>
          e.type === "partial_rep" &&
          e.message === "Press straight overhead to full lockout."
      )
    );

    const cleanOverhead = stepRepeated(
      backToRack.state,
      shoulderPressPose("left", 170, 165, 172),
      backToRack.endMs,
      10,
      80
    );
    assert.equal(cleanOverhead.state.status, "active");
    assert.equal(cleanOverhead.state.metrics.repCount, 1);
    assert.equal(cleanOverhead.state.metrics.goodRepCount, 1);
    assert.equal(cleanOverhead.state.metrics.repHistory[0].quality, "good");

    const rack2 = stepRepeated(
      cleanOverhead.state,
      shoulderPressPose("left", 90, 85, 140),
      cleanOverhead.endMs,
      10,
      70
    );
    assert.equal(rack2.state.status, "active");
    assert.ok(
      rack2.state.metrics.activeViolations.some(
        (v) => v.message === "Brace your core and avoid leaning back."
      )
    );

    const forwardPress = stepRepeated(
      rack2.state,
      shoulderPressPose("left", 170, 120, 172),
      rack2.endMs,
      10,
      80
    );
    assert.equal(forwardPress.state.status, "active");
    assert.equal(forwardPress.state.metrics.repCount, 2);
    assert.equal(forwardPress.state.metrics.goodRepCount, 1);
    assert.equal(forwardPress.state.metrics.repHistory[1].quality, "warning");
    assert.ok(
      forwardPress.state.metrics.repHistory[1].feedback.includes(
        "Brace your core and avoid leaning back."
      )
    );
    assert.ok(
      forwardPress.state.metrics.repHistory[1].feedback.includes(
        "Press arms fully overhead."
      )
    );

    const rightPress = startActiveImmediately(
      "shoulder_press",
      shoulderPressPose("right", 92, 85, 172),
      1000
    );
    const rightHold = stepRepeated(
      rightPress,
      shoulderPressPose("right", 95, 88, 172),
      1000,
      4,
      80
    );
    const rightUp = stepRepeated(
      rightHold.state,
      shoulderPressPose("right", 170, 165, 172),
      rightHold.endMs,
      8,
      80
    );
    assert.equal(rightUp.state.status, "active");
    assert.equal(rightUp.state.activeSide, "right");
    assert.equal(rightUp.state.metrics.repCount, 1);
    assert.equal(rightUp.state.metrics.goodRepCount, 1);
  });
});

describe("trainer smoothing, debounce, pause/resume, and summary", () => {
  it("suppresses single-frame jitter with EMA, clears occluded joints, and blocks ghost reps under 500ms", () => {
    const state = startActiveImmediately(
      "squat",
      squatPose("left", 172, 170),
      1000
    );

    const spike = stepTrainerFrame({
      state,
      athlete: squatPose("left", 80, 95),
      frameWidth: FRAME_W,
      frameHeight: FRAME_H,
      nowMs: 1050,
    });
    assert.equal(spike.state.status, "active");
    assert.equal(spike.state.metrics.repPhase, "up");
    assert.ok((spike.state.metrics.jointAngles.knee ?? 0) > 130);

    const occluded = squatPose("left", 170, 170);
    occluded.keypoints![13] = { ...occluded.keypoints![13], score: 0.1 };
    const occludedOut = stepTrainerFrame({
      state: spike.state,
      athlete: occluded,
      frameWidth: FRAME_W,
      frameHeight: FRAME_H,
      nowMs: 1100,
    });
    assert.equal(occludedOut.state.status, "active");
    assert.equal(occludedOut.state.metrics.jointAngles.knee, null);
    assert.equal(occludedOut.state.smoothedAngles.knee, undefined);

    const fastDown = stepRepeated(
      occludedOut.state,
      squatPose("left", 70, 95),
      1200,
      6,
      15
    );
    assert.equal(fastDown.state.status, "active");
    assert.equal(fastDown.state.metrics.repPhase, "down");

    const fastUp = stepRepeated(
      fastDown.state,
      squatPose("left", 175, 170),
      fastDown.endMs,
      8,
      20
    );
    assert.equal(fastUp.state.status, "active");
    assert.equal(fastUp.state.metrics.repPhase, "up");
    assert.equal(fastUp.state.metrics.repCount, 0);
  });

  it("auto-pauses when athlete is lost for 2 seconds and preserves reps across pause -> resume -> summary", () => {
    const standing = squatPose("left", 172, 170);
    const state = startActiveImmediately("squat", standing, 1000);

    const repDown = stepRepeated(state, squatPose("left", 80, 95), 1000, 10, 70);
    const repUp = stepRepeated(repDown.state, standing, repDown.endMs, 10, 70);
    assert.equal(repUp.state.status, "active");
    assert.equal(repUp.state.metrics.repCount, 1);
    const savedDuration = repUp.state.metrics.activeDurationMs;
    assert.ok(savedDuration > 0);

    const lost1 = stepTrainerFrame({
      state: repUp.state,
      athlete: null,
      frameWidth: FRAME_W,
      frameHeight: FRAME_H,
      nowMs: repUp.endMs + 100,
    });
    assert.equal(lost1.state.status, "active");

    const lostPaused = stepTrainerFrame({
      state: lost1.state,
      athlete: null,
      frameWidth: FRAME_W,
      frameHeight: FRAME_H,
      nowMs: repUp.endMs + 100 + ACTIVE_LOST_PAUSE_MS,
    });
    assert.equal(lostPaused.state.status, "paused");
    assert.equal(lostPaused.state.pauseReason, "athlete_lost");
    assert.equal(lostPaused.state.metrics.repCount, 1);

    const manualPaused = pauseSession(repUp.state, "manual");
    assert.equal(manualPaused.status, "paused");

    const resumedCalibrating = resumeSession(lostPaused.state);
    assert.equal(resumedCalibrating.status, "calibrating");
    assert.equal(resumedCalibrating.resumeMetrics?.repCount, 1);

    const holdStartOut = stepTrainerFrame({
      state: resumedCalibrating,
      athlete: standing,
      frameWidth: FRAME_W,
      frameHeight: FRAME_H,
      nowMs: 10000,
    });
    const countdownOut = stepTrainerFrame({
      state: holdStartOut.state,
      athlete: standing,
      frameWidth: FRAME_W,
      frameHeight: FRAME_H,
      nowMs: 10000 + READINESS_HOLD_MS,
    });
    assert.equal(countdownOut.state.status, "countdown");
    assert.equal(countdownOut.state.resumeMetrics?.repCount, 1);

    const resumedActive = skipCountdown(countdownOut.state, 12000).state;
    assert.equal(resumedActive.status, "active");
    assert.equal(resumedActive.metrics.repCount, 1);
    assert.equal(resumedActive.metrics.activeDurationMs, savedDuration);

    const rep2Down = stepRepeated(
      resumedActive,
      squatPose("left", 82, 95),
      12000,
      10,
      70
    );
    const rep2Up = stepRepeated(
      rep2Down.state,
      standing,
      rep2Down.endMs,
      10,
      70
    );
    assert.equal(rep2Up.state.status, "active");
    assert.equal(rep2Up.state.metrics.repCount, 2);

    const finished = finishSession(rep2Up.state);
    assert.equal(finished.state.status, "summary");
    assert.equal(finished.state.metrics.repCount, 2);
    assert.deepEqual(finished.events, [
      { type: "set_finished", repCount: 2, formScore: 100 },
    ]);
  });
});

describe("video upload validation and audio coach", () => {
  const originalWindow = globalThis.window;
  const originalUtterance = globalThis.SpeechSynthesisUtterance;

  afterEach(() => {
    Object.defineProperty(globalThis, "window", {
      value: originalWindow,
      configurable: true,
      writable: true,
    });
    Object.defineProperty(globalThis, "SpeechSynthesisUtterance", {
      value: originalUtterance,
      configurable: true,
      writable: true,
    });
  });

  it("validates allowed workout video MIME types, extensions, and size bounds", () => {
    assert.equal(
      validateWorkoutVideoFile({
        name: "squat.mp4",
        type: "video/mp4",
        size: 1024,
      }),
      null
    );
    assert.equal(
      validateWorkoutVideoFile({
        name: "pushup.WEBM",
        type: "video/webm",
        size: 2048,
      }),
      null
    );
    assert.equal(
      validateWorkoutVideoFile({
        name: "press.mov",
        type: "video/quicktime",
        size: MAX_VIDEO_FILE_BYTES,
      }),
      null
    );

    assert.notEqual(
      validateWorkoutVideoFile({
        name: "payload.html",
        type: "text/html",
        size: 1024,
      }),
      null
    );
    assert.notEqual(
      validateWorkoutVideoFile({
        name: "spoof.html",
        type: "video/mp4",
        size: 1024,
      }),
      null
    );
    assert.notEqual(
      validateWorkoutVideoFile({
        name: "empty.mp4",
        type: "video/mp4",
        size: 0,
      }),
      null
    );
    assert.notEqual(
      validateWorkoutVideoFile({
        name: "huge.mp4",
        type: "video/mp4",
        size: MAX_VIDEO_FILE_BYTES + 1,
      }),
      null
    );
  });

  it("detects browser audio capabilities safely during SSR and cancels stale speech in voice mode", () => {
    Object.defineProperty(globalThis, "window", {
      value: undefined,
      configurable: true,
      writable: true,
    });
    assert.deepEqual(getAudioCapabilities(), {
      webAudio: false,
      speechSynthesis: false,
    });

    const spoken: string[] = [];
    let cancelCount = 0;
    let oscillatorStarts = 0;

    class MockAudioContext {
      state = "running";
      currentTime = 0;
      destination = {};
      createOscillator() {
        return {
          type: "sine",
          frequency: { setValueAtTime() {} },
          connect() {},
          start() {
            oscillatorStarts++;
          },
          stop() {},
        };
      }
      createGain() {
        return {
          gain: {
            setValueAtTime() {},
            exponentialRampToValueAtTime() {},
          },
          connect() {},
        };
      }
      resume() {
        return Promise.resolve();
      }
      close() {
        return Promise.resolve();
      }
    }

    class MockUtterance {
      text: string;
      rate = 1;
      constructor(text: string) {
        this.text = text;
      }
    }

    Object.defineProperty(globalThis, "SpeechSynthesisUtterance", {
      value: MockUtterance,
      configurable: true,
      writable: true,
    });
    Object.defineProperty(globalThis, "window", {
      value: {
        AudioContext: MockAudioContext,
        speechSynthesis: {
          cancel() {
            cancelCount++;
          },
          speak(utterance: MockUtterance) {
            spoken.push(utterance.text);
          },
        },
      },
      configurable: true,
      writable: true,
    });

    const coach = createTrainerAudioCoach();
    assert.deepEqual(coach.capabilities, {
      webAudio: true,
      speechSynthesis: true,
    });

    coach.playEvent({ type: "set_started" }, "muted");
    assert.equal(oscillatorStarts, 0);
    assert.deepEqual(spoken, []);

    coach.playEvent({ type: "countdown_tick", secondsLeft: 3 }, "chimes");
    assert.equal(oscillatorStarts, 1);
    assert.deepEqual(spoken, []);

    coach.playEvent({ type: "partial_rep", message: "Go lower to hit parallel depth." }, "voice");
    assert.ok(oscillatorStarts > 1);
    assert.equal(cancelCount, 1);
    assert.deepEqual(spoken, ["Go lower to hit parallel depth."]);

    coach.dispose();
    assert.equal(cancelCount, 2);
  });
});
