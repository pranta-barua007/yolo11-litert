"use client";

import {
  type ChangeEvent,
  type RefObject,
  useCallback,
  useEffect,
  useRef,
  useState,
} from "react";
import { clamp } from "@/features/formcheck/lib/format";
import { validateWorkoutVideoFile } from "@/features/formcheck/lib/video";

export interface UploadedVideoState {
  readonly url: string;
  readonly name: string;
}

export interface UseWorkoutVideoOptions {
  readonly videoRef: RefObject<HTMLVideoElement | null>;
  readonly onBeforeLoadFile?: () => void;
  readonly onFileLoaded?: () => void;
  readonly onReplayStart?: () => void;
  readonly onBackwardSeek?: () => void;
  readonly onDecodeError?: () => void;
  readonly onEnded?: () => void;
}

export interface UseWorkoutVideoResult {
  readonly fileInputRef: RefObject<HTMLInputElement | null>;
  readonly uploadedVideo: UploadedVideoState | null;
  readonly uploadedVideoError: string | null;
  readonly isVideoPaused: boolean;
  readonly videoCurrentSec: number;
  readonly videoDurationSec: number;
  readonly playVideo: (video?: HTMLVideoElement | null) => void;
  readonly pauseVideo: () => void;
  readonly restartVideo: (options?: { readonly onlyIfEnded?: boolean }) => void;
  readonly triggerUpload: () => void;
  readonly handleFileChange: (event: ChangeEvent<HTMLInputElement>) => void;
  readonly togglePlayback: () => void;
  readonly replay: () => void;
  readonly seek: (seconds: number) => boolean;
  readonly clear: () => void;
  readonly clearError: () => void;
  readonly handleMetadata: () => void;
  readonly handleTimeUpdate: () => void;
  readonly handleError: () => void;
  readonly handleEnded: () => void;
}

function isExpectedPlayInterruption(error: unknown): boolean {
  return (
    error instanceof DOMException &&
    (error.name === "NotAllowedError" || error.name === "AbortError")
  );
}

