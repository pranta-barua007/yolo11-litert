import {
  DEFAULT_KEYPOINT_CONFIDENCE,
  NUM_POSE_KEYPOINTS,
} from "@/lib/yolo/constants";
import type { Detection } from "@/lib/yolo/types";
import {
  ACTIVE_LOST_PAUSE_MS,
  ANGLE_EMA_ALPHA,
  COUNTDOWN_STEP_MS,
  CUE_COOLDOWN_MS,
  LIVE_CAMERA_TIMING,
  MAX_FRAME_DELTA_MS,
  MIN_REP_DURATION_MS,
  PARTIAL_REP_DISPLAY_MS,
  QUALITY_RANK,
  QUALITY_SCORE,
} from "./constants";
import {
  EXERCISES,
  getExerciseJoints,
  measureExerciseJointAngles,
} from "./exercises";
import { detectActiveSide, evaluateReadiness } from "./readiness";
import type {
  ActiveWorkoutMetrics,
  BodySide,
  ExerciseDefinition,
  ExerciseId,
  FormQuality,
  FormRule,
  FormViolation,
  PauseReason,
  ReadinessReport,
  RepPhase,
  RepRecord,
  SessionTimingConfig,
  TrainerEvent,
  TrainerSessionState,
  TrainerStepOutput,
} from "./types";

export interface StepTrainerFrameParams {
  readonly state: TrainerSessionState;
  readonly athlete: Detection | null;
  readonly frameWidth: number;
  readonly frameHeight: number;
  readonly nowMs: number;
  readonly timing?: SessionTimingConfig;
  readonly minConfidence?: number;
}

function worseQuality(a: FormQuality, b: FormQuality): FormQuality {
  return QUALITY_RANK[b] > QUALITY_RANK[a] ? b : a;
}

function computeFormScore(history: readonly RepRecord[]): number {
  if (history.length === 0) return 100;
  let total = 0;
  for (const rep of history) {
    total += QUALITY_SCORE[rep.quality];
  }
  return Math.round(total / history.length);
}

function buildEmptyJointAngles(
  exercise: ExerciseDefinition
): Record<string, number | null> {
  const angles: Record<string, number | null> = {};
  for (const joint of getExerciseJoints(exercise)) {
    angles[joint.id] = null;
  }
  return angles;
}

function createEmptyMetrics(exercise: ExerciseDefinition): ActiveWorkoutMetrics {
  return {
    repPhase: "idle",
    repCount: 0,
    goodRepCount: 0,
    formScore: 100,
    currentQuality: "good",
    activeViolations: [],
    partialRepHint: null,
    partialRepHintUntilMs: null,
    jointAngles: buildEmptyJointAngles(exercise),
    repHistory: [],
    activeDurationMs: 0,
    repStartMs: null,
    repMinAngle: null,
    repMaxAngle: null,
    repWorstQuality: "good",
    repFeedback: [],
    attemptExtremeAngle: null,
  };
}

function smoothJointAngles(
  previous: Readonly<Record<string, number>>,
  measured: Readonly<Record<string, number | null>>,
  alpha: number
): {
  smoothed: Record<string, number>;
  jointAngles: Record<string, number | null>;
} {
  const smoothed: Record<string, number> = {};
  const jointAngles: Record<string, number | null> = {};

  for (const [jointId, rawAngle] of Object.entries(measured)) {
    if (rawAngle === null) {
      jointAngles[jointId] = null;
      continue;
    }

    const prev = previous[jointId];
    const value =
      prev !== undefined ? alpha * rawAngle + (1 - alpha) * prev : rawAngle;
    smoothed[jointId] = value;
    jointAngles[jointId] = value;
  }

  return { smoothed, jointAngles };
}

