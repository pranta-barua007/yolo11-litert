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
  AiVoiceIcon,
  Alert02Icon,
  ArrowDown01Icon,
  BookOpen01Icon,
  Camera01Icon,
  Cancel01Icon,
  CheckmarkCircle02Icon,
  Dumbbell01Icon,
  Film01Icon,
  FlipHorizontalIcon,
  PlayIcon,
  RotateCcwIcon,
  Settings02Icon,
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
  Card,
  CardContent,
  CardDescription,
  CardFooter,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import {
  Drawer,
  DrawerContent,
  DrawerDescription,
  DrawerHeader,
  DrawerTitle,
} from "@/components/ui/drawer";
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
import { Separator } from "@/components/ui/separator";
import { Spinner } from "@/components/ui/spinner";
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group";
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "@/components/ui/tooltip";
import { ActiveExerciseBar } from "@/features/formcheck/components/active-exercise-bar";
import { ExerciseGuideDialog } from "@/features/formcheck/components/exercise-guide-dialog";
import { ExercisePicker } from "@/features/formcheck/components/exercise-picker";
import { FormFeedback } from "@/features/formcheck/components/form-feedback";
import { MobileCoachingStrip } from "@/features/formcheck/components/mobile-coaching-strip";
import { ReadinessPanel } from "@/features/formcheck/components/readiness-panel";
import { RepCounter } from "@/features/formcheck/components/rep-counter";
import { SessionSummary } from "@/features/formcheck/components/session-summary";
import { StageControlDock } from "@/features/formcheck/components/stage-control-dock";
import {
  createAthleteTrackerState,
  lockAthleteAtPoint,
  matchAthlete,
} from "@/features/formcheck/lib/athlete-tracker";
import {
  type AudioCapabilities,
  type TrainerAudioCoach,
  createTrainerAudioCoach,
  getAudioCapabilities,
} from "@/features/formcheck/lib/audio";
import {
  DEFAULT_AUDIO_MODE,
  LIVE_CAMERA_TIMING,
  RECORDED_VIDEO_TIMING,
} from "@/features/formcheck/lib/constants";
import { EXERCISES } from "@/features/formcheck/lib/exercises";
import { clamp, formatSetDuration } from "@/features/formcheck/lib/format";
import { drawTrainerOverlay } from "@/features/formcheck/lib/overlay";
import {
  createSelectingState,
  finishSession,
  pauseSession,
  resumeSession,
  skipCountdown,
  startCalibration,
  stepTrainerFrame,
} from "@/features/formcheck/lib/trainer";
import type {
  AthleteMatchResult,
  AudioMode,
  ExerciseId,
  PauseReason,
  TrackedAthleteState,
  TrainerEvent,
  TrainerSessionState,
} from "@/features/formcheck/lib/types";
import { validateWorkoutVideoFile } from "@/features/formcheck/lib/video";
import {
  type WakeLockController,
  createWakeLockController,
} from "@/features/formcheck/lib/wake-lock";
import { useCamera } from "@/hooks/use-camera";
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
      "Restart your camera to continue this set, or finish to review your reps.",
  },
};

const AUDIO_MODE_META: Readonly<
  Record<
    AudioMode,
    {
      readonly label: string;
      readonly icon: typeof VolumeHighIcon;
    }
  >
> = {
  chimes: { label: "Chimes", icon: VolumeHighIcon },
  voice: { label: "Voice", icon: AiVoiceIcon },
  muted: { label: "Muted", icon: VolumeMute01Icon },
};

function getAvailableAudioModes(
  capabilities: AudioCapabilities
): readonly AudioMode[] {
  const modes: AudioMode[] = [];
  if (capabilities.webAudio) {
    modes.push("chimes");
  }
  if (capabilities.speechSynthesis) {
    modes.push("voice");
  }
  modes.push("muted");
  return modes;
}

function getNextAudioMode(
  current: AudioMode,
  capabilities: AudioCapabilities
): AudioMode {
  const available = getAvailableAudioModes(capabilities);
  const currentIndex = available.indexOf(current);
  if (currentIndex === -1) {
    return available[0];
  }
  return available[(currentIndex + 1) % available.length];
}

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

function isEditableTarget(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) {
    return false;
  }

  if (
    target.isContentEditable ||
    target.closest("[contenteditable='true']") !== null
  ) {
    return true;
  }

  return (
    target.tagName === "INPUT" ||
    target.tagName === "TEXTAREA" ||
    target.tagName === "SELECT"
  );
}

interface AudioModeToggleGroupProps {
  value: AudioMode;
  capabilities: AudioCapabilities;
  onChange: (mode: AudioMode) => void;
  fullWidth?: boolean;
}

