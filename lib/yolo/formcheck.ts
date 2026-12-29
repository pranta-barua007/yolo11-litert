import { DEFAULT_KEYPOINT_CONFIDENCE } from "./constants";
import type { AngleAnnotation, Keypoint, Point2D } from "./types";

export type ExerciseId = "squat" | "pushup" | "shoulder_press";

export type RepPhase = "idle" | "up" | "down";

export type FormQuality = "good" | "warning" | "bad";

export interface JointDefinition {
  id: string;
  label: string;
  indices: readonly [number, number, number];
}

export interface FormRule {
  joint: string;
  phase: "any" | "up" | "down";
  minAngle?: number;
  maxAngle?: number;
  severity: Exclude<FormQuality, "good">;
  message: string;
}

export interface ExerciseDefinition {
  id: ExerciseId;
  name: string;
  description: string;
  primaryJoint: JointDefinition;
  secondaryJoints: readonly JointDefinition[];
  repThresholds: {
    down: number;
    up: number;
  };
  rules: readonly FormRule[];
}

export interface FormViolation {
  joint: string;
  severity: Exclude<FormQuality, "good">;
  message: string;
  angleDeg: number;
}

export interface RepRecord {
  repNumber: number;
  quality: FormQuality;
  minPrimaryAngle: number;
  maxPrimaryAngle: number;
  durationMs: number;
  completedAtMs: number;
  feedback: string[];
}

export interface FormCheckSessionState {
  phase: RepPhase;
  repCount: number;
  goodRepCount: number;
  formScore: number;
  currentQuality: FormQuality;
  activeViolations: FormViolation[];
  jointAngles: Record<string, number | null>;
  repHistory: RepRecord[];
  repStartMs: number | null;
  repMinAngle: number | null;
  repMaxAngle: number | null;
  repWorstQuality: FormQuality;
  repFeedback: string[];
}

export const EXERCISES: Record<ExerciseId, ExerciseDefinition> = {
  squat: {
    id: "squat",
    name: "Squat",
    description: "Tracks knee depth and torso lean during bodyweight squats.",
    primaryJoint: {
      id: "left_knee",
      label: "Left Knee",
      indices: [11, 13, 15],
    },
    secondaryJoints: [
      {
        id: "right_knee",
        label: "Right Knee",
        indices: [12, 14, 16],
      },
      {
        id: "left_hip",
        label: "Left Hip",
        indices: [5, 11, 13],
      },
    ],
    repThresholds: {
      down: 100,
      up: 160,
    },
    rules: [
      {
        joint: "left_knee",
        phase: "down",
        minAngle: 60,
        severity: "bad",
        message: "Too deep. Stop at parallel to protect your knees.",
      },
      {
        joint: "left_hip",
        phase: "down",
        minAngle: 70,
        severity: "warning",
        message: "Keep your chest up. Avoid leaning too far forward.",
      },
    ],
  },
  pushup: {
    id: "pushup",
    name: "Push-up",
    description: "Tracks elbow flexion depth and lockout during push-ups.",
    primaryJoint: {
      id: "left_elbow",
      label: "Left Elbow",
      indices: [5, 7, 9],
    },
    secondaryJoints: [
      {
        id: "right_elbow",
        label: "Right Elbow",
        indices: [6, 8, 10],
      },
    ],
    repThresholds: {
      down: 100,
      up: 155,
    },
    rules: [
      {
        joint: "left_elbow",
        phase: "down",
        minAngle: 50,
        severity: "warning",
        message: "Elbows too tight. Stop around 90°.",
      },
    ],
  },
  shoulder_press: {
    id: "shoulder_press",
    name: "Shoulder Press",
    description: "Tracks elbow drive and full overhead shoulder extension.",
    primaryJoint: {
      id: "left_elbow",
      label: "Left Elbow",
      indices: [5, 7, 9],
    },
    secondaryJoints: [
      {
        id: "right_elbow",
        label: "Right Elbow",
        indices: [6, 8, 10],
      },
      {
        id: "left_shoulder",
        label: "Left Shoulder",
        indices: [7, 5, 11],
      },
    ],
    repThresholds: {
      down: 100,
      up: 160,
    },
    rules: [
      {
        joint: "left_shoulder",
        phase: "up",
        minAngle: 140,
        severity: "warning",
        message: "Press arms overhead toward full extension.",
      },
    ],
  },
};

export const EXERCISE_LIST: readonly ExerciseDefinition[] = [
  EXERCISES.squat,
  EXERCISES.pushup,
  EXERCISES.shoulder_press,
];

