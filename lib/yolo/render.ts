import {
  COCO_SKELETON_PAIRS,
  getClassColor,
  getKeypointColor,
} from "./coco-classes";
import {
  BOX_ACTIVE_ALPHA,
  BOX_DIMMED_ALPHA,
  DEFAULT_KEYPOINT_CONFIDENCE,
  NUM_POSE_KEYPOINTS,
} from "./constants";
import type { AngleAnnotation, Detection, Point2D } from "./types";

export interface OverlayCanvasContext {
  lineWidth: number;
  strokeStyle: string | CanvasGradient | CanvasPattern;
  fillStyle: string | CanvasGradient | CanvasPattern;
  font: string;
  textBaseline: CanvasTextBaseline;
  textAlign: CanvasTextAlign;
  measureText(text: string): { width: number };
  strokeRect(x: number, y: number, w: number, h: number): void;
  fillRect(x: number, y: number, w: number, h: number): void;
  fillText(text: string, x: number, y: number): void;
  beginPath(): void;
  moveTo(x: number, y: number): void;
  lineTo(x: number, y: number): void;
  arc(
    x: number,
    y: number,
    radius: number,
    startAngle: number,
    endAngle: number,
    counterclockwise?: boolean
  ): void;
  stroke(): void;
  fill(): void;
  save(): void;
  restore(): void;
}

export interface DrawOverlayOptions {
  width: number;
  height: number;
  selectedDetectionIndex?: number | null;
  selectedKeypointIndex?: number | null;
  angleAnnotations?: readonly AngleAnnotation[];
  keypointThreshold?: number;
}

export interface ShortestArc {
  startAngle: number;
  endAngle: number;
  delta: number;
  midAngle: number;
  counterclockwise: boolean;
}

const TWO_PI = Math.PI * 2;

export function computeShortestArc(
  a: Point2D,
  vertex: Point2D,
  c: Point2D
): ShortestArc {
  const startAngle = Math.atan2(a.y - vertex.y, a.x - vertex.x);
  const rawEndAngle = Math.atan2(c.y - vertex.y, c.x - vertex.x);

  let delta = rawEndAngle - startAngle;
  while (delta > Math.PI) delta -= TWO_PI;
  while (delta <= -Math.PI) delta += TWO_PI;

  return {
    startAngle,
    endAngle: startAngle + delta,
    delta,
    midAngle: startAngle + delta * 0.5,
    counterclockwise: delta < 0,
  };
}

