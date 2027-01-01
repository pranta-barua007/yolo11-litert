import type { RepPhase } from "@/features/formcheck/lib/types";

export const REP_PHASE_META: Readonly<
  Record<
    RepPhase,
    {
      readonly label: string;
      readonly badgeClassName: string;
    }
  >
> = {
  idle: {
    label: "Ready",
    badgeClassName: "border-border bg-muted text-muted-foreground",
  },
  up: {
    label: "Up",
    badgeClassName:
      "border-status-ready/30 bg-status-ready/15 text-status-ready",
  },
  down: {
    label: "Down",
    badgeClassName: "border-status-pose/30 bg-status-pose/15 text-status-pose",
  },
};
