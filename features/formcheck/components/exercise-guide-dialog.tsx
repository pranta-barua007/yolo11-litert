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
import { Separator } from "@/components/ui/separator";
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
  exercise: ExerciseDefinition | null;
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
  if (rule.maxAngle !== undefined) {
    return `≤ ${rule.maxAngle}°`;
  }
  return "Monitored";
}

function SquatDiagram() {
  return (
    <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
      <figure className="flex flex-col gap-2 rounded-2xl border border-border bg-muted/40 p-3">
        <div className="flex items-center justify-between gap-2 text-xs">
          <span className="font-medium text-foreground">Start: Standing tall</span>
          <span className="font-mono tabular-nums text-status-ready">
            Knee ≥ 155°
          </span>
        </div>
        <svg
          viewBox="0 0 220 140"
          className="h-32 w-full text-foreground"
          aria-hidden="true"
        >
          <line
            x1="20"
            y1="124"
            x2="200"
            y2="124"
            stroke="var(--border)"
            strokeWidth="2"
            strokeLinecap="round"
          />
          <rect
            x="22"
            y="68"
            width="24"
            height="16"
            rx="4"
            fill="none"
            stroke="var(--muted-foreground)"
            strokeWidth="2"
          />
          <path
            d="M46 73 L55 68 L55 84 L46 79 Z"
            fill="none"
            stroke="var(--muted-foreground)"
            strokeWidth="2"
            strokeLinejoin="round"
          />
          <line
            x1="60"
            y1="76"
            x2="98"
            y2="76"
            stroke="var(--muted-foreground)"
            strokeWidth="1.5"
            strokeDasharray="4 4"
          />
          <circle
            cx="132"
            cy="24"
            r="9"
            fill="none"
            stroke="currentColor"
            strokeWidth="2.5"
          />
          <polyline
            points="132,33 132,74 132,100 132,124"
            fill="none"
            stroke="currentColor"
            strokeWidth="3"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
          <polyline
            points="132,44 122,64 114,80"
            fill="none"
            stroke="var(--muted-foreground)"
            strokeWidth="2.5"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
          <line
            x1="132"
            y1="124"
            x2="146"
            y2="124"
            stroke="currentColor"
            strokeWidth="3"
            strokeLinecap="round"
          />
          <circle cx="132" cy="44" r="3.5" fill="var(--status-ready)" />
          <circle cx="132" cy="74" r="4" fill="var(--status-ready)" />
          <circle cx="132" cy="100" r="4" fill="var(--status-ready)" />
          <circle cx="132" cy="124" r="3.5" fill="var(--status-ready)" />
        </svg>
        <figcaption className="text-xs text-muted-foreground">
          Side view at hip height with full body inside frame.
        </figcaption>
      </figure>

      <figure className="flex flex-col gap-2 rounded-2xl border border-border bg-muted/40 p-3">
        <div className="flex items-center justify-between gap-2 text-xs">
          <span className="font-medium text-foreground">Bottom: Parallel depth</span>
          <span className="font-mono tabular-nums text-primary">
            Knee ≤ 100°
          </span>
        </div>
        <svg
          viewBox="0 0 220 140"
          className="h-32 w-full text-foreground"
          aria-hidden="true"
        >
          <line
            x1="20"
            y1="124"
            x2="200"
            y2="124"
            stroke="var(--border)"
            strokeWidth="2"
            strokeLinecap="round"
          />
          <line
            x1="82"
            y1="92"
            x2="168"
            y2="92"
            stroke="var(--status-ready)"
            strokeWidth="1.5"
            strokeDasharray="4 4"
          />
          <circle
            cx="126"
            cy="42"
            r="9"
            fill="none"
            stroke="currentColor"
            strokeWidth="2.5"
          />
          <polyline
            points="120,51 100,90 144,92 132,124"
            fill="none"
            stroke="currentColor"
            strokeWidth="3"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
          <polyline
            points="116,60 142,66 164,62"
            fill="none"
            stroke="var(--muted-foreground)"
            strokeWidth="2.5"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
          <line
            x1="132"
            y1="124"
            x2="148"
            y2="124"
            stroke="currentColor"
            strokeWidth="3"
            strokeLinecap="round"
          />
          <path
            d="M128,91 A16,16 0 0,0 138,107"
            fill="none"
            stroke="var(--primary)"
            strokeWidth="2.5"
            strokeLinecap="round"
          />
          <circle cx="116" cy="60" r="3.5" fill="var(--status-ready)" />
          <circle cx="100" cy="90" r="4" fill="var(--status-ready)" />
          <circle cx="144" cy="92" r="4.5" fill="var(--primary)" />
          <circle cx="132" cy="124" r="3.5" fill="var(--status-ready)" />
        </svg>
        <figcaption className="text-xs text-muted-foreground">
          Hips drop to parallel while keeping chest upright.
        </figcaption>
      </figure>
    </div>
  );
}