function evaluateRules(
  rules: readonly FormRule[],
  jointAngles: Readonly<Record<string, number | null>>,
  phase: RepPhase
): FormViolation[] {
  const violations: FormViolation[] = [];

  for (const rule of rules) {
    if (rule.phase !== "any" && rule.phase !== phase) continue;

    const angle = jointAngles[rule.joint];
    if (angle === null || angle === undefined) continue;

    const violatedMin = rule.minAngle !== undefined && angle < rule.minAngle;
    const violatedMax = rule.maxAngle !== undefined && angle > rule.maxAngle;

    if (violatedMin || violatedMax) {
      violations.push({
        joint: rule.joint,
        severity: rule.severity,
        message: rule.message,
        angleDeg: angle,
      });
    }
  }

  violations.sort((a, b) => QUALITY_RANK[b.severity] - QUALITY_RANK[a.severity]);
  return violations;
}

function qualityFromViolations(
  violations: readonly FormViolation[]
): FormQuality {
  let quality: FormQuality = "good";
  for (const violation of violations) {
    quality = worseQuality(quality, violation.severity);
  }
  return quality;
}

function enterActiveState(
  exerciseId: ExerciseId,
  activeSide: BodySide,
  smoothedAngles: Readonly<Record<string, number>>,
  resumeMetrics: ActiveWorkoutMetrics | null,
  nowMs: number
): TrainerSessionState {
  const exercise = EXERCISES[exerciseId];
  const baseMetrics = resumeMetrics ?? createEmptyMetrics(exercise);
  const jointAngles = buildEmptyJointAngles(exercise);
  for (const [id, angle] of Object.entries(smoothedAngles)) {
    jointAngles[id] = angle;
  }

  const primaryAngle = jointAngles[exercise.primaryJoint.id] ?? null;
  const startingInDown = exercise.startPhase === "down";

  return {
    status: "active",
    exerciseId,
    activeSide,
    metrics: {
      ...baseMetrics,
      repPhase: exercise.startPhase,
      currentQuality: "good",
      activeViolations: [],
      partialRepHint: null,
      partialRepHintUntilMs: null,
      jointAngles,
      repStartMs: startingInDown ? nowMs : null,
      repMinAngle: startingInDown ? primaryAngle : null,
      repMaxAngle: startingInDown ? primaryAngle : null,
      repWorstQuality: "good",
      repFeedback: [],
      attemptExtremeAngle: null,
    },
    smoothedAngles,
    lastFrameMs: nowMs,
    lostSinceMs: null,
    lastCueAtMs: null,
  };
}

export function createSelectingState(): TrainerSessionState {
  return { status: "selecting" };
}

export function startCalibration(
  exerciseId: ExerciseId,
  resumeMetrics: ActiveWorkoutMetrics | null = null,
  previousSide: BodySide | null = null
): TrainerSessionState {
  const exercise = EXERCISES[exerciseId];
  const readiness = evaluateReadiness({
    athlete: null,
    exercise,
    frameWidth: 0,
    frameHeight: 0,
    previousSide,
  });

  return {
    status: "calibrating",
    exerciseId,
    activeSide: previousSide,
    readiness,
    holdStartMs: null,
    promptChangedAtMs: null,
    smoothedAngles: {},
    resumeMetrics,
  };
}

export function pauseSession(
  state: TrainerSessionState,
  reason: PauseReason
): TrainerSessionState {
  if (state.status === "active") {
    return {
      status: "paused",
      exerciseId: state.exerciseId,
      activeSide: state.activeSide,
      pauseReason: reason,
      metrics: state.metrics,
    };
  }

  if (
    (state.status === "calibrating" || state.status === "countdown") &&
    state.resumeMetrics !== null
  ) {
    return {
      status: "paused",
      exerciseId: state.exerciseId,
      activeSide: state.activeSide,
      pauseReason: reason,
      metrics: state.resumeMetrics,
    };
  }

  return state;
}

export function resumeSession(state: TrainerSessionState): TrainerSessionState {
  if (state.status !== "paused") {
    return state;
  }

  return startCalibration(state.exerciseId, state.metrics, state.activeSide);
}

export function finishSession(state: TrainerSessionState): TrainerStepOutput {
  if (state.status === "selecting" || state.status === "summary") {
    return { state, events: [] };
  }

  const exercise = EXERCISES[state.exerciseId];
  const metrics =
    state.status === "active" || state.status === "paused"
      ? state.metrics
      : (state.resumeMetrics ?? createEmptyMetrics(exercise));

  return {
    state: {
      status: "summary",
      exerciseId: state.exerciseId,
      activeSide: state.activeSide,
      metrics,
    },
    events: [
      {
        type: "set_finished",
        repCount: metrics.repCount,
        formScore: metrics.formScore,
      },
    ],
  };
}

