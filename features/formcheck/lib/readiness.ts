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

function stripSidePrefix(name: string): string {
  return name.replace(/^(Left|Right)\s+/i, "").toLowerCase();
}

function formatMissingJointsPrompt(
  missingNames: readonly string[],
  activeSide: BodySide
): string {
  if (missingNames.length === 1) {
    return `Step back to show your ${activeSide} ${stripSidePrefix(missingNames[0])}.`;
  }
  if (missingNames.length === 2) {
    const first = stripSidePrefix(missingNames[0]);
    const second = stripSidePrefix(missingNames[1]);
    return `Step back to show your ${activeSide} ${first} and ${second}.`;
  }
  return "Step back to bring your body into view.";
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
        guidance: "Step into view so the camera locks on.",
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
        guidance: "Move into view so your joints are tracked.",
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
      guidance: "Move closer to fill more of the frame.",
    };
  } else if (hasClippedJoint) {
    framingCheck = {
      id: "framing",
      label: "Framing",
      passed: false,
      guidance: "Step back and center your full body.",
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
      guidance: "Turn slightly so your side faces the camera.",
    };
  } else {
    const missingNames: string[] = [];
    for (const idx of requiredIndices) {
      if ((keypoints[idx]?.score ?? 0) < minConfidence) {
        missingNames.push(COCO_KEYPOINT_NAMES[idx] ?? `Joint ${idx}`);
      }
    }

    if (missingNames.length > 0) {
      jointsCheck = {
        id: "joints_visible",
        label: "Key joints visible",
        passed: false,
        guidance: formatMissingJointsPrompt(missingNames, activeSide),
      };
    } else {
      jointsCheck = {
        id: "joints_visible",
        label: "Key joints visible",
        passed: true,
        guidance:
          activeSide === "left"
            ? "Left side joints tracked."
            : "Right side joints tracked.",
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
    primaryPrompt: firstFailed ? firstFailed.guidance : "Hold steady…",
    holdProgress: isReady ? Math.min(1, Math.max(0, holdProgress)) : 0,
  };
}
