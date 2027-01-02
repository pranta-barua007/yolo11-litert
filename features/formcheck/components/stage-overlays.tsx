import { HugeiconsIcon } from "@hugeicons/react";
import {
  Alert02Icon,
  Camera01Icon,
  CheckmarkCircle02Icon,
  Film01Icon,
  FlipHorizontalIcon,
  PlayIcon,
  RotateCcwIcon,
  Upload01Icon,
  UserGroupIcon,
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
import { Kbd } from "@/components/ui/kbd";
import { Progress } from "@/components/ui/progress";
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "@/components/ui/tooltip";
import { formatSetDuration } from "@/features/formcheck/lib/format";
import type {
  ExerciseDefinition,
  PauseReason,
  TrainerSessionState,
} from "@/features/formcheck/lib/types";
import { cn } from "@/lib/utils";
import type { ModelRuntimeState } from "@/lib/yolo/types";

export const PAUSE_COPY: Readonly<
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

export interface StageErrorAlertsProps {
  runtimeState: ModelRuntimeState;
  uploadedVideoError: string | null;
  inferenceError: string | null;
  onReloadModel: () => void;
}

export function StageErrorAlerts({
  runtimeState,
  uploadedVideoError,
  inferenceError,
  onReloadModel,
}: StageErrorAlertsProps) {
  return (
    <>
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
              onClick={onReloadModel}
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
    </>
  );
}

export interface StageTopHudProps {
  sessionState: TrainerSessionState;
  selectedExercise: ExerciseDefinition | null;
  activePrimaryAngle: number | null;
  uploadedVideoName: string | null;
  bystanderCount: number;
  mirrored: boolean;
  isFullscreen: boolean;
  onSwitchBystander: () => void;
  onToggleMirror: () => void;
  onToggleFullscreen: () => void;
}

export function StageTopHud({
  sessionState,
  selectedExercise,
  activePrimaryAngle,
  uploadedVideoName,
  bystanderCount,
  mirrored,
  isFullscreen,
  onSwitchBystander,
  onToggleMirror,
  onToggleFullscreen,
}: StageTopHudProps) {
  return (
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
              <span className="font-medium">{selectedExercise.name}</span>
              <span className="font-mono tabular-nums text-muted-foreground">
                {activePrimaryAngle !== null
                  ? `${Math.round(activePrimaryAngle)}°`
                  : "--°"}{" "}
                · {formatSetDuration(sessionState.metrics.activeDurationMs)}
              </span>
            </div>
          </div>
        ) : null}

        {uploadedVideoName ? (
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
            <span className="truncate">{uploadedVideoName}</span>
          </Badge>
        ) : null}

        {bystanderCount > 0 ? (
          <Button
            type="button"
            variant="secondary"
            size="xs"
            onClick={onSwitchBystander}
            className="touch-manipulation bg-background/85 text-foreground backdrop-blur-md hover:bg-background"
          >
            <HugeiconsIcon
              icon={UserGroupIcon}
              strokeWidth={2}
              data-icon="inline-start"
              aria-hidden="true"
            />
            <span>Switch athlete ({bystanderCount} ignored)</span>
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
                  mirrored ? "Disable mirrored view" : "Enable mirrored view"
                }
                onClick={onToggleMirror}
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
            {mirrored ? "Mirror on" : "Mirror off"} <Kbd>M</Kbd>
          </TooltipContent>
        </Tooltip>

        <FullscreenButton
          isFullscreen={isFullscreen}
          onToggle={onToggleFullscreen}
          shortcut="F"
          className="touch-manipulation"
        />
      </div>
    </>
  );
}

export interface StageCountdownOverlayProps {
  secondsRemaining: number;
  onSkipCountdown: () => void;
}

export function StageCountdownOverlay({
  secondsRemaining,
  onSkipCountdown,
}: StageCountdownOverlayProps) {
  return (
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
          {secondsRemaining}
        </span>
      </div>
      <Button
        type="button"
        size="lg"
        onClick={onSkipCountdown}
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
  );
}

export interface StagePausedOverlayProps {
  pauseReason: PauseReason;
  onResumeSet: () => void;
  onFinishSet: () => void;
}

