"use client";

import {
  type ChangeEvent,
  type MouseEvent,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  useSyncExternalStore,
} from "react";
import { HugeiconsIcon } from "@hugeicons/react";
import {
  Activity01Icon,
  AiVoiceIcon,
  Alert02Icon,
  BookOpen01Icon,
  Camera01Icon,
  Cancel01Icon,
  CheckmarkCircle02Icon,
  Dumbbell01Icon,
  Film01Icon,
  FlipHorizontalIcon,
  PauseIcon,
  PlayIcon,
  RotateCcwIcon,
  StopIcon,
  Upload01Icon,
  UserGroupIcon,
  VolumeHighIcon,
  VolumeMute01Icon,
} from "@hugeicons/core-free-icons";
import { FullscreenButton } from "@/components/fullscreen-button";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Empty,
  EmptyContent,
  EmptyDescription,
  EmptyHeader,
  EmptyMedia,
  EmptyTitle,
} from "@/components/ui/empty";
import { Progress } from "@/components/ui/progress";
import {
  Select,
  SelectContent,
  SelectGroup,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Spinner } from "@/components/ui/spinner";
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group";
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "@/components/ui/tooltip";
import {
  createAthleteTrackerState,
  lockAthleteAtPoint,
  matchAthlete,
} from "@/features/formcheck/athlete-tracker";
import {
  type AudioCapabilities,
  type TrainerAudioCoach,
  createTrainerAudioCoach,
  getAudioCapabilities,
} from "@/features/formcheck/audio";
import { ExerciseGuideDialog } from "@/features/formcheck/components/exercise-guide-dialog";
import { ExercisePicker } from "@/features/formcheck/components/exercise-picker";
import { FormFeedback } from "@/features/formcheck/components/form-feedback";
import { ReadinessPanel } from "@/features/formcheck/components/readiness-panel";
import { RepCounter } from "@/features/formcheck/components/rep-counter";
import { SessionSummary } from "@/features/formcheck/components/session-summary";
import {
  DEFAULT_AUDIO_MODE,
  LIVE_CAMERA_TIMING,
  RECORDED_VIDEO_TIMING,
} from "@/features/formcheck/constants";
import { EXERCISES } from "@/features/formcheck/exercises";
import { formatSetDuration } from "@/features/formcheck/format";
import { drawTrainerOverlay } from "@/features/formcheck/overlay";
import {
  createSelectingState,
  finishSession,
  pauseSession,
  resumeSession,
  skipCountdown,
  startCalibration,
  stepTrainerFrame,
} from "@/features/formcheck/trainer";
import type {
  AthleteMatchResult,
  AudioMode,
  ExerciseId,
  PauseReason,
  TrackedAthleteState,
  TrainerEvent,
  TrainerSessionState,
} from "@/features/formcheck/types";
import { validateWorkoutVideoFile } from "@/features/formcheck/video";
import { useCamera } from "@/hooks/use-camera";
import { useFps } from "@/hooks/use-fps";
import { useFullscreen } from "@/hooks/use-fullscreen";
import {
  type OverlaySnapshot,
  useInferencePipeline,
} from "@/hooks/use-inference-pipeline";
import { useYoloModel } from "@/hooks/use-yolo-model";
import { cn } from "@/lib/utils";
import { POSE_MODEL_ID } from "@/lib/yolo/catalog";
import { DEFAULT_INFERENCE_CONFIG } from "@/lib/yolo/constants";
import type { Detection, InferenceResult } from "@/lib/yolo/types";

type MediaSourceKind = "none" | "camera" | "file";

interface UploadedVideoState {
  readonly url: string;
  readonly name: string;
}

const UI_THROTTLE_MS = 80;

const SERVER_AUDIO_CAPABILITIES: AudioCapabilities = {
  webAudio: false,
  speechSynthesis: false,
};

let cachedClientAudioCapabilities: AudioCapabilities | null = null;

function getClientAudioCapabilities(): AudioCapabilities {
  if (cachedClientAudioCapabilities === null) {
    cachedClientAudioCapabilities = getAudioCapabilities();
  }
  return cachedClientAudioCapabilities;
}

function subscribeAudioCapabilities(): () => void {
  return () => {};
}

const EMPTY_ATHLETE_MATCH: AthleteMatchResult = {
  athlete: null,
  bystanders: [],
  bystanderCount: 0,
  nextState: createAthleteTrackerState(),
};

const PAUSE_COPY: Readonly<
  Record<PauseReason, { readonly title: string; readonly description: string }>
> = {
  manual: {
    title: "Set paused",
    description:
      "Take a breather, then resume to re-verify your starting posture.",
  },
  athlete_lost: {
    title: "Tracking paused",
    description:
      "You stepped out of frame for over two seconds. Return to frame and resume.",
  },
  camera_stopped: {
    title: "Video source stopped",
    description:
      "Restart your camera or upload a workout video to continue this set.",
  },
};

function resolveAvailableAudioMode(
  desired: AudioMode,
  capabilities: AudioCapabilities
): AudioMode {
  if (desired === "voice") {
    if (capabilities.speechSynthesis) return "voice";
    return capabilities.webAudio ? "chimes" : "muted";
  }
  if (desired === "chimes") {
    return capabilities.webAudio ? "chimes" : "muted";
  }
  return "muted";
}

function shouldCommitSessionImmediately(
  prev: TrainerSessionState,
  next: TrainerSessionState
): boolean {
  if (prev.status !== next.status) return true;

  if (prev.status === "active" && next.status === "active") {
    return (
      prev.activeSide !== next.activeSide ||
      prev.metrics.repCount !== next.metrics.repCount ||
      prev.metrics.repPhase !== next.metrics.repPhase ||
      prev.metrics.currentQuality !== next.metrics.currentQuality ||
      prev.metrics.partialRepHint !== next.metrics.partialRepHint ||
      prev.metrics.activeViolations.length !==
        next.metrics.activeViolations.length
    );
  }

  if (prev.status === "calibrating" && next.status === "calibrating") {
    if (
      prev.activeSide !== next.activeSide ||
      prev.readiness.isReady !== next.readiness.isReady ||
      prev.readiness.primaryPrompt !== next.readiness.primaryPrompt
    ) {
      return true;
    }

    for (let i = 0; i < next.readiness.checks.length; i++) {
      if (prev.readiness.checks[i]?.passed !== next.readiness.checks[i].passed) {
        return true;
      }
    }
    return false;
  }

  if (prev.status === "countdown" && next.status === "countdown") {
    return (
      prev.secondsRemaining !== next.secondsRemaining ||
      prev.activeSide !== next.activeSide
    );
  }

  return false;
}