export function skipCountdown(
  state: TrainerSessionState,
  nowMs: number
): TrainerStepOutput {
  if (state.status !== "countdown") {
    return { state, events: [] };
  }

  return {
    state: enterActiveState(
      state.exerciseId,
      state.activeSide,
      state.smoothedAngles,
      state.resumeMetrics,
      nowMs
    ),
    events: [{ type: "set_started" }],
  };
}

function measureAndSmooth(
  athlete: Detection | null,
  exercise: ExerciseDefinition,
  previousSide: BodySide | null,
  previousSmoothed: Readonly<Record<string, number>>,
  minConfidence: number
): {
  detectedSide: BodySide | null;
  smoothed: Record<string, number>;
  jointAngles: Record<string, number | null>;
} {
  if (
    athlete === null ||
    !athlete.keypoints ||
    athlete.keypoints.length !== NUM_POSE_KEYPOINTS
  ) {
    return {
      detectedSide: null,
      smoothed: {},
      jointAngles: buildEmptyJointAngles(exercise),
    };
  }

  const detectedSide = detectActiveSide(
    athlete.keypoints,
    exercise,
    previousSide,
    minConfidence
  );

  if (detectedSide === null) {
    return {
      detectedSide: null,
      smoothed: {},
      jointAngles: buildEmptyJointAngles(exercise),
    };
  }

  const measured = measureExerciseJointAngles(
    athlete.keypoints,
    exercise,
    detectedSide,
    minConfidence
  );
  const baseSmoothed = detectedSide === previousSide ? previousSmoothed : {};
  const { smoothed, jointAngles } = smoothJointAngles(
    baseSmoothed,
    measured,
    ANGLE_EMA_ALPHA
  );

  return { detectedSide, smoothed, jointAngles };
}

function applyFailingPromptDwell(
  prevState: Extract<TrainerSessionState, { status: "calibrating" }>,
  nextReport: ReadinessReport,
  nowMs: number,
  promptDwellMs: number
): {
  readonly readiness: ReadinessReport;
  readonly promptChangedAtMs: number;
} {
  if (
    promptDwellMs <= 0 ||
    prevState.readiness.isReady ||
    prevState.promptChangedAtMs === null
  ) {
    return { readiness: nextReport, promptChangedAtMs: nowMs };
  }

  if (nextReport.primaryPrompt === prevState.readiness.primaryPrompt) {
    return {
      readiness: nextReport,
      promptChangedAtMs: prevState.promptChangedAtMs,
    };
  }

  const elapsedMs = nowMs - prevState.promptChangedAtMs;
  if (elapsedMs >= 0 && elapsedMs < promptDwellMs) {
    return {
      readiness: {
        ...nextReport,
        primaryPrompt: prevState.readiness.primaryPrompt,
      },
      promptChangedAtMs: prevState.promptChangedAtMs,
    };
  }

  return { readiness: nextReport, promptChangedAtMs: nowMs };
}

