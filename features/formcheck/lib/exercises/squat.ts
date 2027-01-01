import type { ExerciseDefinition } from "../types";

export const SQUAT_EXERCISE: ExerciseDefinition = {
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
};
