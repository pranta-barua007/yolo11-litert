"use client";

import {
  type MouseEvent,
  useCallback,
  useEffect,
  useRef,
  useState,
} from "react";
import { HugeiconsIcon } from "@hugeicons/react";
import {
  BookOpen01Icon,
  Cancel01Icon,
  StopIcon,
} from "@hugeicons/core-free-icons";
import { CameraSelect, getRealCameras } from "@/components/camera-select";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Kbd } from "@/components/ui/kbd";
import { Spinner } from "@/components/ui/spinner";
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "@/components/ui/tooltip";
import { AudioModeToggleGroup } from "@/features/formcheck/components/audio-mode-toggle";
import { CoachingSidebar } from "@/features/formcheck/components/coaching-sidebar";
import { ExerciseGuideDialog } from "@/features/formcheck/components/exercise-guide-dialog";
import { MobileCoachingStrip } from "@/features/formcheck/components/mobile-coaching-strip";
import {
  MobileExerciseDrawer,
  MobileSettingsDrawer,
} from "@/features/formcheck/components/mobile-drawers";
import { MobileHeader } from "@/features/formcheck/components/mobile-header";
import { SessionSummary } from "@/features/formcheck/components/session-summary";
import { StageControlDock } from "@/features/formcheck/components/stage-control-dock";
import {
  StageBottomBanner,
  StageCountdownOverlay,
  StageEmptyState,
  StageErrorAlerts,
  StagePausedOverlay,
  StageTopHud,
} from "@/features/formcheck/components/stage-overlays";
import { useFormCheckShortcuts } from "@/features/formcheck/hooks/use-formcheck-shortcuts";
import { useTrainerAudio } from "@/features/formcheck/hooks/use-trainer-audio";
import {
  type MediaSourceKind,
  useTrainerSession,
} from "@/features/formcheck/hooks/use-trainer-session";
import { useWorkoutVideo } from "@/features/formcheck/hooks/use-workout-video";
import { EXERCISES } from "@/features/formcheck/lib/exercises";
import type { ExerciseId } from "@/features/formcheck/lib/types";
import {
  type WakeLockController,
  createWakeLockController,
} from "@/features/formcheck/lib/wake-lock";
import { useCamera } from "@/hooks/use-camera";
import { useFullscreen } from "@/hooks/use-fullscreen";
import { useInferencePipeline } from "@/hooks/use-inference-pipeline";
import { useYoloModel } from "@/hooks/use-yolo-model";
import { cn } from "@/lib/utils";
import { POSE_MODEL_ID } from "@/lib/yolo/catalog";
import { DEFAULT_INFERENCE_CONFIG } from "@/lib/yolo/constants";

