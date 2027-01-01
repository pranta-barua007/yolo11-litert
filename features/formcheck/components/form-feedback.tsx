import { HugeiconsIcon } from "@hugeicons/react";
import {
  Activity01Icon,
  Alert02Icon,
  CheckmarkCircle02Icon,
  PauseIcon,
} from "@hugeicons/core-free-icons";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { formatJointName } from "@/features/formcheck/lib/format";
import type { FormQuality, FormViolation } from "@/features/formcheck/lib/types";
import { cn } from "@/lib/utils";

interface FormFeedbackProps {
  quality: FormQuality;
  violations: readonly FormViolation[];
  partialRepHint: string | null;
  hasPose: boolean;
  isPaused?: boolean;
}

const QUALITY_STYLES: Readonly<
  Record<
    FormQuality,
    {
      readonly containerClassName: string;
      readonly label: string;
      readonly icon: typeof CheckmarkCircle02Icon;
    }
  >
> = {
  good: {
    containerClassName:
      "border-status-ready/30 bg-status-ready/15 text-status-ready",
    label: "Clean form",
    icon: CheckmarkCircle02Icon,
  },
  warning: {
    containerClassName:
      "border-status-warning/40 bg-status-warning/15 text-status-warning",
    label: "Form cue",
    icon: Alert02Icon,
  },
  bad: {
    containerClassName:
      "border-destructive/40 bg-destructive/15 text-destructive",
    label: "Adjust form",
    icon: Alert02Icon,
  },
};

export function FormFeedback({
  quality,
  violations,
  partialRepHint,
  hasPose,
  isPaused = false,
}: FormFeedbackProps) {
  if (isPaused) {
    return (
      <Alert
        role="status"
        aria-live="polite"
        className="border-border bg-muted/50 text-foreground"
      >
        <HugeiconsIcon icon={PauseIcon} strokeWidth={2} aria-hidden="true" />
        <AlertTitle>Set paused</AlertTitle>
        <AlertDescription className="text-pretty">
          Resume the set when ready to re-verify your starting posture.
        </AlertDescription>
      </Alert>
    );
  }

  if (!hasPose) {
    return (
      <Alert
        role="status"
        aria-live="polite"
        className="border-border bg-muted/50 text-foreground"
      >
        <HugeiconsIcon
          icon={Activity01Icon}
          strokeWidth={2}
          aria-hidden="true"
        />
        <AlertTitle>Waiting for clear pose</AlertTitle>
        <AlertDescription className="text-pretty">
          Keep your working joints inside the frame so live angles stay tracked.
        </AlertDescription>
      </Alert>
    );
  }

  if (violations.length > 0) {
    const config = QUALITY_STYLES[quality];
    return (
      <Alert
        role="status"
        aria-live="polite"
        className={cn(config.containerClassName)}
      >
        <HugeiconsIcon icon={config.icon} strokeWidth={2} aria-hidden="true" />
        <AlertTitle>{config.label}</AlertTitle>
        <AlertDescription className="flex flex-col gap-2 text-foreground/90">
          <ul className="flex flex-col gap-1.5">
            {violations.map((violation) => (
              <li
                key={`${violation.joint}-${violation.message}`}
                className="flex flex-wrap items-center justify-between gap-2"
              >
                <span className="min-w-0 flex-1">{violation.message}</span>
                <Badge
                  variant="outline"
                  className="font-mono tabular-nums text-foreground"
                >
                  {formatJointName(violation.joint)}{" "}
                  {Math.round(violation.angleDeg)}°
                </Badge>
              </li>
            ))}
          </ul>
          {partialRepHint ? (
            <p className="text-xs font-medium text-foreground">
              {partialRepHint}
            </p>
          ) : null}
        </AlertDescription>
      </Alert>
    );
  }

  if (partialRepHint) {
    return (
      <Alert
        role="status"
        aria-live="polite"
        className="border-status-warning/40 bg-status-warning/15 text-status-warning"
      >
        <HugeiconsIcon icon={Alert02Icon} strokeWidth={2} aria-hidden="true" />
        <AlertTitle>Incomplete range</AlertTitle>
        <AlertDescription className="text-pretty text-foreground/90">
          {partialRepHint}
        </AlertDescription>
      </Alert>
    );
  }

  const goodConfig = QUALITY_STYLES.good;
  return (
    <Alert
      role="status"
      aria-live="polite"
      className={cn(goodConfig.containerClassName)}
    >
      <HugeiconsIcon
        icon={goodConfig.icon}
        strokeWidth={2}
        aria-hidden="true"
      />
      <AlertTitle>{goodConfig.label}</AlertTitle>
      <AlertDescription className="text-pretty text-foreground/90">
        Solid alignment. Maintain a steady, controlled tempo.
      </AlertDescription>
    </Alert>
  );
}
