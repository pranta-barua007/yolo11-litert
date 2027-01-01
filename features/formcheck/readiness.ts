import { COCO_KEYPOINT_NAMES } from "@/lib/yolo/coco-classes";
import {
  DEFAULT_KEYPOINT_CONFIDENCE,
  NUM_POSE_KEYPOINTS,
} from "@/lib/yolo/constants";
import type { Detection, Keypoint } from "@/lib/yolo/types";
import { FRAME_EDGE_MARGIN_RATIO, SIDE_HYSTERESIS_MARGIN } from "./constants";
import { measureExerciseJointAngles } from "./exercises";
import type {
  BodySide,
  ExerciseDefinition,
  ReadinessCheckItem,
  ReadinessReport,
} from "./types";

export interface EvaluateReadinessParams {
  readonly athlete: Detection | null;
  readonly exercise: ExerciseDefinition;
  readonly frameWidth: number;
  readonly frameHeight: number;
  readonly previousSide: BodySide | null;
  readonly jointAngles?: Readonly<Record<string, number | null>>;
  readonly holdProgress?: number;
  readonly minConfidence?: number;
}

function meanConfidence(
  keypoints: readonly Keypoint[],
  indices: readonly number[]
): number {
  if (indices.length === 0) return 0;

  let total = 0;
  for (const idx of indices) {
    total += keypoints[idx]?.score ?? 0;
  }
  return total / indices.length;
}

function formatNameList(names: readonly string[]): string {
  if (names.length === 0) return "";
  if (names.length === 1) return names[0];
  if (names.length === 2) return `${names[0]} and ${names[1]}`;
  return `${names.slice(0, -1).join(", ")}, and ${names[names.length - 1]}`;
}

export function detectActiveSide(
  keypoints: readonly Keypoint[] | undefined,
  exercise: ExerciseDefinition,
  previousSide: BodySide | null,
  minConfidence = DEFAULT_KEYPOINT_CONFIDENCE
): BodySide | null {
  if (!keypoints || keypoints.length < NUM_POSE_KEYPOINTS) {
    return null;
  }

  const leftMean = meanConfidence(keypoints, exercise.requiredKeypoints.left);
  const rightMean = meanConfidence(keypoints, exercise.requiredKeypoints.right);

  if (leftMean <= 0 && rightMean <= 0) {
    return null;
  }

  const leftHasAny = exercise.requiredKeypoints.left.some(
    (idx) => (keypoints[idx]?.score ?? 0) >= minConfidence
  );
  const rightHasAny = exercise.requiredKeypoints.right.some(
    (idx) => (keypoints[idx]?.score ?? 0) >= minConfidence
  );

  if (!leftHasAny && !rightHasAny) {
    return previousSide ?? (rightMean > leftMean ? "right" : "left");
  }

  if (previousSide === "left") {
    return rightMean > leftMean + SIDE_HYSTERESIS_MARGIN ? "right" : "left";
  }

  if (previousSide === "right") {
    return leftMean > rightMean + SIDE_HYSTERESIS_MARGIN ? "left" : "right";
  }

  return rightMean > leftMean ? "right" : "left";
}

