import { HugeiconsIcon } from "@hugeicons/react";
import {
  Activity01Icon,
  Alert02Icon,
  CheckmarkCircle02Icon,
} from "@hugeicons/core-free-icons";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { cn } from "@/lib/utils";
import type { FormQuality, FormViolation } from "@/lib/yolo/formcheck";

interface FormFeedbackProps {
  quality: FormQuality;
  violations: readonly FormViolation[];
  isStreaming: boolean;
  hasPose: boolean;
}

const QUALITY_STYLES: Record<
  FormQuality,
  {
    containerClassName: string;
    label: string;
    icon: typeof CheckmarkCircle02Icon;
  }
> = {
  good: {
    containerClassName:
      "bg-status-ready/15 text-status-ready border-status-ready/30",
    label: "Good form",
    icon: CheckmarkCircle02Icon,
  },
  warning: {
    containerClassName:
      "bg-status-warning/15 text-status-warning border-status-warning/30",
    label: "Form cue",
    icon: Alert02Icon,
  },
  bad: {
    containerClassName:
      "bg-destructive/15 text-destructive border-destructive/30",
    label: "Adjust form",
    icon: Alert02Icon,
  },
};

export function FormFeedback({
  quality,
  violations,
  isStreaming,
  hasPose,
}: FormFeedbackProps) {
  if (!isStreaming || !hasPose) {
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
        <AlertTitle>
          {isStreaming ? "Waiting for pose" : "Ready to coach"}
        </AlertTitle>
        <AlertDescription>
          {isStreaming
            ? "Step into frame so your full side profile is visible to the camera."
            : "Start the camera to track posture and receive live form cues."}
        </AlertDescription>
      </Alert>
    );
  }

  const config = QUALITY_STYLES[quality];
  const sortedViolations = [...violations].sort((a, b) =>
    a.severity === b.severity ? 0 : a.severity === "bad" ? -1 : 1
  );
  const messages = sortedViolations.map((violation) => violation.message);

  return (
    <Alert
      role="status"
      aria-live="polite"
      className={cn(config.containerClassName)}
    >
      <HugeiconsIcon icon={config.icon} strokeWidth={2} aria-hidden="true" />
      <AlertTitle>{config.label}</AlertTitle>
      <AlertDescription className="text-foreground/90">
        {messages.length > 0 ? (
          <ul className="flex flex-col gap-1">
            {messages.map((message) => (
              <li key={message}>{message}</li>
            ))}
          </ul>
        ) : (
          "Solid alignment. Maintain a steady, controlled tempo."
        )}
      </AlertDescription>
    </Alert>
  );
}
