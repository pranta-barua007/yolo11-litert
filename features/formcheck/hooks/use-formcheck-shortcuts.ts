"use client";

import { useEffect } from "react";
import type {
  ExerciseId,
  TrainerSessionState,
} from "@/features/formcheck/lib/types";

export interface UseFormCheckShortcutsOptions {
  readonly disabled: boolean;
  readonly sessionStatus: TrainerSessionState["status"];
  readonly mediaSourceKind: "none" | "camera" | "file";
  readonly showSummaryView: boolean;
  readonly selectedExerciseId: ExerciseId | null;
  readonly onPauseSet: () => void;
  readonly onResumeSet: () => void;
  readonly onToggleVideoPlayback: () => void;
  readonly onToggleMirror: () => void;
  readonly onToggleFullscreen: () => void;
  readonly onOpenGuide: (exerciseId: ExerciseId) => void;
}

function isEditableTarget(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) {
    return false;
  }

  if (
    target.isContentEditable ||
    target.closest("[contenteditable='true']") !== null
  ) {
    return true;
  }

  return (
    target.tagName === "INPUT" ||
    target.tagName === "TEXTAREA" ||
    target.tagName === "SELECT"
  );
}

export function useFormCheckShortcuts({
  disabled,
  sessionStatus,
  mediaSourceKind,
  showSummaryView,
  selectedExerciseId,
  onPauseSet,
  onResumeSet,
  onToggleVideoPlayback,
  onToggleMirror,
  onToggleFullscreen,
  onOpenGuide,
}: UseFormCheckShortcutsOptions): void {
  useEffect(() => {
    const hasActiveVideoSource = mediaSourceKind !== "none";

    const handleKeyDown = (event: KeyboardEvent) => {
      if (
        event.repeat ||
        event.metaKey ||
        event.ctrlKey ||
        event.altKey ||
        disabled ||
        isEditableTarget(event.target)
      ) {
        return;
      }

      if (event.code === "Space" || event.key === " ") {
        if (sessionStatus === "active") {
          event.preventDefault();
          onPauseSet();
          return;
        }
        if (sessionStatus === "paused") {
          event.preventDefault();
          onResumeSet();
          return;
        }
        if (mediaSourceKind === "file" && !showSummaryView) {
          event.preventDefault();
          onToggleVideoPlayback();
        }
        return;
      }

      const key = event.key.toLowerCase();
      if (key === "m" && hasActiveVideoSource && !showSummaryView) {
        event.preventDefault();
        onToggleMirror();
        return;
      }

      if (key === "f" && hasActiveVideoSource && !showSummaryView) {
        event.preventDefault();
        onToggleFullscreen();
        return;
      }

      if (key === "g" && selectedExerciseId !== null) {
        event.preventDefault();
        onOpenGuide(selectedExerciseId);
      }
    };

    window.addEventListener("keydown", handleKeyDown);
    return () => {
      window.removeEventListener("keydown", handleKeyDown);
    };
  }, [
    disabled,
    mediaSourceKind,
    onOpenGuide,
    onPauseSet,
    onResumeSet,
    onToggleFullscreen,
    onToggleMirror,
    onToggleVideoPlayback,
    selectedExerciseId,
    sessionStatus,
    showSummaryView,
  ]);
}