export function evaluateReadiness(
  params: EvaluateReadinessParams
): ReadinessReport {
  const {
    athlete,
    exercise,
    frameWidth,
    frameHeight,
    previousSide,
    jointAngles,
    holdProgress = 0,
    minConfidence = DEFAULT_KEYPOINT_CONFIDENCE,
  } = params;

  const hasValidAthlete =
    athlete !== null &&
    athlete.keypoints !== undefined &&
    athlete.keypoints.length === NUM_POSE_KEYPOINTS;

  if (!hasValidAthlete || athlete === null || !athlete.keypoints) {
    const checks: readonly ReadinessCheckItem[] = [
      {
        id: "athlete_detected",
        label: "Athlete detected",
        passed: false,
        guidance: "Step into view so the camera can lock onto you.",
      },
      {
        id: "framing",
        label: "Framing",
        passed: false,
        guidance: exercise.guide.distanceHint,
      },
      {
        id: "joints_visible",
        label: "Key joints visible",
        passed: false,
        guidance: "Move into view so your key joints are clearly tracked.",
      },
      {
        id: "starting_posture",
        label: "Starting posture",
        passed: false,
        guidance: exercise.guide.startCue,
      },
    ];

    return {
      isReady: false,
      activeSide: null,
      checks,
      primaryPrompt: checks[0].guidance,
      holdProgress: 0,
    };
  }

  const keypoints = athlete.keypoints;
  const activeSide = detectActiveSide(
    keypoints,
    exercise,
    previousSide,
    minConfidence
  );
  const requiredIndices =
    activeSide !== null ? exercise.requiredKeypoints[activeSide] : [];

  const athleteCheck: ReadinessCheckItem = {
    id: "athlete_detected",
    label: "Athlete detected",
    passed: true,
    guidance: "Athlete locked in frame.",
  };

  const [, , boxW, boxH] = athlete.box;
  const spanRatio =
    exercise.orientation === "horizontal"
      ? frameWidth > 0
        ? boxW / frameWidth
        : 0
      : frameHeight > 0
        ? boxH / frameHeight
        : 0;

  const marginX = frameWidth * FRAME_EDGE_MARGIN_RATIO;
  const marginY = frameHeight * FRAME_EDGE_MARGIN_RATIO;
  const hasClippedJoint =
    frameWidth > 0 &&
    frameHeight > 0 &&
    requiredIndices.some((idx) => {
      const kp = keypoints[idx];
      if (!kp || kp.score < minConfidence) return false;
      return (
        kp.x < marginX ||
        kp.x > frameWidth - marginX ||
        kp.y < marginY ||
        kp.y > frameHeight - marginY
      );
    });

  let framingCheck: ReadinessCheckItem;
  if (spanRatio < exercise.minBoxSpanRatio) {
    framingCheck = {
      id: "framing",
      label: "Framing",
      passed: false,
      guidance: "Move closer to the camera so you fill more of the frame.",
    };
  } else if (hasClippedJoint) {
    framingCheck = {
      id: "framing",
      label: "Framing",
      passed: false,
      guidance:
        "Step back and center yourself so your full body stays inside the frame.",
    };
  } else {
    framingCheck = {
      id: "framing",
      label: "Framing",
      passed: true,
      guidance: "Good framing and distance.",
    };
  }

  let jointsCheck: ReadinessCheckItem;
  if (activeSide === null) {
    jointsCheck = {
      id: "joints_visible",
      label: "Key joints visible",
      passed: false,
      guidance: "Turn slightly so your working side is visible to the camera.",
    };
  } else {
    const missingNames: string[] = [];
    for (const idx of requiredIndices) {
      if ((keypoints[idx]?.score ?? 0) < minConfidence) {
        missingNames.push(COCO_KEYPOINT_NAMES[idx] ?? `Joint ${idx}`);
      }
    }

    if (missingNames.length > 0) {
      const verb = missingNames.length === 1 ? "is" : "are";
      jointsCheck = {
        id: "joints_visible",
        label: "Key joints visible",
        passed: false,
        guidance: `Step back so your ${formatNameList(missingNames)} ${verb} visible.`,
      };
    } else {
      jointsCheck = {
        id: "joints_visible",
        label: "Key joints visible",
        passed: true,
        guidance:
          activeSide === "left"
            ? "Left side joints clearly tracked."
            : "Right side joints clearly tracked.",
      };
    }
  }

  let postureCheck: ReadinessCheckItem;
  if (!jointsCheck.passed || activeSide === null) {
    postureCheck = {
      id: "starting_posture",
      label: "Starting posture",
      passed: false,
      guidance: exercise.guide.startCue,
    };
  } else {
    const angles =
      jointAngles ??
      measureExerciseJointAngles(keypoints, exercise, activeSide, minConfidence);
    let failedInstruction: string | null = null;

    for (const requirement of exercise.startPose) {
      const angle = angles[requirement.jointId];
      if (angle === null || angle === undefined) {
        failedInstruction = requirement.instruction;
        break;
      }
      if (
        requirement.minAngle !== undefined &&
        angle < requirement.minAngle
      ) {
        failedInstruction = requirement.instruction;
        break;
      }
      if (
        requirement.maxAngle !== undefined &&
        angle > requirement.maxAngle
      ) {
        failedInstruction = requirement.instruction;
        break;
      }
    }

    postureCheck =
      failedInstruction !== null
        ? {
            id: "starting_posture",
            label: "Starting posture",
            passed: false,
            guidance: failedInstruction,
          }
        : {
            id: "starting_posture",
            label: "Starting posture",
            passed: true,
            guidance: "Starting posture verified.",
          };
  }

  const checks: readonly ReadinessCheckItem[] = [
    athleteCheck,
    framingCheck,
    jointsCheck,
    postureCheck,
  ];
  const firstFailed = checks.find((check) => !check.passed);
  const isReady = firstFailed === undefined;

  return {
    isReady,
    activeSide,
    checks,
    primaryPrompt: firstFailed ? firstFailed.guidance : "Hold steady...",
    holdProgress: isReady ? Math.min(1, Math.max(0, holdProgress)) : 0,
  };
}