function AudioModeToggleGroup({
  value,
  capabilities,
  onChange,
  fullWidth = false,
}: AudioModeToggleGroupProps) {
  return (
    <ToggleGroup
      value={[value]}
      onValueChange={(values) => {
        const next = values[0];
        if (isAudioMode(next)) {
          onChange(next);
        }
      }}
      variant="outline"
      size="sm"
      spacing={0}
      aria-label="Audio coaching mode"
      className={cn(fullWidth && "w-full")}
    >
      <Tooltip>
        <TooltipTrigger
          render={
            <ToggleGroupItem
              value="chimes"
              disabled={!capabilities.webAudio}
              aria-label="Chimes audio cues"
              className={cn(fullWidth && "flex-1")}
            />
          }
        >
          <HugeiconsIcon
            icon={VolumeHighIcon}
            strokeWidth={2}
            data-icon="inline-start"
            aria-hidden="true"
          />
          <span>Chimes</span>
        </TooltipTrigger>
        <TooltipContent>
          {capabilities.webAudio
            ? "Play audio chimes for countdown, reps, and cues"
            : "Web Audio API is unavailable in this browser"}
        </TooltipContent>
      </Tooltip>

      <Tooltip>
        <TooltipTrigger
          render={
            <ToggleGroupItem
              value="voice"
              disabled={!capabilities.speechSynthesis}
              aria-label="Voice and chime coaching cues"
              className={cn(fullWidth && "flex-1")}
            />
          }
        >
          <HugeiconsIcon
            icon={AiVoiceIcon}
            strokeWidth={2}
            data-icon="inline-start"
            aria-hidden="true"
          />
          <span>Voice</span>
        </TooltipTrigger>
        <TooltipContent>
          {capabilities.speechSynthesis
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
              className={cn(fullWidth && "flex-1")}
            />
          }
        >
          <HugeiconsIcon
            icon={VolumeMute01Icon}
            strokeWidth={2}
            data-icon="inline-start"
            aria-hidden="true"
          />
          <span>Muted</span>
        </TooltipTrigger>
        <TooltipContent>Mute all trainer audio</TooltipContent>
      </Tooltip>
    </ToggleGroup>
  );
}

