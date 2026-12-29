import { HugeiconsIcon } from "@hugeicons/react";
import {
  Activity01Icon,
  ArrowLeft01Icon,
  Dumbbell01Icon,
} from "@hugeicons/core-free-icons";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardAction,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import {
  EXERCISES,
  type ExerciseDefinition,
  type ExerciseId,
} from "@/lib/yolo/formcheck";

const TARGET_MUSCLES: Record<ExerciseId, string> = {
  squat: "Quads & Glutes",
  pushup: "Chest & Triceps",
  shoulder_press: "Shoulders & Triceps",
};

interface ExercisePickerProps {
  selectedExercise: ExerciseDefinition | null;
  onSelectExercise: (exerciseId: ExerciseId) => void;
  onClearExercise: () => void;
}

export function ExercisePicker({
  selectedExercise,
  onSelectExercise,
  onClearExercise,
}: ExercisePickerProps) {
  if (selectedExercise) {
    return (
      <div className="flex flex-col gap-3">
        <Button
          type="button"
          variant="ghost"
          size="sm"
          onClick={onClearExercise}
          className="w-fit"
        >
          <HugeiconsIcon
            icon={ArrowLeft01Icon}
            strokeWidth={2}
            data-icon="inline-start"
            aria-hidden="true"
          />
          All Exercises
        </Button>

        <Card size="sm">
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <HugeiconsIcon
                icon={Dumbbell01Icon}
                strokeWidth={2}
                className="size-4 shrink-0 text-primary"
                aria-hidden="true"
              />
              <span className="truncate">{selectedExercise.name}</span>
            </CardTitle>
            <CardAction>
              <Badge variant="secondary">
                {TARGET_MUSCLES[selectedExercise.id]}
              </Badge>
            </CardAction>
            <CardDescription>{selectedExercise.description}</CardDescription>
          </CardHeader>
          <CardContent>
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl bg-muted/60 px-3 py-2 text-xs">
              <span className="flex items-center gap-1.5 text-muted-foreground">
                <HugeiconsIcon
                  icon={Activity01Icon}
                  strokeWidth={2}
                  className="size-3.5 shrink-0 text-status-pose"
                  aria-hidden="true"
                />
                <span>{selectedExercise.primaryJoint.label}</span>
              </span>
              <span className="font-mono font-medium tabular-nums text-foreground">
                {selectedExercise.repThresholds.down}° to{" "}
                {selectedExercise.repThresholds.up}°
              </span>
            </div>
          </CardContent>
        </Card>
      </div>
    );
  }

  const exercises = Object.values(EXERCISES);

  return (
    <Card size="sm">
      <CardHeader>
        <CardTitle>Choose an exercise</CardTitle>
        <CardDescription>
          Select a movement to track repetitions, joint angles, and posture
          cues.
        </CardDescription>
      </CardHeader>
      <CardContent>
        <div className="flex flex-col gap-2">
          {exercises.map((exercise) => (
            <button
              key={exercise.id}
              type="button"
              onClick={() => onSelectExercise(exercise.id)}
              className="group flex w-full flex-col gap-2 rounded-2xl border border-border bg-background p-3.5 text-left transition-[background-color,border-color] outline-none hover:border-foreground/20 hover:bg-muted/60 focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/30"
            >
              <div className="flex w-full items-center justify-between gap-2">
                <span className="flex min-w-0 items-center gap-2 font-medium text-foreground">
                  <HugeiconsIcon
                    icon={Dumbbell01Icon}
                    strokeWidth={2}
                    className="size-4 shrink-0 text-primary"
                    aria-hidden="true"
                  />
                  <span className="truncate">{exercise.name}</span>
                </span>
                <Badge variant="secondary">{TARGET_MUSCLES[exercise.id]}</Badge>
              </div>
              <p className="text-xs leading-relaxed text-muted-foreground">
                {exercise.description}
              </p>
              <div className="flex items-center justify-between gap-2 text-xs text-muted-foreground">
                <span className="flex items-center gap-1.5">
                  <HugeiconsIcon
                    icon={Activity01Icon}
                    strokeWidth={2}
                    className="size-3.5 shrink-0 text-status-pose"
                    aria-hidden="true"
                  />
                  <span>{exercise.primaryJoint.label}</span>
                </span>
                <span className="font-mono tabular-nums">
                  {exercise.repThresholds.down}° to {exercise.repThresholds.up}°
                </span>
              </div>
            </button>
          ))}
        </div>
      </CardContent>
    </Card>
  );
}