function PushupDiagram() {
  return (
    <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
      <figure className="flex flex-col gap-2 rounded-2xl border border-border bg-muted/40 p-3">
        <div className="flex items-center justify-between gap-2 text-xs">
          <span className="font-medium text-foreground">Start: High plank</span>
          <span className="font-mono tabular-nums text-status-ready">
            Line ≥ 155°
          </span>
        </div>
        <svg
          viewBox="0 0 220 140"
          className="h-32 w-full text-foreground"
          aria-hidden="true"
        >
          <line
            x1="16"
            y1="118"
            x2="204"
            y2="118"
            stroke="var(--border)"
            strokeWidth="2"
            strokeLinecap="round"
          />
          <line
            x1="44"
            y1="108"
            x2="160"
            y2="64"
            stroke="var(--status-ready)"
            strokeWidth="1.5"
            strokeDasharray="4 4"
          />
          <circle
            cx="176"
            cy="56"
            r="8.5"
            fill="none"
            stroke="currentColor"
            strokeWidth="2.5"
          />
          <polyline
            points="44,118 102,90 158,66"
            fill="none"
            stroke="currentColor"
            strokeWidth="3"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
          <polyline
            points="158,66 158,92 158,118"
            fill="none"
            stroke="currentColor"
            strokeWidth="3"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
          <circle cx="44" cy="118" r="3.5" fill="var(--status-ready)" />
          <circle cx="102" cy="90" r="4" fill="var(--status-ready)" />
          <circle cx="158" cy="66" r="4" fill="var(--status-ready)" />
          <circle cx="158" cy="92" r="4" fill="var(--primary)" />
          <circle cx="158" cy="118" r="3.5" fill="var(--status-ready)" />
        </svg>
        <figcaption className="text-xs text-muted-foreground">
          Camera low on your side capturing hands to ankles.
        </figcaption>
      </figure>

      <figure className="flex flex-col gap-2 rounded-2xl border border-border bg-muted/40 p-3">
        <div className="flex items-center justify-between gap-2 text-xs">
          <span className="font-medium text-foreground">Bottom: Chest low</span>
          <span className="font-mono tabular-nums text-primary">
            Elbow ≤ 100°
          </span>
        </div>
        <svg
          viewBox="0 0 220 140"
          className="h-32 w-full text-foreground"
          aria-hidden="true"
        >
          <line
            x1="16"
            y1="118"
            x2="204"
            y2="118"
            stroke="var(--border)"
            strokeWidth="2"
            strokeLinecap="round"
          />
          <line
            x1="44"
            y1="114"
            x2="164"
            y2="92"
            stroke="var(--status-ready)"
            strokeWidth="1.5"
            strokeDasharray="4 4"
          />
          <circle
            cx="180"
            cy="90"
            r="8.5"
            fill="none"
            stroke="currentColor"
            strokeWidth="2.5"
          />
          <polyline
            points="44,118 104,104 162,92"
            fill="none"
            stroke="currentColor"
            strokeWidth="3"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
          <polyline
            points="162,92 140,86 156,118"
            fill="none"
            stroke="currentColor"
            strokeWidth="3"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
          <path
            d="M153,90 A14,14 0 0,0 146,101"
            fill="none"
            stroke="var(--primary)"
            strokeWidth="2.5"
            strokeLinecap="round"
          />
          <circle cx="44" cy="118" r="3.5" fill="var(--status-ready)" />
          <circle cx="104" cy="104" r="4" fill="var(--status-ready)" />
          <circle cx="162" cy="92" r="4" fill="var(--status-ready)" />
          <circle cx="140" cy="86" r="4.5" fill="var(--primary)" />
          <circle cx="156" cy="118" r="3.5" fill="var(--status-ready)" />
        </svg>
        <figcaption className="text-xs text-muted-foreground">
          Bend elbows past 100° while keeping hips level.
        </figcaption>
      </figure>
    </div>
  );
}

