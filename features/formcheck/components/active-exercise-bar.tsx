import { HugeiconsIcon } from "@hugeicons/react";
import {
  ArrowLeftRightIcon,
  Camera01Icon,
  Dumbbell01Icon,
} from "@hugeicons/core-free-icons";
import { Button } from "@/components/ui/button";
import { CAMERA_ANGLE_LABEL } from "@/features/formcheck/lib/format";
import type { ExerciseDefinition } from "@/features/formcheck/lib/types";

interface ActiveExerciseBarProps {
  exercise: ExerciseDefinition;
  onSwitchExercise: () => void;
}

export function ActiveExerciseBar({
  exercise,
  onSwitchExercise,
}: ActiveExerciseBarProps) {
  return (
    <div className="flex shrink-0 items-center justify-between gap-3 rounded-3xl border border-border bg-card px-4 py-3">
      <div className="flex min-w-0 flex-1 items-center gap-3">
        <span
          className="flex size-9 shrink-0 items-center justify-center rounded-2xl bg-primary/10 text-primary"
          aria-hidden="true"
        >
          <HugeiconsIcon
            icon={Dumbbell01Icon}
            strokeWidth={2}
            className="size-4"
          />
        </span>

        <div className="flex min-w-0 flex-1 flex-col gap-0.5">
          <span className="truncate text-sm font-semibold leading-tight text-foreground">
            {exercise.name}
          </span>
          <span className="flex min-w-0 items-center gap-1.5 text-xs text-muted-foreground">
            <HugeiconsIcon
              icon={Camera01Icon}
              strokeWidth={2}
              className="size-3.5 shrink-0"
              aria-hidden="true"
            />
            <span className="truncate">
              {CAMERA_ANGLE_LABEL[exercise.guide.cameraAngle]}
            </span>
          </span>
        </div>
      </div>

      <Button
        type="button"
        variant="outline"
        size="sm"
        onClick={onSwitchExercise}
        className="shrink-0 touch-manipulation"
      >
        <HugeiconsIcon
          icon={ArrowLeftRightIcon}
          strokeWidth={2}
          data-icon="inline-start"
          aria-hidden="true"
        />
        <span>Switch</span>
      </Button>
    </div>
  );
}