export function useWorkoutVideo({
  videoRef,
  onBeforeLoadFile,
  onFileLoaded,
  onReplayStart,
  onBackwardSeek,
  onDecodeError,
  onEnded,
}: UseWorkoutVideoOptions): UseWorkoutVideoResult {
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const uploadedVideoUrlRef = useRef<string | null>(null);

  const [uploadedVideo, setUploadedVideo] = useState<UploadedVideoState | null>(
    null
  );
  const [uploadedVideoError, setUploadedVideoError] = useState<string | null>(
    null
  );
  const [isVideoPaused, setIsVideoPaused] = useState(false);
  const [videoCurrentSec, setVideoCurrentSec] = useState(0);
  const [videoDurationSec, setVideoDurationSec] = useState(0);

  const callbacksRef = useRef({
    onBeforeLoadFile,
    onFileLoaded,
    onReplayStart,
    onBackwardSeek,
    onDecodeError,
    onEnded,
  });

  useEffect(() => {
    callbacksRef.current = {
      onBeforeLoadFile,
      onFileLoaded,
      onReplayStart,
      onBackwardSeek,
      onDecodeError,
      onEnded,
    };
  }, [
    onBackwardSeek,
    onBeforeLoadFile,
    onDecodeError,
    onEnded,
    onFileLoaded,
    onReplayStart,
  ]);

  useEffect(() => {
    return () => {
      if (uploadedVideoUrlRef.current !== null) {
        URL.revokeObjectURL(uploadedVideoUrlRef.current);
        uploadedVideoUrlRef.current = null;
      }
    };
  }, []);

  const clear = useCallback(() => {
    if (uploadedVideoUrlRef.current !== null) {
      URL.revokeObjectURL(uploadedVideoUrlRef.current);
      uploadedVideoUrlRef.current = null;
    }
    const video = videoRef.current;
    if (video && video.srcObject === null) {
      video.pause();
      video.removeAttribute("src");
      video.load();
    }
    setUploadedVideo(null);
    setIsVideoPaused(false);
    setVideoCurrentSec(0);
    setVideoDurationSec(0);
  }, [videoRef]);

  const clearError = useCallback(() => {
    setUploadedVideoError(null);
  }, []);

  const reportDecodeError = useCallback(
    (message: string) => {
      clear();
      callbacksRef.current.onDecodeError?.();
      setUploadedVideoError(message);
    },
    [clear]
  );

  const playVideo = useCallback(
    (video?: HTMLVideoElement | null) => {
      const target = video ?? videoRef.current;
      const activeUrl = uploadedVideoUrlRef.current;
      if (!target || activeUrl === null) return;

      void target
        .play()
        .then(() => {
          if (uploadedVideoUrlRef.current !== activeUrl) return;
          setIsVideoPaused(false);
        })
        .catch((error: unknown) => {
          if (uploadedVideoUrlRef.current !== activeUrl) return;
          if (isExpectedPlayInterruption(error)) {
            setIsVideoPaused(true);
            return;
          }
          reportDecodeError(
            "Unable to decode this workout video. Try an H.264 MP4 or WebM file."
          );
        });
    },
    [reportDecodeError, videoRef]
  );

  const pauseVideo = useCallback(() => {
    const video = videoRef.current;
    if (!video || uploadedVideoUrlRef.current === null) return;
    if (!video.paused) {
      video.pause();
      setIsVideoPaused(true);
    }
  }, [videoRef]);

  const restartVideo = useCallback(
    (options?: { readonly onlyIfEnded?: boolean }) => {
      const video = videoRef.current;
      if (!video || uploadedVideoUrlRef.current === null) return;
      if (options?.onlyIfEnded && !video.ended) return;

      video.currentTime = 0;
      setVideoCurrentSec(0);
      playVideo(video);
    },
    [playVideo, videoRef]
  );

  useEffect(() => {
    if (!uploadedVideo) return;
    const video = videoRef.current;
    if (!video) return;

    video.srcObject = null;
    video.src = uploadedVideo.url;
    video.currentTime = 0;
    video.load();

    playVideo(video);
  }, [playVideo, uploadedVideo, videoRef]);

  const triggerUpload = useCallback(() => {
    fileInputRef.current?.click();
  }, []);

  const handleFileChange = useCallback(
    (event: ChangeEvent<HTMLInputElement>) => {
      const file = event.target.files?.[0];
      event.target.value = "";
      if (!file) return;

      const validationError = validateWorkoutVideoFile(file);
      if (validationError !== null) {
        setUploadedVideoError(validationError);
        return;
      }

      setUploadedVideoError(null);
      callbacksRef.current.onBeforeLoadFile?.();
      clear();

      const nextUrl = URL.createObjectURL(file);
      uploadedVideoUrlRef.current = nextUrl;
      setUploadedVideo({ url: nextUrl, name: file.name });
      setIsVideoPaused(false);
      setVideoCurrentSec(0);
      setVideoDurationSec(0);
      callbacksRef.current.onFileLoaded?.();
    },
    [clear]
  );

  const handleMetadata = useCallback(() => {
    const video = videoRef.current;
    if (!video || uploadedVideoUrlRef.current === null) return;

    if (Number.isFinite(video.duration) && video.duration > 0) {
      setVideoDurationSec(video.duration);
    }
    setVideoCurrentSec(video.currentTime);
  }, [videoRef]);

  const handleTimeUpdate = useCallback(() => {
    const video = videoRef.current;
    if (!video || uploadedVideoUrlRef.current === null) return;
    setVideoCurrentSec(video.currentTime);
  }, [videoRef]);

  const seek = useCallback(
    (seconds: number): boolean => {
      const video = videoRef.current;
      if (!video || uploadedVideoUrlRef.current === null) return false;

      const duration =
        Number.isFinite(video.duration) && video.duration > 0
          ? video.duration
          : videoDurationSec;
      const clamped = clamp(seconds, 0, Math.max(0, duration));

      if (clamped < video.currentTime) {
        callbacksRef.current.onBackwardSeek?.();
      }

      video.currentTime = clamped;
      setVideoCurrentSec(clamped);
      return true;
    },
    [videoDurationSec, videoRef]
  );

  const togglePlayback = useCallback(() => {
    const video = videoRef.current;
    if (!video || uploadedVideoUrlRef.current === null) return;

    if (video.paused || video.ended) {
      if (video.ended) {
        video.currentTime = 0;
        setVideoCurrentSec(0);
        callbacksRef.current.onReplayStart?.();
      }
      playVideo(video);
    } else {
      video.pause();
      setIsVideoPaused(true);
    }
  }, [playVideo, videoRef]);

  const replay = useCallback(() => {
    const video = videoRef.current;
    if (!video || uploadedVideoUrlRef.current === null) return;

    callbacksRef.current.onReplayStart?.();
    video.currentTime = 0;
    setVideoCurrentSec(0);
    playVideo(video);
  }, [playVideo, videoRef]);

  const handleError = useCallback(() => {
    if (uploadedVideoUrlRef.current === null) return;
    reportDecodeError(
      "This video codec could not be decoded by your browser. Upload an H.264 MP4 or WebM file."
    );
  }, [reportDecodeError]);

  const handleEnded = useCallback(() => {
    if (uploadedVideoUrlRef.current === null) return;
    setIsVideoPaused(true);
    callbacksRef.current.onEnded?.();
  }, []);

  return {
    fileInputRef,
    uploadedVideo,
    uploadedVideoError,
    isVideoPaused,
    videoCurrentSec,
    videoDurationSec,
    playVideo,
    pauseVideo,
    restartVideo,
    triggerUpload,
    handleFileChange,
    togglePlayback,
    replay,
    seek,
    clear,
    clearError,
    handleMetadata,
    handleTimeUpdate,
    handleError,
    handleEnded,
  };
}