function stepCalibrating(
  state: Extract<TrainerSessionState, { status: "calibrating" }>,
  athlete: Detection | null,
  frameWidth: number,
  frameHeight: number,
  nowMs: number,
  timing: SessionTimingConfig,
  minConfidence: number
): TrainerStepOutput {
  const exercise = EXERCISES[state.exerciseId];
  const { smoothed, jointAngles } = measureAndSmooth(
    athlete,
    exercise,
    state.activeSide,
    state.smoothedAngles,
    minConfidence
  );

  const baseReport = evaluateReadiness({
    athlete,
    exercise,
    frameWidth,
    frameHeight,
    previousSide: state.activeSide,
    jointAngles,
    holdProgress: 0,
    minConfidence,
  });

  if (!baseReport.isReady || baseReport.activeSide === null) {
    const stabilized = applyFailingPromptDwell(
      state,
      baseReport,
      nowMs,
      timing.promptDwellMs
    );
    return {
      state: {
        ...state,
        activeSide: stabilized.readiness.activeSide,
        readiness: stabilized.readiness,
        holdStartMs: null,
        promptChangedAtMs: stabilized.promptChangedAtMs,
        smoothedAngles: smoothed,
      },
      events: [],
    };
  }

  const holdStartMs = state.holdStartMs ?? nowMs;
  const elapsedMs = Math.max(0, nowMs - holdStartMs);
  const holdProgress =
    timing.holdMs <= 0 ? 1 : Math.min(1, elapsedMs / timing.holdMs);
  const readiness = { ...baseReport, holdProgress };

  if (elapsedMs >= timing.holdMs) {
    if (timing.countdownSeconds > 0) {
      return {
        state: {
          status: "countdown",
          exerciseId: state.exerciseId,
          activeSide: baseReport.activeSide,
          readiness,
          countdownStartedAtMs: nowMs,
          countdownTotalSeconds: timing.countdownSeconds,
          secondsRemaining: timing.countdownSeconds,
          smoothedAngles: smoothed,
          resumeMetrics: state.resumeMetrics,
        },
        events: [
          { type: "ready_locked" },
          { type: "countdown_tick", secondsLeft: timing.countdownSeconds },
        ],
      };
    }

    return {
      state: enterActiveState(
        state.exerciseId,
        baseReport.activeSide,
        smoothed,
        state.resumeMetrics,
        nowMs
      ),
      events: [{ type: "set_started" }],
    };
  }

  return {
    state: {
      ...state,
      activeSide: baseReport.activeSide,
      readiness,
      holdStartMs,
      promptChangedAtMs: null,
      smoothedAngles: smoothed,
    },
    events: [],
  };
}

function stepCountdown(
  state: Extract<TrainerSessionState, { status: "countdown" }>,
  athlete: Detection | null,
  frameWidth: number,
  frameHeight: number,
  nowMs: number,
  minConfidence: number
): TrainerStepOutput {
  const exercise = EXERCISES[state.exerciseId];
  const { smoothed, jointAngles } = measureAndSmooth(
    athlete,
    exercise,
    state.activeSide,
    state.smoothedAngles,
    minConfidence
  );

  const readiness = evaluateReadiness({
    athlete,
    exercise,
    frameWidth,
    frameHeight,
    previousSide: state.activeSide,
    jointAngles,
    holdProgress: 1,
    minConfidence,
  });

  if (!readiness.isReady || readiness.activeSide === null) {
    return {
      state: {
        status: "calibrating",
        exerciseId: state.exerciseId,
        activeSide: readiness.activeSide,
        readiness: { ...readiness, holdProgress: 0 },
        holdStartMs: null,
        promptChangedAtMs: nowMs,
        smoothedAngles: smoothed,
        resumeMetrics: state.resumeMetrics,
      },
      events: [],
    };
  }

  const elapsedMs = Math.max(0, nowMs - state.countdownStartedAtMs);
  const totalCountdownMs = state.countdownTotalSeconds * COUNTDOWN_STEP_MS;

  if (elapsedMs >= totalCountdownMs) {
    return {
      state: enterActiveState(
        state.exerciseId,
        readiness.activeSide,
        smoothed,
        state.resumeMetrics,
        nowMs
      ),
      events: [{ type: "set_started" }],
    };
  }

  const secondsElapsed = Math.floor(elapsedMs / COUNTDOWN_STEP_MS);
  const secondsRemaining = Math.max(
    1,
    state.countdownTotalSeconds - secondsElapsed
  );
  const events: TrainerEvent[] =
    secondsRemaining < state.secondsRemaining
      ? [{ type: "countdown_tick", secondsLeft: secondsRemaining }]
      : [];

  return {
    state: {
      ...state,
      activeSide: readiness.activeSide,
      readiness,
      secondsRemaining,
      smoothedAngles: smoothed,
    },
    events,
  };
}

interface RepAttemptState {
  readonly repStartMs: number | null;
  readonly repMinAngle: number | null;
  readonly repMaxAngle: number | null;
  readonly repWorstQuality: FormQuality;
  readonly repFeedback: readonly string[];
  readonly attemptExtremeAngle: number | null;
}