export function StagePausedOverlay({
  pauseReason,
  onResumeSet,
  onFinishSet,
}: StagePausedOverlayProps) {
  return (
    <div className="absolute inset-0 flex items-center justify-center bg-stage/55 p-4 pb-20 backdrop-blur-sm sm:p-6">
      <div className="flex w-full max-w-sm flex-col items-center gap-4 rounded-3xl border border-border bg-background/95 p-5 text-center text-foreground shadow-xl sm:p-6">
        <div className="flex flex-col gap-1">
          <h2 className="text-lg font-semibold text-balance">
            {PAUSE_COPY[pauseReason].title}
          </h2>
          <p className="text-sm text-pretty text-muted-foreground">
            {PAUSE_COPY[pauseReason].description}
          </p>
        </div>
        <div className="flex flex-wrap items-center justify-center gap-2.5">
          <Button
            type="button"
            onClick={onResumeSet}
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
            onClick={onFinishSet}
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
  );
}

export interface StageBottomBannerProps {
  sessionState: TrainerSessionState;
  isFullscreen: boolean;
}

export function StageBottomBanner({
  sessionState,
  isFullscreen,
}: StageBottomBannerProps) {
  if (sessionState.status === "calibrating") {
    const passedCount = sessionState.readiness.checks.filter(
      (check) => check.passed
    ).length;

    return (
      <div
        role="status"
        aria-live="polite"
        className={cn(
          "w-full max-w-xl flex-col gap-2 rounded-3xl border border-border bg-background/90 px-4 py-3 text-foreground shadow-lg backdrop-blur-md",
          isFullscreen ? "flex" : "hidden lg:flex"
        )}
      >
        <div className="flex min-h-10 items-center justify-between gap-3">
          <p className="min-w-0 flex-1 text-sm leading-5 font-medium text-pretty">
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
            {passedCount}/{sessionState.readiness.checks.length}
          </Badge>
        </div>
        <Progress
          value={Math.round(sessionState.readiness.holdProgress * 100)}
          aria-label="Hold steady progress"
        />
      </div>
    );
  }

  if (sessionState.status === "active" && isFullscreen) {
    const firstViolation = sessionState.metrics.activeViolations[0];
    const cue = firstViolation?.message ?? sessionState.metrics.partialRepHint;
    if (!cue) {
      return null;
    }

    const severity = firstViolation?.severity ?? "warning";

    return (
      <div
        role="status"
        aria-live="polite"
        className={cn(
          "rounded-full border px-4 py-2 text-xs font-medium shadow-sm backdrop-blur-md",
          severity === "bad"
            ? "border-destructive/40 bg-background/90 text-destructive"
            : "border-status-warning/40 bg-background/90 text-status-warning"
        )}
      >
        {cue}
      </div>
    );
  }

  if (sessionState.status === "selecting") {
    return (
      <div
        className={cn(
          "rounded-full bg-background/90 px-4 py-2 text-xs font-medium text-foreground shadow-sm ring-1 ring-border backdrop-blur-md",
          isFullscreen ? "flex" : "hidden lg:flex"
        )}
      >
        Choose an exercise to start pose validation and rep tracking.
      </div>
    );
  }

  return null;
}

export interface StageEmptyStateProps {
  sessionState: TrainerSessionState;
  selectedExercise: ExerciseDefinition | null;
  isModelError: boolean;
  cameraError: string | null;
  onStartCamera: () => void;
  onUploadVideo: () => void;
  onFinishSet: () => void;
}

export function StageEmptyState({
  sessionState,
  selectedExercise,
  isModelError,
  cameraError,
  onStartCamera,
  onUploadVideo,
  onFinishSet,
}: StageEmptyStateProps) {
  return (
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
                onClick={onStartCamera}
                disabled={isModelError}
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
                onClick={onFinishSet}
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
                onClick={onStartCamera}
                disabled={isModelError}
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
                onClick={onUploadVideo}
                disabled={isModelError}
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
            Video stays local in browser memory. Zero frames leave your device.
          </p>
        )}
      </EmptyContent>
    </Empty>
  );
}
