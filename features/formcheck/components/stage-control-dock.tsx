import { HugeiconsIcon } from "@hugeicons/react";
import {
  CameraRotated01Icon,
  Cancel01Icon,
  CheckmarkCircle02Icon,
  PauseIcon,
  PlayIcon,
  RotateCcwIcon,
  StopIcon,
} from "@hugeicons/core-free-icons";
import { Button } from "@/components/ui/button";
import { Kbd } from "@/components/ui/kbd";
import { Slider } from "@/components/ui/slider";
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "@/components/ui/tooltip";
import { clamp, formatSetDuration } from "@/features/formcheck/lib/format";
import type { TrainerSessionState } from "@/features/formcheck/lib/types";
import { cn } from "@/lib/utils";

interface StageControlDockProps {
  mediaSourceKind: "camera" | "file";
  sessionStatus: TrainerSessionState["status"];
  isFullscreen: boolean;
  canSwitchCamera?: boolean;
  isVideoPaused: boolean;
  videoCurrentSec: number;
  videoDurationSec: number;
  onSeekVideo: (seconds: number) => void;
  onToggleVideoPlayback: () => void;
  onReplayVideo: () => void;
  onCloseVideo: () => void;
  onSwitchCamera?: () => void;
  onStopCamera: () => void;
  onPauseSet: () => void;
  onFinishSet: () => void;
}

