import { HugeiconsIcon } from "@hugeicons/react";
import { Clock01Icon } from "@hugeicons/core-free-icons";
import { Badge } from "@/components/ui/badge";
import {
  Card,
  CardAction,
  CardContent,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Separator } from "@/components/ui/separator";
import { DepthGauge } from "@/features/formcheck/components/depth-gauge";
import { formatSetDuration } from "@/features/formcheck/lib/format";
import type {
  BodySide,
  ExerciseDefinition,
  RepPhase,
} from "@/features/formcheck/lib/types";
import { cn } from "@/lib/utils";

interface RepCounterProps {
  exercise: ExerciseDefinition;
  reps: number;
  phase: RepPhase;
  activeSide: BodySide | null;
  activeDurationMs: number;
  primaryAngle: number | null;
  isPaused?: boolean;
}

const PHASE_META: Readonly<
  Record<
    RepPhase,
    {
      readonly label: string;
      readonly badgeClassName: string;
    }
  >
> = {
  idle: {
    label: "Ready",
    badgeClassName: "border-border bg-muted text-muted-foreground",
  },
  up: {
    label: "Up",
    badgeClassName:
      "border-status-ready/30 bg-status-ready/15 text-status-ready",
  },
  down: {
    label: "Down",
    badgeClassName: "border-status-pose/30 bg-status-pose/15 text-status-pose",
  },
};

export function RepCounter({
  exercise,
  reps,
  phase,
  activeSide,
  activeDurationMs,
  primaryAngle,
  isPaused = false,
}: RepCounterProps) {
  const phaseMeta = PHASE_META[phase];

  return (
    <Card size="sm">
      <CardHeader>
        <CardTitle className="text-sm font-medium text-muted-foreground">
          Repetitions
        </CardTitle>
        <CardAction className="flex items-center gap-1.5">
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
                : phaseMeta.badgeClassName
            }
          >
            {isPaused ? "Paused" : phaseMeta.label}
          </Badge>
        </CardAction>
      </CardHeader>

      <CardContent className="flex flex-col gap-4">
        <div className="flex items-end justify-between gap-4">
          <div
            className="flex items-baseline gap-2"
            aria-live="polite"
            aria-atomic="true"
          >
            <span
              key={reps}
              className={cn(
                "inline-block font-mono text-6xl font-semibold leading-none tracking-tight tabular-nums text-foreground",
                reps > 0 && "animate-rep-pulse"
              )}
            >
              {reps}
            </span>
            <span className="text-sm text-muted-foreground">
              {reps === 1 ? "rep" : "reps"}
            </span>
          </div>

          <div className="flex items-center gap-1.5 font-mono text-sm tabular-nums text-muted-foreground">
            <HugeiconsIcon
              icon={Clock01Icon}
              strokeWidth={2}
              className="size-4 shrink-0"
              aria-hidden="true"
            />
            <span>{formatSetDuration(activeDurationMs)}</span>
          </div>
        </div>

        <Separator />

        <DepthGauge exercise={exercise} primaryAngle={primaryAngle} />
      </CardContent>
    </Card>
  );
}