export function drawDetectionsOverlay(
  ctx: OverlayCanvasContext,
  detections: readonly Detection[],
  options: DrawOverlayOptions
): void {
  const {
    width,
    height,
    selectedDetectionIndex = null,
    selectedKeypointIndex = null,
    angleAnnotations,
    keypointThreshold = DEFAULT_KEYPOINT_CONFIDENCE,
  } = options;

  const diagonal = Math.hypot(width, height);
  const lineWidth = Math.max(1.5, diagonal / 250);
  const fontSize = Math.max(14, Math.round(diagonal / 60));
  const pad = Math.round(fontSize * 0.3);

  ctx.save();

  for (let idx = 0; idx < detections.length; idx++) {
    const det = detections[idx];
    const isDimmed =
      selectedDetectionIndex !== null && idx !== selectedDetectionIndex;
    const alpha = isDimmed ? BOX_DIMMED_ALPHA : BOX_ACTIVE_ALPHA;
    const borderColor = getClassColor(det.classIndex, alpha);
    const [x, y, boxW, boxH] = det.box;

    ctx.lineWidth = lineWidth;
    ctx.strokeStyle = borderColor;
    ctx.strokeRect(x, y, boxW, boxH);

    if (!isDimmed) {
      ctx.font = `bold ${fontSize}px sans-serif`;
      ctx.textAlign = "left";
      ctx.textBaseline = "alphabetic";
      const text = `${det.label} ${det.score.toFixed(2)}`;
      const textWidth = ctx.measureText(text).width;

      let rectY = y - fontSize - pad * 2;
      let textY = y - pad;
      if (rectY < 0) {
        rectY = y + 1;
        textY = y + fontSize + pad;
      }

      ctx.fillStyle = borderColor;
      ctx.fillRect(x - 1, rectY, textWidth + pad * 2, fontSize + pad * 2);
      ctx.fillStyle = "#ffffff";
      ctx.fillText(text, x + pad - 1, textY);
    }

    if (det.keypoints && det.keypoints.length === NUM_POSE_KEYPOINTS) {
      ctx.lineWidth = Math.max(1, lineWidth * 0.5);
      ctx.strokeStyle = isDimmed
        ? `rgba(0, 255, 0, ${BOX_DIMMED_ALPHA})`
        : `rgba(0, 255, 0, ${BOX_ACTIVE_ALPHA})`;

      for (const [i1, i2] of COCO_SKELETON_PAIRS) {
        const p1 = det.keypoints[i1];
        const p2 = det.keypoints[i2];
        if (p1.score > keypointThreshold && p2.score > keypointThreshold) {
          ctx.beginPath();
          ctx.moveTo(p1.x, p1.y);
          ctx.lineTo(p2.x, p2.y);
          ctx.stroke();
        }
      }

      for (let kpIdx = 0; kpIdx < det.keypoints.length; kpIdx++) {
        const kp = det.keypoints[kpIdx];
        if (kp.score <= keypointThreshold) continue;

        const isSelectedKp = !isDimmed && selectedKeypointIndex === kpIdx;
        if (isSelectedKp) {
          ctx.fillStyle = "rgba(255, 255, 255, 1)";
          ctx.beginPath();
          ctx.arc(kp.x, kp.y, lineWidth * 3, 0, TWO_PI);
          ctx.fill();
          ctx.strokeStyle = "rgba(255, 0, 0, 1)";
          ctx.lineWidth = 2;
          ctx.stroke();
        } else {
          ctx.fillStyle = getKeypointColor(
            kpIdx,
            isDimmed ? BOX_DIMMED_ALPHA : 1
          );
          ctx.beginPath();
          ctx.arc(kp.x, kp.y, lineWidth * 1.5, 0, TWO_PI);
          ctx.fill();
        }
      }
    }
  }

  if (angleAnnotations && angleAnnotations.length > 0) {
    const arcRadius = Math.max(16, lineWidth * 7);
    const labelFontSize = Math.max(12, Math.round(fontSize * 0.85));
    const labelPad = Math.max(3, Math.round(labelFontSize * 0.25));

    for (const annotation of angleAnnotations) {
      const arc = computeShortestArc(
        annotation.a,
        annotation.vertex,
        annotation.c
      );
      const color = annotation.color ?? "#10b981";

      ctx.strokeStyle = color;
      ctx.lineWidth = Math.max(2, lineWidth * 0.9);
      ctx.beginPath();
      ctx.arc(
        annotation.vertex.x,
        annotation.vertex.y,
        arcRadius,
        arc.startAngle,
        arc.endAngle,
        arc.counterclockwise
      );
      ctx.stroke();

      const labelText =
        annotation.label ?? `${Math.round(annotation.angleDeg)}°`;
      const labelDist = arcRadius + labelFontSize * 0.9;
      const lx = annotation.vertex.x + Math.cos(arc.midAngle) * labelDist;
      const ly = annotation.vertex.y + Math.sin(arc.midAngle) * labelDist;

      ctx.font = `bold ${labelFontSize}px sans-serif`;
      const textWidth = ctx.measureText(labelText).width;
      const boxW = textWidth + labelPad * 2;
      const boxH = labelFontSize + labelPad * 2;

      ctx.fillStyle = "rgba(15, 23, 42, 0.82)";
      ctx.fillRect(lx - boxW * 0.5, ly - boxH * 0.5, boxW, boxH);
      ctx.fillStyle = color;
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillText(labelText, lx, ly);
    }
  }

  ctx.restore();
}
