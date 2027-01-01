import type { ExerciseDefinition } from "../types";

export const SHOULDER_PRESS_EXERCISE: ExerciseDefinition = {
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
};
