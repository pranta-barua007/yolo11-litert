import type { AudioMode, FormQuality, SessionTimingConfig } from "./types";

export const ATHLETE_LOCK_MIN_IOU = 0.2;
export const ATHLETE_LOCK_MAX_CENTER_DIST_RATIO = 0.35;
export const ATHLETE_MAX_MISSED_FRAMES = 15;

export const SIDE_HYSTERESIS_MARGIN = 0.15;
export const FRAME_EDGE_MARGIN_RATIO = 0.03;

export const READINESS_HOLD_MS = 1200;
export const READINESS_PROMPT_DWELL_MS = 350;
export const COUNTDOWN_STEP_MS = 1000;
export const COUNTDOWN_SECONDS = 3;
export const ACTIVE_LOST_PAUSE_MS = 2000;
export const MAX_FRAME_DELTA_MS = 500;

export const ANGLE_EMA_ALPHA = 0.35;
export const MIN_REP_DURATION_MS = 500;
export const CUE_COOLDOWN_MS = 2500;
export const PARTIAL_REP_DISPLAY_MS = 2600;

export const QUALITY_SCORE: Readonly<Record<FormQuality, number>> = {
  good: 100,
  warning: 65,
  bad: 25,
};

export const QUALITY_RANK: Readonly<Record<FormQuality, number>> = {
  good: 0,
  warning: 1,
  bad: 2,
};

export const LIVE_CAMERA_TIMING: SessionTimingConfig = {
  holdMs: READINESS_HOLD_MS,
  countdownSeconds: COUNTDOWN_SECONDS,
  promptDwellMs: READINESS_PROMPT_DWELL_MS,
};

export const RECORDED_VIDEO_TIMING: SessionTimingConfig = {
  holdMs: 0,
  countdownSeconds: 0,
  promptDwellMs: 0,
};

export const DEFAULT_AUDIO_MODE: AudioMode = "voice";

export const ALLOWED_VIDEO_MIME_TYPES = [
  "video/mp4",
  "video/webm",
  "video/quicktime",
] as const;

export const ALLOWED_VIDEO_EXTENSIONS = [".mp4", ".webm", ".mov"] as const;

export const MAX_VIDEO_FILE_BYTES = 250 * 1024 * 1024;

export const OVERLAY_COLORS = {
  good: "#10b981",
  warning: "#f59e0b",
  bad: "#ef4444",
  calibrating: "#38bdf8",
  secondary: "#38bdf8",
  bystander: "rgba(148, 163, 184, 0.55)",
  labelBg: "rgba(15, 23, 42, 0.85)",
} as const;
