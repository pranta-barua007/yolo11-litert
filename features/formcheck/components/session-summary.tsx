import { HugeiconsIcon } from "@hugeicons/react";
import {
  Activity01Icon,
  Dumbbell01Icon,
  RotateCcwIcon,
} from "@hugeicons/core-free-icons";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardAction,
  CardContent,
  CardDescription,
  CardFooter,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import {
  Empty,
  EmptyDescription,
  EmptyHeader,
  EmptyMedia,
  EmptyTitle,
} from "@/components/ui/empty";
import { ScrollArea } from "@/components/ui/scroll-area";
import { Separator } from "@/components/ui/separator";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { formatSetDuration } from "@/features/formcheck/lib/format";
import type {
  ActiveWorkoutMetrics,
  ExerciseDefinition,
  FormQuality,
} from "@/features/formcheck/lib/types";
import { cn } from "@/lib/utils";

interface SessionSummaryProps {
  exercise: ExerciseDefinition;
  metrics: ActiveWorkoutMetrics;
  onNextSet: () => void;
  onChangeExercise: () => void;
}

const QUALITY_BADGE: Readonly<
  Record<FormQuality, { readonly label: string; readonly className: string }>
> = {
  good: {
    label: "Good",
    className: "border-status-ready/30 bg-status-ready/15 text-status-ready",
  },
  warning: {
    label: "Warning",
    className:
      "border-status-warning/40 bg-status-warning/15 text-status-warning",
  },
  bad: {
    label: "Adjust",
    className: "border-destructive/40 bg-destructive/15 text-destructive",
  },
};

function getScoreTone(formScore: number): string {
  if (formScore >= 80) {
    return "text-status-ready";
  }
  if (formScore >= 50) {
    return "text-status-warning";
  }
  return "text-destructive";
}

function getScoreBadgeTone(formScore: number): string {
  if (formScore >= 80) {
    return "border-status-ready/30 bg-status-ready/15 text-status-ready";
  }
  if (formScore >= 50) {
    return "border-status-warning/40 bg-status-warning/15 text-status-warning";
  }
  return "border-destructive/40 bg-destructive/15 text-destructive";
}

export function SessionSummary({
  exercise,
  metrics,
  onNextSet,
  onChangeExercise,
}: SessionSummaryProps) {
  const hasReps = metrics.repHistory.length > 0;

  return (
    <Card>
      <CardHeader>
        <CardTitle className="text-lg text-balance">
          {exercise.name} Set Debrief
        </CardTitle>
        <CardDescription className="text-pretty">
          Review your form score, completed repetitions, and per-rep range of
          motion.
        </CardDescription>
        <CardAction>
          <Badge
            variant="outline"
            className={cn(
              "font-mono tabular-nums",
              hasReps
                ? getScoreBadgeTone(metrics.formScore)
                : "border-border bg-muted text-muted-foreground"
            )}
          >
            {hasReps ? `${metrics.formScore}% form score` : "No reps logged"}
          </Badge>
        </CardAction>
      </CardHeader>

      <CardContent className="flex flex-col gap-5">
        <dl className="grid grid-cols-2 gap-3 sm:grid-cols-3">
          <div className="flex min-w-0 flex-col gap-1 rounded-2xl border border-border bg-muted/40 px-4 py-3">
            <dt className="truncate text-xs text-muted-foreground">
              Form score
            </dt>
            <dd
              className={cn(
                "font-mono text-2xl font-semibold tabular-nums",
                hasReps
                  ? getScoreTone(metrics.formScore)
                  : "text-muted-foreground"
              )}
            >
              {hasReps ? `${metrics.formScore}%` : "--"}
            </dd>
          </div>

          <div className="flex min-w-0 flex-col gap-1 rounded-2xl border border-border bg-muted/40 px-4 py-3">
            <dt className="truncate text-xs text-muted-foreground">
              Good reps
            </dt>
            <dd className="font-mono text-2xl font-semibold tabular-nums text-foreground">
              {metrics.goodRepCount} / {metrics.repCount}
            </dd>
          </div>

          <div className="col-span-2 flex min-w-0 flex-col gap-1 rounded-2xl border border-border bg-muted/40 px-4 py-3 sm:col-span-1">
            <dt className="truncate text-xs text-muted-foreground">
              Active time
            </dt>
            <dd className="font-mono text-2xl font-semibold tabular-nums text-foreground">
              {formatSetDuration(metrics.activeDurationMs)}
            </dd>
          </div>
        </dl>

        <Separator />

        <div className="flex flex-col gap-2.5">
          <div className="flex items-center justify-between gap-2">
            <h2 className="text-sm font-medium text-foreground">
              Rep-by-Rep Breakdown
            </h2>
            <span className="font-mono text-xs tabular-nums text-muted-foreground">
              {metrics.repHistory.length}{" "}
              {metrics.repHistory.length === 1 ? "rep" : "reps"}
            </span>
          </div>

          {hasReps ? (
            <ScrollArea className="max-h-72 overscroll-contain rounded-2xl border border-border">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead className="w-12">#</TableHead>
                    <TableHead>Quality</TableHead>
                    <TableHead>Range</TableHead>
                    <TableHead>Tempo</TableHead>
                    <TableHead>Notes</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {metrics.repHistory.map((rep) => {
                    const badge = QUALITY_BADGE[rep.quality];
                    return (
                      <TableRow key={rep.repNumber}>
                        <TableCell className="font-mono font-medium tabular-nums">
                          {rep.repNumber}
                        </TableCell>
                        <TableCell>
                          <Badge variant="outline" className={badge.className}>
                            {badge.label}
                          </Badge>
                        </TableCell>
                        <TableCell className="font-mono tabular-nums">
                          {rep.minPrimaryAngle}° – {rep.maxPrimaryAngle}°
                        </TableCell>
                        <TableCell className="font-mono tabular-nums">
                          {(rep.durationMs / 1000).toFixed(1)}s
                        </TableCell>
                        <TableCell className="whitespace-normal text-muted-foreground">
                          {rep.feedback.length > 0
                            ? rep.feedback.join(" ")
                            : "Clean rep"}
                        </TableCell>
                      </TableRow>
                    );
                  })}
                </TableBody>
              </Table>
            </ScrollArea>
          ) : (
            <Empty className="border border-border py-8">
              <EmptyHeader>
                <EmptyMedia variant="icon">
                  <HugeiconsIcon
                    icon={Activity01Icon}
                    strokeWidth={2}
                    aria-hidden="true"
                  />
                </EmptyMedia>
                <EmptyTitle className="text-balance">No completed reps</EmptyTitle>
                <EmptyDescription className="text-pretty">
                  Complete at least one full repetition through the target{" "}
                  {exercise.primaryJoint.label.toLowerCase()} range to log
                  per-rep metrics.
                </EmptyDescription>
              </EmptyHeader>
            </Empty>
          )}
        </div>
      </CardContent>

      <CardFooter className="flex flex-wrap items-center gap-2">
        <Button
          type="button"
          onClick={onNextSet}
          className="touch-manipulation"
        >
          <HugeiconsIcon
            icon={RotateCcwIcon}
            strokeWidth={2}
            data-icon="inline-start"
            aria-hidden="true"
          />
          Start Next Set
        </Button>
        <Button
          type="button"
          variant="outline"
          onClick={onChangeExercise}
          className="touch-manipulation"
        >
          <HugeiconsIcon
            icon={Dumbbell01Icon}
            strokeWidth={2}
            data-icon="inline-start"
            aria-hidden="true"
          />
          Change Exercise
        </Button>
      </CardFooter>
    </Card>
  );
}
