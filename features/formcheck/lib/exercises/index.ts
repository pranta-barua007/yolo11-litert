import { DEFAULT_KEYPOINT_CONFIDENCE } from "@/lib/yolo/constants";
import type { Keypoint, Point2D } from "@/lib/yolo/types";
import type {
  BodySide,
  ExerciseDefinition,
  ExerciseId,
  SymmetricJointDef,
} from "../types";
import { PUSHUP_EXERCISE } from "./pushup";
import { SHOULDER_PRESS_EXERCISE } from "./shoulder-press";
import { SQUAT_EXERCISE } from "./squat";

export const EXERCISES: Readonly<Record<ExerciseId, ExerciseDefinition>> = {
  squat: SQUAT_EXERCISE,
  pushup: PUSHUP_EXERCISE,
  shoulder_press: SHOULDER_PRESS_EXERCISE,
};

export const EXERCISE_LIST: readonly ExerciseDefinition[] = [
  SQUAT_EXERCISE,
  PUSHUP_EXERCISE,
  SHOULDER_PRESS_EXERCISE,
];

export function getExerciseJoints(
  exercise: ExerciseDefinition
): readonly SymmetricJointDef[] {
  return [exercise.primaryJoint, ...exercise.secondaryJoints];
}

export function getJointIndices(
  joint: SymmetricJointDef,
  side: BodySide
): readonly [number, number, number] {
  return side === "left" ? joint.left : joint.right;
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

  const cos = Math.min(
    1,
    Math.max(-1, (bax * bcx + bay * bcy) / (magA * magC))
  );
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

export function measureExerciseJointAngles(
  keypoints: readonly Keypoint[] | undefined,
  exercise: ExerciseDefinition,
  side: BodySide,
  minConfidence = DEFAULT_KEYPOINT_CONFIDENCE
): Record<string, number | null> {
  const angles: Record<string, number | null> = {};

  for (const joint of getExerciseJoints(exercise)) {
    angles[joint.id] = getJointAngle(
      keypoints,
      getJointIndices(joint, side),
      minConfidence
    );
  }

  return angles;
}
