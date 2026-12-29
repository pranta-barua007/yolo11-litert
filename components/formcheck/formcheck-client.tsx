"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { HugeiconsIcon } from "@hugeicons/react";
import {
  Activity01Icon,
  Alert02Icon,
  Camera01Icon,
  Dumbbell01Icon,
  RotateCcwIcon,
  StopIcon,
} from "@hugeicons/core-free-icons";
import { ExercisePicker } from "@/components/formcheck/exercise-picker";
import { FormFeedback } from "@/components/formcheck/form-feedback";
import { RepCounter } from "@/components/formcheck/rep-counter";
import { SessionSummary } from "@/components/formcheck/session-summary";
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
import {
  Select,
  SelectContent,
  SelectGroup,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Spinner } from "@/components/ui/spinner";
import { useCamera } from "@/hooks/use-camera";
import { useFps } from "@/hooks/use-fps";
import { useFullscreen } from "@/hooks/use-fullscreen";
import { useInferencePipeline } from "@/hooks/use-inference-pipeline";
import { useYoloModel } from "@/hooks/use-yolo-model";
import { cn } from "@/lib/utils";
import { POSE_MODEL_ID } from "@/lib/yolo/catalog";
import {
  DEFAULT_INFERENCE_CONFIG,
  NUM_POSE_KEYPOINTS,
} from "@/lib/yolo/constants";
import {
  EXERCISES,
  buildAngleAnnotations,
  createInitialSessionState,
  stepFormCheckSession,
  type ExerciseDefinition,
  type ExerciseId,
  type FormCheckSessionState,
} from "@/lib/yolo/formcheck";
import { drawDetectionsOverlay } from "@/lib/yolo/render";
import type { Detection, InferenceResult } from "@/lib/yolo/types";

const UI_THROTTLE_MS = 80;
const TIMER_INTERVAL_MS = 500;

function findPrimaryPoseDetection(
  detections: readonly Detection[]
): Detection | undefined {
  return detections.find(
    (det) => det.keypoints && det.keypoints.length === NUM_POSE_KEYPOINTS
  );
}

