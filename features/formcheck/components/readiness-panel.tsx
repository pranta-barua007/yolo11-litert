import { HugeiconsIcon } from "@hugeicons/react";
import {
  Activity01Icon,
  Alert02Icon,
  BookOpen01Icon,
  CheckmarkCircle02Icon,
  PlayIcon,
} from "@hugeicons/core-free-icons";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardAction,
  CardContent,
  CardFooter,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import {
  Item,
  ItemContent,
  ItemDescription,
  ItemGroup,
  ItemMedia,
  ItemTitle,
} from "@/components/ui/item";
import {
  Progress,
  ProgressLabel,
  ProgressValue,
} from "@/components/ui/progress";
import type {
  ExerciseDefinition,
  ReadinessReport,
} from "@/features/formcheck/lib/types";
import { cn } from "@/lib/utils";

type ReadinessPanelProps =
  | {
      exercise: ExerciseDefinition;
      status: "calibrating";
      readiness: ReadinessReport;
      onOpenGuide: () => void;
    }
  | {
      exercise: ExerciseDefinition;
      status: "countdown";
      readiness: ReadinessReport;
      secondsRemaining: number;
      onSkipCountdown: () => void;
    };

export function ReadinessPanel(props: ReadinessPanelProps) {
  const { exercise, readiness } = props;
  const holdPercent = Math.round(readiness.holdProgress * 100);
  const isCountdown = props.status === "countdown";

  return (
    <Card size="sm">
      <CardHeader>
        <CardTitle className="text-sm font-medium text-balance text-foreground">
          {exercise.name} Setup Check
        </CardTitle>
        <CardAction className="flex flex-wrap items-center gap-1.5">
          {readiness.activeSide ? (
            <Badge variant="secondary">
              {readiness.activeSide === "left" ? "Left" : "Right"}
            </Badge>
          ) : null}
          <Badge
            variant="outline"
            className={cn(
              isCountdown || readiness.isReady
                ? "border-status-ready/30 bg-status-ready/15 text-status-ready"
                : "border-status-pose/30 bg-status-pose/15 text-status-pose"
            )}
          >
            {isCountdown
              ? `Starting in ${props.secondsRemaining}…`
              : "Validating Pose"}
          </Badge>
        </CardAction>
      </CardHeader>

      <CardContent className="flex flex-col gap-4">
        <Alert
          role="status"
          aria-live="polite"
          className={cn(
            readiness.isReady
              ? "border-status-ready/30 bg-status-ready/15 text-status-ready"
              : "border-border bg-muted/50 text-foreground"
          )}
        >
          <HugeiconsIcon
            icon={readiness.isReady ? CheckmarkCircle02Icon : Activity01Icon}
            strokeWidth={2}
            aria-hidden="true"
          />
          <AlertTitle>
            {isCountdown
              ? "Starting posture locked"
              : readiness.isReady
                ? "Hold steady"
                : "Adjust position"}
          </AlertTitle>
          <AlertDescription className="text-pretty text-foreground/90">
            {isCountdown
              ? "Begin your first rep when the countdown finishes."
              : readiness.primaryPrompt}
          </AlertDescription>
        </Alert>

        <Progress value={holdPercent}>
          <ProgressLabel className="text-xs text-muted-foreground">
            {isCountdown ? "Pose locked" : "Hold steady to arm"}
          </ProgressLabel>
          <ProgressValue className="text-xs font-mono" />
        </Progress>

        <ItemGroup>
          {readiness.checks.map((check) => (
            <Item
              key={check.id}
              role="listitem"
              variant="muted"
              size="xs"
              className="flex-nowrap items-start border-border py-2"
            >
              <ItemMedia
                variant="icon"
                className={cn(
                  "mt-0.5",
                  check.passed
                    ? "text-status-ready"
                    : "text-muted-foreground"
                )}
              >
                <HugeiconsIcon
                  icon={check.passed ? CheckmarkCircle02Icon : Alert02Icon}
                  strokeWidth={2}
                  aria-hidden="true"
                />
              </ItemMedia>
              <ItemContent className="min-w-0">
                <ItemTitle className="text-xs">{check.label}</ItemTitle>
                <ItemDescription className="text-xs">
                  {check.guidance}
                </ItemDescription>
              </ItemContent>
            </Item>
          ))}
        </ItemGroup>
      </CardContent>

      <CardFooter className="flex flex-wrap items-center gap-2">
        {props.status === "countdown" ? (
          <Button
            type="button"
            size="sm"
            onClick={props.onSkipCountdown}
            className="w-full touch-manipulation"
          >
            <HugeiconsIcon
              icon={PlayIcon}
              strokeWidth={2}
              data-icon="inline-start"
              aria-hidden="true"
            />
            Start Now
          </Button>
        ) : (
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={props.onOpenGuide}
            className="w-full touch-manipulation"
          >
            <HugeiconsIcon
              icon={BookOpen01Icon}
              strokeWidth={2}
              data-icon="inline-start"
              aria-hidden="true"
            />
            View Camera Guide
          </Button>
        )}
      </CardFooter>
    </Card>
  );
}
