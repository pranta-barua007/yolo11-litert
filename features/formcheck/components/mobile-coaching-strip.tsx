import { HugeiconsIcon } from "@hugeicons/react";
import {
  Activity01Icon,
  Alert02Icon,
  BookOpen01Icon,
  CheckmarkCircle02Icon,
  Clock01Icon,
  PauseIcon,
  PlayIcon,
} from "@hugeicons/core-free-icons";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Progress } from "@/components/ui/progress";
import { DepthGauge } from "@/features/formcheck/components/depth-gauge";
import { EXERCISE_LIST } from "@/features/formcheck/exercises";
import {
  CAMERA_ANGLE_LABEL,
  formatSetDuration,
} from "@/features/formcheck/format";
import type {
  ExerciseDefinition,
  ExerciseId,
  FormQuality,
  ReadinessCheckId,
  RepPhase,
  TrainerSessionState,
} from "@/features/formcheck/types";
import { cn } from "@/lib/utils";

interface MobileCoachingStripProps {
  sessionState: TrainerSessionState;
  selectedExercise: ExerciseDefinition | null;
  hasActiveVideoSource: boolean;
  activePrimaryAngle: number | null;
  onSelectExercise: (exerciseId: ExerciseId) => void;
  onOpenGuide: (exerciseId: ExerciseId) => void;
  onSkipCountdown: () => void;
  onPauseSet: () => void;
  onResumeSet: () => void;
  onFinishSet: () => void;
}

const CHECK_SHORT_LABEL: Readonly<Record<ReadinessCheckId, string>> = {
  athlete_detected: "Athlete",
  framing: "Framing",
  joints_visible: "Joints",
  starting_posture: "Posture",
};

const PHASE_META: Readonly<
  Record<RepPhase, { readonly label: string; readonly className: string }>
> = {
  idle: {
    label: "Ready",
    className: "border-border bg-muted text-muted-foreground",
  },
  up: {
    label: "Up",
    className: "border-status-ready/30 bg-status-ready/15 text-status-ready",
  },
  down: {
    label: "Down",
    className: "border-status-pose/30 bg-status-pose/15 text-status-pose",
  },
};

function getCompactStatusBanner(options: {
  isPaused: boolean;
  hasPose: boolean;
  quality: FormQuality;
  violationMessage: string | null;
  violationAngleDeg: number | null;
  partialRepHint: string | null;
}): {
  readonly className: string;
  readonly icon: typeof CheckmarkCircle02Icon;
  readonly text: string;
  readonly angleBadge: string | null;
} {
  if (options.isPaused) {
    return {
      className: "border-border bg-muted/60 text-foreground",
      icon: PauseIcon,
      text: "Set paused. Tap Resume when ready.",
      angleBadge: null,
    };
  }

  if (!options.hasPose) {
    return {
      className: "border-border bg-muted/60 text-foreground",
      icon: Activity01Icon,
      text: "Keep your working joints inside the frame.",
      angleBadge: null,
    };
  }

  if (options.violationMessage !== null) {
    return {
      className:
        options.quality === "bad"
          ? "border-destructive/40 bg-destructive/15 text-destructive"
          : "border-status-warning/40 bg-status-warning/15 text-status-warning",
      icon: Alert02Icon,
      text: options.violationMessage,
      angleBadge:
        options.violationAngleDeg !== null
          ? `${Math.round(options.violationAngleDeg)}°`
          : null,
    };
  }

  if (options.partialRepHint !== null) {
    return {
      className:
        "border-status-warning/40 bg-status-warning/15 text-status-warning",
      icon: Alert02Icon,
      text: options.partialRepHint,
      angleBadge: null,
    };
  }

  return {
    className: "border-status-ready/30 bg-status-ready/15 text-status-ready",
    icon: CheckmarkCircle02Icon,
    text: "Clean form. Keep a steady tempo.",
    angleBadge: null,
  };
}