interface RepPhaseTransition {
  readonly nextPhase: RepPhase;
  readonly attempt: RepAttemptState;
  readonly completedDurationMs: number | null;
  readonly partialRepTriggered: boolean;
}

interface CompletedRepUpdate {
  readonly repCount: number;
  readonly goodRepCount: number;
  readonly repHistory: readonly RepRecord[];
  readonly formScore: number;
  readonly attempt: RepAttemptState;
  readonly event: Extract<TrainerEvent, { type: "rep_completed" }>;
}

function beginRepAttempt(primaryAngle: number, nowMs: number): RepAttemptState {
  return {
    repStartMs: nowMs,
    repMinAngle: primaryAngle,
    repMaxAngle: primaryAngle,
    repWorstQuality: "good",
    repFeedback: [],
    attemptExtremeAngle: null,
  };
}

function clearRepAttempt(
  attemptExtremeAngle: number | null = null
): RepAttemptState {
  return {
    repStartMs: null,
    repMinAngle: null,
    repMaxAngle: null,
    repWorstQuality: "good",
    repFeedback: [],
    attemptExtremeAngle,
  };
}

function updateDownPhaseExtremes(
  attempt: RepAttemptState,
  primaryAngle: number
): RepAttemptState {
  return {
    ...attempt,
    repMinAngle:
      attempt.repMinAngle === null
        ? primaryAngle
        : Math.min(attempt.repMinAngle, primaryAngle),
    repMaxAngle:
      attempt.repMaxAngle === null
        ? primaryAngle
        : Math.max(attempt.repMaxAngle, primaryAngle),
  };
}

function phaseTransition(
  nextPhase: RepPhase,
  attempt: RepAttemptState,
  options?: {
    readonly completedDurationMs?: number | null;
    readonly partialRepTriggered?: boolean;
  }
): RepPhaseTransition {
  return {
    nextPhase,
    attempt,
    completedDurationMs: options?.completedDurationMs ?? null,
    partialRepTriggered: options?.partialRepTriggered ?? false,
  };
}

function completeDownPhase(
  attempt: RepAttemptState,
  nowMs: number,
  attemptExtremeAngle: number | null
): RepPhaseTransition {
  const durationMs = Math.max(0, nowMs - (attempt.repStartMs ?? nowMs));
  if (durationMs >= MIN_REP_DURATION_MS) {
    return phaseTransition(
      "up",
      { ...attempt, attemptExtremeAngle },
      { completedDurationMs: durationMs }
    );
  }
  return phaseTransition("up", clearRepAttempt(attemptExtremeAngle));
}

function advanceUpStartPhase(
  prevPhase: RepPhase,
  prevAttempt: RepAttemptState,
  thresholds: ExerciseDefinition["repThresholds"],
  primaryAngle: number,
  nowMs: number
): RepPhaseTransition {
  const { down, up, partialThreshold } = thresholds;

  if (prevPhase === "idle") {
    if (primaryAngle >= up) return phaseTransition("up", prevAttempt);
    if (primaryAngle <= down) {
      return phaseTransition("down", beginRepAttempt(primaryAngle, nowMs));
    }
    return phaseTransition(prevPhase, prevAttempt);
  }

  if (prevPhase === "up") {
    if (primaryAngle <= down) {
      return phaseTransition("down", beginRepAttempt(primaryAngle, nowMs));
    }
    if (primaryAngle <= partialThreshold) {
      const attemptExtremeAngle =
        prevAttempt.attemptExtremeAngle === null
          ? primaryAngle
          : Math.min(prevAttempt.attemptExtremeAngle, primaryAngle);
      return phaseTransition("up", { ...prevAttempt, attemptExtremeAngle });
    }
    if (primaryAngle >= up && prevAttempt.attemptExtremeAngle !== null) {
      return phaseTransition(
        "up",
        { ...prevAttempt, attemptExtremeAngle: null },
        { partialRepTriggered: true }
      );
    }
    return phaseTransition("up", prevAttempt);
  }

  const updatedAttempt = updateDownPhaseExtremes(prevAttempt, primaryAngle);
  if (primaryAngle >= up) {
    return completeDownPhase(
      updatedAttempt,
      nowMs,
      updatedAttempt.attemptExtremeAngle
    );
  }
  return phaseTransition("down", updatedAttempt);
}

