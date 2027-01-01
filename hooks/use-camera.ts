"use client";

import {
  type RefObject,
  useCallback,
  useEffect,
  useRef,
  useState,
} from "react";

const CAMERA_STORAGE_KEY = "yolo-litert-camera-device-id";

export interface CameraDevice {
  deviceId: string;
  label: string;
  hasLabel: boolean;
}

export interface UseCameraOptions {
  videoRef?: RefObject<HTMLVideoElement | null>;
}

export interface UseCameraResult {
  cameras: CameraDevice[];
  selectedDeviceId: string;
  isStreaming: boolean;
  stream: MediaStream | null;
  error: string | null;
  selectCamera: (deviceId: string) => void;
  refreshCameras: (requestPermission?: boolean) => Promise<CameraDevice[]>;
  startCamera: (deviceIdOverride?: string) => Promise<MediaStream | null>;
  stopCamera: () => void;
}

function stopMediaStream(mediaStream: MediaStream | null): void {
  if (!mediaStream) return;
  for (const track of mediaStream.getTracks()) {
    track.stop();
  }
}

async function setVideoElementStream(
  videoEl: HTMLVideoElement | null | undefined,
  mediaStream: MediaStream | null
): Promise<void> {
  if (!videoEl) return;
  videoEl.srcObject = mediaStream;
  if (mediaStream) {
    await videoEl.play().catch(() => {});
  }
}

function readStoredDeviceId(): string {
  if (typeof window === "undefined") return "";
  try {
    return window.localStorage.getItem(CAMERA_STORAGE_KEY) ?? "";
  } catch {
    return "";
  }
}

function writeStoredDeviceId(deviceId: string): void {
  if (typeof window === "undefined") return;
  try {
    if (deviceId) {
      window.localStorage.setItem(CAMERA_STORAGE_KEY, deviceId);
    } else {
      window.localStorage.removeItem(CAMERA_STORAGE_KEY);
    }
  } catch {
    return;
  }
}

function mapVideoInputs(devices: readonly MediaDeviceInfo[]): CameraDevice[] {
  const videoInputs = devices.filter((device) => device.kind === "videoinput");
  return videoInputs.map((device, index) => {
    const trimmed = device.label.trim();
    return {
      deviceId: device.deviceId,
      label: trimmed || `Camera ${index + 1}`,
      hasLabel: trimmed.length > 0,
    };
  });
}

function formatCameraError(error: unknown): string {
  if (error instanceof DOMException) {
    if (error.name === "NotAllowedError" || error.name === "PermissionDeniedError") {
      return "Camera permission was denied. Allow camera access in your browser settings.";
    }
    if (error.name === "NotFoundError" || error.name === "DevicesNotFoundError") {
      return "No camera device was found.";
    }
    if (error.name === "NotReadableError" || error.name === "TrackStartError") {
      return "Camera is already in use by another application.";
    }
  }
  if (error instanceof Error && error.message.trim().length > 0) {
    return error.message;
  }
  return "Unable to access camera.";
}

