import { COCO_SKELETON_PAIRS } from "@/lib/yolo/coco-classes";
import {
  DEFAULT_KEYPOINT_CONFIDENCE,
  NUM_POSE_KEYPOINTS,
} from "@/lib/yolo/constants";
import {
  computeShortestArc,
  type OverlayCanvasContext,
} from "@/lib/yolo/render";
import type { Detection, Point2D } from "@/lib/yolo/types";
import {
  FRAME_EDGE_MARGIN_RATIO,
  OVERLAY_COLORS,
  QUALITY_RANK,
} from "./constants";
import {
  EXERCISES,
  computeJointAngle,
  getExerciseJoints,
  getJointIndices,
} from "./exercises";
import { clamp } from "./format";
import type {
  BodySide,
  ExerciseDefinition,
  FormSeverity,
  TrainerSessionState,
} from "./types";

export interface TrainerCanvasContext extends OverlayCanvasContext {
  setLineDash(segments: number[]): void;
}

export interface TrainerOverlayRenderState {
  readonly session: TrainerSessionState;
  readonly athlete: Detection | null;
  readonly bystanders?: readonly Detection[];
  readonly mirrored?: boolean;
  readonly minConfidence?: number;
}

const TWO_PI = Math.PI * 2;

function drawCornerBrackets(
  ctx: TrainerCanvasContext,
  x: number,
  y: number,
  boxW: number,
  boxH: number,
  armLength: number,
  color: string,
  lineWidth: number,
  dash: number[] = []
): void {
  const arm = Math.min(armLength, boxW * 0.35, boxH * 0.35);
  if (arm <= 0) return;

  const right = x + boxW;
  const bottom = y + boxH;

  ctx.strokeStyle = color;
  ctx.lineWidth = lineWidth;
  ctx.setLineDash(dash);

  ctx.beginPath();
  ctx.moveTo(x, y + arm);
  ctx.lineTo(x, y);
  ctx.lineTo(x + arm, y);

  ctx.moveTo(right - arm, y);
  ctx.lineTo(right, y);
  ctx.lineTo(right, y + arm);

  ctx.moveTo(right, bottom - arm);
  ctx.lineTo(right, bottom);
  ctx.lineTo(right - arm, bottom);

  ctx.moveTo(x + arm, bottom);
  ctx.lineTo(x, bottom);
  ctx.lineTo(x, bottom - arm);
  ctx.stroke();

  if (dash.length > 0) {
    ctx.setLineDash([]);
  }
}

function resolveSkeletonColor(session: TrainerSessionState): string {
  switch (session.status) {
    case "active":
      return OVERLAY_COLORS[session.metrics.currentQuality];
    case "calibrating":
    case "countdown":
      return session.readiness.isReady
        ? OVERLAY_COLORS.good
        : OVERLAY_COLORS.calibrating;
    case "paused":
      return OVERLAY_COLORS.warning;
    case "selecting":
    case "summary":
      return OVERLAY_COLORS.calibrating;
  }
}

function resolveAngleValue(
  session: TrainerSessionState,
  jointId: string,
  a: Point2D,
  vertex: Point2D,
  c: Point2D
): number {
  if (session.status === "active") {
    const smoothed = session.metrics.jointAngles[jointId];
    if (smoothed !== null && smoothed !== undefined) return smoothed;
  } else if (
    session.status === "calibrating" ||
    session.status === "countdown"
  ) {
    const smoothed = session.smoothedAngles[jointId];
    if (smoothed !== undefined) return smoothed;
  }
  return computeJointAngle(a, vertex, c);
}

