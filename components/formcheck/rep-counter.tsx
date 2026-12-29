import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Separator } from "@/components/ui/separator";
import { cn } from "@/lib/utils";
import type { RepPhase } from "@/lib/yolo/formcheck";

interface RepCounterProps {
  reps: number;
  phase: RepPhase;
  primaryJointLabel: string;
  primaryAngle: number | null;
}

const PHASE_META: Record<
  RepPhase,
  {
    label: string;
    badgeClassName: string;
  }
> = {
  idle: {
    label: "Ready",
    badgeClassName: "bg-muted text-muted-foreground border-border",
  },
  up: {
    label: "Up",
    badgeClassName:
      "bg-status-ready/15 text-status-ready border-status-ready/30",
  },
  down: {
    label: "Down",
    badgeClassName: "bg-status-pose/15 text-status-pose border-status-pose/30",
  },
};

export function RepCounter({
  reps,
  phase,
  primaryJointLabel,
  primaryAngle,
}: RepCounterProps) {
  const phaseMeta = PHASE_META[phase];
  const angleLabel =
    primaryAngle !== null ? `${Math.round(primaryAngle)}°` : "--°";

  return (
    <Card size="sm">
      <CardHeader className="flex flex-row items-center justify-between gap-2">
        <CardTitle className="text-sm font-medium text-muted-foreground">
          Repetitions
        </CardTitle>
        <Badge variant="outline" className={phaseMeta.badgeClassName}>
          {phaseMeta.label}
        </Badge>
      </CardHeader>
      <CardContent className="flex flex-col gap-4">
        <div
          className="flex items-baseline justify-between gap-4"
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

        <Separator />

        <div className="flex items-center justify-between gap-3">
          <span className="truncate text-xs text-muted-foreground">
            {primaryJointLabel}
          </span>
          <span className="font-mono text-lg font-semibold tabular-nums text-foreground">
            {angleLabel}
          </span>
        </div>
      </CardContent>
    </Card>
  );
}
