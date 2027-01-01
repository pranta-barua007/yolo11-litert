import { HugeiconsIcon } from "@hugeicons/react";
import {
  Activity01Icon,
  Camera01Icon,
  CheckmarkCircle02Icon,
  Dumbbell01Icon,
  Target01Icon,
} from "@hugeicons/core-free-icons";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  Item,
  ItemActions,
  ItemContent,
  ItemDescription,
  ItemGroup,
  ItemTitle,
} from "@/components/ui/item";
import { Separator } from "@/components/ui/separator";
import { EXERCISE_POSTURE_DIAGRAMS } from "@/features/formcheck/components/diagrams";
import {
  CAMERA_ANGLE_LABEL,
  formatJointName,
} from "@/features/formcheck/lib/format";
import type {
  ExerciseDefinition,
  ExerciseId,
  FormRule,
} from "@/features/formcheck/lib/types";

interface ExerciseGuideDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  exercise: ExerciseDefinition;
  isAlreadySelected?: boolean;
  onSelectExercise?: (exerciseId: ExerciseId) => void;
}

const PHASE_LABEL: Readonly<Record<FormRule["phase"], string>> = {
  any: "All phases",
  down: "Bottom phase",
  up: "Top phase",
};

function formatRuleCondition(rule: FormRule): string {
  if (rule.minAngle !== undefined && rule.maxAngle !== undefined) {
    return `${rule.minAngle}°–${rule.maxAngle}°`;
  }
  if (rule.minAngle !== undefined) {
    return `≥ ${rule.minAngle}°`;
  }
  return `≤ ${rule.maxAngle}°`;
}

export function ExerciseGuideDialog({
  open,
  onOpenChange,
  exercise,
  isAlreadySelected = false,
  onSelectExercise,
}: ExerciseGuideDialogProps) {
  const PostureDiagram = EXERCISE_POSTURE_DIAGRAMS[exercise.id];

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[90dvh] overflow-y-auto overscroll-contain sm:max-w-2xl">
        <DialogHeader>
          <div className="flex flex-wrap items-center gap-2 pr-8">
            <DialogTitle className="flex items-center gap-2 text-lg text-balance">
              <HugeiconsIcon
                icon={Dumbbell01Icon}
                strokeWidth={2}
                className="size-4 shrink-0 text-primary"
                aria-hidden="true"
              />
              <span>{exercise.name} Setup Guide</span>
            </DialogTitle>
            <Badge variant="secondary">
              <HugeiconsIcon
                icon={Camera01Icon}
                strokeWidth={2}
                data-icon="inline-start"
                aria-hidden="true"
              />
              {CAMERA_ANGLE_LABEL[exercise.guide.cameraAngle]}
            </Badge>
            <Badge variant="outline">{exercise.targetMuscles}</Badge>
          </div>
          <DialogDescription className="text-pretty">
            {exercise.description}
          </DialogDescription>
        </DialogHeader>

        <div className="flex flex-col gap-5">
          <PostureDiagram />

          <dl className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div className="flex flex-col gap-1 rounded-2xl border border-border bg-card p-3">
              <dt className="text-xs font-medium text-muted-foreground">
                Camera placement
              </dt>
              <dd className="text-sm text-foreground">
                {exercise.guide.cameraPlacement}
              </dd>
            </div>
            <div className="flex flex-col gap-1 rounded-2xl border border-border bg-card p-3">
              <dt className="text-xs font-medium text-muted-foreground">
                Distance & framing
              </dt>
              <dd className="text-sm text-foreground">
                {exercise.guide.distanceHint}
              </dd>
            </div>
            <div className="flex flex-col gap-1 rounded-2xl border border-border bg-card p-3">
              <dt className="text-xs font-medium text-muted-foreground">
                Starting posture
              </dt>
              <dd className="text-sm text-foreground">
                {exercise.guide.startCue}
              </dd>
            </div>
            <div className="flex flex-col gap-1 rounded-2xl border border-border bg-card p-3">
              <dt className="text-xs font-medium text-muted-foreground">
                {exercise.startPhase === "down"
                  ? "Peak lockout cue"
                  : "Bottom depth cue"}
              </dt>
              <dd className="text-sm text-foreground">
                {exercise.guide.bottomCue}
              </dd>
            </div>
          </dl>

          <Separator />

          <div className="flex flex-col gap-2.5">
            <h3 className="flex items-center gap-1.5 text-sm font-medium text-foreground">
              <HugeiconsIcon
                icon={Target01Icon}
                strokeWidth={2}
                className="size-4 shrink-0 text-status-ready"
                aria-hidden="true"
              />
              <span>Key checkpoints</span>
            </h3>
            <ul className="flex flex-col gap-2">
              {exercise.guide.focusPoints.map((point) => (
                <li
                  key={point}
                  className="flex items-start gap-2 text-sm text-muted-foreground"
                >
                  <HugeiconsIcon
                    icon={CheckmarkCircle02Icon}
                    strokeWidth={2}
                    className="mt-0.5 size-4 shrink-0 text-status-ready"
                    aria-hidden="true"
                  />
                  <span>{point}</span>
                </li>
              ))}
            </ul>
          </div>

          <Separator />

          <div className="flex flex-col gap-2.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3 className="flex items-center gap-1.5 text-sm font-medium text-foreground">
                <HugeiconsIcon
                  icon={Activity01Icon}
                  strokeWidth={2}
                  className="size-4 shrink-0 text-status-pose"
                  aria-hidden="true"
                />
                <span>Tracked range & form rules</span>
              </h3>
              <Badge variant="outline" className="font-mono tabular-nums">
                {exercise.primaryJoint.label}: {exercise.repThresholds.down}° –{" "}
                {exercise.repThresholds.up}°
              </Badge>
            </div>
            <ItemGroup>
              {exercise.rules.map((rule) => (
                <Item
                  key={`${rule.joint}-${rule.phase}-${rule.message}`}
                  role="listitem"
                  variant="muted"
                  size="xs"
                  className="border-border"
                >
                  <ItemContent className="min-w-0">
                    <ItemTitle>{formatJointName(rule.joint)}</ItemTitle>
                    <ItemDescription className="text-xs">
                      {rule.message}
                    </ItemDescription>
                  </ItemContent>
                  <ItemActions className="shrink-0">
                    <Badge variant="secondary">
                      {PHASE_LABEL[rule.phase]}
                    </Badge>
                    <Badge
                      variant="outline"
                      className="font-mono tabular-nums"
                    >
                      {formatRuleCondition(rule)}
                    </Badge>
                  </ItemActions>
                </Item>
              ))}
            </ItemGroup>
          </div>
        </div>

        <DialogFooter showCloseButton>
          {onSelectExercise && !isAlreadySelected ? (
            <Button
              type="button"
              onClick={() => {
                onSelectExercise(exercise.id);
                onOpenChange(false);
              }}
              className="touch-manipulation"
            >
              <HugeiconsIcon
                icon={Dumbbell01Icon}
                strokeWidth={2}
                data-icon="inline-start"
                aria-hidden="true"
              />
              Train {exercise.name}
            </Button>
          ) : null}
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
