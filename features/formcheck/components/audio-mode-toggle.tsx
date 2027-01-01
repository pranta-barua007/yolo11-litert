import { HugeiconsIcon } from "@hugeicons/react";
import {
  AiVoiceIcon,
  VolumeHighIcon,
  VolumeMute01Icon,
} from "@hugeicons/core-free-icons";
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group";
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "@/components/ui/tooltip";
import type { AudioCapabilities } from "@/features/formcheck/lib/audio";
import type { AudioMode } from "@/features/formcheck/lib/types";
import { cn } from "@/lib/utils";

export const AUDIO_MODE_META: Readonly<
  Record<
    AudioMode,
    {
      readonly label: string;
      readonly icon: typeof VolumeHighIcon;
    }
  >
> = {
  chimes: { label: "Chimes", icon: VolumeHighIcon },
  voice: { label: "Voice", icon: AiVoiceIcon },
  muted: { label: "Muted", icon: VolumeMute01Icon },
};

function isAudioMode(value: string | undefined): value is AudioMode {
  return value === "chimes" || value === "voice" || value === "muted";
}

export interface AudioModeToggleGroupProps {
  value: AudioMode;
  capabilities: AudioCapabilities;
  onChange: (mode: AudioMode) => void;
  fullWidth?: boolean;
}

export function AudioModeToggleGroup({
  value,
  capabilities,
  onChange,
  fullWidth = false,
}: AudioModeToggleGroupProps) {
  return (
    <ToggleGroup
      value={[value]}
      onValueChange={(values) => {
        const next = values[0];
        if (isAudioMode(next)) {
          onChange(next);
        }
      }}
      variant="outline"
      size="sm"
      spacing={0}
      aria-label="Audio coaching mode"
      className={cn(fullWidth && "w-full")}
    >
      <Tooltip>
        <TooltipTrigger
          render={
            <ToggleGroupItem
              value="chimes"
              disabled={!capabilities.webAudio}
              aria-label="Chimes audio cues"
              className={cn(fullWidth && "flex-1")}
            />
          }
        >
          <HugeiconsIcon
            icon={VolumeHighIcon}
            strokeWidth={2}
            data-icon="inline-start"
            aria-hidden="true"
          />
          <span>Chimes</span>
        </TooltipTrigger>
        <TooltipContent>
          {capabilities.webAudio
            ? "Play audio chimes for countdown, reps, and cues"
            : "Web Audio API is unavailable in this browser"}
        </TooltipContent>
      </Tooltip>

      <Tooltip>
        <TooltipTrigger
          render={
            <ToggleGroupItem
              value="voice"
              disabled={!capabilities.speechSynthesis}
              aria-label="Voice and chime coaching cues"
              className={cn(fullWidth && "flex-1")}
            />
          }
        >
          <HugeiconsIcon
            icon={AiVoiceIcon}
            strokeWidth={2}
            data-icon="inline-start"
            aria-hidden="true"
          />
          <span>Voice</span>
        </TooltipTrigger>
        <TooltipContent>
          {capabilities.speechSynthesis
            ? "Speak rep counts and posture cues aloud"
            : "Speech Synthesis is unavailable in this browser"}
        </TooltipContent>
      </Tooltip>

      <Tooltip>
        <TooltipTrigger
          render={
            <ToggleGroupItem
              value="muted"
              aria-label="Mute audio cues"
              className={cn(fullWidth && "flex-1")}
            />
          }
        >
          <HugeiconsIcon
            icon={VolumeMute01Icon}
            strokeWidth={2}
            data-icon="inline-start"
            aria-hidden="true"
          />
          <span>Muted</span>
        </TooltipTrigger>
        <TooltipContent>Mute all trainer audio</TooltipContent>
      </Tooltip>
    </ToggleGroup>
  );
}
