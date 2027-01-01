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
    return {
      state: {
        ...state,
        activeSide: baseReport.activeSide,
        readiness: baseReport,
        holdStartMs: null,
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
  let partialRepHint = hintExpired ? null : prevMetrics.partialRepHint;
  let partialRepHintUntilMs = hintExpired
    ? null
    : prevMetrics.partialRepHintUntilMs;

  const hasValidAthlete =
    athlete !== null &&
    athlete.keypoints !== undefined &&
    athlete.keypoints.length === NUM_POSE_KEYPOINTS;

  if (!hasValidAthlete || athlete === null || !athlete.keypoints) {
    const lostSinceMs = state.lostSinceMs ?? nowMs;
    const lostMetrics: ActiveWorkoutMetrics = {
      ...prevMetrics,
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
          partialRepHint,
          partialRepHintUntilMs,
          jointAngles,
        },
        smoothedAngles: smoothed,
        lastFrameMs: nowMs,
        lostSinceMs: null,
      },
      events: [],
    };
  }

  const { down, up, partialThreshold } = exercise.repThresholds;
  let nextPhase: RepPhase = prevMetrics.repPhase;
  let repStartMs = prevMetrics.repStartMs;
  let repMinAngle = prevMetrics.repMinAngle;
  let repMaxAngle = prevMetrics.repMaxAngle;
  let repWorstQuality = prevMetrics.repWorstQuality;
  let repFeedback = [...prevMetrics.repFeedback];
  let attemptExtremeAngle = prevMetrics.attemptExtremeAngle;
  let repCompleted = false;
  let completedDurationMs = 0;
  let partialRepTriggered = false;

  if (exercise.startPhase === "up") {
    if (prevMetrics.repPhase === "idle") {
      if (primaryAngle >= up) {
        nextPhase = "up";
      } else if (primaryAngle <= down) {
        nextPhase = "down";
        repStartMs = nowMs;
        repMinAngle = primaryAngle;
        repMaxAngle = primaryAngle;
        repWorstQuality = "good";
        repFeedback = [];
        attemptExtremeAngle = null;
      }
    } else if (prevMetrics.repPhase === "up") {
      if (primaryAngle <= down) {
        nextPhase = "down";
        repStartMs = nowMs;
        repMinAngle = primaryAngle;
        repMaxAngle = primaryAngle;
        repWorstQuality = "good";
        repFeedback = [];
        attemptExtremeAngle = null;
      } else if (primaryAngle <= partialThreshold) {
        attemptExtremeAngle =
          attemptExtremeAngle === null
            ? primaryAngle
            : Math.min(attemptExtremeAngle, primaryAngle);
      } else if (primaryAngle >= up && attemptExtremeAngle !== null) {
        partialRepTriggered = true;
        attemptExtremeAngle = null;
      }
    } else {
      repMinAngle =
        repMinAngle === null
          ? primaryAngle
          : Math.min(repMinAngle, primaryAngle);
      repMaxAngle =
        repMaxAngle === null
          ? primaryAngle
          : Math.max(repMaxAngle, primaryAngle);

      if (primaryAngle >= up) {
        nextPhase = "up";
        const durationMs = Math.max(0, nowMs - (repStartMs ?? nowMs));
        if (durationMs >= MIN_REP_DURATION_MS) {
          repCompleted = true;
          completedDurationMs = durationMs;
        } else {
          repStartMs = null;
          repMinAngle = null;
          repMaxAngle = null;
          repWorstQuality = "good";
          repFeedback = [];
        }
      }
    }
  } else {
    if (prevMetrics.repPhase === "idle") {
      if (primaryAngle <= down) {
        nextPhase = "down";
        repStartMs = nowMs;
        repMinAngle = primaryAngle;
        repMaxAngle = primaryAngle;
        repWorstQuality = "good";
        repFeedback = [];
        attemptExtremeAngle = null;
      } else if (primaryAngle >= up) {
        nextPhase = "up";
      }
    } else if (prevMetrics.repPhase === "up") {
      if (primaryAngle <= down) {
        nextPhase = "down";
        repStartMs = nowMs;
        repMinAngle = primaryAngle;
        repMaxAngle = primaryAngle;
        repWorstQuality = "good";
        repFeedback = [];
        attemptExtremeAngle = null;
      }
    } else {
      repMinAngle =
        repMinAngle === null
          ? primaryAngle
          : Math.min(repMinAngle, primaryAngle);
      repMaxAngle =
        repMaxAngle === null
          ? primaryAngle
          : Math.max(repMaxAngle, primaryAngle);

      if (primaryAngle >= up) {
        nextPhase = "up";
        attemptExtremeAngle = null;
        const durationMs = Math.max(0, nowMs - (repStartMs ?? nowMs));
        if (durationMs >= MIN_REP_DURATION_MS) {
          repCompleted = true;
          completedDurationMs = durationMs;
        } else {
          repStartMs = null;
          repMinAngle = null;
          repMaxAngle = null;
          repWorstQuality = "good";
          repFeedback = [];
        }
      } else if (primaryAngle >= partialThreshold) {
        attemptExtremeAngle =
          attemptExtremeAngle === null
            ? primaryAngle
            : Math.max(attemptExtremeAngle, primaryAngle);
      } else if (primaryAngle <= down && attemptExtremeAngle !== null) {
        partialRepTriggered = true;
        attemptExtremeAngle = null;
        repStartMs = nowMs;
        repMinAngle = primaryAngle;
        repMaxAngle = primaryAngle;
        repWorstQuality = "good";
        repFeedback = [];
      }
    }
  }

  const activeViolations = evaluateRules(exercise.rules, jointAngles, nextPhase);
  const currentQuality = qualityFromViolations(activeViolations);

  if (nextPhase === "down" || repCompleted) {
    repWorstQuality = worseQuality(repWorstQuality, currentQuality);
    for (const violation of activeViolations) {
      if (!repFeedback.includes(violation.message)) {
        repFeedback.push(violation.message);
      }
    }
  }

  const events: TrainerEvent[] = [];
  let repCount = prevMetrics.repCount;
  let goodRepCount = prevMetrics.goodRepCount;
  let repHistory = prevMetrics.repHistory;
  let formScore = prevMetrics.formScore;

  if (repCompleted) {
    const completedRep: RepRecord = {
      repNumber: prevMetrics.repCount + 1,
      quality: repWorstQuality,
      minPrimaryAngle: Math.round(
        Math.min(repMinAngle ?? primaryAngle, primaryAngle)
      ),
      maxPrimaryAngle: Math.round(
        Math.max(repMaxAngle ?? primaryAngle, primaryAngle)
      ),
      durationMs: completedDurationMs,
      completedAtMs: nowMs,
      feedback: repFeedback,
    };

    repCount = completedRep.repNumber;
    goodRepCount =
      prevMetrics.goodRepCount + (completedRep.quality === "good" ? 1 : 0);
    repHistory = [...prevMetrics.repHistory, completedRep];
    formScore = computeFormScore(repHistory);
    partialRepHint = null;
    partialRepHintUntilMs = null;

    repStartMs = null;
    repMinAngle = null;
    repMaxAngle = null;
    repWorstQuality = "good";
    repFeedback = [];

    events.push({ type: "rep_completed", rep: completedRep });
  } else if (partialRepTriggered) {
    partialRepHint = exercise.partialRepMessage;
    partialRepHintUntilMs = nowMs + PARTIAL_REP_DISPLAY_MS;
    events.push({ type: "partial_rep", message: exercise.partialRepMessage });
  }

  let nextLastCueAtMs = state.lastCueAtMs;
  if (activeViolations.length > 0) {
    const canEmitCue =
      state.lastCueAtMs === null || nowMs - state.lastCueAtMs >= CUE_COOLDOWN_MS;
    if (canEmitCue) {
      events.push({ type: "form_cue", violation: activeViolations[0] });
      nextLastCueAtMs = nowMs;
    }
  }

  return {
    state: {
      ...state,
      activeSide,
      metrics: {
        repPhase: nextPhase,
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
        repStartMs,
        repMinAngle,
        repMaxAngle,
        repWorstQuality,
        repFeedback,
        attemptExtremeAngle,
      },
      smoothedAngles: smoothed,
      lastFrameMs: nowMs,
      lostSinceMs: null,
      lastCueAtMs: nextLastCueAtMs,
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