function advanceDownStartPhase(
  prevPhase: RepPhase,
  prevAttempt: RepAttemptState,
  thresholds: ExerciseDefinition["repThresholds"],
  primaryAngle: number,
  nowMs: number
): RepPhaseTransition {
  const { down, up, partialThreshold } = thresholds;

  if (prevPhase === "idle") {
    if (primaryAngle <= down) {
      return phaseTransition("down", beginRepAttempt(primaryAngle, nowMs));
    }
    if (primaryAngle >= up) return phaseTransition("up", prevAttempt);
    return phaseTransition(prevPhase, prevAttempt);
  }

  if (prevPhase === "up") {
    if (primaryAngle <= down) {
      return phaseTransition("down", beginRepAttempt(primaryAngle, nowMs));
    }
    return phaseTransition("up", prevAttempt);
  }

  const updatedAttempt = updateDownPhaseExtremes(prevAttempt, primaryAngle);
  if (primaryAngle >= up) {
    return completeDownPhase(updatedAttempt, nowMs, null);
  }
  if (primaryAngle >= partialThreshold) {
    const attemptExtremeAngle =
      updatedAttempt.attemptExtremeAngle === null
        ? primaryAngle
        : Math.max(updatedAttempt.attemptExtremeAngle, primaryAngle);
    return phaseTransition("down", { ...updatedAttempt, attemptExtremeAngle });
  }
  if (primaryAngle <= down && updatedAttempt.attemptExtremeAngle !== null) {
    return phaseTransition("down", beginRepAttempt(primaryAngle, nowMs), {
      partialRepTriggered: true,
    });
  }
  return phaseTransition("down", updatedAttempt);
}

function advanceRepPhase(
  exercise: ExerciseDefinition,
  prevPhase: RepPhase,
  prevAttempt: RepAttemptState,
  primaryAngle: number,
  nowMs: number
): RepPhaseTransition {
  if (exercise.startPhase === "up") {
    return advanceUpStartPhase(
      prevPhase,
      prevAttempt,
      exercise.repThresholds,
      primaryAngle,
      nowMs
    );
  }
  return advanceDownStartPhase(
    prevPhase,
    prevAttempt,
    exercise.repThresholds,
    primaryAngle,
    nowMs
  );
}

function recordAttemptViolations(
  attempt: RepAttemptState,
  currentQuality: FormQuality,
  violations: readonly FormViolation[]
): RepAttemptState {
  const seen = new Set(attempt.repFeedback);
  const additions: string[] = [];
  for (const violation of violations) {
    if (!seen.has(violation.message)) {
      seen.add(violation.message);
      additions.push(violation.message);
    }
  }

  return {
    ...attempt,
    repWorstQuality: worseQuality(attempt.repWorstQuality, currentQuality),
    repFeedback:
      additions.length > 0
        ? [...attempt.repFeedback, ...additions]
        : attempt.repFeedback,
  };
}

function finalizeCompletedRep(
  prevMetrics: ActiveWorkoutMetrics,
  attempt: RepAttemptState,
  primaryAngle: number,
  durationMs: number,
  nowMs: number
): CompletedRepUpdate {
  const completedRep: RepRecord = {
    repNumber: prevMetrics.repCount + 1,
    quality: attempt.repWorstQuality,
    minPrimaryAngle: Math.round(
      Math.min(attempt.repMinAngle ?? primaryAngle, primaryAngle)
    ),
    maxPrimaryAngle: Math.round(
      Math.max(attempt.repMaxAngle ?? primaryAngle, primaryAngle)
    ),
    durationMs,
    completedAtMs: nowMs,
    feedback: attempt.repFeedback,
  };

  const repHistory = [...prevMetrics.repHistory, completedRep];

  return {
    repCount: completedRep.repNumber,
    goodRepCount:
      prevMetrics.goodRepCount + (completedRep.quality === "good" ? 1 : 0),
    repHistory,
    formScore: computeFormScore(repHistory),
    attempt: clearRepAttempt(attempt.attemptExtremeAngle),
    event: { type: "rep_completed", rep: completedRep },
  };
}

