import { NUM_POSE_KEYPOINTS } from "@/lib/yolo/constants";
import { calculateIou } from "@/lib/yolo/postprocess";
import type { Detection } from "@/lib/yolo/types";
import {
  ATHLETE_LOCK_MAX_CENTER_DIST_RATIO,
  ATHLETE_LOCK_MIN_IOU,
  ATHLETE_MAX_MISSED_FRAMES,
} from "./constants";
import type {
  AthleteMatchResult,
  BoundingBox,
  TrackedAthleteState,
} from "./types";

function isPosePerson(detection: Detection): boolean {
  return (
    detection.keypoints !== undefined &&
    detection.keypoints.length === NUM_POSE_KEYPOINTS
  );
}

function boxCenter(box: BoundingBox): { x: number; y: number } {
  return {
    x: box[0] + box[2] * 0.5,
    y: box[1] + box[3] * 0.5,
  };
}

function acquisitionScore(
  box: BoundingBox,
  frameWidth: number,
  frameHeight: number
): number {
  const area = Math.max(0, box[2]) * Math.max(0, box[3]);
  if (frameWidth <= 0 || frameHeight <= 0) {
    return area;
  }

  const areaRatio = area / (frameWidth * frameHeight);
  const center = boxCenter(box);
  const frameDiag = Math.hypot(frameWidth, frameHeight);
  const distFromCenter = Math.hypot(
    center.x - frameWidth * 0.5,
    center.y - frameHeight * 0.5
  );
  const centerWeight = Math.max(0.1, 1 - distFromCenter / frameDiag);
  return areaRatio * centerWeight;
}

function incrementMissedLock(
  prevState: TrackedAthleteState
): TrackedAthleteState {
  if (prevState.lockedBox === null) {
    return prevState;
  }

  const nextMissed = prevState.missedFrames + 1;
  if (nextMissed >= ATHLETE_MAX_MISSED_FRAMES) {
    return { lockedBox: null, missedFrames: 0 };
  }

  return {
    lockedBox: prevState.lockedBox,
    missedFrames: nextMissed,
  };
}

export function createAthleteTrackerState(): TrackedAthleteState {
  return {
    lockedBox: null,
    missedFrames: 0,
  };
}

export function matchAthlete(
  prevState: TrackedAthleteState,
  detections: readonly Detection[],
  frameWidth: number,
  frameHeight: number
): AthleteMatchResult {
  const candidates = detections.filter(isPosePerson);

  if (candidates.length === 0) {
    return {
      athlete: null,
      bystanders: [],
      bystanderCount: 0,
      nextState: incrementMissedLock(prevState),
    };
  }

  if (prevState.lockedBox === null) {
    let bestIndex = 0;
    let bestScore = -1;

    for (let i = 0; i < candidates.length; i++) {
      const score = acquisitionScore(candidates[i].box, frameWidth, frameHeight);
      if (score > bestScore) {
        bestScore = score;
        bestIndex = i;
      }
    }

    const athlete = candidates[bestIndex];
    const bystanders = candidates.filter((_, index) => index !== bestIndex);
    return {
      athlete,
      bystanders,
      bystanderCount: bystanders.length,
      nextState: {
        lockedBox: [...athlete.box],
        missedFrames: 0,
      },
    };
  }

  const lockCenter = boxCenter(prevState.lockedBox);
  const frameDiag =
    frameWidth > 0 && frameHeight > 0 ? Math.hypot(frameWidth, frameHeight) : 0;

  let matchedIndex = -1;
  let bestMatchScore = -1;

  for (let i = 0; i < candidates.length; i++) {
    const candidateBox = candidates[i].box;
    const iou = calculateIou(prevState.lockedBox, candidateBox);
    const candCenter = boxCenter(candidateBox);
    const centerDistRatio =
      frameDiag > 0
        ? Math.hypot(candCenter.x - lockCenter.x, candCenter.y - lockCenter.y) /
          frameDiag
        : Number.POSITIVE_INFINITY;

    const passesIou = iou >= ATHLETE_LOCK_MIN_IOU;
    const passesDistance = centerDistRatio <= ATHLETE_LOCK_MAX_CENTER_DIST_RATIO;
    if (!passesIou && !passesDistance) {
      continue;
    }

    const proximityBonus = Number.isFinite(centerDistRatio)
      ? 1 - Math.min(1, centerDistRatio)
      : 0;
    const matchScore = iou * 2 + proximityBonus;

    if (matchScore > bestMatchScore) {
      bestMatchScore = matchScore;
      matchedIndex = i;
    }
  }

  if (matchedIndex === -1) {
    return {
      athlete: null,
      bystanders: candidates,
      bystanderCount: candidates.length,
      nextState: incrementMissedLock(prevState),
    };
  }

  const athlete = candidates[matchedIndex];
  const bystanders = candidates.filter((_, index) => index !== matchedIndex);
  return {
    athlete,
    bystanders,
    bystanderCount: bystanders.length,
    nextState: {
      lockedBox: [...athlete.box],
      missedFrames: 0,
    },
  };
}

export function lockAthleteAtPoint(
  detections: readonly Detection[],
  pointX: number,
  pointY: number
): TrackedAthleteState | null {
  let best: Detection | null = null;
  let bestArea = Number.POSITIVE_INFINITY;
  let bestCenterDist = Number.POSITIVE_INFINITY;

  for (const det of detections) {
    if (!isPosePerson(det)) continue;

    const [x, y, w, h] = det.box;
    if (pointX < x || pointX > x + w || pointY < y || pointY > y + h) {
      continue;
    }

    const area = Math.max(0, w) * Math.max(0, h);
    const center = boxCenter(det.box);
    const dist = Math.hypot(pointX - center.x, pointY - center.y);

    if (
      area < bestArea ||
      (area === bestArea && dist < bestCenterDist)
    ) {
      best = det;
      bestArea = area;
      bestCenterDist = dist;
    }
  }

  if (best === null) {
    return null;
  }

  return {
    lockedBox: [...best.box],
    missedFrames: 0,
  };
}