export function drawTrainerOverlay(
  ctx: TrainerCanvasContext,
  renderState: TrainerOverlayRenderState,
  width: number,
  height: number
): void {
  const {
    session,
    athlete,
    bystanders = [],
    mirrored = false,
    minConfidence = DEFAULT_KEYPOINT_CONFIDENCE,
  } = renderState;

  const diagonal = Math.hypot(width, height);
  const baseLineWidth = Math.max(2, diagonal / 260);
  const fontSize = Math.max(12, Math.round(diagonal / 68));
  const mapX = (x: number): number => (mirrored ? width - x : x);

  ctx.save();

  if (session.status === "calibrating" || session.status === "countdown") {
    const insetX = width * FRAME_EDGE_MARGIN_RATIO;
    const insetY = height * FRAME_EDGE_MARGIN_RATIO;
    const bracketColor = session.readiness.isReady
      ? OVERLAY_COLORS.good
      : OVERLAY_COLORS.calibrating;
    drawCornerBrackets(
      ctx,
      insetX,
      insetY,
      width - insetX * 2,
      height - insetY * 2,
      Math.max(24, diagonal * 0.045),
      bracketColor,
      Math.max(2.5, baseLineWidth * 1.1)
    );
  }

  for (const bystander of bystanders) {
    const [bx, by, bw, bh] = bystander.box;
    const mappedBoxX = mirrored ? width - (bx + bw) : bx;
    drawCornerBrackets(
      ctx,
      mappedBoxX,
      by,
      bw,
      bh,
      Math.max(12, Math.min(bw, bh) * 0.18),
      OVERLAY_COLORS.bystander,
      Math.max(1.5, baseLineWidth * 0.65),
      [6, 4]
    );
  }

  if (
    athlete === null ||
    !athlete.keypoints ||
    athlete.keypoints.length !== NUM_POSE_KEYPOINTS
  ) {
    ctx.restore();
    return;
  }

  const keypoints = athlete.keypoints;
  const skeletonColor = resolveSkeletonColor(session);
  const exercise: ExerciseDefinition | null =
    session.status === "selecting" ? null : EXERCISES[session.exerciseId];
  const activeSide: BodySide | null =
    session.status === "selecting" ? null : session.activeSide;

  const workingIndices = new Set<number>(
    exercise !== null && activeSide !== null
      ? exercise.requiredKeypoints[activeSide]
      : []
  );

  for (const [i1, i2] of COCO_SKELETON_PAIRS) {
    const p1 = keypoints[i1];
    const p2 = keypoints[i2];
    if (p1.score < minConfidence || p2.score < minConfidence) continue;

    const isWorkingSegment =
      workingIndices.size === 0 ||
      (workingIndices.has(i1) && workingIndices.has(i2));
    ctx.strokeStyle = isWorkingSegment
      ? skeletonColor
      : OVERLAY_COLORS.bystander;
    ctx.lineWidth = isWorkingSegment
      ? baseLineWidth * 1.15
      : Math.max(1.25, baseLineWidth * 0.6);

    ctx.beginPath();
    ctx.moveTo(mapX(p1.x), p1.y);
    ctx.lineTo(mapX(p2.x), p2.y);
    ctx.stroke();
  }

  for (let idx = 0; idx < keypoints.length; idx++) {
    const kp = keypoints[idx];
    if (kp.score < minConfidence) continue;

    const isWorkingJoint =
      workingIndices.size === 0 || workingIndices.has(idx);
    const radius = isWorkingJoint ? baseLineWidth * 1.9 : baseLineWidth * 1.15;

    ctx.fillStyle = isWorkingJoint ? skeletonColor : OVERLAY_COLORS.bystander;
    ctx.beginPath();
    ctx.arc(mapX(kp.x), kp.y, radius, 0, TWO_PI);
    ctx.fill();

    if (isWorkingJoint) {
      ctx.strokeStyle = OVERLAY_COLORS.labelBg;
      ctx.lineWidth = Math.max(1.5, baseLineWidth * 0.55);
      ctx.stroke();
    }
  }

  if (exercise !== null && activeSide !== null) {
    const severityByJoint = new Map<string, FormSeverity>();
    if (session.status === "active") {
      for (const violation of session.metrics.activeViolations) {
        const existing = severityByJoint.get(violation.joint);
        if (
          !existing ||
          QUALITY_RANK[violation.severity] > QUALITY_RANK[existing]
        ) {
          severityByJoint.set(violation.joint, violation.severity);
        }
      }
    }

    const joints = getExerciseJoints(exercise);
    const arcRadius = Math.max(16, baseLineWidth * 6.5);
    const labelPad = Math.max(4, Math.round(fontSize * 0.3));

    for (let i = 0; i < joints.length; i++) {
      const joint = joints[i];
      const [ia, ib, ic] = getJointIndices(joint, activeSide);
      const kpA = keypoints[ia];
      const kpB = keypoints[ib];
      const kpC = keypoints[ic];
      if (
        !kpA ||
        !kpB ||
        !kpC ||
        kpA.score < minConfidence ||
        kpB.score < minConfidence ||
        kpC.score < minConfidence
      ) {
        continue;
      }

      const a: Point2D = { x: mapX(kpA.x), y: kpA.y };
      const vertex: Point2D = { x: mapX(kpB.x), y: kpB.y };
      const c: Point2D = { x: mapX(kpC.x), y: kpC.y };
      const angleDeg = resolveAngleValue(session, joint.id, a, vertex, c);
      const arc = computeShortestArc(a, vertex, c);

      const severity = severityByJoint.get(joint.id);
      const color =
        severity !== undefined
          ? OVERLAY_COLORS[severity]
          : i === 0
            ? skeletonColor
            : OVERLAY_COLORS.secondary;

      ctx.strokeStyle = color;
      ctx.lineWidth = Math.max(2, baseLineWidth * 0.95);
      ctx.beginPath();
      ctx.arc(
        vertex.x,
        vertex.y,
        arcRadius,
        arc.startAngle,
        arc.endAngle,
        arc.counterclockwise
      );
      ctx.stroke();

      const labelText = `${Math.round(angleDeg)}°`;
      ctx.font = `bold ${fontSize}px sans-serif`;
      const textWidth = ctx.measureText(labelText).width;
      const boxW = textWidth + labelPad * 2;
      const boxH = fontSize + labelPad * 2;

      const labelDist = arcRadius + fontSize * 0.95;
      const rawLx = vertex.x + Math.cos(arc.midAngle) * labelDist;
      const rawLy = vertex.y + Math.sin(arc.midAngle) * labelDist;
      const lx = clamp(rawLx, boxW * 0.5 + 4, Math.max(boxW * 0.5 + 4, width - boxW * 0.5 - 4));
      const ly = clamp(rawLy, boxH * 0.5 + 4, Math.max(boxH * 0.5 + 4, height - boxH * 0.5 - 4));

      ctx.fillStyle = OVERLAY_COLORS.labelBg;
      ctx.fillRect(lx - boxW * 0.5, ly - boxH * 0.5, boxW, boxH);
      ctx.fillStyle = color;
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillText(labelText, lx, ly);
    }
  }

  ctx.restore();
}