export function StageControlDock({
  mediaSourceKind,
  sessionStatus,
  isFullscreen,
  canSwitchCamera = false,
  isVideoPaused,
  videoCurrentSec,
  videoDurationSec,
  onSeekVideo,
  onToggleVideoPlayback,
  onReplayVideo,
  onCloseVideo,
  onSwitchCamera,
  onStopCamera,
  onPauseSet,
  onFinishSet,
}: StageControlDockProps) {
  const isSetActive = sessionStatus === "active";

  if (mediaSourceKind === "file") {
    const hasDuration = Number.isFinite(videoDurationSec) && videoDurationSec > 0;
    const sliderMaxSec = hasDuration ? videoDurationSec : 1;
    const clampedCurrentSec = hasDuration
      ? clamp(videoCurrentSec, 0, videoDurationSec)
      : 0;

    return (
      <div
        data-stage-controls="true"
        className="pointer-events-auto flex w-full max-w-2xl flex-col gap-2.5 rounded-3xl border border-border bg-background/85 px-3.5 py-2.5 text-foreground shadow-lg backdrop-blur-md"
      >
        <div className="flex items-center gap-2.5 px-1">
          <span className="shrink-0 font-mono text-xs tabular-nums text-muted-foreground">
            {formatSetDuration(clampedCurrentSec * 1000)}
          </span>
          <Slider
            disabled={!hasDuration}
            value={[clampedCurrentSec]}
            min={0}
            max={sliderMaxSec}
            step={0.05}
            aria-label="Seek workout video"
            onValueChange={(nextValue) => {
              if (!hasDuration) return;
              const nextSec = Array.isArray(nextValue)
                ? nextValue[0]
                : nextValue;
              if (typeof nextSec === "number") {
                onSeekVideo(nextSec);
              }
            }}
            className="min-w-0 flex-1"
          />
          <span className="shrink-0 font-mono text-xs tabular-nums text-muted-foreground">
            {hasDuration ? formatSetDuration(videoDurationSec * 1000) : "--:--"}
          </span>
        </div>

        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-1.5">
            <Tooltip>
              <TooltipTrigger
                render={
                  <Button
                    type="button"
                    variant="secondary"
                    size="icon-sm"
                    onClick={onToggleVideoPlayback}
                    aria-label={isVideoPaused ? "Play video" : "Pause video"}
                    className="touch-manipulation"
                  />
                }
              >
                <HugeiconsIcon
                  icon={isVideoPaused ? PlayIcon : PauseIcon}
                  strokeWidth={2}
                  aria-hidden="true"
                />
              </TooltipTrigger>
              <TooltipContent>
                {isVideoPaused ? "Play video" : "Pause video"}{" "}
                <Kbd>Space</Kbd>
              </TooltipContent>
            </Tooltip>

            <Tooltip>
              <TooltipTrigger
                render={
                  <Button
                    type="button"
                    variant="secondary"
                    size="icon-sm"
                    onClick={onReplayVideo}
                    aria-label="Replay video from start"
                    className="touch-manipulation"
                  />
                }
              >
                <HugeiconsIcon
                  icon={RotateCcwIcon}
                  strokeWidth={2}
                  aria-hidden="true"
                />
              </TooltipTrigger>
              <TooltipContent>Replay from start</TooltipContent>
            </Tooltip>

            <Button
              type="button"
              variant="ghost"
              size="icon-sm"
              onClick={onCloseVideo}
              aria-label="Close uploaded video"
              className="touch-manipulation lg:hidden"
            >
              <HugeiconsIcon
                icon={Cancel01Icon}
                strokeWidth={2}
                aria-hidden="true"
              />
            </Button>
          </div>

          {isSetActive ? (
            <div
              className={cn(
                "items-center gap-2",
                isFullscreen ? "flex" : "hidden lg:flex"
              )}
            >
              <Tooltip>
                <TooltipTrigger
                  render={
                    <Button
                      type="button"
                      variant="secondary"
                      size="sm"
                      aria-label="Pause set"
                      onClick={onPauseSet}
                      className="touch-manipulation"
                    />
                  }
                >
                  <HugeiconsIcon
                    icon={PauseIcon}
                    strokeWidth={2}
                    data-icon="inline-start"
                    aria-hidden="true"
                  />
                  <span>Pause</span>
                </TooltipTrigger>
                <TooltipContent>
                  Pause set <Kbd>Space</Kbd>
                </TooltipContent>
              </Tooltip>

              <Tooltip>
                <TooltipTrigger
                  render={
                    <Button
                      type="button"
                      size="sm"
                      onClick={onFinishSet}
                      className="touch-manipulation"
                    />
                  }
                >
                  <HugeiconsIcon
                    icon={CheckmarkCircle02Icon}
                    strokeWidth={2}
                    data-icon="inline-start"
                    aria-hidden="true"
                  />
                  <span>Finish Set</span>
                </TooltipTrigger>
                <TooltipContent>Finish and review set</TooltipContent>
              </Tooltip>
            </div>
          ) : null}
        </div>
      </div>
    );
  }

  if (isSetActive) {
    return (
      <div
        data-stage-controls="true"
        className={cn(
          "pointer-events-auto items-center justify-center gap-2 rounded-full border border-border bg-background/85 px-3 py-2 text-foreground shadow-lg backdrop-blur-md",
          isFullscreen ? "flex" : "hidden lg:flex"
        )}
      >
        <Tooltip>
          <TooltipTrigger
            render={
              <Button
                type="button"
                variant="secondary"
                size="sm"
                aria-label="Pause set"
                onClick={onPauseSet}
                className="touch-manipulation"
              />
            }
          >
            <HugeiconsIcon
              icon={PauseIcon}
              strokeWidth={2}
              data-icon="inline-start"
              aria-hidden="true"
            />
            <span>Pause</span>
          </TooltipTrigger>
          <TooltipContent>
            Pause set <Kbd>Space</Kbd>
          </TooltipContent>
        </Tooltip>

        <Tooltip>
          <TooltipTrigger
            render={
              <Button
                type="button"
                size="sm"
                onClick={onFinishSet}
                className="touch-manipulation"
              />
            }
          >
            <HugeiconsIcon
              icon={CheckmarkCircle02Icon}
              strokeWidth={2}
              data-icon="inline-start"
              aria-hidden="true"
            />
            <span>Finish Set</span>
          </TooltipTrigger>
          <TooltipContent>Finish and review set</TooltipContent>
        </Tooltip>
      </div>
    );
  }

  if (
    !isFullscreen &&
    (sessionStatus === "selecting" || sessionStatus === "calibrating")
  ) {
    return (
      <div
        data-stage-controls="true"
        className="pointer-events-auto flex items-center justify-center gap-2 rounded-full border border-border bg-background/85 px-2.5 py-1.5 text-foreground shadow-lg backdrop-blur-md lg:hidden"
      >
        {canSwitchCamera && onSwitchCamera ? (
          <Button
            type="button"
            variant="secondary"
            size="sm"
            onClick={onSwitchCamera}
            className="touch-manipulation"
          >
            <HugeiconsIcon
              icon={CameraRotated01Icon}
              strokeWidth={2}
              data-icon="inline-start"
              aria-hidden="true"
            />
            <span>Flip</span>
          </Button>
        ) : null}

        <Button
          type="button"
          variant="secondary"
          size="sm"
          onClick={onStopCamera}
          className="touch-manipulation"
        >
          <HugeiconsIcon
            icon={StopIcon}
            strokeWidth={2}
            data-icon="inline-start"
            aria-hidden="true"
          />
          <span>Stop Camera</span>
        </Button>
      </div>
    );
  }

  return null;
}