export function FormCheckClient() {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const stageRef = useRef<HTMLDivElement | null>(null);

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
    refreshCameras,
    startCamera,
    stopCamera,
  } = useCamera({ videoRef });

  const { isFullscreen, exitFullscreen, toggleFullscreen } =
    useFullscreen(stageRef);

  const {
    capabilities: audioCapabilities,
    resolvedAudioMode,
    availableAudioModes,
    nextAudioMode,
    setAudioMode,
    cycleAudioMode,
    playTrainerEvents,
    cancelSpeech,
  } = useTrainerAudio();

  const [mirrored, setMirrored] = useState(true);
  const [guideDialog, setGuideDialog] = useState<{
    readonly open: boolean;
    readonly exerciseId: ExerciseId | null;
  }>({ open: false, exerciseId: null });
  const [mobileExerciseDrawerOpen, setMobileExerciseDrawerOpen] =
    useState(false);
  const [mobileSettingsDrawerOpen, setMobileSettingsDrawerOpen] =
    useState(false);

  const mirroredRef = useRef<boolean>(mirrored);
  const wakeLockRef = useRef<WakeLockController | null>(null);

  const {
    sessionState,
    bystanderCount,
    resetTracking,
    handleDetections,
    renderOverlay,
    handleStageClick: lockAthleteOnStageClick,
    handleSwitchBystander: switchBystanderLock,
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
  } = useTrainerSession({
    videoRef,
    mirroredRef,
    onTrainerEvents: playTrainerEvents,
  });

  const handleBeforeLoadFile = useCallback(() => {
    cancelSpeech();
    if (isCameraStreaming) {
      stopCamera();
    }
  }, [cancelSpeech, isCameraStreaming, stopCamera]);

  const handleFileLoaded = useCallback(() => {
    mirroredRef.current = false;
    setMirrored(false);
    recalibrateIfSelected();
  }, [recalibrateIfSelected]);

  const handleReplayStart = useCallback(() => {
    cancelSpeech();
    recalibrateIfSelected();
  }, [cancelSpeech, recalibrateIfSelected]);

  const handleVideoEnded = useCallback(() => {
    if (finishIfRunning()) {
      void exitFullscreen();
    }
  }, [exitFullscreen, finishIfRunning]);

  const {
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
    seek: seekVideo,
    clear: clearUploadedVideo,
    clearError: clearUploadedVideoError,
    handleMetadata,
    handleTimeUpdate,
    handleError,
    handleEnded,
  } = useWorkoutVideo({
    videoRef,
    onBeforeLoadFile: handleBeforeLoadFile,
    onFileLoaded: handleFileLoaded,
    onReplayStart: handleReplayStart,
    onBackwardSeek: resetTracking,
    onDecodeError: resetTracking,
    onEnded: handleVideoEnded,
  });

  const mediaSourceKind: MediaSourceKind = isCameraStreaming
    ? "camera"
    : uploadedVideo !== null
      ? "file"
      : "none";
  const hasActiveVideoSource = mediaSourceKind !== "none";
  const isPipelineStreaming =
    hasActiveVideoSource && sessionState.status !== "summary";

  useEffect(() => {
    mirroredRef.current = mirrored;
  }, [mirrored]);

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
    const videoTrack = cameraStream?.getVideoTracks()[0];
    if (!videoTrack) return;

    const handleTrackEnded = () => {
      resetTracking();
      pauseIfSourceInterrupted();
    };

    videoTrack.addEventListener("ended", handleTrackEnded);
    return () => {
      videoTrack.removeEventListener("ended", handleTrackEnded);
    };
  }, [cameraStream, pauseIfSourceInterrupted, resetTracking]);

  const { error: inferenceError, redrawOverlay } = useInferencePipeline({
    runtimeState,
    config: DEFAULT_INFERENCE_CONFIG,
    videoRef,
    canvasRef,
    isStreaming: isPipelineStreaming,
    onDetections: handleDetections,
    renderOverlay,
  });

  const handleStageClick = useCallback(
    (event: MouseEvent<HTMLDivElement>) => {
      if (lockAthleteOnStageClick(event)) {
        redrawOverlay();
      }
    },
    [lockAthleteOnStageClick, redrawOverlay]
  );

  const handleSwitchBystander = useCallback(() => {
    if (switchBystanderLock()) {
      redrawOverlay();
    }
  }, [redrawOverlay, switchBystanderLock]);

  const handleSeekVideo = useCallback(
    (seconds: number) => {
      if (seekVideo(seconds)) {
        redrawOverlay();
      }
    },
    [redrawOverlay, seekVideo]
  );

  const openGuide = useCallback((exerciseId: ExerciseId) => {
    setGuideDialog({ open: true, exerciseId });
  }, []);

  const handleSelectExercise = useCallback(
    (exerciseId: ExerciseId) => {
      cancelSpeech();
      startExercise(exerciseId);
      restartVideo({ onlyIfEnded: true });
      if (hasActiveVideoSource) {
        redrawOverlay();
      }
    },
    [
      cancelSpeech,
      hasActiveVideoSource,
      redrawOverlay,
      restartVideo,
      startExercise,
    ]
  );

  const handleChangeExercise = useCallback(() => {
    cancelSpeech();
    clearExercise();
  }, [cancelSpeech, clearExercise]);

  const handleStartCamera = useCallback(async () => {
    clearUploadedVideoError();
    clearUploadedVideo();
    mirroredRef.current = true;
    setMirrored(true);
    resetTracking();

    const startedStream = await startCamera();
    if (startedStream === null) {
      return;
    }

    resumeAfterCameraReady();
  }, [
    clearUploadedVideo,
    clearUploadedVideoError,
    resetTracking,
    resumeAfterCameraReady,
    startCamera,
  ]);

  const handleStopCamera = useCallback(() => {
    cancelSpeech();
    stopCamera();
    resetTracking();
    pauseIfSourceInterrupted();
  }, [cancelSpeech, pauseIfSourceInterrupted, resetTracking, stopCamera]);

  const handleCloseUploadedVideo = useCallback(() => {
    cancelSpeech();
    clearUploadedVideo();
    resetTracking();
    pauseIfActiveOnClose();
  }, [cancelSpeech, clearUploadedVideo, pauseIfActiveOnClose, resetTracking]);

  const handlePauseSet = useCallback(() => {
    cancelSpeech();
    pauseManual();
    pauseVideo();
  }, [cancelSpeech, pauseManual, pauseVideo]);

  const handleResumeSet = useCallback(() => {
    if (!hasActiveVideoSource) {
      if (isSessionPaused()) {
        void handleStartCamera();
      }
      return;
    }

    if (resumePaused()) {
      playVideo();
    }
  }, [
    handleStartCamera,
    hasActiveVideoSource,
    isSessionPaused,
    playVideo,
    resumePaused,
  ]);

  const handleFinishSet = useCallback(() => {
    cancelSpeech();
    void exitFullscreen();
    finishCurrent();
    pauseVideo();
  }, [cancelSpeech, exitFullscreen, finishCurrent, pauseVideo]);

  const handleNextSet = useCallback(() => {
    if (!startNextSet()) return;
    cancelSpeech();
    restartVideo();
  }, [cancelSpeech, restartVideo, startNextSet]);

  const handleToggleMirror = useCallback(() => {
    const nextMirrored = !mirroredRef.current;
    mirroredRef.current = nextMirrored;
    setMirrored(nextMirrored);
    redrawOverlay();
  }, [redrawOverlay]);

  const handleToggleFullscreen = useCallback(() => {
    void toggleFullscreen();
  }, [toggleFullscreen]);

  const handleSwitchCamera = useCallback(() => {
    const available = getRealCameras(cameras);
    if (available.length <= 1) return;
    const currentIndex = available.findIndex(
      (camera) => camera.deviceId === selectedDeviceId
    );
    const nextCamera = available[(currentIndex + 1) % available.length];
    selectCamera(nextCamera.deviceId);
  }, [cameras, selectCamera, selectedDeviceId]);

  const selectedExerciseId: ExerciseId | null =
    sessionState.status === "selecting" ? null : sessionState.exerciseId;
  const selectedExercise = selectedExerciseId
    ? EXERCISES[selectedExerciseId]
    : null;
  const guideExercise = guideDialog.exerciseId
    ? EXERCISES[guideDialog.exerciseId]
    : null;

  const realCameras = getRealCameras(cameras);
  const isModelLoading =
    runtimeState.status === "idle" || runtimeState.status === "loading";
  const isModelError = runtimeState.status === "error";

  const activePrimaryAngle =
    (sessionState.status === "active" || sessionState.status === "paused") &&
    selectedExercise
      ? (sessionState.metrics.jointAngles[selectedExercise.primaryJoint.id] ??
        null)
      : null;

  const showSummaryView =
    sessionState.status === "summary" && selectedExercise !== null;

  useFormCheckShortcuts({
    disabled:
      guideDialog.open || mobileExerciseDrawerOpen || mobileSettingsDrawerOpen,
    sessionStatus: sessionState.status,
    mediaSourceKind,
    showSummaryView,
    selectedExerciseId,
    onPauseSet: handlePauseSet,
    onResumeSet: handleResumeSet,
    onToggleVideoPlayback: togglePlayback,
    onToggleMirror: handleToggleMirror,
    onToggleFullscreen: handleToggleFullscreen,
    onOpenGuide: openGuide,
  });

  const showMobileHeaderGuide =
    selectedExercise !== null &&
    sessionState.status !== "summary" &&
    !(sessionState.status === "calibrating" && !hasActiveVideoSource);
  const showDesktopTopBarGuide =
    selectedExercise !== null &&
    (sessionState.status === "active" || sessionState.status === "paused");

  return (
    <div className="mx-auto flex h-[calc(100dvh-3.5rem-1px)] w-full max-w-7xl flex-col gap-3 overflow-y-auto px-3 pt-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] sm:px-6 lg:overflow-hidden lg:py-4">
      <h1 className="sr-only">FormCheck AI</h1>

      <input
        ref={fileInputRef}
        type="file"
        accept="video/mp4,video/webm,video/quicktime,.mp4,.webm,.mov"
        aria-label="Upload workout video"
        onChange={handleFileChange}
        className="sr-only"
      />

      <MobileHeader
        selectedExercise={selectedExercise}
        showGuideButton={showMobileHeaderGuide}
        isModelLoading={isModelLoading}
        resolvedAudioMode={resolvedAudioMode}
        nextAudioMode={nextAudioMode}
        canCycleAudioMode={availableAudioModes.length > 1}
        onOpenExerciseDrawer={() => setMobileExerciseDrawerOpen(true)}
        onOpenGuide={openGuide}
        onCycleAudioMode={cycleAudioMode}
        onOpenSettingsDrawer={() => setMobileSettingsDrawerOpen(true)}
      />

      <div className="flex min-h-0 flex-1 flex-col gap-4 lg:grid lg:grid-cols-12 lg:gap-5">
        <CoachingSidebar
          sessionState={sessionState}
          selectedExerciseId={selectedExerciseId}
          selectedExercise={selectedExercise}
          hasActiveVideoSource={hasActiveVideoSource}
          activePrimaryAngle={activePrimaryAngle}
          onSelectExercise={handleSelectExercise}
          onChangeExercise={handleChangeExercise}
          onOpenGuide={openGuide}
          onSkipCountdown={skipActiveCountdown}
        />

        <section
          aria-label="Workout coaching stage"
          className="flex min-h-0 min-w-0 flex-1 flex-col gap-3 lg:col-span-8 xl:col-span-9"
        >
          <div className="hidden shrink-0 items-center justify-between gap-3 rounded-full border border-border bg-card px-3.5 py-2 lg:flex">
            <div className="flex min-w-0 items-center gap-2.5">
              <AudioModeToggleGroup
                value={resolvedAudioMode}
                capabilities={audioCapabilities}
                onChange={setAudioMode}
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
              {mediaSourceKind !== "file" && realCameras.length > 1 ? (
                <CameraSelect
                  cameras={cameras}
                  selectedDeviceId={selectedDeviceId}
                  onSelectCamera={selectCamera}
                  onRefreshCameras={refreshCameras}
                  size="sm"
                  align="end"
                  ariaLabel="Select camera"
                  triggerClassName="w-44 max-w-full"
                />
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
                        onClick={() => openGuide(selectedExercise.id)}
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
                  <TooltipContent>
                    Guide <Kbd>G</Kbd>
                  </TooltipContent>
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

          <StageErrorAlerts
            runtimeState={runtimeState}
            uploadedVideoError={uploadedVideoError}
            inferenceError={inferenceError}
            onReloadModel={reloadModel}
          />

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
              "relative flex min-h-56 w-full flex-1 items-center justify-center overflow-hidden rounded-3xl bg-stage text-stage-foreground ring-1 ring-border sm:rounded-4xl lg:min-h-0",
              showSummaryView && "hidden"
            )}
          >
            <video
              ref={videoRef}
              autoPlay
              playsInline
              muted
              onLoadedMetadata={handleMetadata}
              onDurationChange={handleMetadata}
              onTimeUpdate={handleTimeUpdate}
              onEnded={handleEnded}
              onError={handleError}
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
                <StageTopHud
                  sessionState={sessionState}
                  selectedExercise={selectedExercise}
                  activePrimaryAngle={activePrimaryAngle}
                  uploadedVideoName={uploadedVideo?.name ?? null}
                  bystanderCount={bystanderCount}
                  mirrored={mirrored}
                  isFullscreen={isFullscreen}
                  onSwitchBystander={handleSwitchBystander}
                  onToggleMirror={handleToggleMirror}
                  onToggleFullscreen={handleToggleFullscreen}
                />

                {sessionState.status === "countdown" ? (
                  <StageCountdownOverlay
                    secondsRemaining={sessionState.secondsRemaining}
                    onSkipCountdown={skipActiveCountdown}
                  />
                ) : null}

                {sessionState.status === "paused" ? (
                  <StagePausedOverlay
                    pauseReason={sessionState.pauseReason}
                    onResumeSet={handleResumeSet}
                    onFinishSet={handleFinishSet}
                  />
                ) : null}

                <div className="pointer-events-none absolute inset-x-3 bottom-3 flex flex-col items-center gap-2">
                  <StageBottomBanner
                    sessionState={sessionState}
                    isFullscreen={isFullscreen}
                  />

                  <StageControlDock
                    mediaSourceKind={mediaSourceKind}
                    sessionStatus={sessionState.status}
                    isFullscreen={isFullscreen}
                    canSwitchCamera={realCameras.length > 1}
                    isVideoPaused={isVideoPaused}
                    videoCurrentSec={videoCurrentSec}
                    videoDurationSec={videoDurationSec}
                    onSeekVideo={handleSeekVideo}
                    onToggleVideoPlayback={togglePlayback}
                    onReplayVideo={replay}
                    onCloseVideo={handleCloseUploadedVideo}
                    onSwitchCamera={handleSwitchCamera}
                    onStopCamera={handleStopCamera}
                    onPauseSet={handlePauseSet}
                    onFinishSet={handleFinishSet}
                  />
                </div>
              </>
            ) : (
              <StageEmptyState
                sessionState={sessionState}
                selectedExercise={selectedExercise}
                isModelError={isModelError}
                cameraError={cameraError}
                onStartCamera={() => void handleStartCamera()}
                onUploadVideo={triggerUpload}
                onFinishSet={handleFinishSet}
              />
            )}
          </div>

          <MobileCoachingStrip
            sessionState={sessionState}
            selectedExercise={selectedExercise}
            hasActiveVideoSource={hasActiveVideoSource}
            activePrimaryAngle={activePrimaryAngle}
            onSelectExercise={handleSelectExercise}
            onOpenGuide={openGuide}
            onSkipCountdown={skipActiveCountdown}
            onPauseSet={handlePauseSet}
            onResumeSet={handleResumeSet}
            onFinishSet={handleFinishSet}
          />
        </section>
      </div>

      <MobileExerciseDrawer
        open={mobileExerciseDrawerOpen}
        onOpenChange={setMobileExerciseDrawerOpen}
        selectedExerciseId={selectedExerciseId}
        onSelectExercise={handleSelectExercise}
        onOpenGuide={openGuide}
      />

      <MobileSettingsDrawer
        open={mobileSettingsDrawerOpen}
        onOpenChange={setMobileSettingsDrawerOpen}
        audioMode={resolvedAudioMode}
        audioCapabilities={audioCapabilities}
        onAudioModeChange={setAudioMode}
        cameras={cameras}
        selectedDeviceId={selectedDeviceId}
        onSelectCamera={selectCamera}
        onRefreshCameras={refreshCameras}
        mirrored={mirrored}
        onToggleMirror={handleToggleMirror}
        mediaSourceKind={mediaSourceKind}
        isModelError={isModelError}
        onStartCamera={() => void handleStartCamera()}
        onStopCamera={handleStopCamera}
        onUploadVideo={triggerUpload}
        onCloseVideo={handleCloseUploadedVideo}
      />

      {guideExercise !== null ? (
        <ExerciseGuideDialog
          open={guideDialog.open}
          onOpenChange={(open) => {
            setGuideDialog((prev) => ({ ...prev, open }));
          }}
          exercise={guideExercise}
          isAlreadySelected={guideExercise.id === selectedExerciseId}
          onSelectExercise={handleSelectExercise}
        />
      ) : null}
    </div>
  );
}
