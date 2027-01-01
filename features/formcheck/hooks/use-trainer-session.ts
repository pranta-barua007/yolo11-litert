"use client";

import {
  type MouseEvent,
  type RefObject,
  useCallback,
  useEffect,
  useRef,
  useState,
} from "react";
import {
  createAthleteTrackerState,
  lockAthleteAtPoint,
  matchAthlete,
} from "@/features/formcheck/lib/athlete-tracker";
import {
  LIVE_CAMERA_TIMING,
  RECORDED_VIDEO_TIMING,
} from "@/features/formcheck/lib/constants";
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
  ExerciseId,
  TrackedAthleteState,
  TrainerEvent,
  TrainerSessionState,
} from "@/features/formcheck/lib/types";
import { mapClientPointToVideoCoords } from "@/features/formcheck/lib/video";
import type { OverlaySnapshot } from "@/hooks/use-inference-pipeline";
import type { Detection, InferenceResult } from "@/lib/yolo/types";

export type MediaSourceKind = "none" | "camera" | "file";

const UI_THROTTLE_MS = 80;

const EMPTY_ATHLETE_MATCH: AthleteMatchResult = {
  athlete: null,
  bystanders: [],
  bystanderCount: 0,
  nextState: createAthleteTrackerState(),
};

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

export interface UseTrainerSessionOptions {
  readonly videoRef: RefObject<HTMLVideoElement | null>;
  readonly mirroredRef: RefObject<boolean>;
  readonly onTrainerEvents: (events: readonly TrainerEvent[]) => void;
}

export interface UseTrainerSessionResult {
  readonly sessionState: TrainerSessionState;
  readonly bystanderCount: number;
  readonly resetTracking: () => void;
  readonly handleDetections: (result: InferenceResult) => void;
  readonly renderOverlay: (
    ctx: CanvasRenderingContext2D,
    snapshot: OverlaySnapshot,
    width: number,
    height: number
  ) => void;
  readonly handleStageClick: (event: MouseEvent<HTMLDivElement>) => boolean;
  readonly handleSwitchBystander: () => boolean;
  readonly startExercise: (exerciseId: ExerciseId) => void;
  readonly clearExercise: () => void;
  readonly recalibrateIfSelected: () => void;
  readonly resumeAfterCameraReady: () => void;
  readonly pauseIfSourceInterrupted: () => void;
  readonly pauseIfActiveOnClose: () => void;
  readonly pauseManual: () => void;
  readonly isSessionPaused: () => boolean;
  readonly resumePaused: () => boolean;
  readonly finishCurrent: () => void;
  readonly finishIfRunning: () => boolean;
  readonly skipActiveCountdown: () => void;
  readonly startNextSet: () => boolean;
}