export function MobileCoachingStrip({
  sessionState,
  selectedExercise,
  hasActiveVideoSource,
  activePrimaryAngle,
  onSelectExercise,
  onOpenGuide,
  onSkipCountdown,
  onPauseSet,
  onResumeSet,
  onFinishSet,
}: MobileCoachingStripProps) {
  if (sessionState.status === "summary") {
    return null;
  }

  if (sessionState.status === "selecting") {
    return (
      <div className="flex flex-col gap-2.5 rounded-3xl border border-border bg-card p-3 lg:hidden">
        <div className="grid grid-cols-3 gap-1.5">
          {EXERCISE_LIST.map((exercise) => (
            <Button
              key={exercise.id}
              type="button"
              variant="outline"
              size="sm"
              onClick={() => onSelectExercise(exercise.id)}
              className="h-9 min-w-0 px-2 text-xs font-medium"
            >
              <span className="truncate">{exercise.name}</span>
            </Button>
          ))}
        </div>

        <div className="flex items-center justify-between gap-2 px-1">
          <p className="min-w-0 truncate text-xs text-muted-foreground">
            Tap a movement to start or review setup cues.
          </p>
          <Button
            type="button"
            variant="ghost"
            size="xs"
            onClick={() => onOpenGuide("squat")}
          >
            <HugeiconsIcon
              icon={BookOpen01Icon}
              strokeWidth={2}
              data-icon="inline-start"
              aria-hidden="true"
            />
            <span>Guide</span>
          </Button>
        </div>
      </div>
    );
  }

  if (!selectedExercise) {
    return null;
  }

  if (sessionState.status === "calibrating" && !hasActiveVideoSource) {
    return (
      <div className="flex items-center justify-between gap-3 rounded-3xl border border-border bg-card px-3.5 py-2.5 lg:hidden">
        <div className="flex min-w-0 flex-1 flex-col gap-1">
          <div className="flex items-center gap-1.5">
            <Badge variant="secondary">
              {CAMERA_ANGLE_LABEL[selectedExercise.guide.cameraAngle]}
            </Badge>
            <span className="truncate text-xs font-medium text-foreground">
              {selectedExercise.name}
            </span>
          </div>
          <p className="line-clamp-2 text-xs text-muted-foreground">
            {selectedExercise.guide.cameraPlacement}
          </p>
        </div>

        <Button
          type="button"
          variant="outline"
          size="sm"
          onClick={() => onOpenGuide(selectedExercise.id)}
        >
          <HugeiconsIcon
            icon={BookOpen01Icon}
            strokeWidth={2}
            data-icon="inline-start"
            aria-hidden="true"
          />
          <span>Guide</span>
        </Button>
      </div>
    );
  }

  if (
    (sessionState.status === "calibrating" ||
      sessionState.status === "countdown") &&
    hasActiveVideoSource
  ) {
    const isCountdown = sessionState.status === "countdown";
    const passedCount = sessionState.readiness.checks.filter(
      (check) => check.passed
    ).length;
    const totalChecks = sessionState.readiness.checks.length;
    const holdPercent = Math.round(sessionState.readiness.holdProgress * 100);

    return (
      <div
        role="status"
        aria-live="polite"
        className="flex flex-col gap-2.5 rounded-3xl border border-border bg-card p-3 lg:hidden"
      >
        <div className="flex items-center justify-between gap-2">
          <p className="min-w-0 flex-1 text-sm font-medium text-foreground">
            {isCountdown
              ? `Starting in ${sessionState.secondsRemaining}…`
              : sessionState.readiness.primaryPrompt}
          </p>
          <Badge
            variant="outline"
            className={cn(
              "shrink-0 font-mono tabular-nums",
              isCountdown || sessionState.readiness.isReady
                ? "border-status-ready/30 bg-status-ready/15 text-status-ready"
                : "border-status-pose/30 bg-status-pose/15 text-status-pose"
            )}
          >
            {passedCount}/{totalChecks}
          </Badge>
        </div>

        <div className="grid grid-cols-4 gap-1.5">
          {sessionState.readiness.checks.map((check) => (
            <div
              key={check.id}
              className={cn(
                "flex min-w-0 items-center justify-center gap-1 rounded-2xl border px-1.5 py-1 text-xs font-medium",
                check.passed
                  ? "border-status-ready/30 bg-status-ready/10 text-foreground"
                  : "border-border bg-muted/40 text-muted-foreground"
              )}
            >
              {check.passed ? (
                <HugeiconsIcon
                  icon={CheckmarkCircle02Icon}
                  strokeWidth={2}
                  className="size-3.5 shrink-0 text-status-ready"
                  aria-hidden="true"
                />
              ) : (
                <span
                  aria-hidden="true"
                  className="size-1.5 shrink-0 rounded-full bg-muted-foreground/60"
                />
              )}
              <span className="truncate">{CHECK_SHORT_LABEL[check.id]}</span>
            </div>
          ))}
        </div>

        <Progress value={holdPercent} aria-label="Hold steady progress" />

        {isCountdown ? (
          <Button
            type="button"
            size="sm"
            onClick={onSkipCountdown}
            className="w-full"
          >
            <HugeiconsIcon
              icon={PlayIcon}
              strokeWidth={2}
              data-icon="inline-start"
              aria-hidden="true"
            />
            <span>Start Now</span>
          </Button>
        ) : null}
      </div>
    );
  }

  if (sessionState.status === "active" || sessionState.status === "paused") {
    const isPaused = sessionState.status === "paused";
    const { metrics, activeSide } = sessionState;
    const phaseMeta = PHASE_META[metrics.repPhase];
    const firstViolation = metrics.activeViolations[0] ?? null;

    const statusBanner = getCompactStatusBanner({
      isPaused,
      hasPose: activePrimaryAngle !== null,
      quality: metrics.currentQuality,
      violationMessage: firstViolation?.message ?? null,
      violationAngleDeg: firstViolation?.angleDeg ?? null,
      partialRepHint: metrics.partialRepHint,
    });

    return (
      <div className="flex flex-col gap-2.5 lg:hidden">
        <div className="grid grid-cols-2 items-center gap-3 rounded-3xl border border-border bg-card p-3.5">
          <div className="flex min-w-0 flex-col gap-2">
            <div
              className="flex items-baseline gap-1.5"
              aria-live="polite"
              aria-atomic="true"
            >
              <span
                key={metrics.repCount}
                className={cn(
                  "inline-block font-mono text-5xl font-semibold leading-none tracking-tight tabular-nums text-foreground",
                  metrics.repCount > 0 && "animate-rep-pulse"
                )}
              >
                {metrics.repCount}
              </span>
              <span className="text-xs text-muted-foreground">
                {metrics.repCount === 1 ? "rep" : "reps"}
              </span>
            </div>

            <div className="flex flex-wrap items-center gap-1.5">
              <span className="flex items-center gap-1 font-mono text-xs tabular-nums text-muted-foreground">
                <HugeiconsIcon
                  icon={Clock01Icon}
                  strokeWidth={2}
                  className="size-3.5 shrink-0"
                  aria-hidden="true"
                />
                <span>{formatSetDuration(metrics.activeDurationMs)}</span>
              </span>

              {activeSide ? (
                <Badge variant="secondary">
                  {activeSide === "left" ? "Left" : "Right"}
                </Badge>
              ) : null}

              <Badge
                variant="outline"
                className={
                  isPaused
                    ? "border-status-warning/30 bg-status-warning/15 text-status-warning"
                    : phaseMeta.className
                }
              >
                {isPaused ? "Paused" : phaseMeta.label}
              </Badge>
            </div>
          </div>

          <div className="min-w-0">
            <DepthGauge
              exercise={selectedExercise}
              primaryAngle={activePrimaryAngle}
            />
          </div>
        </div>

        <div
          role="status"
          aria-live="polite"
          className={cn(
            "flex items-center gap-2 rounded-2xl border px-3 py-2 text-xs font-medium",
            statusBanner.className
          )}
        >
          <HugeiconsIcon
            icon={statusBanner.icon}
            strokeWidth={2}
            className="size-4 shrink-0"
            aria-hidden="true"
          />
          <span className="min-w-0 flex-1 truncate text-foreground">
            {statusBanner.text}
          </span>
          {statusBanner.angleBadge ? (
            <Badge
              variant="outline"
              className="shrink-0 font-mono tabular-nums text-foreground"
            >
              {statusBanner.angleBadge}
            </Badge>
          ) : null}
        </div>

        <div className="grid grid-cols-2 gap-2">
          <Button
            type="button"
            variant={isPaused ? "default" : "outline"}
            size="lg"
            onClick={isPaused ? onResumeSet : onPauseSet}
          >
            <HugeiconsIcon
              icon={isPaused ? PlayIcon : PauseIcon}
              strokeWidth={2}
              data-icon="inline-start"
              aria-hidden="true"
            />
            <span>{isPaused ? "Resume" : "Pause"}</span>
          </Button>

          <Button
            type="button"
            variant={isPaused ? "outline" : "default"}
            size="lg"
            onClick={onFinishSet}
          >
            <HugeiconsIcon
              icon={CheckmarkCircle02Icon}
              strokeWidth={2}
              data-icon="inline-start"
              aria-hidden="true"
            />
            <span>Finish Set</span>
          </Button>
        </div>
      </div>
    );
  }

  return null;
}
