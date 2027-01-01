import type { CameraAngle } from "./types";

export const CAMERA_ANGLE_LABEL: Readonly<Record<CameraAngle, string>> = {
  side: "Side profile",
  front_or_45: "Front or 45°",
};

export function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

export function formatJointName(jointId: string): string {
  return jointId
    .split("_")
    .map((part) => (part.length > 0 ? part[0].toUpperCase() + part.slice(1) : ""))
    .join(" ");
}

export function formatSetDuration(durationMs: number): string {
  const totalSeconds = Math.max(0, Math.floor(durationMs / 1000));
  const minutes = Math.floor(totalSeconds / 60);
  const seconds = totalSeconds % 60;
  return `${minutes}:${String(seconds).padStart(2, "0")}`;
}
