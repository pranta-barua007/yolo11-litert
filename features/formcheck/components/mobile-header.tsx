import { HugeiconsIcon } from "@hugeicons/react";
import {
  ArrowDown01Icon,
  BookOpen01Icon,
  Dumbbell01Icon,
  Settings02Icon,
} from "@hugeicons/core-free-icons";
import { Button } from "@/components/ui/button";
import { Spinner } from "@/components/ui/spinner";
import { AUDIO_MODE_META } from "@/features/formcheck/components/audio-mode-toggle";
import type {
  AudioMode,
  ExerciseDefinition,
  ExerciseId,
} from "@/features/formcheck/lib/types";

export interface MobileHeaderProps {
  selectedExercise: ExerciseDefinition | null;
  showGuideButton: boolean;
  isModelLoading: boolean;
  resolvedAudioMode: AudioMode;
  nextAudioMode: AudioMode;
  canCycleAudioMode: boolean;
  onOpenExerciseDrawer: () => void;
  onOpenGuide: (exerciseId: ExerciseId) => void;
  onCycleAudioMode: () => void;
  onOpenSettingsDrawer: () => void;
}

export function MobileHeader({
  selectedExercise,
  showGuideButton,
  isModelLoading,
  resolvedAudioMode,
  nextAudioMode,
  canCycleAudioMode,
  onOpenExerciseDrawer,
  onOpenGuide,
  onCycleAudioMode,
  onOpenSettingsDrawer,
}: MobileHeaderProps) {
  const currentAudioMeta = AUDIO_MODE_META[resolvedAudioMode];
  const nextAudioMeta = AUDIO_MODE_META[nextAudioMode];

  return (
    <div className="flex shrink-0 items-center justify-between gap-2 lg:hidden">
      <div className="flex min-w-0 items-center gap-1.5">
        <Button
          type="button"
          variant="outline"
          size="sm"
          onClick={onOpenExerciseDrawer}
          className="min-w-0 max-w-52 touch-manipulation"
        >
          <HugeiconsIcon
            icon={Dumbbell01Icon}
            strokeWidth={2}
            data-icon="inline-start"
            aria-hidden="true"
          />
          <span className="truncate">
            {selectedExercise ? selectedExercise.name : "Select Exercise"}
          </span>
          <HugeiconsIcon
            icon={ArrowDown01Icon}
            strokeWidth={2}
            data-icon="inline-end"
            aria-hidden="true"
          />
        </Button>

        {showGuideButton && selectedExercise ? (
          <Button
            type="button"
            variant="ghost"
            size="icon-sm"
            aria-label={`Open ${selectedExercise.name} setup guide`}
            onClick={() => onOpenGuide(selectedExercise.id)}
            className="touch-manipulation"
          >
            <HugeiconsIcon
              icon={BookOpen01Icon}
              strokeWidth={2}
              aria-hidden="true"
            />
          </Button>
        ) : null}
      </div>

      <div className="flex shrink-0 items-center gap-1.5">
        {isModelLoading ? (
          <span
            role="status"
            className="flex items-center px-1 text-muted-foreground"
          >
            <Spinner />
            <span className="sr-only">Preparing pose tracker…</span>
          </span>
        ) : null}

        <Button
          type="button"
          variant="outline"
          size="icon-sm"
          disabled={!canCycleAudioMode}
          onClick={onCycleAudioMode}
          aria-label={`Audio mode: ${currentAudioMeta.label}. Switch to ${nextAudioMeta.label}`}
          className="touch-manipulation"
        >
          <HugeiconsIcon
            icon={currentAudioMeta.icon}
            strokeWidth={2}
            aria-hidden="true"
          />
        </Button>

        <Button
          type="button"
          variant="outline"
          size="icon-sm"
          onClick={onOpenSettingsDrawer}
          aria-label="Open session settings"
          className="touch-manipulation"
        >
          <HugeiconsIcon
            icon={Settings02Icon}
            strokeWidth={2}
            aria-hidden="true"
          />
        </Button>
      </div>
    </div>
  );
}