export function useTrainerSession({
  videoRef,
  mirroredRef,
  onTrainerEvents,
}: UseTrainerSessionOptions): UseTrainerSessionResult {
  const [sessionState, setSessionState] = useState<TrainerSessionState>(() =>
    createSelectingState()
  );
  const [bystanderCount, setBystanderCount] = useState(0);

  const sessionRef = useRef<TrainerSessionState>(sessionState);
  const trackerStateRef = useRef<TrackedAthleteState>(
    createAthleteTrackerState()
  );
  const latestDetectionsRef = useRef<readonly Detection[]>([]);
  const latestMatchRef = useRef<AthleteMatchResult>(EMPTY_ATHLETE_MATCH);
  const lastUiCommitMsRef = useRef<number>(0);
  const lastCommittedBystanderCountRef = useRef<number>(0);

  const onTrainerEventsRef = useRef(onTrainerEvents);
  useEffect(() => {
    onTrainerEventsRef.current = onTrainerEvents;
  }, [onTrainerEvents]);

  const commitSession = useCallback((nextState: TrainerSessionState) => {
    sessionRef.current = nextState;
    lastUiCommitMsRef.current = performance.now();
    setSessionState(nextState);
  }, []);

  const resetTracking = useCallback(() => {
    trackerStateRef.current = createAthleteTrackerState();
    latestDetectionsRef.current = [];
    latestMatchRef.current = EMPTY_ATHLETE_MATCH;
    lastCommittedBystanderCountRef.current = 0;
    setBystanderCount(0);
  }, []);

  const handleDetections = useCallback(
    (result: InferenceResult) => {
      const video = videoRef.current;
      if (!video || video.videoWidth <= 0 || video.videoHeight <= 0) return;

      const width = video.videoWidth;
      const height = video.videoHeight;
      const match = matchAthlete(
        trackerStateRef.current,
        result.detections,
        width,
        height
      );
      trackerStateRef.current = match.nextState;
      latestDetectionsRef.current = result.detections;
      latestMatchRef.current = match;

      const isFile = video.srcObject === null;
      const nowMs = isFile
        ? Math.round(video.currentTime * 1000)
        : performance.now();
      const prevSession = sessionRef.current;
      const step = stepTrainerFrame({
        state: prevSession,
        athlete: match.athlete,
        frameWidth: width,
        frameHeight: height,
        nowMs,
        timing: isFile ? RECORDED_VIDEO_TIMING : LIVE_CAMERA_TIMING,
      });

      sessionRef.current = step.state;
      onTrainerEventsRef.current(step.events);

      const wallNowMs = performance.now();
      const immediate =
        match.bystanderCount !== lastCommittedBystanderCountRef.current ||
        shouldCommitSessionImmediately(prevSession, step.state);

      if (immediate || wallNowMs - lastUiCommitMsRef.current >= UI_THROTTLE_MS) {
        lastUiCommitMsRef.current = wallNowMs;
        lastCommittedBystanderCountRef.current = match.bystanderCount;
        setSessionState(step.state);
        setBystanderCount(match.bystanderCount);
      }
    },
    [videoRef]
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
    [mirroredRef]
  );

  const applyAthleteLock = useCallback(
    (pointX: number, pointY: number): boolean => {
      const video = videoRef.current;
      if (!video || video.videoWidth <= 0 || video.videoHeight <= 0) {
        return false;
      }

      const detections = latestDetectionsRef.current;
      const lockedState = lockAthleteAtPoint(detections, pointX, pointY);
      if (lockedState === null) return false;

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
      return true;
    },
    [videoRef]
  );

  const handleStageClick = useCallback(
    (event: MouseEvent<HTMLDivElement>): boolean => {
      if (sessionRef.current.status === "summary") {
        return false;
      }
      if (
        event.target instanceof Element &&
        event.target.closest(
          "button, a, input, [role='button'], [role='slider'], [data-stage-controls]"
        )
      ) {
        return false;
      }
      const video = videoRef.current;
      if (!video || (video.srcObject === null && video.currentSrc.length === 0)) {
        return false;
      }

      const coords = mapClientPointToVideoCoords(
        video,
        event.clientX,
        event.clientY,
        mirroredRef.current
      );
      if (!coords) return false;
      return applyAthleteLock(coords.x, coords.y);
    },
    [applyAthleteLock, mirroredRef, videoRef]
  );

  const handleSwitchBystander = useCallback((): boolean => {
    const nextBystander = latestMatchRef.current.bystanders[0];
    if (!nextBystander) return false;
    const [x, y, w, h] = nextBystander.box;
    return applyAthleteLock(x + w * 0.5, y + h * 0.5);
  }, [applyAthleteLock]);

  const startExercise = useCallback(
    (exerciseId: ExerciseId) => {
      resetTracking();
      commitSession(startCalibration(exerciseId));
    },
    [commitSession, resetTracking]
  );

  const clearExercise = useCallback(() => {
    resetTracking();
    commitSession(createSelectingState());
  }, [commitSession, resetTracking]);

  const recalibrateIfSelected = useCallback(() => {
    resetTracking();
    const current = sessionRef.current;
    if (current.status !== "selecting") {
      commitSession(startCalibration(current.exerciseId));
    }
  }, [commitSession, resetTracking]);

  const resumeAfterCameraReady = useCallback(() => {
    const current = sessionRef.current;
    if (current.status === "paused" && current.pauseReason === "camera_stopped") {
      commitSession(resumeSession(current));
    } else if (current.status === "summary") {
      commitSession(startCalibration(current.exerciseId));
    }
  }, [commitSession]);

  const pauseIfSourceInterrupted = useCallback(() => {
    const current = sessionRef.current;
    if (
      current.status === "active" ||
      ((current.status === "calibrating" || current.status === "countdown") &&
        current.resumeMetrics !== null)
    ) {
      commitSession(pauseSession(current, "camera_stopped"));
    }
  }, [commitSession]);

  const pauseIfActiveOnClose = useCallback(() => {
    const current = sessionRef.current;
    if (current.status === "active") {
      commitSession(pauseSession(current, "camera_stopped"));
    }
  }, [commitSession]);

  const pauseManual = useCallback(() => {
    commitSession(pauseSession(sessionRef.current, "manual"));
  }, [commitSession]);

  const isSessionPaused = useCallback(
    () => sessionRef.current.status === "paused",
    []
  );

  const resumePaused = useCallback(() => {
    const current = sessionRef.current;
    if (current.status !== "paused") return false;
    commitSession(resumeSession(current));
    return true;
  }, [commitSession]);

  const finishCurrent = useCallback(() => {
    const finished = finishSession(sessionRef.current);
    commitSession(finished.state);
    onTrainerEventsRef.current(finished.events);
  }, [commitSession]);

  const finishIfRunning = useCallback(() => {
    const current = sessionRef.current;
    if (current.status !== "active" && current.status !== "paused") {
      return false;
    }
    const finished = finishSession(current);
    commitSession(finished.state);
    onTrainerEventsRef.current(finished.events);
    return true;
  }, [commitSession]);

  const skipActiveCountdown = useCallback(() => {
    const current = sessionRef.current;
    if (current.status !== "countdown") return;

    const video = videoRef.current;
    if (!video) return;
    const nowMs =
      video.srcObject === null
        ? Math.round(video.currentTime * 1000)
        : performance.now();
    const skipped = skipCountdown(current, nowMs);
    commitSession(skipped.state);
    onTrainerEventsRef.current(skipped.events);
  }, [commitSession, videoRef]);

  const startNextSet = useCallback(() => {
    const current = sessionRef.current;
    if (current.status !== "summary") return false;
    resetTracking();
    commitSession(startCalibration(current.exerciseId));
    return true;
  }, [commitSession, resetTracking]);

  return {
    sessionState,
    bystanderCount,
    resetTracking,
    handleDetections,
    renderOverlay,
    handleStageClick,
    handleSwitchBystander,
    startExercise,
    clearExercise,
    recalibrateIfSelected,
    resumeAfterCameraReady,
    pauseIfSourceInterrupted,
    pauseIfActiveOnClose,
    pauseManual,
    isSessionPaused,
    resumePaused,
    finishCurrent,
    finishIfRunning,
    skipActiveCountdown,
    startNextSet,
  };
}
