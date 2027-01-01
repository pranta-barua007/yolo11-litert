import { DEFAULT_KEYPOINT_CONFIDENCE } from "@/lib/yolo/constants";
import type { Keypoint, Point2D } from "@/lib/yolo/types";
import type {
  BodySide,
  ExerciseDefinition,
  ExerciseId,
  SymmetricJointDef,
} from "./types";

export const EXERCISES: Readonly<Record<ExerciseId, ExerciseDefinition>> = {
  squat: {
    id: "squat",
    name: "Squat",
    targetMuscles: "Quads, Glutes, Core",
    description:
      "Tracks knee depth and torso posture during bodyweight squats.",
    orientation: "vertical",
    minBoxSpanRatio: 0.4,
    startPhase: "up",
    guide: {
      cameraAngle: "side",
      cameraPlacement:
        "Position the camera to your left or right side at hip height.",
      distanceHint:
        "Stand 2 to 3 meters back so your full body from shoulders to ankles stays inside the frame.",
      startCue: "Stand tall with feet shoulder-width apart and knees straight.",
      bottomCue:
        "Sit back until your thighs reach at least parallel while keeping your chest up.",
      focusPoints: [
        "Auto-detects your clearer left or right profile.",
        "Full-depth squats below parallel are rewarded, not penalized.",
        "Keep your chest proud so your torso stays upright at the bottom.",
      ],
    },
    primaryJoint: {
      id: "knee",
      label: "Knee",
      left: [11, 13, 15],
      right: [12, 14, 16],
    },
    secondaryJoints: [
      {
        id: "hip",
        label: "Hip",
        left: [5, 11, 13],
        right: [6, 12, 14],
      },
    ],
    requiredKeypoints: {
      left: [5, 11, 13, 15],
      right: [6, 12, 14, 16],
    },
    startPose: [
      {
        jointId: "knee",
        minAngle: 155,
        instruction: "Stand tall with your knees straight to begin.",
      },
      {
        jointId: "hip",
        minAngle: 150,
        instruction: "Stand upright with your chest tall before squatting.",
      },
    ],
    repThresholds: {
      down: 100,
      up: 155,
      partialThreshold: 135,
    },
    partialRepMessage: "Go lower to hit parallel depth.",
    rules: [
      {
        joint: "hip",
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
    targetMuscles: "Chest, Triceps, Core",
    description:
      "Tracks elbow flexion depth and straight plank alignment during push-ups.",
    orientation: "horizontal",
    minBoxSpanRatio: 0.4,
    startPhase: "up",
    guide: {
      cameraAngle: "side",
      cameraPlacement:
        "Place the camera low to the floor on your left or right side.",
      distanceHint:
        "Move back until your entire body from hands to ankles fits horizontally in frame.",
      startCue: "Hold a straight high plank with arms extended and core braced.",
      bottomCue:
        "Lower your chest toward the floor until elbows bend past 100° while keeping your hips level.",
      focusPoints: [
        "Keep shoulders, hips, and ankles aligned in a straight plank.",
        "Control the bottom of each rep instead of collapsing.",
        "Press all the way back to straight arms between reps.",
      ],
    },
    primaryJoint: {
      id: "elbow",
      label: "Elbow",
      left: [5, 7, 9],
      right: [6, 8, 10],
    },
    secondaryJoints: [
      {
        id: "body_line",
        label: "Body Line",
        left: [5, 11, 15],
        right: [6, 12, 16],
      },
    ],
    requiredKeypoints: {
      left: [5, 7, 9, 11, 15],
      right: [6, 8, 10, 12, 16],
    },
    startPose: [
      {
        jointId: "body_line",
        minAngle: 155,
        instruction:
          "Hold a straight plank with hips aligned between shoulders and ankles.",
      },
      {
        jointId: "elbow",
        minAngle: 150,
        instruction: "Lock out your arms in a high plank position to begin.",
      },
    ],
    repThresholds: {
      down: 100,
      up: 150,
      partialThreshold: 135,
    },
    partialRepMessage: "Lower your chest closer to the floor.",
    rules: [
      {
        joint: "body_line",
        phase: "any",
        minAngle: 155,
        severity: "warning",
        message: "Brace your core and keep your hips level.",
      },
      {
        joint: "elbow",
        phase: "down",
        minAngle: 45,
        severity: "warning",
        message: "Control the bottom of each rep.",
      },
    ],
  },
  shoulder_press: {
    id: "shoulder_press",
    name: "Shoulder Press",
    targetMuscles: "Shoulders, Triceps, Core",
    description:
      "Tracks elbow drive, full overhead lockout, and upright torso control.",
    orientation: "vertical",
    minBoxSpanRatio: 0.35,
    startPhase: "down",
    guide: {
      cameraAngle: "front_or_45",
      cameraPlacement:
        "Face the camera directly or angle 45° at chest height with space above your head.",
      distanceHint:
        "Leave clear overhead headroom so your wrists stay inside the frame at full lockout.",
      startCue:
        "Stand upright with hands in the shoulder rack position and elbows bent.",
      bottomCue:
        "Press straight overhead to full elbow and shoulder lockout, then return to shoulder level.",
      focusPoints: [
        "Auto-tracks whichever arm is more clearly visible.",
        "Finish every rep pressed straight overhead, not forward.",
        "Keep your ribs stacked over your hips without leaning back.",
      ],
    },
    primaryJoint: {
      id: "elbow",
      label: "Elbow",
      left: [5, 7, 9],
      right: [6, 8, 10],
    },
    secondaryJoints: [
      {
        id: "shoulder",
        label: "Shoulder",
        left: [7, 5, 11],
        right: [8, 6, 12],
      },
      {
        id: "hip",
        label: "Hip",
        left: [5, 11, 13],
        right: [6, 12, 14],
      },
    ],
    requiredKeypoints: {
      left: [5, 7, 9, 11, 13],
      right: [6, 8, 10, 12, 14],
    },
    startPose: [
      {
        jointId: "hip",
        minAngle: 150,
        instruction: "Stand tall with your torso upright and core braced.",
      },
      {
        jointId: "elbow",
        maxAngle: 115,
        instruction:
          "Bring your hands to shoulder height in the rack position to begin.",
      },
    ],
    repThresholds: {
      down: 105,
      up: 155,
      partialThreshold: 130,
    },
    partialRepMessage: "Press all the way overhead to full lockout.",
    rules: [
      {
        joint: "shoulder",
        phase: "up",
        minAngle: 145,
        severity: "warning",
        message: "Press arms fully overhead.",
      },
      {
        joint: "hip",
        phase: "any",
        minAngle: 150,
        severity: "warning",
        message: "Brace your core and avoid leaning back.",
      },
    ],
  },
};

export const EXERCISE_LIST: readonly ExerciseDefinition[] = [
  EXERCISES.squat,
  EXERCISES.pushup,
  EXERCISES.shoulder_press,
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