function emitCooldownCue(
  activeViolations: readonly FormViolation[],
  lastCueAtMs: number | null,
  nowMs: number
): {
  readonly event: Extract<TrainerEvent, { type: "form_cue" }> | null;
  readonly nextLastCueAtMs: number | null;
} {
  if (activeViolations.length === 0) {
    return { event: null, nextLastCueAtMs: lastCueAtMs };
  }

  const canEmitCue =
    lastCueAtMs === null || nowMs - lastCueAtMs >= CUE_COOLDOWN_MS;
  if (!canEmitCue) {
    return { event: null, nextLastCueAtMs: lastCueAtMs };
  }

  return {
    event: { type: "form_cue", violation: activeViolations[0] },
    nextLastCueAtMs: nowMs,
  };
}

function stepActiveLostAthlete(
  state: Extract<TrainerSessionState, { status: "active" }>,
  exercise: ExerciseDefinition,
  partialRepHint: string | null,
  partialRepHintUntilMs: number | null,
  nowMs: number
): TrainerStepOutput {
  const lostSinceMs = state.lostSinceMs ?? nowMs;
  const lostMetrics: ActiveWorkoutMetrics = {
    ...state.metrics,
    currentQuality: "good",
    activeViolations: [],
    partialRepHint,
    partialRepHintUntilMs,
    jointAngles: buildEmptyJointAngles(exercise),
  };

  if (nowMs - lostSinceMs >= ACTIVE_LOST_PAUSE_MS) {
    return {
      state: {
        status: "paused",
        exerciseId: state.exerciseId,
        activeSide: state.activeSide,
        pauseReason: "athlete_lost",
        metrics: lostMetrics,
      },
      events: [],
    };
  }

  return {
    state: {
      ...state,
      metrics: lostMetrics,
      smoothedAngles: {},
      lastFrameMs: nowMs,
      lostSinceMs,
    },
    events: [],
  };
}

