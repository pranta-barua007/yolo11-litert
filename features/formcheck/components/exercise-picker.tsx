import { HugeiconsIcon } from "@hugeicons/react";
import {
  Activity01Icon,
  BookOpen01Icon,
  Camera01Icon,
  CheckmarkCircle02Icon,
  Dumbbell01Icon,
} from "@hugeicons/core-free-icons";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { EXERCISE_LIST } from "@/features/formcheck/exercises";
import { CAMERA_ANGLE_LABEL } from "@/features/formcheck/format";
import type { ExerciseId } from "@/features/formcheck/types";
import { cn } from "@/lib/utils";

interface ExercisePickerProps {
  selectedExerciseId: ExerciseId | null;
  onSelectExercise: (exerciseId: ExerciseId) => void;
  onOpenGuide: (exerciseId: ExerciseId) => void;
}

export function ExercisePicker({
  selectedExerciseId,
  onSelectExercise,
  onOpenGuide,
}: ExercisePickerProps) {
  return (
    <Card size="sm">
      <CardHeader>
        <CardTitle className="flex items-center gap-2">
          <HugeiconsIcon
            icon={Dumbbell01Icon}
            strokeWidth={2}
            className="size-4 shrink-0 text-primary"
            aria-hidden="true"
          />
          <span>Exercises</span>
        </CardTitle>
        <CardDescription>
          Pick a movement or open its setup guide before starting your set.
        </CardDescription>
      </CardHeader>
      <CardContent>
        <div className="flex flex-col gap-2">
          {EXERCISE_LIST.map((exercise) => {
            const isSelected = selectedExerciseId === exercise.id;

            return (
              <div
                key={exercise.id}
                className={cn(
                  "flex items-stretch gap-1 rounded-2xl border p-1.5 transition-[background-color,border-color]",
                  isSelected
                    ? "border-primary/40 bg-primary/5 ring-1 ring-primary/15"
                    : "border-border bg-background hover:border-foreground/20 hover:bg-muted/40"
                )}
              >
                <button
                  type="button"
                  aria-pressed={isSelected}
                  onClick={() => onSelectExercise(exercise.id)}
                  className="flex min-w-0 flex-1 flex-col gap-1.5 rounded-xl px-2.5 py-2 text-left outline-none focus-visible:ring-3 focus-visible:ring-ring/30"
                >
                  <div className="flex min-w-0 items-center gap-2">
                    <span className="truncate text-sm font-medium text-foreground">
                      {exercise.name}
                    </span>
                    {isSelected ? (
                      <HugeiconsIcon
                        icon={CheckmarkCircle02Icon}
                        strokeWidth={2}
                        className="size-4 shrink-0 text-primary"
                        aria-hidden="true"
                      />
                    ) : null}
                  </div>

                  <span className="truncate text-xs text-muted-foreground">
                    {exercise.targetMuscles}
                  </span>

                  <div className="flex flex-wrap items-center gap-1.5 pt-0.5">
                    <Badge variant="secondary">
                      <HugeiconsIcon
                        icon={Camera01Icon}
                        strokeWidth={2}
                        aria-hidden="true"
                      />
                      {CAMERA_ANGLE_LABEL[exercise.guide.cameraAngle]}
                    </Badge>
                    <span className="flex items-center gap-1 font-mono text-xs tabular-nums text-muted-foreground">
                      <HugeiconsIcon
                        icon={Activity01Icon}
                        strokeWidth={2}
                        className="size-3 shrink-0 text-status-pose"
                        aria-hidden="true"
                      />
                      {exercise.repThresholds.down}°–{exercise.repThresholds.up}°
                    </span>
                  </div>
                </button>

                <div className="flex shrink-0 items-center pr-1">
                  <Button
                    type="button"
                    variant={isSelected ? "secondary" : "ghost"}
                    size="sm"
                    aria-label={`Open ${exercise.name} setup guide`}
                    onClick={() => onOpenGuide(exercise.id)}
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
          })}
        </div>
      </CardContent>
    </Card>
  );
}
