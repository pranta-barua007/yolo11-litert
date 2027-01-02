import type { Detection } from "@/lib/yolo/types";

export type ExerciseId = "squat" | "pushup" | "shoulder_press";

export type BodySide = "left" | "right";

export type CameraAngle = "side" | "front_or_45";

export type BodyOrientation = "vertical" | "horizontal";

export type RepPhase = "idle" | "up" | "down";

export type FormQuality = "good" | "warning" | "bad";

export type FormSeverity = Exclude<FormQuality, "good">;

export type AudioMode = "chimes" | "voice" | "muted";

export type PauseReason = "manual" | "athlete_lost" | "camera_stopped";

export type BoundingBox = readonly [number, number, number, number];

export interface SessionTimingConfig {
  readonly holdMs: number;
  readonly countdownSeconds: number;
  readonly promptDwellMs: number;
}

export interface SymmetricJointDef {
  readonly id: string;
  readonly label: string;
  readonly left: readonly [number, number, number];
  readonly right: readonly [number, number, number];
}

export interface StartPoseRequirement {
  readonly jointId: string;
  readonly minAngle?: number;
  readonly maxAngle?: number;
  readonly instruction: string;
}

export type FormRuleBounds =
  | { readonly minAngle: number; readonly maxAngle?: number }
  | { readonly minAngle?: number; readonly maxAngle: number };

export type FormRule = FormRuleBounds & {
  readonly joint: string;
  readonly phase: "any" | "up" | "down";
  readonly severity: FormSeverity;
  readonly message: string;
};

export interface ExerciseGuide {
  readonly cameraAngle: CameraAngle;
  readonly cameraPlacement: string;
  readonly distanceHint: string;
  readonly startCue: string;
  readonly bottomCue: string;
  readonly focusPoints: readonly string[];
}

export interface RepThresholds {
  readonly down: number;
  readonly up: number;
  readonly partialThreshold: number;
}

export interface ExerciseDefinition {
  readonly id: ExerciseId;
  readonly name: string;
  readonly targetMuscles: string;
  readonly description: string;
  readonly orientation: BodyOrientation;
  readonly minBoxSpanRatio: number;
  readonly startPhase: "up" | "down";
  readonly guide: ExerciseGuide;
  readonly primaryJoint: SymmetricJointDef;
  readonly secondaryJoints: readonly SymmetricJointDef[];
  readonly requiredKeypoints: {
    readonly left: readonly number[];
    readonly right: readonly number[];
  };
  readonly startPose: readonly StartPoseRequirement[];
  readonly repThresholds: RepThresholds;
  readonly partialRepMessage: string;
  readonly rules: readonly FormRule[];
}

export interface TrackedAthleteState {
  readonly lockedBox: BoundingBox | null;
  readonly missedFrames: number;
}

export interface AthleteMatchResult {
  readonly athlete: Detection | null;
  readonly bystanders: readonly Detection[];
  readonly bystanderCount: number;
  readonly nextState: TrackedAthleteState;
}

export type ReadinessCheckId =
  | "athlete_detected"
  | "framing"
  | "joints_visible"
  | "starting_posture";

export interface ReadinessCheckItem {
  readonly id: ReadinessCheckId;
  readonly label: string;
  readonly passed: boolean;
  readonly guidance: string;
}

export interface ReadinessReport {
  readonly isReady: boolean;
  readonly activeSide: BodySide | null;
  readonly checks: readonly ReadinessCheckItem[];
  readonly primaryPrompt: string;
  readonly holdProgress: number;
}

export interface FormViolation {
  readonly joint: string;
  readonly severity: FormSeverity;
  readonly message: string;
  readonly angleDeg: number;
}

export interface RepRecord {
  readonly repNumber: number;
  readonly quality: FormQuality;
  readonly minPrimaryAngle: number;
  readonly maxPrimaryAngle: number;
  readonly durationMs: number;
  readonly completedAtMs: number;
  readonly feedback: readonly string[];
}

export type TrainerEvent =
  | { readonly type: "ready_locked" }
  | { readonly type: "countdown_tick"; readonly secondsLeft: number }
  | { readonly type: "set_started" }
  | { readonly type: "rep_completed"; readonly rep: RepRecord }
  | { readonly type: "partial_rep"; readonly message: string }
  | { readonly type: "form_cue"; readonly violation: FormViolation }
  | {
      readonly type: "set_finished";
      readonly repCount: number;
      readonly formScore: number;
    };

export interface ActiveWorkoutMetrics {
  readonly repPhase: RepPhase;
  readonly repCount: number;
  readonly goodRepCount: number;
  readonly formScore: number;
  readonly currentQuality: FormQuality;
  readonly activeViolations: readonly FormViolation[];
  readonly partialRepHint: string | null;
  readonly partialRepHintUntilMs: number | null;
  readonly jointAngles: Readonly<Record<string, number | null>>;
  readonly repHistory: readonly RepRecord[];
  readonly activeDurationMs: number;
  readonly repStartMs: number | null;
  readonly repMinAngle: number | null;
  readonly repMaxAngle: number | null;
  readonly repWorstQuality: FormQuality;
  readonly repFeedback: readonly string[];
  readonly attemptExtremeAngle: number | null;
}

export type TrainerSessionState =
  | {
      readonly status: "selecting";
    }
  | {
      readonly status: "calibrating";
      readonly exerciseId: ExerciseId;
      readonly activeSide: BodySide | null;
      readonly readiness: ReadinessReport;
      readonly holdStartMs: number | null;
      readonly promptChangedAtMs: number | null;
      readonly smoothedAngles: Readonly<Record<string, number>>;
      readonly resumeMetrics: ActiveWorkoutMetrics | null;
    }
  | {
      readonly status: "countdown";
      readonly exerciseId: ExerciseId;
      readonly activeSide: BodySide;
      readonly readiness: ReadinessReport;
      readonly countdownStartedAtMs: number;
      readonly countdownTotalSeconds: number;
      readonly secondsRemaining: number;
      readonly smoothedAngles: Readonly<Record<string, number>>;
      readonly resumeMetrics: ActiveWorkoutMetrics | null;
    }
  | {
      readonly status: "active";
      readonly exerciseId: ExerciseId;
      readonly activeSide: BodySide;
      readonly metrics: ActiveWorkoutMetrics;
      readonly smoothedAngles: Readonly<Record<string, number>>;
      readonly lastFrameMs: number | null;
      readonly lostSinceMs: number | null;
      readonly lastCueAtMs: number | null;
    }
  | {
      readonly status: "paused";
      readonly exerciseId: ExerciseId;
      readonly activeSide: BodySide | null;
      readonly pauseReason: PauseReason;
      readonly metrics: ActiveWorkoutMetrics;
    }
  | {
      readonly status: "summary";
      readonly exerciseId: ExerciseId;
      readonly activeSide: BodySide | null;
      readonly metrics: ActiveWorkoutMetrics;
    };

export interface TrainerStepOutput {
  readonly state: TrainerSessionState;
  readonly events: readonly TrainerEvent[];
}