export function FormCheckClient() {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const stageRef = useRef<HTMLDivElement | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const { runtimeState, reloadModel } = useYoloModel({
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
  const [videoCurrentSec, setVideoCurrentSec] = useState(0);
  const [videoDurationSec, setVideoDurationSec] = useState(0);
  const [mirrored, setMirrored] = useState(true);
  const [audioMode, setAudioMode] = useState<AudioMode>(DEFAULT_AUDIO_MODE);
  const [bystanderCount, setBystanderCount] = useState(0);
  const [guideExerciseId, setGuideExerciseId] = useState<ExerciseId | null>(
    null
  );
  const [mobileExerciseDrawerOpen, setMobileExerciseDrawerOpen] =
    useState(false);
  const [mobileSettingsDrawerOpen, setMobileSettingsDrawerOpen] =
    useState(false);

  const resolvedAudioMode = resolveAvailableAudioMode(
    audioMode,
    audioCapabilities
  );
  const availableAudioModes = getAvailableAudioModes(audioCapabilities);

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
  const wakeLockRef = useRef<WakeLockController | null>(null);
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
    const controller = createWakeLockController();
    wakeLockRef.current = controller;
    return () => {
      controller.dispose();
      wakeLockRef.current = null;
    };
  }, []);

  const isWakeLockNeeded =
    hasActiveVideoSource &&
    (sessionState.status === "calibrating" ||
      sessionState.status === "countdown" ||
      sessionState.status === "active");

  useEffect(() => {
    wakeLockRef.current?.setActive(isWakeLockNeeded);
  }, [isWakeLockNeeded]);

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
    setVideoCurrentSec(0);
    setVideoDurationSec(0);
  }, []);

  const reportUploadedVideoDecodeError = useCallback(
    (message: string) => {
      clearUploadedVideo();
      resetTracking();
      mediaSourceKindRef.current = "none";
      setUploadedVideoError(message);
    },
    [clearUploadedVideo, resetTracking]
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
  }, [cameraStream, commitSession, resetTracking]);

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

  const { error: inferenceError, redrawOverlay } = useInferencePipeline({
    runtimeState,
    config: DEFAULT_INFERENCE_CONFIG,
    videoRef,
    canvasRef,
    isStreaming: isPipelineStreaming,
    onDetections: handleDetections,
    renderOverlay,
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
          setVideoCurrentSec(0);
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
  }, [commitSession, resetTracking, stopCamera]);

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
      clearUploadedVideo();

      const nextUrl = URL.createObjectURL(file);
      uploadedVideoUrlRef.current = nextUrl;
      mirroredRef.current = false;
      setMirrored(false);
      mediaSourceKindRef.current = "file";
      resetTracking();
      setUploadedVideo({ url: nextUrl, name: file.name });
      setIsVideoPaused(false);
      setVideoCurrentSec(0);
      setVideoDurationSec(0);

      const current = sessionRef.current;
      if (current.status !== "selecting") {
        commitSession(startCalibration(current.exerciseId));
      }
    },
    [
      clearUploadedVideo,
      commitSession,
      isCameraStreaming,
      resetTracking,
      stopCamera,
    ]
  );

  const handleVideoMetadata = useCallback(() => {
    const video = videoRef.current;
    if (!video || mediaSourceKindRef.current !== "file") return;

    if (Number.isFinite(video.duration) && video.duration > 0) {
      setVideoDurationSec(video.duration);
    }
    setVideoCurrentSec(video.currentTime);
  }, []);

  const handleVideoTimeUpdate = useCallback(() => {
    const video = videoRef.current;
    if (!video || mediaSourceKindRef.current !== "file") return;
    setVideoCurrentSec(video.currentTime);
  }, []);

  const handleSeekVideo = useCallback(
    (seconds: number) => {
      const video = videoRef.current;
      if (!video || mediaSourceKindRef.current !== "file") return;

      const duration =
        Number.isFinite(video.duration) && video.duration > 0
          ? video.duration
          : videoDurationSec;
      const clamped = clamp(seconds, 0, Math.max(0, duration));

      if (clamped < video.currentTime) {
        resetTracking();
      }

      video.currentTime = clamped;
      setVideoCurrentSec(clamped);
      redrawOverlay();
    },
    [redrawOverlay, resetTracking, videoDurationSec]
  );

  const handleToggleVideoPlayback = useCallback(() => {
    const video = videoRef.current;
    if (!video || mediaSourceKindRef.current !== "file") return;

    if (video.paused || video.ended) {
      if (video.ended) {
        video.currentTime = 0;
        setVideoCurrentSec(0);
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
    setVideoCurrentSec(0);
    playUploadedVideo(video);
  }, [commitSession, playUploadedVideo, resetTracking]);

  const handleCloseUploadedVideo = useCallback(() => {
    audioCoachRef.current?.cancelSpeech();
    clearUploadedVideo();
    resetTracking();
    mediaSourceKindRef.current = "none";

    const current = sessionRef.current;
    if (current.status === "active") {
      commitSession(pauseSession(current, "camera_stopped"));
    }
  }, [clearUploadedVideo, commitSession, resetTracking]);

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
      setVideoCurrentSec(0);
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

  const handleCycleAudioMode = useCallback(() => {
    const nextMode = getNextAudioMode(resolvedAudioMode, audioCapabilities);
    handleAudioModeChange(nextMode);
  }, [audioCapabilities, handleAudioModeChange, resolvedAudioMode]);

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
        event.target.closest(
          "button, a, input, [role='button'], [role='slider'], [data-stage-controls]"
        )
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

  const hasOpenOverlay =
    guideExerciseId !== null ||
    mobileExerciseDrawerOpen ||
    mobileSettingsDrawerOpen;

  useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent) => {
      if (
        event.repeat ||
        event.metaKey ||
        event.ctrlKey ||
        event.altKey ||
        hasOpenOverlay ||
        isEditableTarget(event.target)
      ) {
        return;
      }

      if (event.code === "Space" || event.key === " ") {
        const currentStatus = sessionRef.current.status;
        if (currentStatus === "active") {
          event.preventDefault();
          handlePauseSet();
          return;
        }
        if (currentStatus === "paused") {
          event.preventDefault();
          handleResumeSet();
          return;
        }
        if (mediaSourceKindRef.current === "file" && !showSummaryView) {
          event.preventDefault();
          handleToggleVideoPlayback();
        }
        return;
      }

      const key = event.key.toLowerCase();
      if (key === "m" && hasActiveVideoSource && !showSummaryView) {
        event.preventDefault();
        handleToggleMirror();
        return;
      }

      if (key === "f" && hasActiveVideoSource && !showSummaryView) {
        event.preventDefault();
        void toggleFullscreen();
        return;
      }

      if (key === "g" && selectedExerciseId !== null) {
        event.preventDefault();
        setGuideExerciseId(selectedExerciseId);
      }
    };

    window.addEventListener("keydown", handleKeyDown);
    return () => {
      window.removeEventListener("keydown", handleKeyDown);
    };
  }, [
    handlePauseSet,
    handleResumeSet,
    handleToggleMirror,
    handleToggleVideoPlayback,
    hasActiveVideoSource,
    hasOpenOverlay,
    selectedExerciseId,
    showSummaryView,
    toggleFullscreen,
  ]);

  const currentAudioMeta = AUDIO_MODE_META[resolvedAudioMode];
  const nextAudioMeta =
    AUDIO_MODE_META[getNextAudioMode(resolvedAudioMode, audioCapabilities)];
  const showMobileHeaderGuide =
    selectedExercise !== null &&
    sessionState.status !== "summary" &&
    !(sessionState.status === "calibrating" && !hasActiveVideoSource);
  const showDesktopTopBarGuide =
    selectedExercise !== null &&
    (sessionState.status === "active" || sessionState.status === "paused");

  return (
    <div className="mx-auto flex w-full max-w-7xl flex-1 flex-col gap-3 px-3 py-3 sm:px-6 lg:h-[calc(100dvh-3.5rem-1px)] lg:overflow-hidden lg:py-4">
      <h1 className="sr-only">FormCheck AI</h1>

      <input
        ref={fileInputRef}
        type="file"
        accept="video/mp4,video/webm,video/quicktime,.mp4,.webm,.mov"
        aria-label="Upload workout video"
        onChange={handleVideoFileChange}
        className="sr-only"
      />

      <div className="flex shrink-0 items-center justify-between gap-2 lg:hidden">
        <div className="flex min-w-0 items-center gap-1.5">
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => setMobileExerciseDrawerOpen(true)}
            className="min-w-0 max-w-52 touch-manipulation"
          >
            <HugeiconsIcon
              icon={Dumbbell01Icon}
              strokeWidth={2}
              data-icon="inline-start"
              aria-hidden="true"
            />
            <span className="truncate">
              {selectedExercise ? selectedExercise.name : "Select Exercise"}
            </span>
            <HugeiconsIcon
              icon={ArrowDown01Icon}
              strokeWidth={2}
              data-icon="inline-end"
              aria-hidden="true"
            />
          </Button>

          {showMobileHeaderGuide ? (
            <Button
              type="button"
              variant="ghost"
              size="icon-sm"
              aria-label={`Open ${selectedExercise.name} setup guide`}
              onClick={() => setGuideExerciseId(selectedExercise.id)}
              className="touch-manipulation"
            >
              <HugeiconsIcon
                icon={BookOpen01Icon}
                strokeWidth={2}
                aria-hidden="true"
              />
            </Button>
          ) : null}
        </div>

        <div className="flex shrink-0 items-center gap-1.5">
          {isModelLoading ? (
            <span
              role="status"
              className="flex items-center px-1 text-muted-foreground"
            >
              <Spinner />
              <span className="sr-only">Preparing pose tracker…</span>
            </span>
          ) : null}

          <Button
            type="button"
            variant="outline"
            size="icon-sm"
            disabled={availableAudioModes.length <= 1}
            onClick={handleCycleAudioMode}
            aria-label={`Audio mode: ${currentAudioMeta.label}. Switch to ${nextAudioMeta.label}`}
            className="touch-manipulation"
          >
            <HugeiconsIcon
              icon={currentAudioMeta.icon}
              strokeWidth={2}
              aria-hidden="true"
            />
          </Button>

          <Button
            type="button"
            variant="outline"
            size="icon-sm"
            onClick={() => setMobileSettingsDrawerOpen(true)}
            aria-label="Open session settings"
            className="touch-manipulation"
          >
            <HugeiconsIcon
              icon={Settings02Icon}
              strokeWidth={2}
              aria-hidden="true"
            />
          </Button>
        </div>
      </div>

      <div className="grid min-h-0 flex-1 grid-cols-1 gap-4 lg:grid-cols-12 lg:gap-5">
        <aside className="hidden min-h-0 min-w-0 flex-col gap-4 overscroll-contain lg:col-span-4 lg:flex lg:overflow-y-auto lg:pr-0.5 xl:col-span-3">
          {selectedExercise === null ? (
            <ExercisePicker
              selectedExerciseId={selectedExerciseId}
              onSelectExercise={handleSelectExercise}
              onOpenGuide={(exerciseId) => setGuideExerciseId(exerciseId)}
            />
          ) : (
            <>
              <ActiveExerciseBar
                exercise={selectedExercise}
                onSwitchExercise={handleChangeExercise}
              />

              {hasActiveVideoSource &&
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

              {sessionState.status === "active" ||
              sessionState.status === "paused" ? (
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

              {!hasActiveVideoSource &&
              sessionState.status === "calibrating" ? (
                <Card size="sm">
                  <CardHeader>
                    <CardTitle className="text-sm font-medium text-balance text-foreground">
                      Camera & Framing Setup
                    </CardTitle>
                    <CardDescription className="text-pretty">
                      {selectedExercise.targetMuscles}
                    </CardDescription>
                  </CardHeader>
                  <CardContent>
                    <dl className="flex flex-col gap-3 text-xs">
                      <div className="flex flex-col gap-0.5">
                        <dt className="font-medium text-foreground">
                          Placement
                        </dt>
                        <dd className="text-pretty text-muted-foreground">
                          {selectedExercise.guide.cameraPlacement}
                        </dd>
                      </div>
                      <div className="flex flex-col gap-0.5">
                        <dt className="font-medium text-foreground">
                          Distance
                        </dt>
                        <dd className="text-pretty text-muted-foreground">
                          {selectedExercise.guide.distanceHint}
                        </dd>
                      </div>
                      <div className="flex flex-col gap-0.5">
                        <dt className="font-medium text-foreground">
                          Starting posture
                        </dt>
                        <dd className="text-pretty text-muted-foreground">
                          {selectedExercise.guide.startCue}
                        </dd>
                      </div>
                    </dl>
                  </CardContent>
                  <CardFooter>
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      onClick={() => setGuideExerciseId(selectedExercise.id)}
                      className="w-full touch-manipulation"
                    >
                      <HugeiconsIcon
                        icon={BookOpen01Icon}
                        strokeWidth={2}
                        data-icon="inline-start"
                        aria-hidden="true"
                      />
                      <span>Open Guide</span>
                    </Button>
                  </CardFooter>
                </Card>
              ) : null}
            </>
          )}
        </aside>

        <section
          aria-label="Workout coaching stage"
          className="flex min-h-0 min-w-0 flex-1 flex-col gap-3 lg:col-span-8 xl:col-span-9"
        >
          <div className="hidden shrink-0 items-center justify-between gap-3 rounded-full border border-border bg-card px-3.5 py-2 lg:flex">
            <div className="flex min-w-0 items-center gap-2.5">
              <AudioModeToggleGroup
                value={resolvedAudioMode}
                capabilities={audioCapabilities}
                onChange={handleAudioModeChange}
              />

              {isModelLoading ? (
                <Badge
                  variant="outline"
                  className="border-border bg-muted text-foreground"
                >
                  <Spinner />
                  <span>Preparing pose tracker…</span>
                </Badge>
              ) : null}
            </div>

            <div className="flex shrink-0 items-center gap-2">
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
                    className="w-44 max-w-full"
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

              {showDesktopTopBarGuide ? (
                <Tooltip>
                  <TooltipTrigger
                    render={
                      <Button
                        type="button"
                        variant="ghost"
                        size="sm"
                        aria-label={`Open ${selectedExercise.name} setup guide`}
                        onClick={() => setGuideExerciseId(selectedExercise.id)}
                        className="touch-manipulation"
                      />
                    }
                  >
                    <HugeiconsIcon
                      icon={BookOpen01Icon}
                      strokeWidth={2}
                      data-icon="inline-start"
                      aria-hidden="true"
                    />
                    <span>Guide</span>
                  </TooltipTrigger>
                  <TooltipContent>Guide (G)</TooltipContent>
                </Tooltip>
              ) : null}

              {mediaSourceKind === "camera" ? (
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={handleStopCamera}
                  className="touch-manipulation"
                >
                  <HugeiconsIcon
                    icon={StopIcon}
                    strokeWidth={2}
                    data-icon="inline-start"
                    aria-hidden="true"
                  />
                  <span>Stop Camera</span>
                </Button>
              ) : mediaSourceKind === "file" ? (
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={handleCloseUploadedVideo}
                  className="touch-manipulation"
                >
                  <HugeiconsIcon
                    icon={Cancel01Icon}
                    strokeWidth={2}
                    data-icon="inline-start"
                    aria-hidden="true"
                  />
                  <span>Close Video</span>
                </Button>
              ) : null}
            </div>
          </div>

          {runtimeState.status === "error" ? (
            <Alert variant="destructive" className="shrink-0">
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
                  <span>Retry Model</span>
                </Button>
              </AlertDescription>
            </Alert>
          ) : null}

          {uploadedVideoError ? (
            <Alert variant="destructive" className="shrink-0">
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
            <Alert variant="destructive" className="shrink-0">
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
            <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain">
              <SessionSummary
                exercise={selectedExercise}
                metrics={sessionState.metrics}
                onNextSet={handleNextSet}
                onChangeExercise={handleChangeExercise}
              />
            </div>
          ) : null}

          <div
            ref={stageRef}
            onClick={handleStageClick}
            className={cn(
              "relative flex aspect-[4/3] min-h-56 w-full items-center justify-center overflow-hidden rounded-3xl bg-stage text-stage-foreground ring-1 ring-border sm:aspect-video sm:rounded-4xl lg:aspect-auto lg:min-h-0 lg:flex-1",
              showSummaryView && "hidden"
            )}
          >
            <video
              ref={videoRef}
              autoPlay
              playsInline
              muted
              onLoadedMetadata={handleVideoMetadata}
              onDurationChange={handleVideoMetadata}
              onTimeUpdate={handleVideoTimeUpdate}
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
                  {isFullscreen &&
                  selectedExercise &&
                  sessionState.status === "active" ? (
                    <div className="pointer-events-none flex items-center gap-3 rounded-3xl border border-border bg-background/85 px-3.5 py-2 text-foreground shadow-sm backdrop-blur-md">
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
                        data-icon="inline-start"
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
                      className="touch-manipulation bg-background/85 text-foreground backdrop-blur-md hover:bg-background"
                    >
                      <HugeiconsIcon
                        icon={UserGroupIcon}
                        strokeWidth={2}
                        data-icon="inline-start"
                        aria-hidden="true"
                      />
                      <span>
                        Switch athlete ({bystanderCount} ignored)
                      </span>
                    </Button>
                  ) : null}
                </div>

                <div
                  data-stage-controls="true"
                  className="absolute top-3 right-3 flex items-center gap-1.5"
                >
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
                          className="touch-manipulation"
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
                      {mirrored ? "Mirror on (M)" : "Mirror off (M)"}
                    </TooltipContent>
                  </Tooltip>

                  <FullscreenButton
                    isFullscreen={isFullscreen}
                    onToggle={() => void toggleFullscreen()}
                    className="touch-manipulation"
                  />
                </div>

                {sessionState.status === "countdown" ? (
                  <div className="absolute inset-0 flex flex-col items-center justify-center gap-4 bg-stage/45 p-6 pb-20 backdrop-blur-[2px]">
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
                      className="touch-manipulation"
                    >
                      <HugeiconsIcon
                        icon={PlayIcon}
                        strokeWidth={2}
                        data-icon="inline-start"
                        aria-hidden="true"
                      />
                      <span>Start Now</span>
                    </Button>
                  </div>
                ) : null}

                {sessionState.status === "paused" ? (
                  <div className="absolute inset-0 flex items-center justify-center bg-stage/55 p-4 pb-20 backdrop-blur-sm sm:p-6">
                    <div className="flex w-full max-w-sm flex-col items-center gap-4 rounded-3xl border border-border bg-background/95 p-5 text-center text-foreground shadow-xl sm:p-6">
                      <div className="flex flex-col gap-1">
                        <h2 className="text-lg font-semibold text-balance">
                          {PAUSE_COPY[sessionState.pauseReason].title}
                        </h2>
                        <p className="text-sm text-pretty text-muted-foreground">
                          {PAUSE_COPY[sessionState.pauseReason].description}
                        </p>
                      </div>
                      <div className="flex flex-wrap items-center justify-center gap-2.5">
                        <Button
                          type="button"
                          onClick={handleResumeSet}
                          className="touch-manipulation"
                        >
                          <HugeiconsIcon
                            icon={PlayIcon}
                            strokeWidth={2}
                            data-icon="inline-start"
                            aria-hidden="true"
                          />
                          <span>Resume Set</span>
                        </Button>
                        <Button
                          type="button"
                          variant="outline"
                          onClick={handleFinishSet}
                          className="touch-manipulation"
                        >
                          <HugeiconsIcon
                            icon={CheckmarkCircle02Icon}
                            strokeWidth={2}
                            data-icon="inline-start"
                            aria-hidden="true"
                          />
                          <span>Finish & Review</span>
                        </Button>
                      </div>
                    </div>
                  </div>
                ) : null}

                <div className="pointer-events-none absolute inset-x-3 bottom-3 flex flex-col items-center gap-2">
                  {sessionState.status === "calibrating" ? (
                    <div
                      role="status"
                      aria-live="polite"
                      className={cn(
                        "w-full max-w-xl flex-col gap-2 rounded-3xl border border-border bg-background/90 px-4 py-3 text-foreground shadow-lg backdrop-blur-md",
                        isFullscreen ? "flex" : "hidden lg:flex"
                      )}
                    >
                      <div className="flex items-center justify-between gap-3">
                        <p className="text-sm font-medium">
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
                        aria-label="Hold steady progress"
                      />
                    </div>
                  ) : null}

                  {isFullscreen &&
                  sessionState.status === "active" &&
                  activePrimaryCue ? (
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
                  ) : null}

                  {sessionState.status === "selecting" ? (
                    <div
                      className={cn(
                        "rounded-full bg-background/90 px-4 py-2 text-xs font-medium text-foreground shadow-sm ring-1 ring-border backdrop-blur-md",
                        isFullscreen ? "flex" : "hidden lg:flex"
                      )}
                    >
                      Choose an exercise to start pose validation and rep
                      tracking.
                    </div>
                  ) : null}

                  <StageControlDock
                    mediaSourceKind={mediaSourceKind}
                    sessionStatus={sessionState.status}
                    isFullscreen={isFullscreen}
                    isVideoPaused={isVideoPaused}
                    videoCurrentSec={videoCurrentSec}
                    videoDurationSec={videoDurationSec}
                    onSeekVideo={handleSeekVideo}
                    onToggleVideoPlayback={handleToggleVideoPlayback}
                    onReplayVideo={handleReplayVideo}
                    onCloseVideo={handleCloseUploadedVideo}
                    onStopCamera={handleStopCamera}
                    onPauseSet={handlePauseSet}
                    onFinishSet={handleFinishSet}
                  />
                </div>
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
                  <EmptyTitle className="text-balance text-stage-foreground">
                    {sessionState.status === "paused" && selectedExercise
                      ? `${selectedExercise.name} set paused`
                      : selectedExercise
                        ? `Ready to train ${selectedExercise.name}`
                        : "Start your coaching session"}
                  </EmptyTitle>
                  <EmptyDescription className="text-pretty text-stage-foreground/75">
                    {sessionState.status === "paused"
                      ? PAUSE_COPY[sessionState.pauseReason].description
                      : selectedExercise
                        ? "Start your camera or upload a clip to validate your stance."
                        : "Open your camera for live coaching or upload a recorded MP4, WebM, or MOV workout clip."}
                  </EmptyDescription>
                </EmptyHeader>

                <EmptyContent>
                  <div className="flex flex-wrap items-center justify-center gap-3">
                    {sessionState.status === "paused" ? (
                      <>
                        <Button
                          type="button"
                          size="lg"
                          onClick={() => void handleStartCamera()}
                          disabled={runtimeState.status === "error"}
                          className="touch-manipulation"
                        >
                          <HugeiconsIcon
                            icon={Camera01Icon}
                            strokeWidth={2}
                            data-icon="inline-start"
                            aria-hidden="true"
                          />
                          <span>Resume Camera</span>
                        </Button>

                        <Button
                          type="button"
                          variant="outline"
                          size="lg"
                          onClick={handleFinishSet}
                          className="touch-manipulation"
                        >
                          <HugeiconsIcon
                            icon={CheckmarkCircle02Icon}
                            strokeWidth={2}
                            data-icon="inline-start"
                            aria-hidden="true"
                          />
                          <span>Finish & Review</span>
                        </Button>
                      </>
                    ) : (
                      <>
                        <Button
                          type="button"
                          size="lg"
                          onClick={() => void handleStartCamera()}
                          disabled={runtimeState.status === "error"}
                          className="touch-manipulation"
                        >
                          <HugeiconsIcon
                            icon={Camera01Icon}
                            strokeWidth={2}
                            data-icon="inline-start"
                            aria-hidden="true"
                          />
                          <span>Start Camera</span>
                        </Button>

                        <Button
                          type="button"
                          variant="secondary"
                          size="lg"
                          onClick={handleTriggerVideoUpload}
                          disabled={runtimeState.status === "error"}
                          className="touch-manipulation"
                        >
                          <HugeiconsIcon
                            icon={Upload01Icon}
                            strokeWidth={2}
                            data-icon="inline-start"
                            aria-hidden="true"
                          />
                          <span>Upload Video</span>
                        </Button>
                      </>
                    )}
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

          <MobileCoachingStrip
            sessionState={sessionState}
            selectedExercise={selectedExercise}
            hasActiveVideoSource={hasActiveVideoSource}
            activePrimaryAngle={activePrimaryAngle}
            onSelectExercise={handleSelectExercise}
            onOpenGuide={(exerciseId) => setGuideExerciseId(exerciseId)}
            onSkipCountdown={handleSkipCountdown}
            onPauseSet={handlePauseSet}
            onResumeSet={handleResumeSet}
            onFinishSet={handleFinishSet}
          />
        </section>
      </div>

      <Drawer
        open={mobileExerciseDrawerOpen}
        onOpenChange={setMobileExerciseDrawerOpen}
        showSwipeHandle
      >
        <DrawerContent>
          <DrawerHeader>
            <DrawerTitle className="text-balance">Choose Exercise</DrawerTitle>
            <DrawerDescription className="text-pretty">
              Pick a movement or open its setup guide before starting your set.
            </DrawerDescription>
          </DrawerHeader>
          <div className="overflow-y-auto overscroll-contain px-4 pt-3 pb-5">
            <ExercisePicker
              embedded
              selectedExerciseId={selectedExerciseId}
              onSelectExercise={(exerciseId) => {
                handleSelectExercise(exerciseId);
                setMobileExerciseDrawerOpen(false);
              }}
              onOpenGuide={(exerciseId) => {
                setMobileExerciseDrawerOpen(false);
                setGuideExerciseId(exerciseId);
              }}
            />
          </div>
        </DrawerContent>
      </Drawer>

      <Drawer
        open={mobileSettingsDrawerOpen}
        onOpenChange={setMobileSettingsDrawerOpen}
        showSwipeHandle
      >
        <DrawerContent>
          <DrawerHeader>
            <DrawerTitle className="text-balance">Session Settings</DrawerTitle>
            <DrawerDescription className="text-pretty">
              Configure audio coaching, camera input, and video controls.
            </DrawerDescription>
          </DrawerHeader>
          <div className="flex flex-col gap-4 overflow-y-auto overscroll-contain px-4 pt-3 pb-5">
            <div className="flex flex-col gap-2">
              <span className="text-xs font-medium text-muted-foreground">
                Audio Coaching
              </span>
              <AudioModeToggleGroup
                value={resolvedAudioMode}
                capabilities={audioCapabilities}
                onChange={handleAudioModeChange}
                fullWidth
              />
            </div>

            {selectableCameras.length > 0 ? (
              <div className="flex flex-col gap-2">
                <span className="text-xs font-medium text-muted-foreground">
                  Camera Input
                </span>
                <Select
                  items={cameraItems}
                  value={activeCameraId}
                  onValueChange={(value) => {
                    if (value) {
                      selectCamera(value);
                    }
                  }}
                >
                  <SelectTrigger aria-label="Select camera" className="w-full">
                    <SelectValue className="block min-w-0 flex-1 truncate text-left" />
                  </SelectTrigger>
                  <SelectContent align="start" alignItemWithTrigger={false}>
                    <SelectGroup>
                      {cameraItems.map((camera) => (
                        <SelectItem key={camera.value} value={camera.value}>
                          {camera.label}
                        </SelectItem>
                      ))}
                    </SelectGroup>
                  </SelectContent>
                </Select>
              </div>
            ) : null}

            <div className="flex items-center justify-between gap-3 rounded-2xl border border-border bg-muted/30 px-3.5 py-2.5">
              <div className="flex flex-col gap-0.5">
                <span className="text-sm font-medium text-foreground">
                  Mirror View
                </span>
                <span className="text-xs text-muted-foreground">
                  Flip preview horizontally like a gym mirror.
                </span>
              </div>
              <Button
                type="button"
                variant={mirrored ? "default" : "outline"}
                size="sm"
                aria-pressed={mirrored}
                onClick={handleToggleMirror}
                className="touch-manipulation"
              >
                <HugeiconsIcon
                  icon={FlipHorizontalIcon}
                  strokeWidth={2}
                  data-icon="inline-start"
                  aria-hidden="true"
                />
                <span>{mirrored ? "On" : "Off"}</span>
              </Button>
            </div>

            <Separator />

            <div className="grid grid-cols-2 gap-2.5">
              {mediaSourceKind === "camera" ? (
                <>
                  <Button
                    type="button"
                    variant="outline"
                    size="lg"
                    onClick={() => {
                      handleStopCamera();
                      setMobileSettingsDrawerOpen(false);
                    }}
                    className="touch-manipulation"
                  >
                    <HugeiconsIcon
                      icon={StopIcon}
                      strokeWidth={2}
                      data-icon="inline-start"
                      aria-hidden="true"
                    />
                    <span>Stop Camera</span>
                  </Button>

                  <Button
                    type="button"
                    variant="secondary"
                    size="lg"
                    disabled={runtimeState.status === "error"}
                    onClick={() => {
                      setMobileSettingsDrawerOpen(false);
                      handleTriggerVideoUpload();
                    }}
                    className="touch-manipulation"
                  >
                    <HugeiconsIcon
                      icon={Upload01Icon}
                      strokeWidth={2}
                      data-icon="inline-start"
                      aria-hidden="true"
                    />
                    <span>Upload Video</span>
                  </Button>
                </>
              ) : mediaSourceKind === "file" ? (
                <>
                  <Button
                    type="button"
                    variant="outline"
                    size="lg"
                    onClick={() => {
                      handleCloseUploadedVideo();
                      setMobileSettingsDrawerOpen(false);
                    }}
                    className="touch-manipulation"
                  >
                    <HugeiconsIcon
                      icon={Cancel01Icon}
                      strokeWidth={2}
                      data-icon="inline-start"
                      aria-hidden="true"
                    />
                    <span>Close Video</span>
                  </Button>

                  <Button
                    type="button"
                    size="lg"
                    disabled={runtimeState.status === "error"}
                    onClick={() => {
                      setMobileSettingsDrawerOpen(false);
                      void handleStartCamera();
                    }}
                    className="touch-manipulation"
                  >
                    <HugeiconsIcon
                      icon={Camera01Icon}
                      strokeWidth={2}
                      data-icon="inline-start"
                      aria-hidden="true"
                    />
                    <span>Start Camera</span>
                  </Button>
                </>
              ) : (
                <>
                  <Button
                    type="button"
                    size="lg"
                    disabled={runtimeState.status === "error"}
                    onClick={() => {
                      setMobileSettingsDrawerOpen(false);
                      void handleStartCamera();
                    }}
                    className="touch-manipulation"
                  >
                    <HugeiconsIcon
                      icon={Camera01Icon}
                      strokeWidth={2}
                      data-icon="inline-start"
                      aria-hidden="true"
                    />
                    <span>Start Camera</span>
                  </Button>

                  <Button
                    type="button"
                    variant="secondary"
                    size="lg"
                    disabled={runtimeState.status === "error"}
                    onClick={() => {
                      setMobileSettingsDrawerOpen(false);
                      handleTriggerVideoUpload();
                    }}
                    className="touch-manipulation"
                  >
                    <HugeiconsIcon
                      icon={Upload01Icon}
                      strokeWidth={2}
                      data-icon="inline-start"
                      aria-hidden="true"
                    />
                    <span>Upload Video</span>
                  </Button>
                </>
              )}
            </div>
          </div>
        </DrawerContent>
      </Drawer>

      <ExerciseGuideDialog
        open={guideExercise !== null}
        onOpenChange={(open) => {
          if (!open) {
            setGuideExerciseId(null);
          }
        }}
        exercise={guideExercise}
        isAlreadySelected={
          guideExercise !== null && guideExercise.id === selectedExerciseId
        }
        onSelectExercise={handleSelectExercise}
      />
    </div>
  );
}
