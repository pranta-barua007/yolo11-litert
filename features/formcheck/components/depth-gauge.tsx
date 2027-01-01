import { Progress } from "@/components/ui/progress";
import { clamp } from "@/features/formcheck/lib/format";
import type { ExerciseDefinition } from "@/features/formcheck/lib/types";
import { cn } from "@/lib/utils";

interface DepthGaugeProps {
  exercise: ExerciseDefinition;
  primaryAngle: number | null;
}

export function DepthGauge({ exercise, primaryAngle }: DepthGaugeProps) {
  const { down, up, partialThreshold } = exercise.repThresholds;
  const span = Math.max(1, up - down);
  const startsUp = exercise.startPhase === "up";

  const progressRatio =
    primaryAngle === null
      ? 0
      : startsUp
        ? clamp((up - primaryAngle) / span, 0, 1)
        : clamp((primaryAngle - down) / span, 0, 1);

  const partialRatio = startsUp
    ? clamp((up - partialThreshold) / span, 0, 1)
    : clamp((partialThreshold - down) / span, 0, 1);

  const targetReached =
    primaryAngle !== null &&
    (startsUp ? primaryAngle <= down : primaryAngle >= up);

  const inProgressZone =
    primaryAngle !== null &&
    !targetReached &&
    (startsUp
      ? primaryAngle <= partialThreshold
      : primaryAngle >= partialThreshold);

  const angleLabel =
    primaryAngle !== null ? `${Math.round(primaryAngle)}°` : "--°";
  const progressPercent = Math.round(progressRatio * 100);

  return (
    <div className="flex flex-col gap-2">
      <div className="flex items-baseline justify-between gap-2">
        <span className="truncate text-xs text-muted-foreground">
          {exercise.primaryJoint.label} range
        </span>
        <span
          className={cn(
            "font-mono text-base font-semibold tabular-nums",
            targetReached ? "text-status-ready" : "text-foreground"
          )}
        >
          {angleLabel}
        </span>
      </div>

      <div className="relative">
        <Progress
          value={progressPercent}
          aria-label={`${exercise.primaryJoint.label} range of motion`}
          className={cn(
            "**:data-[slot=progress-track]:h-2.5 **:data-[slot=progress-indicator]:duration-75 **:data-[slot=progress-indicator]:motion-reduce:transition-none",
            targetReached
              ? "**:data-[slot=progress-indicator]:bg-status-ready"
              : inProgressZone
                ? "**:data-[slot=progress-indicator]:bg-primary"
                : "**:data-[slot=progress-indicator]:bg-foreground/35"
          )}
        />
        <span
          aria-hidden="true"
          style={{ left: `${Math.round(partialRatio * 100)}%` }}
          className="pointer-events-none absolute inset-y-0 w-0.5 bg-background/80"
        />
      </div>

      <div className="flex items-center justify-between gap-2 font-mono text-xs tabular-nums text-muted-foreground">
        <span>{startsUp ? `Start ${up}°` : `Rack ${down}°`}</span>
        <span className={cn(targetReached && "font-medium text-status-ready")}>
          {startsUp ? `Depth ≤ ${down}°` : `Lockout ≥ ${up}°`}
        </span>
      </div>
    </div>
  );
}