function stepActive(
  state: Extract<TrainerSessionState, { status: "active" }>,
  athlete: Detection | null,
  nowMs: number,
  minConfidence: number
): TrainerStepOutput {
  const exercise = EXERCISES[state.exerciseId];
  const prevMetrics = state.metrics;

  const hintExpired =
    prevMetrics.partialRepHintUntilMs !== null &&
    nowMs >= prevMetrics.partialRepHintUntilMs;
  const baseHint = hintExpired ? null : prevMetrics.partialRepHint;
  const baseHintUntilMs = hintExpired ? null : prevMetrics.partialRepHintUntilMs;

  if (
    athlete === null ||
    athlete.keypoints === undefined ||
    athlete.keypoints.length !== NUM_POSE_KEYPOINTS
  ) {
    return stepActiveLostAthlete(
      state,
      exercise,
      baseHint,
      baseHintUntilMs,
      nowMs
    );
  }

  const dt =
    state.lastFrameMs === null
      ? 0
      : Math.max(0, Math.min(nowMs - state.lastFrameMs, MAX_FRAME_DELTA_MS));
  const activeDurationMs = prevMetrics.activeDurationMs + dt;

  const detectedSide = detectActiveSide(
    athlete.keypoints,
    exercise,
    state.activeSide,
    minConfidence
  );
  const activeSide: BodySide = detectedSide ?? state.activeSide;
  const measured = measureExerciseJointAngles(
    athlete.keypoints,
    exercise,
    activeSide,
    minConfidence
  );
  const baseSmoothed =
    activeSide === state.activeSide ? state.smoothedAngles : {};
  const { smoothed, jointAngles } = smoothJointAngles(
    baseSmoothed,
    measured,
    ANGLE_EMA_ALPHA
  );

  const primaryAngle = jointAngles[exercise.primaryJoint.id];
  if (primaryAngle === null || primaryAngle === undefined) {
    return {
      state: {
        ...state,
        activeSide,
        metrics: {
          ...prevMetrics,
          activeDurationMs,
          currentQuality: "good",
          activeViolations: [],
          partialRepHint: baseHint,
          partialRepHintUntilMs: baseHintUntilMs,
          jointAngles,
        },
        smoothedAngles: smoothed,
        lastFrameMs: nowMs,
        lostSinceMs: null,
      },
      events: [],
    };
  }

  const prevAttempt: RepAttemptState = {
    repStartMs: prevMetrics.repStartMs,
    repMinAngle: prevMetrics.repMinAngle,
    repMaxAngle: prevMetrics.repMaxAngle,
    repWorstQuality: prevMetrics.repWorstQuality,
    repFeedback: prevMetrics.repFeedback,
    attemptExtremeAngle: prevMetrics.attemptExtremeAngle,
  };

  const transition = advanceRepPhase(
    exercise,
    prevMetrics.repPhase,
    prevAttempt,
    primaryAngle,
    nowMs
  );
  const activeViolations = evaluateRules(
    exercise.rules,
    jointAngles,
    transition.nextPhase
  );
  const currentQuality = qualityFromViolations(activeViolations);

  const repCompleted = transition.completedDurationMs !== null;
  const trackedAttempt =
    transition.nextPhase === "down" || repCompleted
      ? recordAttemptViolations(
          transition.attempt,
          currentQuality,
          activeViolations
        )
      : transition.attempt;

  const events: TrainerEvent[] = [];
  let repCount = prevMetrics.repCount;
  let goodRepCount = prevMetrics.goodRepCount;
  let repHistory = prevMetrics.repHistory;
  let formScore = prevMetrics.formScore;
  let partialRepHint = baseHint;
  let partialRepHintUntilMs = baseHintUntilMs;
  let finalAttempt = trackedAttempt;

  if (transition.completedDurationMs !== null) {
    const completed = finalizeCompletedRep(
      prevMetrics,
      trackedAttempt,
      primaryAngle,
      transition.completedDurationMs,
      nowMs
    );
    repCount = completed.repCount;
    goodRepCount = completed.goodRepCount;
    repHistory = completed.repHistory;
    formScore = completed.formScore;
    partialRepHint = null;
    partialRepHintUntilMs = null;
    finalAttempt = completed.attempt;
    events.push(completed.event);
  } else if (transition.partialRepTriggered) {
    partialRepHint = exercise.partialRepMessage;
    partialRepHintUntilMs = nowMs + PARTIAL_REP_DISPLAY_MS;
    events.push({ type: "partial_rep", message: exercise.partialRepMessage });
  }

  const cue = emitCooldownCue(activeViolations, state.lastCueAtMs, nowMs);
  if (cue.event !== null) {
    events.push(cue.event);
  }

  return {
    state: {
      ...state,
      activeSide,
      metrics: {
        repPhase: transition.nextPhase,
        repCount,
        goodRepCount,
        formScore,
        currentQuality,
        activeViolations,
        partialRepHint,
        partialRepHintUntilMs,
        jointAngles,
        repHistory,
        activeDurationMs,
        ...finalAttempt,
      },
      smoothedAngles: smoothed,
      lastFrameMs: nowMs,
      lostSinceMs: null,
      lastCueAtMs: cue.nextLastCueAtMs,
    },
    events,
  };
}

export function stepTrainerFrame(
  params: StepTrainerFrameParams
): TrainerStepOutput {
  const {
    state,
    athlete,
    frameWidth,
    frameHeight,
    nowMs,
    timing = LIVE_CAMERA_TIMING,
    minConfidence = DEFAULT_KEYPOINT_CONFIDENCE,
  } = params;

  switch (state.status) {
    case "selecting":
    case "paused":
    case "summary":
      return { state, events: [] };
    case "calibrating":
      return stepCalibrating(
        state,
        athlete,
        frameWidth,
        frameHeight,
        nowMs,
        timing,
        minConfidence
      );
    case "countdown":
      return stepCountdown(
        state,
        athlete,
        frameWidth,
        frameHeight,
        nowMs,
        minConfidence
      );
    case "active":
      return stepActive(state, athlete, nowMs, minConfidence);
  }
}
