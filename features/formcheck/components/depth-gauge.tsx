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

      <div
        role="progressbar"
        aria-label={`${exercise.primaryJoint.label} range of motion`}
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={progressPercent}
        className="relative h-2.5 w-full overflow-hidden rounded-full bg-muted"
      >
        <div
          style={{ width: `${progressPercent}%` }}
          className={cn(
            "h-full rounded-full transition-[width,background-color] duration-75 motion-reduce:transition-none",
            targetReached
              ? "bg-status-ready"
              : inProgressZone
                ? "bg-primary"
                : "bg-foreground/35"
          )}
        />
        <span
          aria-hidden="true"
          style={{ left: `${Math.round(partialRatio * 100)}%` }}
          className="absolute inset-y-0 w-0.5 bg-background/80"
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
