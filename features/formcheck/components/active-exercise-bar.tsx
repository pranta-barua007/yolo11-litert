import { HugeiconsIcon } from "@hugeicons/react";
import {
  ArrowLeftRightIcon,
  Camera01Icon,
  Dumbbell01Icon,
} from "@hugeicons/core-free-icons";
import { Button } from "@/components/ui/button";
import {
  Item,
  ItemActions,
  ItemContent,
  ItemDescription,
  ItemMedia,
  ItemTitle,
} from "@/components/ui/item";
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
    <Item variant="outline" size="sm" className="shrink-0 flex-nowrap bg-card">
      <ItemMedia
        variant="icon"
        className="size-9 rounded-2xl bg-primary/10 text-primary"
      >
        <HugeiconsIcon icon={Dumbbell01Icon} strokeWidth={2} aria-hidden="true" />
      </ItemMedia>

      <ItemContent className="min-w-0 gap-0.5">
        <ItemTitle className="w-full truncate font-semibold">
          {exercise.name}
        </ItemTitle>
        <ItemDescription className="flex items-center gap-1.5 text-xs">
          <HugeiconsIcon
            icon={Camera01Icon}
            strokeWidth={2}
            className="size-3.5 shrink-0"
            aria-hidden="true"
          />
          <span className="truncate">
            {CAMERA_ANGLE_LABEL[exercise.guide.cameraAngle]}
          </span>
        </ItemDescription>
      </ItemContent>

      <ItemActions>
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
      </ItemActions>
    </Item>
  );
}