export function FormCheckClient() {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const imageRef = useRef<HTMLImageElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const stageRef = useRef<HTMLDivElement | null>(null);

  const { activeModel, runtimeState, reloadModel } = useYoloModel({
    fixedModelId: POSE_MODEL_ID,
  });

  const {
    cameras,
    selectedDeviceId,
    isStreaming,
    error: cameraError,
    selectCamera,
    startCamera,
    stopCamera,
  } = useCamera({ videoRef });

  const { fps, tick: tickFps, reset: resetFps } = useFps();
  const { isFullscreen, toggleFullscreen } = useFullscreen(stageRef);

  const [selectedExerciseId, setSelectedExerciseId] =
    useState<ExerciseId | null>(null);
  const [sessionState, setSessionState] = useState<FormCheckSessionState>(() =>
    createInitialSessionState()
  );
  const [startTimeMs, setStartTimeMs] = useState<number | null>(null);
  const [elapsedMs, setElapsedMs] = useState(0);

  const selectedExercise = selectedExerciseId
    ? EXERCISES[selectedExerciseId]
    : null;

  const selectedExerciseRef = useRef<ExerciseDefinition | null>(null);
  const sessionStateRef = useRef<FormCheckSessionState>(sessionState);
  const startTimeMsRef = useRef<number | null>(null);
  const accumulatedMsRef = useRef(0);
  const lastUiCommitMsRef = useRef(0);

  const resetSessionTracking = useCallback(() => {
    const freshState = createInitialSessionState();
    sessionStateRef.current = freshState;
    startTimeMsRef.current = null;
    accumulatedMsRef.current = 0;
    lastUiCommitMsRef.current = 0;
    setSessionState(freshState);
    setStartTimeMs(null);
    setElapsedMs(0);
  }, []);

  const handleSelectExercise = useCallback(
    (exerciseId: ExerciseId) => {
      selectedExerciseRef.current = EXERCISES[exerciseId];
      setSelectedExerciseId(exerciseId);
      resetSessionTracking();
    },
    [resetSessionTracking]
  );

  const handleClearExercise = useCallback(() => {
    selectedExerciseRef.current = null;
    setSelectedExerciseId(null);
    resetSessionTracking();
  }, [resetSessionTracking]);

  const handleDetections = useCallback((result: InferenceResult) => {
    const exercise = selectedExerciseRef.current;
    if (!exercise) return;

    const nowMs = Date.now();
    const primaryPerson = findPrimaryPoseDetection(result.detections);
    const prevState = sessionStateRef.current;
    const nextState = stepFormCheckSession(
      prevState,
      primaryPerson?.keypoints,
      exercise,
      nowMs
    );

    sessionStateRef.current = nextState;

    const hasPrimaryAngle =
      nextState.jointAngles[exercise.primaryJoint.id] !== null &&
      nextState.jointAngles[exercise.primaryJoint.id] !== undefined;

    if (hasPrimaryAngle && startTimeMsRef.current === null) {
      startTimeMsRef.current = nowMs;
      setStartTimeMs(nowMs);
    }

    const immediateUpdate =
      nextState.repCount !== prevState.repCount ||
      nextState.phase !== prevState.phase ||
      nextState.currentQuality !== prevState.currentQuality;

    if (immediateUpdate || nowMs - lastUiCommitMsRef.current >= UI_THROTTLE_MS) {
      lastUiCommitMsRef.current = nowMs;
      setSessionState(nextState);
    }
  }, []);

  const handleAfterDraw = useCallback(
    (
      ctx: CanvasRenderingContext2D,
      detections: Detection[],
      width: number,
      height: number
    ) => {
      const exercise = selectedExerciseRef.current;
      if (!exercise) return;

      const primaryPerson = findPrimaryPoseDetection(detections);
      if (!primaryPerson?.keypoints) return;

      const annotations = buildAngleAnnotations(
        primaryPerson.keypoints,
        exercise,
        { phase: sessionStateRef.current.phase }
      );
      if (annotations.length === 0) return;

      drawDetectionsOverlay(ctx, [], {
        width,
        height,
        angleAnnotations: annotations,
      });
    },
    []
  );

  const {
    metrics,
    error: inferenceError,
    redrawOverlay,
  } = useInferencePipeline({
    runtimeState,
    config: DEFAULT_INFERENCE_CONFIG,
    imageRef,
    videoRef,
    canvasRef,
    isStreaming,
    onDetections: handleDetections,
    onAfterDraw: handleAfterDraw,
    onFrameComplete: tickFps,
  });

  useEffect(() => {
    if (isStreaming) {
      redrawOverlay();
    }
  }, [isStreaming, redrawOverlay, selectedExerciseId]);

  useEffect(() => {
    if (!isStreaming || startTimeMs === null) {
      return;
    }

    const timerId = window.setInterval(() => {
      setElapsedMs(accumulatedMsRef.current + (Date.now() - startTimeMs));
    }, TIMER_INTERVAL_MS);

    return () => {
      window.clearInterval(timerId);
    };
  }, [isStreaming, startTimeMs]);

  useEffect(() => {
    if (isStreaming) {
      return;
    }
    resetFps();
    if (startTimeMsRef.current !== null) {
      const pausedTotal =
        accumulatedMsRef.current + (Date.now() - startTimeMsRef.current);
      accumulatedMsRef.current = pausedTotal;
      startTimeMsRef.current = null;
      queueMicrotask(() => {
        setStartTimeMs(null);
        setElapsedMs(pausedTotal);
      });
    }
  }, [isStreaming, resetFps]);

  const handleStopCamera = useCallback(() => {
    if (startTimeMsRef.current !== null) {
      const pausedTotal =
        accumulatedMsRef.current + (Date.now() - startTimeMsRef.current);
      accumulatedMsRef.current = pausedTotal;
      startTimeMsRef.current = null;
      setStartTimeMs(null);
      setElapsedMs(pausedTotal);
    }
    resetFps();
    stopCamera();
  }, [resetFps, stopCamera]);

  const handleStartCamera = useCallback(() => {
    void startCamera();
  }, [startCamera]);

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

  const primaryAngle =
    isStreaming && selectedExercise
      ? (sessionState.jointAngles[selectedExercise.primaryJoint.id] ?? null)
      : null;

  const activePhase = isStreaming ? sessionState.phase : "idle";
  const primaryViolation =
    sessionState.activeViolations.find((v) => v.severity === "bad") ??
    sessionState.activeViolations[0] ??
    null;

  const isModelLoading =
    runtimeState.status === "idle" || runtimeState.status === "loading";
  const isModelReady = runtimeState.status === "ready";
  const deviceLabel =
    runtimeState.status === "ready" || runtimeState.status === "loading"
      ? runtimeState.accelerator === "webgpu"
        ? "WebGPU"
        : "WASM"
      : null;

  return (
    <div className="mx-auto flex w-full max-w-7xl flex-1 flex-col gap-4 px-4 py-4 sm:gap-5 sm:px-6 sm:py-5">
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
          Real-time exercise pose tracker with live joint angles and form cues.
        </p>
      </div>

      <div className="grid flex-1 grid-cols-1 gap-4 lg:grid-cols-12 lg:items-start lg:gap-6">
        <aside className="order-2 flex min-w-0 flex-col gap-4 lg:order-1 lg:col-span-4 xl:col-span-3">

          <ExercisePicker
            selectedExercise={selectedExercise}
            onSelectExercise={handleSelectExercise}
            onClearExercise={handleClearExercise}
          />

          {selectedExercise ? (
            <>
              <RepCounter
                reps={sessionState.repCount}
                phase={activePhase}
                primaryJointLabel={selectedExercise.primaryJoint.label}
                primaryAngle={primaryAngle}
              />

              <FormFeedback
                quality={sessionState.currentQuality}
                violations={sessionState.activeViolations}
                isStreaming={isStreaming}
                hasPose={primaryAngle !== null}
              />

              {sessionState.repCount > 0 ? (
                <SessionSummary
                  totalReps={sessionState.repCount}
                  goodReps={sessionState.goodRepCount}
                  durationMs={elapsedMs}
                  onReset={resetSessionTracking}
                />
              ) : null}
            </>
          ) : null}
        </aside>

        <section
          aria-label="Live pose camera stage"
          className="order-1 flex min-w-0 flex-col gap-3 lg:order-2 lg:col-span-8 xl:col-span-9"
        >
          <div className="flex flex-wrap items-center justify-between gap-2 rounded-3xl border border-border bg-card px-4 py-2.5">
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
            </div>

            <div className="flex flex-wrap items-center gap-3">
              {isStreaming ? (
                <div className="flex items-center gap-3 font-mono text-xs tabular-nums text-muted-foreground">
                  <span>
                    {metrics
                      ? `${Math.round(metrics.inferenceMs)} ms`
                      : "-- ms"}
                  </span>
                  <span>{fps} FPS</span>
                </div>
              ) : null}

              {selectableCameras.length > 1 ? (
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
                    className="w-44 max-w-full sm:w-52"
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

          <div
            ref={stageRef}
            className="relative flex aspect-[4/3] min-h-[19rem] w-full items-center justify-center overflow-hidden rounded-3xl bg-stage text-stage-foreground ring-1 ring-border sm:aspect-video sm:min-h-[22rem] sm:rounded-4xl"
          >
            <video
              ref={videoRef}
              autoPlay
              playsInline
              muted
              className={cn(
                "size-full object-contain",
                !isStreaming && "hidden"
              )}
            />
            <canvas
              ref={canvasRef}
              aria-hidden="true"
              className={cn(
                "pointer-events-none absolute inset-0 size-full object-contain",
                !isStreaming && "hidden"
              )}
            />

            {isStreaming ? (
              <>
                {selectedExercise ? (
                  <div
                    className={cn(
                      "pointer-events-none absolute top-3 left-3 items-center gap-3 rounded-3xl border border-border bg-background/85 px-3.5 py-2 text-foreground shadow-sm backdrop-blur-md",
                      isFullscreen ? "flex" : "flex lg:hidden"
                    )}
                  >
                    <span className="font-mono text-2xl font-semibold leading-none tabular-nums">
                      {sessionState.repCount}
                    </span>
                    <div className="flex flex-col gap-0.5 text-xs">
                      <span className="font-medium">
                        {selectedExercise.name}
                      </span>
                      <span className="font-mono tabular-nums text-muted-foreground">
                        {primaryAngle !== null
                          ? `${Math.round(primaryAngle)}°`
                          : "--°"}
                      </span>
                    </div>
                  </div>
                ) : null}

                <div className="absolute top-3 right-3 flex items-center gap-2">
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
                  <FullscreenButton
                    isFullscreen={isFullscreen}
                    onToggle={() => void toggleFullscreen()}
                  />
                </div>

                {selectedExercise && primaryViolation ? (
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
                        primaryViolation.severity === "bad"
                          ? "border-destructive/40 bg-background/90 text-destructive"
                          : "border-status-warning/40 bg-background/90 text-status-warning"
                      )}
                    >
                      {primaryViolation.message}
                    </div>
                  </div>
                ) : null}

                {!selectedExercise ? (
                  <div className="pointer-events-none absolute inset-x-4 bottom-4 flex justify-center">
                    <div className="rounded-full bg-background/90 px-4 py-2 text-xs font-medium text-foreground shadow-sm ring-1 ring-border backdrop-blur-md">
                      Choose an exercise to count reps and show joint angles.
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
                    {selectedExercise
                      ? `Ready to track ${selectedExercise.name}`
                      : "Start your live pose session"}
                  </EmptyTitle>
                  <EmptyDescription className="text-stage-foreground/75">
                    {selectedExercise
                      ? "Position your side profile in full view so YOLO11 Nano Pose can measure joint angles accurately."
                      : "Open your webcam to preview 17-keypoint pose tracking, then choose an exercise to count repetitions."}
                  </EmptyDescription>
                </EmptyHeader>
                <EmptyContent>
                  <Button
                    type="button"
                    size="lg"
                    onClick={handleStartCamera}
                    disabled={runtimeState.status === "error"}
                  >
                    <HugeiconsIcon
                      icon={Camera01Icon}
                      strokeWidth={2}
                      data-icon="inline-start"
                      aria-hidden="true"
                    />
                    Start Camera
                  </Button>

                  {cameraError ? (
                    <Alert
                      variant="destructive"
                      className="text-left"
                    >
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
                      Video stays on your device. No frames leave your browser.
                    </p>
                  )}
                </EmptyContent>
              </Empty>
            )}
          </div>
        </section>
      </div>
    </div>
  );
}