function mapClientPointToVideoCoords(
  video: HTMLVideoElement,
  clientX: number,
  clientY: number,
  mirrored: boolean
): { x: number; y: number } | null {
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

function isAudioMode(value: string | undefined): value is AudioMode {
  return value === "chimes" || value === "voice" || value === "muted";
}

function isExpectedPlayInterruption(error: unknown): boolean {
  return (
    error instanceof DOMException &&
    (error.name === "NotAllowedError" || error.name === "AbortError")
  );
}

export function FormCheckClient() {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const stageRef = useRef<HTMLDivElement | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const { activeModel, runtimeState, reloadModel } = useYoloModel({
    fixedModelId: POSE_MODEL_ID,
  });

  const {
    cameras,
    selectedDeviceId,
    isStreaming: isCameraStreaming,
    stream: cameraStream,
    error: cameraError,
    selectCamera,
    startCamera,
    stopCamera,
  } = useCamera({ videoRef });

  const { fps, tick: tickFps, reset: resetFps } = useFps();
  const { isFullscreen, exitFullscreen, toggleFullscreen } =
    useFullscreen(stageRef);

  const audioCapabilities = useSyncExternalStore(
    subscribeAudioCapabilities,
    getClientAudioCapabilities,
    () => SERVER_AUDIO_CAPABILITIES
  );

  const [sessionState, setSessionState] = useState<TrainerSessionState>(() =>
    createSelectingState()
  );
  const [uploadedVideo, setUploadedVideo] = useState<UploadedVideoState | null>(
    null
  );
  const [uploadedVideoError, setUploadedVideoError] = useState<string | null>(
    null
  );
  const [isVideoPaused, setIsVideoPaused] = useState(false);
  const [mirrored, setMirrored] = useState(true);
  const [audioMode, setAudioMode] = useState<AudioMode>(DEFAULT_AUDIO_MODE);
  const [bystanderCount, setBystanderCount] = useState(0);
  const [guideExerciseId, setGuideExerciseId] = useState<ExerciseId | null>(
    null
  );

  const resolvedAudioMode = resolveAvailableAudioMode(
    audioMode,
    audioCapabilities
  );

  const mediaSourceKind: MediaSourceKind = isCameraStreaming
    ? "camera"
    : uploadedVideo !== null
      ? "file"
      : "none";
  const hasActiveVideoSource = mediaSourceKind !== "none";
  const isPipelineStreaming =
    hasActiveVideoSource && sessionState.status !== "summary";

  const selectedExerciseId: ExerciseId | null =
    sessionState.status === "selecting" ? null : sessionState.exerciseId;
  const selectedExercise = selectedExerciseId
    ? EXERCISES[selectedExerciseId]
    : null;
  const guideExercise = guideExerciseId ? EXERCISES[guideExerciseId] : null;

  const sessionRef = useRef<TrainerSessionState>(sessionState);
  const mediaSourceKindRef = useRef<MediaSourceKind>(mediaSourceKind);
  const mirroredRef = useRef<boolean>(mirrored);
  const audioModeRef = useRef<AudioMode>(resolvedAudioMode);
  const audioCoachRef = useRef<TrainerAudioCoach | null>(null);
  const uploadedVideoUrlRef = useRef<string | null>(null);
  const trackerStateRef = useRef<TrackedAthleteState>(
    createAthleteTrackerState()
  );
  const latestDetectionsRef = useRef<readonly Detection[]>([]);
  const latestMatchRef = useRef<AthleteMatchResult>(EMPTY_ATHLETE_MATCH);
  const lastUiCommitMsRef = useRef<number>(0);
  const lastCommittedBystanderCountRef = useRef<number>(0);

  useEffect(() => {
    mediaSourceKindRef.current = mediaSourceKind;
  }, [mediaSourceKind]);

  useEffect(() => {
    mirroredRef.current = mirrored;
  }, [mirrored]);

  useEffect(() => {
    audioModeRef.current = resolvedAudioMode;
  }, [resolvedAudioMode]);

  useEffect(() => {
    const coach = createTrainerAudioCoach();
    audioCoachRef.current = coach;
    return () => {
      coach.dispose();
      audioCoachRef.current = null;
    };
  }, []);

  useEffect(() => {
    return () => {
      if (uploadedVideoUrlRef.current !== null) {
        URL.revokeObjectURL(uploadedVideoUrlRef.current);
        uploadedVideoUrlRef.current = null;
      }
    };
  }, []);

  const commitSession = useCallback((nextState: TrainerSessionState) => {
    sessionRef.current = nextState;
    lastUiCommitMsRef.current = performance.now();
    setSessionState(nextState);
  }, []);

  const playTrainerEvents = useCallback((events: readonly TrainerEvent[]) => {
    const coach = audioCoachRef.current;
    if (!coach || events.length === 0) return;
    const mode = audioModeRef.current;
    for (const event of events) {
      coach.playEvent(event, mode);
    }
  }, []);

  const resetTracking = useCallback(() => {
    trackerStateRef.current = createAthleteTrackerState();
    latestDetectionsRef.current = [];
    latestMatchRef.current = EMPTY_ATHLETE_MATCH;
    lastCommittedBystanderCountRef.current = 0;
    setBystanderCount(0);
  }, []);

  const clearUploadedVideo = useCallback(() => {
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
  }, []);

  const reportUploadedVideoDecodeError = useCallback(
    (message: string) => {
      clearUploadedVideo();
      resetFps();
      resetTracking();
      mediaSourceKindRef.current = "none";
      setUploadedVideoError(message);
    },
    [clearUploadedVideo, resetFps, resetTracking]
  );

  const playUploadedVideo = useCallback(
    (video: HTMLVideoElement) => {
      void video
        .play()
        .then(() => {
          setIsVideoPaused(false);
        })
        .catch((error: unknown) => {
          if (isExpectedPlayInterruption(error)) {
            setIsVideoPaused(true);
            return;
          }
          reportUploadedVideoDecodeError(
            "Unable to decode this workout video. Try an H.264 MP4 or WebM file."
          );
        });
    },
    [reportUploadedVideoDecodeError]
  );

  useEffect(() => {
    if (!uploadedVideo) return;
    const video = videoRef.current;
    if (!video) return;

    video.srcObject = null;
    video.src = uploadedVideo.url;
    video.currentTime = 0;
    video.load();

    playUploadedVideo(video);
  }, [playUploadedVideo, uploadedVideo]);

  useEffect(() => {
    const videoTrack = cameraStream?.getVideoTracks()[0];
    if (!videoTrack) return;

    const handleTrackEnded = () => {
      resetFps();
      resetTracking();
      mediaSourceKindRef.current = "none";
      const current = sessionRef.current;
      if (
        current.status === "active" ||
        ((current.status === "calibrating" || current.status === "countdown") &&
          current.resumeMetrics !== null)
      ) {
        commitSession(pauseSession(current, "camera_stopped"));
      }
    };

    videoTrack.addEventListener("ended", handleTrackEnded);
    return () => {
      videoTrack.removeEventListener("ended", handleTrackEnded);
    };
  }, [cameraStream, commitSession, resetFps, resetTracking]);

  const handleDetections = useCallback(
    (result: InferenceResult) => {
      const video = videoRef.current;
      const width = video?.videoWidth ?? 0;
      const height = video?.videoHeight ?? 0;

      const match = matchAthlete(
        trackerStateRef.current,
        result.detections,
        width,
        height
      );
      trackerStateRef.current = match.nextState;
      latestDetectionsRef.current = result.detections;
      latestMatchRef.current = match;

      const isFile = mediaSourceKindRef.current === "file";
      const nowMs = isFile
        ? Math.round((video?.currentTime ?? 0) * 1000)
        : performance.now();
      const timing = isFile ? RECORDED_VIDEO_TIMING : LIVE_CAMERA_TIMING;

      const prevSession = sessionRef.current;
      const step = stepTrainerFrame({
        state: prevSession,
        athlete: match.athlete,
        frameWidth: width,
        frameHeight: height,
        nowMs,
        timing,
      });

      sessionRef.current = step.state;
      playTrainerEvents(step.events);

      const wallNowMs = performance.now();
      const bystanderChanged =
        match.bystanderCount !== lastCommittedBystanderCountRef.current;
      const immediate =
        bystanderChanged ||
        shouldCommitSessionImmediately(prevSession, step.state);

      if (
        immediate ||
        wallNowMs - lastUiCommitMsRef.current >= UI_THROTTLE_MS
      ) {
        lastUiCommitMsRef.current = wallNowMs;
        lastCommittedBystanderCountRef.current = match.bystanderCount;
        setSessionState(step.state);
        setBystanderCount(match.bystanderCount);
      }
    },
    [playTrainerEvents]
  );

  const renderOverlay = useCallback(
    (
      ctx: CanvasRenderingContext2D,
      _snapshot: OverlaySnapshot,
      width: number,
      height: number
    ) => {
      drawTrainerOverlay(
        ctx,
        {
          session: sessionRef.current,
          athlete: latestMatchRef.current.athlete,
          bystanders: latestMatchRef.current.bystanders,
          mirrored: mirroredRef.current,
        },
        width,
        height
      );
    },
    []
  );

  const {
    metrics: inferenceMetrics,
    error: inferenceError,
    redrawOverlay,
  } = useInferencePipeline({
    runtimeState,
    config: DEFAULT_INFERENCE_CONFIG,
    videoRef,
    canvasRef,
    isStreaming: isPipelineStreaming,
    onDetections: handleDetections,
    renderOverlay,
    onFrameComplete: tickFps,
  });

  const handleSelectExercise = useCallback(
    (exerciseId: ExerciseId) => {
      audioCoachRef.current?.cancelSpeech();
      resetTracking();
      commitSession(startCalibration(exerciseId));

      if (mediaSourceKindRef.current === "file" && videoRef.current) {
        const video = videoRef.current;
        if (video.ended) {
          video.currentTime = 0;
          playUploadedVideo(video);
        }
      }

      if (mediaSourceKindRef.current !== "none") {
        redrawOverlay();
      }
    },
    [commitSession, playUploadedVideo, redrawOverlay, resetTracking]
  );

  const handleChangeExercise = useCallback(() => {
    audioCoachRef.current?.cancelSpeech();
    resetTracking();
    commitSession(createSelectingState());
  }, [commitSession, resetTracking]);

  const handleStartCamera = useCallback(async () => {
    setUploadedVideoError(null);
    clearUploadedVideo();
    mirroredRef.current = true;
    setMirrored(true);
    mediaSourceKindRef.current = "camera";
    resetTracking();

    const startedStream = await startCamera();
    if (startedStream === null) {
      mediaSourceKindRef.current = "none";
      return;
    }

    const current = sessionRef.current;
    if (current.status === "paused" && current.pauseReason === "camera_stopped") {
      commitSession(resumeSession(current));
    } else if (current.status === "summary") {
      commitSession(startCalibration(current.exerciseId));
    }
  }, [clearUploadedVideo, commitSession, resetTracking, startCamera]);

  const handleStopCamera = useCallback(() => {
    audioCoachRef.current?.cancelSpeech();
    stopCamera();
    resetFps();
    resetTracking();
    mediaSourceKindRef.current = "none";

    const current = sessionRef.current;
    if (
      current.status === "active" ||
      ((current.status === "calibrating" || current.status === "countdown") &&
        current.resumeMetrics !== null)
    ) {
      commitSession(pauseSession(current, "camera_stopped"));
    }
  }, [commitSession, resetFps, resetTracking, stopCamera]);

  const handleTriggerVideoUpload = useCallback(() => {
    fileInputRef.current?.click();
  }, []);

  const handleVideoFileChange = useCallback(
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
      audioCoachRef.current?.cancelSpeech();
      if (isCameraStreaming) {
        stopCamera();
      }
      resetFps();
      clearUploadedVideo();

      const nextUrl = URL.createObjectURL(file);
      uploadedVideoUrlRef.current = nextUrl;
      mirroredRef.current = false;
      setMirrored(false);
      mediaSourceKindRef.current = "file";
      resetTracking();
      setUploadedVideo({ url: nextUrl, name: file.name });
      setIsVideoPaused(false);

      const current = sessionRef.current;
      if (current.status !== "selecting") {
        commitSession(startCalibration(current.exerciseId));
      }
    },
    [
      clearUploadedVideo,
      commitSession,
      isCameraStreaming,
      resetFps,
      resetTracking,
      stopCamera,
    ]
  );

  const handleToggleVideoPlayback = useCallback(() => {
    const video = videoRef.current;
    if (!video || mediaSourceKindRef.current !== "file") return;

    if (video.paused || video.ended) {
      if (video.ended) {
        video.currentTime = 0;
        resetTracking();
        if (sessionRef.current.status !== "selecting") {
          commitSession(startCalibration(sessionRef.current.exerciseId));
        }
      }
      playUploadedVideo(video);
    } else {
      video.pause();
      setIsVideoPaused(true);
    }
  }, [commitSession, playUploadedVideo, resetTracking]);

  const handleReplayVideo = useCallback(() => {
    const video = videoRef.current;
    if (!video || mediaSourceKindRef.current !== "file") return;

    audioCoachRef.current?.cancelSpeech();
    resetTracking();
    if (sessionRef.current.status !== "selecting") {
      commitSession(startCalibration(sessionRef.current.exerciseId));
    }
    video.currentTime = 0;
    playUploadedVideo(video);
  }, [commitSession, playUploadedVideo, resetTracking]);

  const handleCloseUploadedVideo = useCallback(() => {
    audioCoachRef.current?.cancelSpeech();
    clearUploadedVideo();
    resetFps();
    resetTracking();
    mediaSourceKindRef.current = "none";

    const current = sessionRef.current;
    if (current.status === "active") {
      commitSession(pauseSession(current, "camera_stopped"));
    }
  }, [clearUploadedVideo, commitSession, resetFps, resetTracking]);

  const handleVideoError = useCallback(() => {
    if (mediaSourceKindRef.current !== "file") return;
    reportUploadedVideoDecodeError(
      "This video codec could not be decoded by your browser. Upload an H.264 MP4 or WebM file."
    );
  }, [reportUploadedVideoDecodeError]);

  const handleVideoEnded = useCallback(() => {
    if (mediaSourceKindRef.current !== "file") return;
    setIsVideoPaused(true);

    const current = sessionRef.current;
    if (current.status === "active" || current.status === "paused") {
      void exitFullscreen();
      const finished = finishSession(current);
      commitSession(finished.state);
      playTrainerEvents(finished.events);
    }
  }, [commitSession, exitFullscreen, playTrainerEvents]);

  const handlePauseSet = useCallback(() => {
    audioCoachRef.current?.cancelSpeech();
    commitSession(pauseSession(sessionRef.current, "manual"));

    if (
      mediaSourceKindRef.current === "file" &&
      videoRef.current &&
      !videoRef.current.paused
    ) {
      videoRef.current.pause();
      setIsVideoPaused(true);
    }
  }, [commitSession]);

  const handleResumeSet = useCallback(() => {
    const current = sessionRef.current;
    if (current.status !== "paused") return;

    if (mediaSourceKindRef.current === "none") {
      void handleStartCamera();
      return;
    }

    commitSession(resumeSession(current));
    if (mediaSourceKindRef.current === "file" && videoRef.current) {
      playUploadedVideo(videoRef.current);
    }
  }, [commitSession, handleStartCamera, playUploadedVideo]);

  const handleFinishSet = useCallback(() => {
    audioCoachRef.current?.cancelSpeech();
    void exitFullscreen();

    const finished = finishSession(sessionRef.current);
    commitSession(finished.state);
    playTrainerEvents(finished.events);

    if (
      mediaSourceKindRef.current === "file" &&
      videoRef.current &&
      !videoRef.current.paused
    ) {
      videoRef.current.pause();
      setIsVideoPaused(true);
    }
  }, [commitSession, exitFullscreen, playTrainerEvents]);

  const handleSkipCountdown = useCallback(() => {
    const current = sessionRef.current;
    if (current.status !== "countdown") return;

    const nowMs =
      mediaSourceKindRef.current === "file"
        ? Math.round((videoRef.current?.currentTime ?? 0) * 1000)
        : performance.now();
    const skipped = skipCountdown(current, nowMs);
    commitSession(skipped.state);
    playTrainerEvents(skipped.events);
  }, [commitSession, playTrainerEvents]);

  const handleNextSet = useCallback(() => {
    const current = sessionRef.current;
    if (current.status !== "summary") return;

    audioCoachRef.current?.cancelSpeech();
    resetTracking();
    commitSession(startCalibration(current.exerciseId));

    if (mediaSourceKindRef.current === "file" && videoRef.current) {
      videoRef.current.currentTime = 0;
      playUploadedVideo(videoRef.current);
    }
  }, [commitSession, playUploadedVideo, resetTracking]);

  const handleToggleMirror = useCallback(() => {
    const nextMirrored = !mirroredRef.current;
    mirroredRef.current = nextMirrored;
    setMirrored(nextMirrored);
    redrawOverlay();
  }, [redrawOverlay]);

  const handleAudioModeChange = useCallback((nextMode: AudioMode) => {
    setAudioMode(nextMode);
    audioModeRef.current = nextMode;
    if (nextMode !== "voice") {
      audioCoachRef.current?.cancelSpeech();
    }
  }, []);

  const applyAthleteLock = useCallback(
    (pointX: number, pointY: number) => {
      const video = videoRef.current;
      if (!video || video.videoWidth <= 0 || video.videoHeight <= 0) return;

      const detections = latestDetectionsRef.current;
      const lockedState = lockAthleteAtPoint(detections, pointX, pointY);
      if (lockedState === null) return;

      const rematched = matchAthlete(
        lockedState,
        detections,
        video.videoWidth,
        video.videoHeight
      );
      trackerStateRef.current = rematched.nextState;
      latestMatchRef.current = rematched;
      lastCommittedBystanderCountRef.current = rematched.bystanderCount;
      setBystanderCount(rematched.bystanderCount);
      redrawOverlay();
    },
    [redrawOverlay]
  );

  const handleStageClick = useCallback(
    (event: MouseEvent<HTMLDivElement>) => {
      if (!hasActiveVideoSource || sessionRef.current.status === "summary") {
        return;
      }

      if (
        event.target instanceof Element &&
        event.target.closest("button, a, input, [role='button']")
      ) {
        return;
      }

      const video = videoRef.current;
      if (!video) return;

      const coords = mapClientPointToVideoCoords(
        video,
        event.clientX,
        event.clientY,
        mirroredRef.current
      );
      if (!coords) return;

      applyAthleteLock(coords.x, coords.y);
    },
    [applyAthleteLock, hasActiveVideoSource]
  );

  const handleSwitchBystander = useCallback(() => {
    const nextBystander = latestMatchRef.current.bystanders[0];
    if (!nextBystander) return;
    const [x, y, w, h] = nextBystander.box;
    applyAthleteLock(x + w * 0.5, y + h * 0.5);
  }, [applyAthleteLock]);

  const selectableCameras = useMemo(
    () => cameras.filter((camera) => camera.deviceId.length > 0),
    [cameras]
  );

  const cameraItems = useMemo(
    () =>
      selectableCameras.map((camera) => ({
        label: camera.label,
        value: camera.deviceId,
      })),
    [selectableCameras]
  );

  const activeCameraId = selectableCameras.some(
    (camera) => camera.deviceId === selectedDeviceId
  )
    ? selectedDeviceId
    : (selectableCameras[0]?.deviceId ?? null);

  const isModelLoading =
    runtimeState.status === "idle" || runtimeState.status === "loading";
  const isModelReady = runtimeState.status === "ready";
  const deviceLabel =
    runtimeState.status === "ready" || runtimeState.status === "loading"
      ? runtimeState.accelerator === "webgpu"
        ? "WebGPU"
        : "WASM"
      : null;

  const activeMetrics =
    sessionState.status === "active" || sessionState.status === "paused"
      ? sessionState.metrics
      : null;
  const activePrimaryAngle =
    activeMetrics && selectedExercise
      ? (activeMetrics.jointAngles[selectedExercise.primaryJoint.id] ?? null)
      : null;
  const activePrimaryCue =
    sessionState.status === "active"
      ? (sessionState.metrics.activeViolations[0]?.message ??
        sessionState.metrics.partialRepHint)
      : null;
  const activePrimaryCueSeverity =
    sessionState.status === "active"
      ? (sessionState.metrics.activeViolations[0]?.severity ??
        (sessionState.metrics.partialRepHint ? "warning" : null))
      : null;

  const showSummaryView =
    sessionState.status === "summary" && selectedExercise !== null;

  return (
    <div className="mx-auto flex w-full max-w-7xl flex-1 flex-col gap-4 px-4 py-4 sm:gap-5 sm:px-6 sm:py-5">
      <input
        ref={fileInputRef}
        type="file"
        accept="video/mp4,video/webm,video/quicktime,.mp4,.webm,.mov"
        aria-label="Upload workout video"
        onChange={handleVideoFileChange}
        className="sr-only"
      />

      <div className="flex flex-col gap-1">
        <div className="flex items-center gap-2">
          <span
            className="flex size-8 shrink-0 items-center justify-center rounded-xl bg-status-pose/15 text-status-pose"
            aria-hidden="true"
          >
            <HugeiconsIcon
              icon={Dumbbell01Icon}
              strokeWidth={2}
              className="size-4"
            />
          </span>
          <h1 className="text-xl font-semibold tracking-tight text-balance text-foreground sm:text-2xl">
            FormCheck AI
          </h1>
        </div>
        <p className="text-sm text-muted-foreground">
          Real-time biomechanics coach with pose validation, single-athlete
          tracking, and recorded workout video analysis.
        </p>
      </div>

      <div className="grid flex-1 grid-cols-1 gap-4 lg:grid-cols-12 lg:items-start lg:gap-6">
        <aside className="order-2 flex min-w-0 flex-col gap-4 lg:order-1 lg:col-span-4 xl:col-span-3">
          <ExercisePicker
            selectedExerciseId={selectedExerciseId}
            onSelectExercise={handleSelectExercise}
            onOpenGuide={(exerciseId) => setGuideExerciseId(exerciseId)}
          />

          {selectedExercise &&
          hasActiveVideoSource &&
          (sessionState.status === "calibrating" ||
            sessionState.status === "countdown") ? (
            <ReadinessPanel
              exercise={selectedExercise}
              status={sessionState.status}
              readiness={sessionState.readiness}
              secondsRemaining={
                sessionState.status === "countdown"
                  ? sessionState.secondsRemaining
                  : undefined
              }
              onSkipCountdown={
                sessionState.status === "countdown"
                  ? handleSkipCountdown
                  : undefined
              }
              onOpenGuide={() => setGuideExerciseId(selectedExercise.id)}
            />
          ) : null}

          {selectedExercise &&
          (sessionState.status === "active" ||
            sessionState.status === "paused") ? (
            <>
              <RepCounter
                exercise={selectedExercise}
                reps={sessionState.metrics.repCount}
                phase={sessionState.metrics.repPhase}
                activeSide={sessionState.activeSide}
                activeDurationMs={sessionState.metrics.activeDurationMs}
                primaryAngle={activePrimaryAngle}
                isPaused={sessionState.status === "paused"}
              />

              <FormFeedback
                quality={sessionState.metrics.currentQuality}
                violations={sessionState.metrics.activeViolations}
                partialRepHint={sessionState.metrics.partialRepHint}
                hasPose={activePrimaryAngle !== null}
                isPaused={sessionState.status === "paused"}
              />
            </>
          ) : null}
        </aside>

        <section
          aria-label="Workout coaching stage"
          className="order-1 flex min-w-0 flex-col gap-3 lg:order-2 lg:col-span-8 xl:col-span-9"
        >
          <div className="flex flex-wrap items-center justify-between gap-2.5 rounded-3xl border border-border bg-card px-4 py-2.5">
            <div className="flex min-w-0 flex-wrap items-center gap-2">
              <Badge
                variant="outline"
                className={cn(
                  isModelReady &&
                    "border-status-ready/30 bg-status-ready/15 text-status-ready",
                  isModelLoading && "border-border bg-muted text-foreground",
                  runtimeState.status === "error" &&
                    "border-destructive/30 bg-destructive/15 text-destructive"
                )}
              >
                {isModelLoading ? (
                  <Spinner />
                ) : (
                  <HugeiconsIcon
                    icon={
                      runtimeState.status === "error"
                        ? Alert02Icon
                        : Activity01Icon
                    }
                    strokeWidth={2}
                    aria-hidden="true"
                  />
                )}
                <span>
                  {isModelReady
                    ? activeModel.label
                    : runtimeState.status === "error"
                      ? "Model error"
                      : "Loading Pose Model…"}
                </span>
              </Badge>

              {deviceLabel ? (
                <Badge variant="secondary" className="font-mono">
                  {deviceLabel}
                </Badge>
              ) : null}

              {isPipelineStreaming ? (
                <div className="flex items-center gap-2.5 font-mono text-xs tabular-nums text-muted-foreground">
                  <span>
                    {inferenceMetrics
                      ? `${Math.round(inferenceMetrics.inferenceMs)} ms`
                      : "-- ms"}
                  </span>
                  <span>{fps} FPS</span>
                </div>
              ) : null}
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <ToggleGroup
                value={[resolvedAudioMode]}
                onValueChange={(values) => {
                  const next = values[0];
                  if (isAudioMode(next)) {
                    handleAudioModeChange(next);
                  }
                }}
                variant="outline"
                size="sm"
                spacing={0}
                aria-label="Audio coaching mode"
              >
                <Tooltip>
                  <TooltipTrigger
                    render={
                      <ToggleGroupItem
                        value="chimes"
                        disabled={!audioCapabilities.webAudio}
                        aria-label="Chimes audio cues"
                      />
                    }
                  >
                    <HugeiconsIcon
                      icon={VolumeHighIcon}
                      strokeWidth={2}
                      data-icon="inline-start"
                      aria-hidden="true"
                    />
                    <span className="hidden sm:inline">Chimes</span>
                  </TooltipTrigger>
                  <TooltipContent>
                    {audioCapabilities.webAudio
                      ? "Play audio chimes for countdown, reps, and cues"
                      : "Web Audio API is unavailable in this browser"}
                  </TooltipContent>
                </Tooltip>

                <Tooltip>
                  <TooltipTrigger
                    render={
                      <ToggleGroupItem
                        value="voice"
                        disabled={!audioCapabilities.speechSynthesis}
                        aria-label="Voice and chime coaching cues"
                      />
                    }
                  >
                    <HugeiconsIcon
                      icon={AiVoiceIcon}
                      strokeWidth={2}
                      data-icon="inline-start"
                      aria-hidden="true"
                    />
                    <span className="hidden sm:inline">Voice</span>
                  </TooltipTrigger>
                  <TooltipContent>
                    {audioCapabilities.speechSynthesis
                      ? "Speak rep counts and posture cues aloud"
                      : "Speech Synthesis is unavailable in this browser"}
                  </TooltipContent>
                </Tooltip>

                <Tooltip>
                  <TooltipTrigger
                    render={
                      <ToggleGroupItem
                        value="muted"
                        aria-label="Mute audio cues"
                      />
                    }
                  >
                    <HugeiconsIcon
                      icon={VolumeMute01Icon}
                      strokeWidth={2}
                      data-icon="inline-start"
                      aria-hidden="true"
                    />
                    <span className="hidden sm:inline">Muted</span>
                  </TooltipTrigger>
                  <TooltipContent>Mute all trainer audio</TooltipContent>
                </Tooltip>
              </ToggleGroup>

              {mediaSourceKind !== "file" && selectableCameras.length > 1 ? (
                <Select
                  items={cameraItems}
                  value={activeCameraId}
                  onValueChange={(value) => {
                    if (value) {
                      selectCamera(value);
                    }
                  }}
                >
                  <SelectTrigger
                    size="sm"
                    aria-label="Select camera"
                    className="w-40 max-w-full sm:w-48"
                  >
                    <SelectValue className="block min-w-0 flex-1 truncate text-left" />
                  </SelectTrigger>
                  <SelectContent align="end" alignItemWithTrigger={false}>
                    <SelectGroup>
                      {cameraItems.map((camera) => (
                        <SelectItem key={camera.value} value={camera.value}>
                          {camera.label}
                        </SelectItem>
                      ))}
                    </SelectGroup>
                  </SelectContent>
                </Select>
              ) : null}

              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={handleTriggerVideoUpload}
                disabled={runtimeState.status === "error"}
              >
                <HugeiconsIcon
                  icon={Upload01Icon}
                  strokeWidth={2}
                  data-icon="inline-start"
                  aria-hidden="true"
                />
                <span className="hidden sm:inline">Upload Video</span>
                <span className="sm:hidden">Video</span>
              </Button>
            </div>
          </div>

          {runtimeState.status === "error" ? (
            <Alert variant="destructive">
              <HugeiconsIcon
                icon={Alert02Icon}
                strokeWidth={2}
                aria-hidden="true"
              />
              <AlertTitle>Pose model failed to load</AlertTitle>
              <AlertDescription className="flex flex-wrap items-center justify-between gap-3">
                <span>{runtimeState.message}</span>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={reloadModel}
                >
                  <HugeiconsIcon
                    icon={RotateCcwIcon}
                    strokeWidth={2}
                    data-icon="inline-start"
                    aria-hidden="true"
                  />
                  Retry Model
                </Button>
              </AlertDescription>
            </Alert>
          ) : null}

          {uploadedVideoError ? (
            <Alert variant="destructive">
              <HugeiconsIcon
                icon={Alert02Icon}
                strokeWidth={2}
                aria-hidden="true"
              />
              <AlertTitle>Video could not be loaded</AlertTitle>
              <AlertDescription>{uploadedVideoError}</AlertDescription>
            </Alert>
          ) : null}

          {inferenceError ? (
            <Alert variant="destructive">
              <HugeiconsIcon
                icon={Alert02Icon}
                strokeWidth={2}
                aria-hidden="true"
              />
              <AlertTitle>Inference interrupted</AlertTitle>
              <AlertDescription>{inferenceError}</AlertDescription>
            </Alert>
          ) : null}

          {showSummaryView ? (
            <SessionSummary
              exercise={selectedExercise}
              metrics={sessionState.metrics}
              onNextSet={handleNextSet}
              onChangeExercise={handleChangeExercise}
            />
          ) : null}

          <div
            ref={stageRef}
            onClick={handleStageClick}
            className={cn(
              "relative flex aspect-[4/3] min-h-[19rem] w-full items-center justify-center overflow-hidden rounded-3xl bg-stage text-stage-foreground ring-1 ring-border sm:aspect-video sm:min-h-[24rem] sm:rounded-4xl",
              showSummaryView && "hidden"
            )}
          >
            <video
              ref={videoRef}
              autoPlay
              playsInline
              muted
              onEnded={handleVideoEnded}
              onError={handleVideoError}
              className={cn(
                "size-full object-contain",
                mirrored && "-scale-x-100",
                !hasActiveVideoSource && "hidden"
              )}
            />
            <canvas
              ref={canvasRef}
              aria-hidden="true"
              className={cn(
                "pointer-events-none absolute inset-0 size-full object-contain",
                !hasActiveVideoSource && "hidden"
              )}
            />

            {hasActiveVideoSource ? (
              <>
                <div className="absolute top-3 left-3 flex flex-wrap items-center gap-2">
                  {selectedExercise && sessionState.status === "active" ? (
                    <div
                      className={cn(
                        "pointer-events-none items-center gap-3 rounded-3xl border border-border bg-background/85 px-3.5 py-2 text-foreground shadow-sm backdrop-blur-md",
                        isFullscreen ? "flex" : "flex lg:hidden"
                      )}
                    >
                      <span className="font-mono text-2xl font-semibold leading-none tabular-nums">
                        {sessionState.metrics.repCount}
                      </span>
                      <div className="flex flex-col gap-0.5 text-xs">
                        <span className="font-medium">
                          {selectedExercise.name}
                        </span>
                        <span className="font-mono tabular-nums text-muted-foreground">
                          {activePrimaryAngle !== null
                            ? `${Math.round(activePrimaryAngle)}°`
                            : "--°"}{" "}
                          ·{" "}
                          {formatSetDuration(
                            sessionState.metrics.activeDurationMs
                          )}
                        </span>
                      </div>
                    </div>
                  ) : null}

                  {uploadedVideo ? (
                    <Badge
                      variant="secondary"
                      className="max-w-48 bg-background/85 text-foreground backdrop-blur-md"
                    >
                      <HugeiconsIcon
                        icon={Film01Icon}
                        strokeWidth={2}
                        aria-hidden="true"
                      />
                      <span className="truncate">{uploadedVideo.name}</span>
                    </Badge>
                  ) : null}

                  {bystanderCount > 0 ? (
                    <Button
                      type="button"
                      variant="secondary"
                      size="xs"
                      onClick={handleSwitchBystander}
                      className="bg-background/85 text-foreground backdrop-blur-md hover:bg-background"
                    >
                      <HugeiconsIcon
                        icon={UserGroupIcon}
                        strokeWidth={2}
                        data-icon="inline-start"
                        aria-hidden="true"
                      />
                      <span>
                        {bystanderCount}{" "}
                        {bystanderCount === 1 ? "person" : "people"} ignored ·
                        tap to switch
                      </span>
                    </Button>
                  ) : null}
                </div>

                <div className="absolute top-3 right-3 flex flex-wrap items-center justify-end gap-1.5">
                  {sessionState.status === "active" ? (
                    <>
                      <Button
                        type="button"
                        variant="secondary"
                        size="sm"
                        onClick={handlePauseSet}
                      >
                        <HugeiconsIcon
                          icon={PauseIcon}
                          strokeWidth={2}
                          data-icon="inline-start"
                          aria-hidden="true"
                        />
                        <span className="hidden sm:inline">Pause</span>
                      </Button>
                      <Button
                        type="button"
                        size="sm"
                        onClick={handleFinishSet}
                      >
                        <HugeiconsIcon
                          icon={CheckmarkCircle02Icon}
                          strokeWidth={2}
                          data-icon="inline-start"
                          aria-hidden="true"
                        />
                        <span>Finish Set</span>
                      </Button>
                    </>
                  ) : null}

                  {mediaSourceKind === "file" ? (
                    <>
                      <Tooltip>
                        <TooltipTrigger
                          render={
                            <Button
                              type="button"
                              variant="secondary"
                              size="icon-sm"
                              onClick={handleToggleVideoPlayback}
                              aria-label={
                                isVideoPaused ? "Play video" : "Pause video"
                              }
                            />
                          }
                        >
                          <HugeiconsIcon
                            icon={isVideoPaused ? PlayIcon : PauseIcon}
                            strokeWidth={2}
                            aria-hidden="true"
                          />
                        </TooltipTrigger>
                        <TooltipContent>
                          {isVideoPaused ? "Play video" : "Pause video"}
                        </TooltipContent>
                      </Tooltip>

                      <Tooltip>
                        <TooltipTrigger
                          render={
                            <Button
                              type="button"
                              variant="secondary"
                              size="icon-sm"
                              onClick={handleReplayVideo}
                              aria-label="Replay video from start"
                            />
                          }
                        >
                          <HugeiconsIcon
                            icon={RotateCcwIcon}
                            strokeWidth={2}
                            aria-hidden="true"
                          />
                        </TooltipTrigger>
                        <TooltipContent>Replay from start</TooltipContent>
                      </Tooltip>

                      <Tooltip>
                        <TooltipTrigger
                          render={
                            <Button
                              type="button"
                              variant="secondary"
                              size="icon-sm"
                              onClick={handleCloseUploadedVideo}
                              aria-label="Close uploaded video"
                            />
                          }
                        >
                          <HugeiconsIcon
                            icon={Cancel01Icon}
                            strokeWidth={2}
                            aria-hidden="true"
                          />
                        </TooltipTrigger>
                        <TooltipContent>Close video</TooltipContent>
                      </Tooltip>
                    </>
                  ) : (
                    <Button
                      type="button"
                      variant="secondary"
                      size="sm"
                      onClick={handleStopCamera}
                    >
                      <HugeiconsIcon
                        icon={StopIcon}
                        strokeWidth={2}
                        data-icon="inline-start"
                        aria-hidden="true"
                      />
                      <span className="hidden sm:inline">Stop Camera</span>
                      <span className="sm:hidden">Stop</span>
                    </Button>
                  )}

                  <Tooltip>
                    <TooltipTrigger
                      render={
                        <Button
                          type="button"
                          variant={mirrored ? "default" : "secondary"}
                          size="icon-sm"
                          aria-pressed={mirrored}
                          aria-label={
                            mirrored
                              ? "Disable mirrored view"
                              : "Enable mirrored view"
                          }
                          onClick={handleToggleMirror}
                        />
                      }
                    >
                      <HugeiconsIcon
                        icon={FlipHorizontalIcon}
                        strokeWidth={2}
                        aria-hidden="true"
                      />
                    </TooltipTrigger>
                    <TooltipContent>
                      {mirrored ? "Mirror on" : "Mirror off"}
                    </TooltipContent>
                  </Tooltip>

                  <FullscreenButton
                    isFullscreen={isFullscreen}
                    onToggle={() => void toggleFullscreen()}
                  />
                </div>

                {sessionState.status === "calibrating" ? (
                  <div className="pointer-events-none absolute inset-x-4 bottom-4 flex justify-center">
                    <div
                      role="status"
                      aria-live="polite"
                      className="flex w-full max-w-xl flex-col gap-2.5 rounded-3xl border border-border bg-background/90 px-5 py-3.5 text-foreground shadow-lg backdrop-blur-md"
                    >
                      <div className="flex items-center justify-between gap-3">
                        <p className="text-sm font-medium sm:text-base">
                          {sessionState.readiness.primaryPrompt}
                        </p>
                        <Badge
                          variant="outline"
                          className={cn(
                            "shrink-0 font-mono tabular-nums",
                            sessionState.readiness.isReady
                              ? "border-status-ready/30 bg-status-ready/15 text-status-ready"
                              : "border-status-pose/30 bg-status-pose/15 text-status-pose"
                          )}
                        >
                          {
                            sessionState.readiness.checks.filter(
                              (c) => c.passed
                            ).length
                          }
                          /{sessionState.readiness.checks.length}
                        </Badge>
                      </div>
                      <Progress
                        value={Math.round(
                          sessionState.readiness.holdProgress * 100
                        )}
                      />
                    </div>
                  </div>
                ) : null}

                {sessionState.status === "countdown" ? (
                  <div className="absolute inset-0 flex flex-col items-center justify-center gap-4 bg-stage/45 p-6 backdrop-blur-[2px]">
                    <div
                      role="status"
                      aria-live="assertive"
                      className="flex flex-col items-center gap-2 rounded-4xl border border-border bg-background/90 px-10 py-6 text-foreground shadow-xl backdrop-blur-md"
                    >
                      <span className="text-xs font-medium text-muted-foreground">
                        Starting…
                      </span>
                      <span className="font-mono text-7xl font-semibold leading-none tabular-nums text-status-ready sm:text-8xl">
                        {sessionState.secondsRemaining}
                      </span>
                    </div>
                    <Button
                      type="button"
                      size="lg"
                      onClick={handleSkipCountdown}
                    >
                      <HugeiconsIcon
                        icon={PlayIcon}
                        strokeWidth={2}
                        data-icon="inline-start"
                        aria-hidden="true"
                      />
                      Start Now
                    </Button>
                  </div>
                ) : null}

                {sessionState.status === "paused" ? (
                  <div className="absolute inset-0 flex items-center justify-center bg-stage/55 p-6 backdrop-blur-sm">
                    <div className="flex w-full max-w-sm flex-col items-center gap-4 rounded-3xl border border-border bg-background/95 p-6 text-center text-foreground shadow-xl">
                      <div className="flex flex-col gap-1">
                        <h2 className="text-lg font-semibold">
                          {PAUSE_COPY[sessionState.pauseReason].title}
                        </h2>
                        <p className="text-sm text-muted-foreground">
                          {PAUSE_COPY[sessionState.pauseReason].description}
                        </p>
                      </div>
                      <div className="flex flex-wrap items-center justify-center gap-2">
                        <Button type="button" onClick={handleResumeSet}>
                          <HugeiconsIcon
                            icon={PlayIcon}
                            strokeWidth={2}
                            data-icon="inline-start"
                            aria-hidden="true"
                          />
                          Resume Set
                        </Button>
                        <Button
                          type="button"
                          variant="outline"
                          onClick={handleFinishSet}
                        >
                          <HugeiconsIcon
                            icon={CheckmarkCircle02Icon}
                            strokeWidth={2}
                            data-icon="inline-start"
                            aria-hidden="true"
                          />
                          Finish & Review
                        </Button>
                      </div>
                    </div>
                  </div>
                ) : null}

                {sessionState.status === "active" && activePrimaryCue ? (
                  <div
                    className={cn(
                      "pointer-events-none absolute inset-x-4 bottom-4 justify-center",
                      isFullscreen ? "flex" : "flex lg:hidden"
                    )}
                  >
                    <div
                      role="status"
                      aria-live="polite"
                      className={cn(
                        "rounded-full border px-4 py-2 text-xs font-medium shadow-sm backdrop-blur-md",
                        activePrimaryCueSeverity === "bad"
                          ? "border-destructive/40 bg-background/90 text-destructive"
                          : "border-status-warning/40 bg-background/90 text-status-warning"
                      )}
                    >
                      {activePrimaryCue}
                    </div>
                  </div>
                ) : null}

                {sessionState.status === "selecting" ? (
                  <div className="pointer-events-none absolute inset-x-4 bottom-4 flex justify-center">
                    <div className="rounded-full bg-background/90 px-4 py-2 text-xs font-medium text-foreground shadow-sm ring-1 ring-border backdrop-blur-md">
                      Choose an exercise to start pose validation and rep
                      tracking.
                    </div>
                  </div>
                ) : null}
              </>
            ) : (
              <Empty className="p-6 sm:p-10">
                <EmptyHeader>
                  <EmptyMedia
                    variant="icon"
                    className="bg-stage-foreground/10 text-stage-foreground"
                  >
                    <HugeiconsIcon
                      icon={Camera01Icon}
                      strokeWidth={2}
                      aria-hidden="true"
                    />
                  </EmptyMedia>
                  <EmptyTitle className="text-stage-foreground">
                    {sessionState.status === "paused" && selectedExercise
                      ? `${selectedExercise.name} set paused`
                      : selectedExercise
                        ? `Ready to train ${selectedExercise.name}`
                        : "Start your coaching session"}
                  </EmptyTitle>
                  <EmptyDescription className="text-stage-foreground/75">
                    {sessionState.status === "paused"
                      ? PAUSE_COPY[sessionState.pauseReason].description
                      : selectedExercise
                        ? `${selectedExercise.guide.cameraPlacement} ${selectedExercise.guide.distanceHint}`
                        : "Open your camera for live coaching or upload a recorded MP4, WebM, or MOV workout clip."}
                  </EmptyDescription>
                </EmptyHeader>

                <EmptyContent>
                  <div className="flex flex-wrap items-center justify-center gap-2">
                    <Button
                      type="button"
                      size="lg"
                      onClick={() => void handleStartCamera()}
                      disabled={runtimeState.status === "error"}
                    >
                      <HugeiconsIcon
                        icon={Camera01Icon}
                        strokeWidth={2}
                        data-icon="inline-start"
                        aria-hidden="true"
                      />
                      {sessionState.status === "paused"
                        ? "Resume Camera"
                        : "Start Camera"}
                    </Button>

                    <Button
                      type="button"
                      variant="secondary"
                      size="lg"
                      onClick={handleTriggerVideoUpload}
                      disabled={runtimeState.status === "error"}
                    >
                      <HugeiconsIcon
                        icon={Upload01Icon}
                        strokeWidth={2}
                        data-icon="inline-start"
                        aria-hidden="true"
                      />
                      Upload Video
                    </Button>

                    {sessionState.status === "paused" ? (
                      <Button
                        type="button"
                        variant="outline"
                        size="lg"
                        onClick={handleFinishSet}
                      >
                        <HugeiconsIcon
                          icon={CheckmarkCircle02Icon}
                          strokeWidth={2}
                          data-icon="inline-start"
                          aria-hidden="true"
                        />
                        Finish & Review
                      </Button>
                    ) : selectedExercise ? (
                      <Button
                        type="button"
                        variant="outline"
                        size="lg"
                        onClick={() => setGuideExerciseId(selectedExercise.id)}
                      >
                        <HugeiconsIcon
                          icon={BookOpen01Icon}
                          strokeWidth={2}
                          data-icon="inline-start"
                          aria-hidden="true"
                        />
                        Setup Guide
                      </Button>
                    ) : null}
                  </div>

                  {cameraError ? (
                    <Alert variant="destructive" className="text-left">
                      <HugeiconsIcon
                        icon={Alert02Icon}
                        strokeWidth={2}
                        aria-hidden="true"
                      />
                      <AlertTitle>Camera unavailable</AlertTitle>
                      <AlertDescription>{cameraError}</AlertDescription>
                    </Alert>
                  ) : (
                    <p className="text-xs text-stage-foreground/60">
                      Video stays local in browser memory. Zero frames leave
                      your device.
                    </p>
                  )}
                </EmptyContent>
              </Empty>
            )}
          </div>
        </section>
      </div>

      <ExerciseGuideDialog
        open={guideExercise !== null}
        onOpenChange={(open) => {
          if (!open) {
            setGuideExerciseId(null);
          }
        }}
        exercise={guideExercise}
        onSelectExercise={handleSelectExercise}
      />
    </div>
  );
}