function ShoulderPressDiagram() {
  return (
    <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
      <figure className="flex flex-col gap-2 rounded-2xl border border-border bg-muted/40 p-3">
        <div className="flex items-center justify-between gap-2 text-xs">
          <span className="font-medium text-foreground">Start: Rack stance</span>
          <span className="font-mono tabular-nums text-status-ready">
            Elbow ≤ 115°
          </span>
        </div>
        <svg
          viewBox="0 0 220 140"
          className="h-32 w-full text-foreground"
          aria-hidden="true"
        >
          <line
            x1="28"
            y1="14"
            x2="192"
            y2="14"
            stroke="var(--border)"
            strokeWidth="1.5"
            strokeDasharray="4 4"
          />
          <circle
            cx="110"
            cy="34"
            r="9"
            fill="none"
            stroke="currentColor"
            strokeWidth="2.5"
          />
          <line
            x1="92"
            y1="52"
            x2="128"
            y2="52"
            stroke="currentColor"
            strokeWidth="3"
            strokeLinecap="round"
          />
          <polyline
            points="92,52 72,66 78,42"
            fill="none"
            stroke="currentColor"
            strokeWidth="3"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
          <polyline
            points="128,52 148,66 142,42"
            fill="none"
            stroke="currentColor"
            strokeWidth="3"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
          <line
            x1="110"
            y1="52"
            x2="110"
            y2="92"
            stroke="currentColor"
            strokeWidth="3"
            strokeLinecap="round"
          />
          <polyline
            points="98,128 102,92 118,92 122,128"
            fill="none"
            stroke="currentColor"
            strokeWidth="3"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
          <circle cx="92" cy="52" r="3.5" fill="var(--status-ready)" />
          <circle cx="72" cy="66" r="4" fill="var(--primary)" />
          <circle cx="78" cy="42" r="3.5" fill="var(--status-ready)" />
          <circle cx="128" cy="52" r="3.5" fill="var(--status-ready)" />
          <circle cx="148" cy="66" r="4" fill="var(--primary)" />
          <circle cx="142" cy="42" r="3.5" fill="var(--status-ready)" />
          <circle cx="102" cy="92" r="3.5" fill="var(--status-ready)" />
          <circle cx="118" cy="92" r="3.5" fill="var(--status-ready)" />
        </svg>
        <figcaption className="text-xs text-muted-foreground">
          Face camera directly or 45° with overhead headroom.
        </figcaption>
      </figure>

      <figure className="flex flex-col gap-2 rounded-2xl border border-border bg-muted/40 p-3">
        <div className="flex items-center justify-between gap-2 text-xs">
          <span className="font-medium text-foreground">Peak: Overhead lockout</span>
          <span className="font-mono tabular-nums text-primary">
            Elbow ≥ 155°
          </span>
        </div>
        <svg
          viewBox="0 0 220 140"
          className="h-32 w-full text-foreground"
          aria-hidden="true"
        >
          <line
            x1="28"
            y1="14"
            x2="192"
            y2="14"
            stroke="var(--status-ready)"
            strokeWidth="1.5"
            strokeDasharray="4 4"
          />
          <circle
            cx="110"
            cy="44"
            r="9"
            fill="none"
            stroke="currentColor"
            strokeWidth="2.5"
          />
          <line
            x1="92"
            y1="60"
            x2="128"
            y2="60"
            stroke="currentColor"
            strokeWidth="3"
            strokeLinecap="round"
          />
          <polyline
            points="92,60 88,36 88,16"
            fill="none"
            stroke="currentColor"
            strokeWidth="3"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
          <polyline
            points="128,60 132,36 132,16"
            fill="none"
            stroke="currentColor"
            strokeWidth="3"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
          <line
            x1="110"
            y1="60"
            x2="110"
            y2="96"
            stroke="currentColor"
            strokeWidth="3"
            strokeLinecap="round"
          />
          <polyline
            points="98,128 102,96 118,96 122,128"
            fill="none"
            stroke="currentColor"
            strokeWidth="3"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
          <circle cx="92" cy="60" r="3.5" fill="var(--status-ready)" />
          <circle cx="88" cy="36" r="4" fill="var(--primary)" />
          <circle cx="88" cy="16" r="3.5" fill="var(--status-ready)" />
          <circle cx="128" cy="60" r="3.5" fill="var(--status-ready)" />
          <circle cx="132" cy="36" r="4" fill="var(--primary)" />
          <circle cx="132" cy="16" r="3.5" fill="var(--status-ready)" />
          <circle cx="102" cy="96" r="3.5" fill="var(--status-ready)" />
          <circle cx="118" cy="96" r="3.5" fill="var(--status-ready)" />
        </svg>
        <figcaption className="text-xs text-muted-foreground">
          Press straight overhead with ribs stacked over hips.
        </figcaption>
      </figure>
    </div>
  );
}

