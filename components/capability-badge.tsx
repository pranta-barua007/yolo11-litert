import { cn } from "cn";
import { CAPABILITY_META } from "@/lib/yolo/catalog";
import type { ModelCapability } from "@/lib/yolo/types";

const CAPABILITY_STYLES: Record<ModelCapability, string> = {
  D: "bg-status-ready/15 text-status-ready border-status-ready/30",
  S: "bg-status-segment/15 text-status-segment border-status-segment/30",
  P: "bg-status-pose/15 text-status-pose border-status-pose/30",
  Q: "bg-status-warning/15 text-status-warning border-status-warning/30",
};

interface CapabilityBadgeProps {
  capability: ModelCapability;
  showLabel?: boolean;
  className?: string;
}

export function CapabilityBadge({
  capability,
  showLabel = false,
  className,
}: CapabilityBadgeProps) {
  const meta = CAPABILITY_META[capability];

  return (
    <span
      title={`${meta.label}: ${meta.description}`}
      className={cn(
        "inline-flex shrink-0 items-center gap-1 rounded-md border px-1.5 py-0.5 font-mono text-[11px] font-medium leading-none",
        CAPABILITY_STYLES[capability],
        className
      )}
    >
      <span>{meta.code}</span>
      {showLabel ? <span className="font-sans">{meta.label}</span> : null}
    </span>
  );
}
