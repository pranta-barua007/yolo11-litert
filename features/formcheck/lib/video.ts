import {
  ALLOWED_VIDEO_EXTENSIONS,
  ALLOWED_VIDEO_MIME_TYPES,
  MAX_VIDEO_FILE_BYTES,
} from "./constants";

export interface VideoFileLike {
  readonly type: string;
  readonly size: number;
  readonly name: string;
}

const ALLOWED_MIME_SET: ReadonlySet<string> = new Set(ALLOWED_VIDEO_MIME_TYPES);

function hasAllowedVideoExtension(filename: string): boolean {
  const normalized = filename.trim().toLowerCase();
  return ALLOWED_VIDEO_EXTENSIONS.some((ext) => normalized.endsWith(ext));
}

export function validateWorkoutVideoFile(file: VideoFileLike): string | null {
  const mime = file.type.trim().toLowerCase();
  if (!ALLOWED_MIME_SET.has(mime) || !hasAllowedVideoExtension(file.name)) {
    return "Unsupported video format. Upload an MP4, WebM, or MOV file.";
  }

  if (!Number.isFinite(file.size) || file.size <= 0) {
    return "Selected video file is empty.";
  }

  if (file.size > MAX_VIDEO_FILE_BYTES) {
    return "Video file exceeds the 250 MB size limit.";
  }

  return null;
}

export function mapClientPointToVideoCoords(
  video: Pick<
    HTMLVideoElement,
    "videoWidth" | "videoHeight" | "getBoundingClientRect"
  >,
  clientX: number,
  clientY: number,
  mirrored: boolean
): { readonly x: number; readonly y: number } | null {
  const vw = video.videoWidth;
  const vh = video.videoHeight;
  if (vw <= 0 || vh <= 0) return null;

  const rect = video.getBoundingClientRect();
  if (rect.width <= 0 || rect.height <= 0) return null;

  const scale = Math.min(rect.width / vw, rect.height / vh);
  const renderedWidth = vw * scale;
  const renderedHeight = vh * scale;
  const offsetX = (rect.width - renderedWidth) * 0.5;
  const offsetY = (rect.height - renderedHeight) * 0.5;

  const localX = clientX - rect.left - offsetX;
  const localY = clientY - rect.top - offsetY;
  if (
    localX < 0 ||
    localX > renderedWidth ||
    localY < 0 ||
    localY > renderedHeight
  ) {
    return null;
  }

  const rawVideoX = localX / scale;
  const videoY = localY / scale;
  const videoX = mirrored ? vw - rawVideoX : rawVideoX;
  return { x: videoX, y: videoY };
}