export function useCamera(options: UseCameraOptions = {}): UseCameraResult {
  const { videoRef } = options;

  const [cameras, setCameras] = useState<CameraDevice[]>([]);
  const [selectedDeviceId, setSelectedDeviceId] = useState("");
  const [isStreaming, setIsStreaming] = useState(false);
  const [stream, setStream] = useState<MediaStream | null>(null);
  const [error, setError] = useState<string | null>(null);

  const mountedRef = useRef(true);
  const streamRef = useRef<MediaStream | null>(null);
  const selectedDeviceIdRef = useRef("");
  const isStreamingRef = useRef(false);
  const requestIdRef = useRef(0);

  const detachVideoElement = useCallback(() => {
    void setVideoElementStream(videoRef?.current, null);
  }, [videoRef]);

  const stopCamera = useCallback(() => {
    requestIdRef.current += 1;
    stopMediaStream(streamRef.current);
    streamRef.current = null;
    isStreamingRef.current = false;
    detachVideoElement();
    setStream(null);
    setIsStreaming(false);
  }, [detachVideoElement]);

  const enumerateVideoDevices = useCallback(
    async (preferredId?: string): Promise<CameraDevice[]> => {
      if (
        typeof navigator === "undefined" ||
        !navigator.mediaDevices?.enumerateDevices
      ) {
        return [];
      }

      const rawDevices = await navigator.mediaDevices.enumerateDevices();
      const videoDevices = mapVideoInputs(rawDevices);

      if (!mountedRef.current) {
        return videoDevices;
      }

      setCameras(videoDevices);

      const candidateId = preferredId ?? selectedDeviceIdRef.current;
      const hasKnownIds = videoDevices.some((d) => d.deviceId.length > 0);
      const candidateExists = videoDevices.some(
        (d) => d.deviceId === candidateId && candidateId.length > 0
      );

      let nextId = candidateId;
      if (hasKnownIds && !candidateExists) {
        nextId = videoDevices[0]?.deviceId ?? "";
      }

      if (nextId !== selectedDeviceIdRef.current) {
        selectedDeviceIdRef.current = nextId;
        setSelectedDeviceId(nextId);
        if (nextId) {
          writeStoredDeviceId(nextId);
        }
      }

      return videoDevices;
    },
    []
  );

  const refreshCameras = useCallback(
    async (requestPermission = false): Promise<CameraDevice[]> => {
      if (
        typeof navigator === "undefined" ||
        !navigator.mediaDevices?.enumerateDevices
      ) {
        return [];
      }

      let probeStream: MediaStream | null = null;
      try {
        if (
          requestPermission &&
          !streamRef.current &&
          typeof navigator.mediaDevices.getUserMedia === "function"
        ) {
          probeStream = await navigator.mediaDevices.getUserMedia({
            video: true,
            audio: false,
          });
        }
        const devices = await enumerateVideoDevices();
        if (mountedRef.current) {
          setError(null);
        }
        return devices;
      } catch (err: unknown) {
        if (mountedRef.current) {
          setError(formatCameraError(err));
        }
        return [];
      } finally {
        stopMediaStream(probeStream);
      }
    },
    [enumerateVideoDevices]
  );

  const startCamera = useCallback(
    async (deviceIdOverride?: string): Promise<MediaStream | null> => {
      if (
        typeof navigator === "undefined" ||
        !navigator.mediaDevices?.getUserMedia
      ) {
        setError("Camera access is not supported in this browser.");
        return null;
      }

      const requestId = ++requestIdRef.current;
      const targetDeviceId = deviceIdOverride ?? selectedDeviceIdRef.current;

      stopMediaStream(streamRef.current);
      streamRef.current = null;
      detachVideoElement();

      const buildConstraints = (deviceId: string): MediaStreamConstraints => ({
        audio: false,
        video: deviceId
          ? {
              deviceId: { exact: deviceId },
              width: { ideal: 1280 },
              height: { ideal: 720 },
            }
          : {
              facingMode: "user",
              width: { ideal: 1280 },
              height: { ideal: 720 },
            },
      });

      let mediaStream: MediaStream;
      try {
        mediaStream = await navigator.mediaDevices.getUserMedia(
          buildConstraints(targetDeviceId)
        );
      } catch (err: unknown) {
        if (
          targetDeviceId &&
          err instanceof DOMException &&
          (err.name === "OverconstrainedError" || err.name === "NotFoundError")
        ) {
          try {
            mediaStream = await navigator.mediaDevices.getUserMedia(
              buildConstraints("")
            );
          } catch (retryErr: unknown) {
            if (mountedRef.current && requestId === requestIdRef.current) {
              isStreamingRef.current = false;
              setIsStreaming(false);
              setStream(null);
              setError(formatCameraError(retryErr));
            }
            return null;
          }
        } else {
          if (mountedRef.current && requestId === requestIdRef.current) {
            isStreamingRef.current = false;
            setIsStreaming(false);
            setStream(null);
            setError(formatCameraError(err));
          }
          return null;
        }
      }

      if (!mountedRef.current || requestId !== requestIdRef.current) {
        stopMediaStream(mediaStream);
        return null;
      }

      streamRef.current = mediaStream;
      isStreamingRef.current = true;

      const primaryTrack = mediaStream.getVideoTracks()[0];
      if (primaryTrack) {
        primaryTrack.addEventListener(
          "ended",
          () => {
            if (streamRef.current === mediaStream && mountedRef.current) {
              streamRef.current = null;
              isStreamingRef.current = false;
              detachVideoElement();
              setStream(null);
              setIsStreaming(false);
            }
          },
          { once: true }
        );
      }

      const activeDeviceId = primaryTrack?.getSettings().deviceId ?? targetDeviceId;
      if (activeDeviceId && activeDeviceId !== selectedDeviceIdRef.current) {
        selectedDeviceIdRef.current = activeDeviceId;
        setSelectedDeviceId(activeDeviceId);
        writeStoredDeviceId(activeDeviceId);
      }

      await setVideoElementStream(videoRef?.current, mediaStream);

      if (!mountedRef.current || requestId !== requestIdRef.current) {
        stopMediaStream(mediaStream);
        if (streamRef.current === mediaStream) {
          streamRef.current = null;
          isStreamingRef.current = false;
          detachVideoElement();
        }
        return null;
      }

      setStream(mediaStream);
      setIsStreaming(true);
      setError(null);
      void enumerateVideoDevices(activeDeviceId);

      return mediaStream;
    },
    [detachVideoElement, enumerateVideoDevices, videoRef]
  );

  const selectCamera = useCallback(
    (deviceId: string) => {
      const previousId = selectedDeviceIdRef.current;
      selectedDeviceIdRef.current = deviceId;
      setSelectedDeviceId(deviceId);
      writeStoredDeviceId(deviceId);

      if (isStreamingRef.current && deviceId !== previousId) {
        void startCamera(deviceId);
      }
    },
    [startCamera]
  );

  useEffect(() => {
    mountedRef.current = true;

    const bootstrap = async () => {
      const storedId = readStoredDeviceId();
      if (storedId) {
        selectedDeviceIdRef.current = storedId;
      }
      try {
        await enumerateVideoDevices(storedId);
      } catch {
        return;
      }
    };

    void bootstrap();

    const mediaDevices =
      typeof navigator !== "undefined" ? navigator.mediaDevices : undefined;
    const handleDeviceChange = () => {
      void enumerateVideoDevices();
    };

    mediaDevices?.addEventListener?.("devicechange", handleDeviceChange);

    return () => {
      mountedRef.current = false;
      requestIdRef.current += 1;
      mediaDevices?.removeEventListener?.("devicechange", handleDeviceChange);
      stopMediaStream(streamRef.current);
      streamRef.current = null;
      isStreamingRef.current = false;
      detachVideoElement();
    };
  }, [detachVideoElement, enumerateVideoDevices]);

  return {
    cameras,
    selectedDeviceId,
    isStreaming,
    stream,
    error,
    selectCamera,
    refreshCameras,
    startCamera,
    stopCamera,
  };
}
