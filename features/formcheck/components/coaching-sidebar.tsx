import { HugeiconsIcon } from "@hugeicons/react";
import { BookOpen01Icon } from "@hugeicons/core-free-icons";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardFooter,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { ActiveExerciseBar } from "@/features/formcheck/components/active-exercise-bar";
import { ExercisePicker } from "@/features/formcheck/components/exercise-picker";
import { FormFeedback } from "@/features/formcheck/components/form-feedback";
import { ReadinessPanel } from "@/features/formcheck/components/readiness-panel";
import { RepCounter } from "@/features/formcheck/components/rep-counter";
import type {
  ExerciseDefinition,
  ExerciseId,
  TrainerSessionState,
} from "@/features/formcheck/lib/types";

export interface CoachingSidebarProps {
  sessionState: TrainerSessionState;
  selectedExerciseId: ExerciseId | null;
  selectedExercise: ExerciseDefinition | null;
  hasActiveVideoSource: boolean;
  activePrimaryAngle: number | null;
  onSelectExercise: (exerciseId: ExerciseId) => void;
  onChangeExercise: () => void;
  onOpenGuide: (exerciseId: ExerciseId) => void;
  onSkipCountdown: () => void;
}

export function CoachingSidebar({
  sessionState,
  selectedExerciseId,
  selectedExercise,
  hasActiveVideoSource,
  activePrimaryAngle,
  onSelectExercise,
  onChangeExercise,
  onOpenGuide,
  onSkipCountdown,
}: CoachingSidebarProps) {
  return (
    <aside className="hidden min-h-0 min-w-0 flex-col gap-4 overscroll-contain lg:col-span-4 lg:flex lg:overflow-y-auto lg:pr-0.5 xl:col-span-3">
      {selectedExercise === null ? (
        <ExercisePicker
          selectedExerciseId={selectedExerciseId}
          onSelectExercise={onSelectExercise}
          onOpenGuide={onOpenGuide}
        />
      ) : (
        <>
          <ActiveExerciseBar
            exercise={selectedExercise}
            onSwitchExercise={onChangeExercise}
          />

          {hasActiveVideoSource && sessionState.status === "calibrating" ? (
            <ReadinessPanel
              exercise={selectedExercise}
              status="calibrating"
              readiness={sessionState.readiness}
              onOpenGuide={() => onOpenGuide(selectedExercise.id)}
            />
          ) : null}

          {hasActiveVideoSource && sessionState.status === "countdown" ? (
            <ReadinessPanel
              exercise={selectedExercise}
              status="countdown"
              readiness={sessionState.readiness}
              secondsRemaining={sessionState.secondsRemaining}
              onSkipCountdown={onSkipCountdown}
            />
          ) : null}

          {sessionState.status === "active" ||
          sessionState.status === "paused" ? (
            <>
              <RepCounter
                exercise={selectedExercise}
                reps={sessionState.metrics.repCount}
                phase={sessionState.metrics.repPhase}
                activeSide={sessionState.activeSide}
                activeDurationMs={sessionState.metrics.activeDurationMs}
                primaryAngle={activePrimaryAngle}
                isPaused={sessionState.status === "paused"}
              />

              <FormFeedback
                quality={sessionState.metrics.currentQuality}
                violations={sessionState.metrics.activeViolations}
                partialRepHint={sessionState.metrics.partialRepHint}
                hasPose={activePrimaryAngle !== null}
                isPaused={sessionState.status === "paused"}
              />
            </>
          ) : null}

          {!hasActiveVideoSource && sessionState.status === "calibrating" ? (
            <Card size="sm">
              <CardHeader>
                <CardTitle className="text-sm font-medium text-balance text-foreground">
                  Camera & Framing Setup
                </CardTitle>
                <CardDescription className="text-pretty">
                  {selectedExercise.targetMuscles}
                </CardDescription>
              </CardHeader>
              <CardContent>
                <dl className="flex flex-col gap-3 text-xs">
                  <div className="flex flex-col gap-0.5">
                    <dt className="font-medium text-foreground">Placement</dt>
                    <dd className="text-pretty text-muted-foreground">
                      {selectedExercise.guide.cameraPlacement}
                    </dd>
                  </div>
                  <div className="flex flex-col gap-0.5">
                    <dt className="font-medium text-foreground">Distance</dt>
                    <dd className="text-pretty text-muted-foreground">
                      {selectedExercise.guide.distanceHint}
                    </dd>
                  </div>
                  <div className="flex flex-col gap-0.5">
                    <dt className="font-medium text-foreground">
                      Starting posture
                    </dt>
                    <dd className="text-pretty text-muted-foreground">
                      {selectedExercise.guide.startCue}
                    </dd>
                  </div>
                </dl>
              </CardContent>
              <CardFooter>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => onOpenGuide(selectedExercise.id)}
                  className="w-full touch-manipulation"
                >
                  <HugeiconsIcon
                    icon={BookOpen01Icon}
                    strokeWidth={2}
                    data-icon="inline-start"
                    aria-hidden="true"
                  />
                  <span>Open Guide</span>
                </Button>
              </CardFooter>
            </Card>
          ) : null}
        </>
      )}
    </aside>
  );
}
