import { HugeiconsIcon } from "@hugeicons/react";
import {
  MaximizeScreenIcon,
  Minimize01Icon,
} from "@hugeicons/core-free-icons";
import { Button } from "@/components/ui/button";
import { Kbd } from "@/components/ui/kbd";
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "@/components/ui/tooltip";

interface FullscreenButtonProps {
  isFullscreen: boolean;
  onToggle: () => void;
  shortcut?: string;
  className?: string;
}

export function FullscreenButton({
  isFullscreen,
  onToggle,
  shortcut,
  className,
}: FullscreenButtonProps) {
  const label = isFullscreen ? "Exit fullscreen" : "Enter fullscreen";

  return (
    <Tooltip>
      <TooltipTrigger
        render={
          <Button
            type="button"
            variant="secondary"
            size="icon-sm"
            onClick={onToggle}
            aria-label={label}
            className={className}
          />
        }
      >
        <HugeiconsIcon
          icon={isFullscreen ? Minimize01Icon : MaximizeScreenIcon}
          strokeWidth={2}
          aria-hidden="true"
        />
      </TooltipTrigger>
      <TooltipContent>
        {label}
        {shortcut ? <Kbd>{shortcut}</Kbd> : null}
      </TooltipContent>
    </Tooltip>
  );
}