const QUALITY_RANK: Record<FormQuality, number> = {
  good: 0,
  warning: 1,
  bad: 2,
};

const QUALITY_SCORE: Record<FormQuality, number> = {
  good: 100,
  warning: 65,
  bad: 25,
};

function worseQuality(a: FormQuality, b: FormQuality): FormQuality {
  return QUALITY_RANK[b] > QUALITY_RANK[a] ? b : a;
}

export function computeJointAngle(
  a: Point2D,
  b: Point2D,
  c: Point2D
): number {
  const bax = a.x - b.x;
  const bay = a.y - b.y;
  const bcx = c.x - b.x;
  const bcy = c.y - b.y;

  const magA = Math.hypot(bax, bay);
  const magC = Math.hypot(bcx, bcy);
  if (magA === 0 || magC === 0) return 0;

  const cos = Math.min(1, Math.max(-1, (bax * bcx + bay * bcy) / (magA * magC)));
  return (Math.acos(cos) * 180) / Math.PI;
}

export function getJointAngle(
  keypoints: readonly Keypoint[] | undefined,
  indices: readonly [number, number, number],
  minConfidence = DEFAULT_KEYPOINT_CONFIDENCE
): number | null {
  if (!keypoints) return null;

  const kpA = keypoints[indices[0]];
  const kpB = keypoints[indices[1]];
  const kpC = keypoints[indices[2]];
  if (!kpA || !kpB || !kpC) return null;

  if (
    kpA.score < minConfidence ||
    kpB.score < minConfidence ||
    kpC.score < minConfidence
  ) {
    return null;
  }

  return computeJointAngle(kpA, kpB, kpC);
}

function evaluateRules(
  rules: readonly FormRule[],
  jointAngles: Record<string, number | null>,
  phase: RepPhase
): FormViolation[] {
  const violations: FormViolation[] = [];

  for (const rule of rules) {
    if (rule.phase !== "any" && rule.phase !== phase) continue;

    const angle = jointAngles[rule.joint];
    if (angle === null || angle === undefined) continue;

    const violatedMin =
      rule.minAngle !== undefined && angle < rule.minAngle;
    const violatedMax =
      rule.maxAngle !== undefined && angle > rule.maxAngle;

    if (violatedMin || violatedMax) {
      violations.push({
        joint: rule.joint,
        severity: rule.severity,
        message: rule.message,
        angleDeg: angle,
      });
    }
  }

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

function computeFormScore(history: readonly RepRecord[]): number {
  if (history.length === 0) return 100;
  let total = 0;
  for (const rep of history) {
    total += QUALITY_SCORE[rep.quality];
  }
  return Math.round(total / history.length);
}

export function createInitialSessionState(): FormCheckSessionState {
  return {
    phase: "idle",
    repCount: 0,
    goodRepCount: 0,
    formScore: 100,
    currentQuality: "good",
    activeViolations: [],
    jointAngles: {},
    repHistory: [],
    repStartMs: null,
    repMinAngle: null,
    repMaxAngle: null,
    repWorstQuality: "good",
    repFeedback: [],
  };
}

export function stepFormCheckSession(
  prevState: FormCheckSessionState,
  keypoints: readonly Keypoint[] | undefined,
  exercise: ExerciseDefinition,
  nowMs: number,
  minConfidence = DEFAULT_KEYPOINT_CONFIDENCE
): FormCheckSessionState {
  const joints = [exercise.primaryJoint, ...exercise.secondaryJoints];
  const jointAngles: Record<string, number | null> = {};

  for (const joint of joints) {
    jointAngles[joint.id] = getJointAngle(
      keypoints,
      joint.indices,
      minConfidence
    );
  }

  const primaryAngle = jointAngles[exercise.primaryJoint.id];
  if (primaryAngle === null) {
    return {
      ...prevState,
      currentQuality: "good",
      activeViolations: [],
      jointAngles,
    };
  }

  const { down, up } = exercise.repThresholds;
  let nextPhase: RepPhase = prevState.phase;
  let repCompleted = false;
  let repStartMs = prevState.repStartMs;
  let repMinAngle = prevState.repMinAngle;
  let repMaxAngle = prevState.repMaxAngle;
  let repWorstQuality = prevState.repWorstQuality;
  let repFeedback = [...prevState.repFeedback];

  if (prevState.phase === "idle") {
    if (primaryAngle >= up) {
      nextPhase = "up";
    } else if (primaryAngle <= down) {
      nextPhase = "down";
      repStartMs = nowMs;
      repMinAngle = primaryAngle;
      repMaxAngle = primaryAngle;
      repWorstQuality = "good";
      repFeedback = [];
    }
  } else if (prevState.phase === "up") {
    if (primaryAngle <= down) {
      nextPhase = "down";
      repStartMs = nowMs;
      repMinAngle = primaryAngle;
      repMaxAngle = primaryAngle;
      repWorstQuality = "good";
      repFeedback = [];
    }
  } else if (prevState.phase === "down") {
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
      repCompleted = true;
    }
  }

  const activeViolations = evaluateRules(
    exercise.rules,
    jointAngles,
    nextPhase
  );
  const currentQuality = qualityFromViolations(activeViolations);

  if (nextPhase === "down" || repCompleted) {
    repWorstQuality = worseQuality(repWorstQuality, currentQuality);
    for (const violation of activeViolations) {
      if (!repFeedback.includes(violation.message)) {
        repFeedback.push(violation.message);
      }
    }
  }

  if (repCompleted) {
    const repNumber = prevState.repCount + 1;
    const completedRep: RepRecord = {
      repNumber,
      quality: repWorstQuality,
      minPrimaryAngle: Math.round(repMinAngle ?? primaryAngle),
      maxPrimaryAngle: Math.round(
        Math.max(repMaxAngle ?? primaryAngle, primaryAngle)
      ),
      durationMs: Math.max(0, nowMs - (repStartMs ?? nowMs)),
      completedAtMs: nowMs,
      feedback: repFeedback,
    };

    const repHistory = [...prevState.repHistory, completedRep];
    const goodRepCount =
      prevState.goodRepCount + (completedRep.quality === "good" ? 1 : 0);

    return {
      phase: nextPhase,
      repCount: repNumber,
      goodRepCount,
      formScore: computeFormScore(repHistory),
      currentQuality,
      activeViolations,
      jointAngles,
      repHistory,
      repStartMs: null,
      repMinAngle: null,
      repMaxAngle: null,
      repWorstQuality: "good",
      repFeedback: [],
    };
  }

  return {
    ...prevState,
    phase: nextPhase,
    currentQuality,
    activeViolations,
    jointAngles,
    repStartMs,
    repMinAngle,
    repMaxAngle,
    repWorstQuality,
    repFeedback,
  };
}