function ExercisePostureDiagram({ exerciseId }: { exerciseId: ExerciseId }) {
  switch (exerciseId) {
    case "squat":
      return <SquatDiagram />;
    case "pushup":
      return <PushupDiagram />;
    case "shoulder_press":
      return <ShoulderPressDiagram />;
  }
}

export function ExerciseGuideDialog({
  open,
  onOpenChange,
  exercise,
  isAlreadySelected = false,
  onSelectExercise,
}: ExerciseGuideDialogProps) {
  return (
    <Dialog open={open && exercise !== null} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[90dvh] overflow-y-auto overscroll-contain sm:max-w-2xl">
        {exercise ? (
          <>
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
              <ExercisePostureDiagram exerciseId={exercise.id} />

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
                    {exercise.primaryJoint.label}: {exercise.repThresholds.down}°
                    – {exercise.repThresholds.up}°
                  </Badge>
                </div>
                <ul className="flex flex-col gap-2">
                  {exercise.rules.map((rule) => (
                    <li
                      key={`${rule.joint}-${rule.phase}-${rule.message}`}
                      className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-border bg-muted/40 px-3.5 py-2.5 text-sm"
                    >
                      <div className="flex min-w-0 flex-1 flex-col gap-0.5">
                        <span className="font-medium text-foreground">
                          {formatJointName(rule.joint)}
                        </span>
                        <span className="text-xs text-muted-foreground">
                          {rule.message}
                        </span>
                      </div>
                      <div className="flex shrink-0 items-center gap-1.5">
                        <Badge variant="secondary">
                          {PHASE_LABEL[rule.phase]}
                        </Badge>
                        <Badge
                          variant="outline"
                          className="font-mono tabular-nums"
                        >
                          {formatRuleCondition(rule)}
                        </Badge>
                      </div>
                    </li>
                  ))}
                </ul>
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
          </>
        ) : (
          <DialogHeader>
            <DialogTitle className="sr-only">Exercise Setup Guide</DialogTitle>
          </DialogHeader>
        )}
      </DialogContent>
    </Dialog>
  );
}
