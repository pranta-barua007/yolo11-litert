import type { ExerciseDefinition } from "../types";

export const PUSHUP_EXERCISE: ExerciseDefinition = {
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
};
