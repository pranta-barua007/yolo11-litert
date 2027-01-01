import { HugeiconsIcon } from "@hugeicons/react";
import {
  ArrowLeftRightIcon,
  BookOpen01Icon,
  Camera01Icon,
  Dumbbell01Icon,
} from "@hugeicons/core-free-icons";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "@/components/ui/tooltip";
import { CAMERA_ANGLE_LABEL } from "@/features/formcheck/format";
import type { ExerciseDefinition } from "@/features/formcheck/types";

interface ActiveExerciseBarProps {
  exercise: ExerciseDefinition;
  onOpenGuide: () => void;
  onSwitchExercise: () => void;
}

export function ActiveExerciseBar({
  exercise,
  onOpenGuide,
  onSwitchExercise,
}: ActiveExerciseBarProps) {
  return (
    <div className="flex shrink-0 items-center justify-between gap-2 rounded-3xl border border-border bg-card px-3 py-2">
      <div className="flex min-w-0 flex-1 items-center gap-2.5">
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
          <Badge variant="secondary" className="w-fit">
            <HugeiconsIcon
              icon={Camera01Icon}
              strokeWidth={2}
              aria-hidden="true"
            />
            <span>{CAMERA_ANGLE_LABEL[exercise.guide.cameraAngle]}</span>
          </Badge>
        </div>
      </div>

      <div className="flex shrink-0 items-center gap-1">
        <Tooltip>
          <TooltipTrigger
            render={
              <Button
                type="button"
                variant="ghost"
                size="icon-sm"
                aria-label={`Open ${exercise.name} setup guide`}
                onClick={onOpenGuide}
              />
            }
          >
            <HugeiconsIcon
              icon={BookOpen01Icon}
              strokeWidth={2}
              aria-hidden="true"
            />
          </TooltipTrigger>
          <TooltipContent>Guide (G)</TooltipContent>
        </Tooltip>

        <Button
          type="button"
          variant="outline"
          size="sm"
          onClick={onSwitchExercise}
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
    </div>
  );
}
