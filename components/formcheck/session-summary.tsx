import { HugeiconsIcon } from "@hugeicons/react";
import { RotateCcwIcon } from "@hugeicons/core-free-icons";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardFooter,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { cn } from "@/lib/utils";

interface SessionSummaryProps {
  totalReps: number;
  goodReps: number;
  durationMs: number;
  onReset: () => void;
}

function formatDuration(durationMs: number): string {
  const totalSeconds = Math.max(0, Math.floor(durationMs / 1000));
  const minutes = Math.floor(totalSeconds / 60);
  const seconds = totalSeconds % 60;
  return `${minutes}:${String(seconds).padStart(2, "0")}`;
}

function getFormPercentTone(goodFormPercent: number): string {
  if (goodFormPercent >= 80) {
    return "text-status-ready";
  }
  if (goodFormPercent >= 50) {
    return "text-status-warning";
  }
  return "text-destructive";
}

export function SessionSummary({
  totalReps,
  goodReps,
  durationMs,
  onReset,
}: SessionSummaryProps) {
  const goodFormPercent =
    totalReps > 0 ? Math.round((goodReps / totalReps) * 100) : 0;

  return (
    <Card size="sm">
      <CardHeader>
        <CardTitle className="text-sm font-medium text-muted-foreground">
          Session summary
        </CardTitle>
      </CardHeader>
      <CardContent>
        <dl className="grid grid-cols-3 gap-2">
          <div className="flex min-w-0 flex-col gap-0.5 rounded-2xl bg-muted/60 px-3 py-2.5">
            <dt className="truncate text-xs text-muted-foreground">Reps</dt>
            <dd className="font-mono text-lg font-semibold tabular-nums text-foreground">
              {totalReps}
            </dd>
          </div>
          <div className="flex min-w-0 flex-col gap-0.5 rounded-2xl bg-muted/60 px-3 py-2.5">
            <dt className="truncate text-xs text-muted-foreground">
              Good form
            </dt>
            <dd
              className={cn(
                "font-mono text-lg font-semibold tabular-nums",
                getFormPercentTone(goodFormPercent)
              )}
            >
              {goodFormPercent}%
            </dd>
          </div>
          <div className="flex min-w-0 flex-col gap-0.5 rounded-2xl bg-muted/60 px-3 py-2.5">
            <dt className="truncate text-xs text-muted-foreground">Time</dt>
            <dd className="font-mono text-lg font-semibold tabular-nums text-foreground">
              {formatDuration(durationMs)}
            </dd>
          </div>
        </dl>
      </CardContent>
      <CardFooter>
        <Button
          type="button"
          variant="outline"
          size="sm"
          onClick={onReset}
          className="w-full"
        >
          <HugeiconsIcon
            icon={RotateCcwIcon}
            strokeWidth={2}
            data-icon="inline-start"
            aria-hidden="true"
          />
          Reset Session
        </Button>
      </CardFooter>
    </Card>
  );
}