export interface BuildAngleAnnotationsOptions {
  minConfidence?: number;
  phase?: RepPhase;
}

export function buildAngleAnnotations(
  keypoints: readonly Keypoint[] | undefined,
  exercise: ExerciseDefinition,
  options: BuildAngleAnnotationsOptions = {}
): AngleAnnotation[] {
  if (!keypoints) return [];

  const { minConfidence = DEFAULT_KEYPOINT_CONFIDENCE, phase = "idle" } =
    options;
  const joints = [exercise.primaryJoint, ...exercise.secondaryJoints];
  const jointAngles: Record<string, number | null> = {};

  for (const joint of joints) {
    jointAngles[joint.id] = getJointAngle(
      keypoints,
      joint.indices,
      minConfidence
    );
  }

  const violations = evaluateRules(exercise.rules, jointAngles, phase);
  const violationByJoint = new Map<string, Exclude<FormQuality, "good">>();
  for (const violation of violations) {
    const existing = violationByJoint.get(violation.joint);
    if (!existing || QUALITY_RANK[violation.severity] > QUALITY_RANK[existing]) {
      violationByJoint.set(violation.joint, violation.severity);
    }
  }

  const annotations: AngleAnnotation[] = [];

  for (let i = 0; i < joints.length; i++) {
    const joint = joints[i];
    const angleDeg = jointAngles[joint.id];
    if (angleDeg === null) continue;

    const kpA = keypoints[joint.indices[0]];
    const kpB = keypoints[joint.indices[1]];
    const kpC = keypoints[joint.indices[2]];
    if (!kpA || !kpB || !kpC) continue;

    const severity = violationByJoint.get(joint.id);
    const color =
      severity === "bad"
        ? "#ef4444"
        : severity === "warning"
          ? "#f59e0b"
          : i === 0
            ? "#10b981"
            : "#38bdf8";

    annotations.push({
      a: { x: kpA.x, y: kpA.y },
      vertex: { x: kpB.x, y: kpB.y },
      c: { x: kpC.x, y: kpC.y },
      angleDeg,
      label: `${Math.round(angleDeg)}°`,
      color,
    });
  }

  return annotations;
}
