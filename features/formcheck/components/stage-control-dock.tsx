import { HugeiconsIcon } from "@hugeicons/react";
import {
  Cancel01Icon,
  CheckmarkCircle02Icon,
  FlipHorizontalIcon,
  PauseIcon,
  PlayIcon,
  RotateCcwIcon,
  StopIcon,
} from "@hugeicons/core-free-icons";
import { Button } from "@/components/ui/button";
import { Slider } from "@/components/ui/slider";
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "@/components/ui/tooltip";
import { clamp, formatSetDuration } from "@/features/formcheck/format";
import type { TrainerSessionState } from "@/features/formcheck/types";

interface StageControlDockProps {
  mediaSourceKind: "camera" | "file";
  sessionStatus: TrainerSessionState["status"];
  mirrored: boolean;
  isVideoPaused: boolean;
  videoCurrentSec: number;
  videoDurationSec: number;
  onSeekVideo: (seconds: number) => void;
  onToggleVideoPlayback: () => void;
  onReplayVideo: () => void;
  onCloseVideo: () => void;
  onStopCamera: () => void;
  onPauseSet: () => void;
  onFinishSet: () => void;
  onToggleMirror: () => void;
}

export function StageControlDock({
  mediaSourceKind,
  sessionStatus,
  mirrored,
  isVideoPaused,
  videoCurrentSec,
  videoDurationSec,
  onSeekVideo,
  onToggleVideoPlayback,
  onReplayVideo,
  onCloseVideo,
  onStopCamera,
  onPauseSet,
  onFinishSet,
  onToggleMirror,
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
        className="pointer-events-auto flex w-full max-w-2xl flex-col gap-2 rounded-3xl border border-border bg-background/85 px-3 py-2 text-foreground shadow-lg backdrop-blur-md"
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

        <div className="flex flex-wrap items-center justify-between gap-1.5">
          <div className="flex items-center gap-1">
            <Tooltip>
              <TooltipTrigger
                render={
                  <Button
                    type="button"
                    variant="secondary"
                    size="icon-sm"
                    onClick={onToggleVideoPlayback}
                    aria-label={isVideoPaused ? "Play video" : "Pause video"}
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
                {isVideoPaused ? "Play video (Space)" : "Pause video (Space)"}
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
          </div>

          {isSetActive ? (
            <div className="flex items-center gap-1.5">
              <Tooltip>
                <TooltipTrigger
                  render={
                    <Button
                      type="button"
                      variant="secondary"
                      size="sm"
                      aria-label="Pause set"
                      onClick={onPauseSet}
                    />
                  }
                >
                  <HugeiconsIcon
                    icon={PauseIcon}
                    strokeWidth={2}
                    data-icon="inline-start"
                    aria-hidden="true"
                  />
                  <span className="hidden sm:inline">Pause</span>
                </TooltipTrigger>
                <TooltipContent>Pause set (Space)</TooltipContent>
              </Tooltip>

              <Tooltip>
                <TooltipTrigger
                  render={
                    <Button type="button" size="sm" onClick={onFinishSet} />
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

          <div className="flex items-center gap-1">
            <Tooltip>
              <TooltipTrigger
                render={
                  <Button
                    type="button"
                    variant={mirrored ? "default" : "secondary"}
                    size="icon-sm"
                    aria-pressed={mirrored}
                    aria-label={
                      mirrored ? "Disable mirrored view" : "Enable mirrored view"
                    }
                    onClick={onToggleMirror}
                  />
                }
              >
                <HugeiconsIcon
                  icon={FlipHorizontalIcon}
                  strokeWidth={2}
                  aria-hidden="true"
                />
              </TooltipTrigger>
              <TooltipContent>
                {mirrored ? "Mirror on (M)" : "Mirror off (M)"}
              </TooltipContent>
            </Tooltip>

            <Tooltip>
              <TooltipTrigger
                render={
                  <Button
                    type="button"
                    variant="secondary"
                    size="icon-sm"
                    onClick={onCloseVideo}
                    aria-label="Close uploaded video"
                  />
                }
              >
                <HugeiconsIcon
                  icon={Cancel01Icon}
                  strokeWidth={2}
                  aria-hidden="true"
                />
              </TooltipTrigger>
              <TooltipContent>Close video</TooltipContent>
            </Tooltip>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div
      data-stage-controls="true"
      className="pointer-events-auto flex flex-wrap items-center justify-center gap-1.5 rounded-full border border-border bg-background/85 px-2.5 py-1.5 text-foreground shadow-lg backdrop-blur-md"
    >
      {isSetActive ? (
        <>
          <Tooltip>
            <TooltipTrigger
              render={
                <Button
                  type="button"
                  variant="secondary"
                  size="sm"
                  aria-label="Pause set"
                  onClick={onPauseSet}
                />
              }
            >
              <HugeiconsIcon
                icon={PauseIcon}
                strokeWidth={2}
                data-icon="inline-start"
                aria-hidden="true"
              />
              <span className="hidden sm:inline">Pause</span>
            </TooltipTrigger>
            <TooltipContent>Pause set (Space)</TooltipContent>
          </Tooltip>

          <Tooltip>
            <TooltipTrigger
              render={<Button type="button" size="sm" onClick={onFinishSet} />}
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
        </>
      ) : null}

      <Tooltip>
        <TooltipTrigger
          render={
            <Button
              type="button"
              variant={mirrored ? "default" : "secondary"}
              size="icon-sm"
              aria-pressed={mirrored}
              aria-label={
                mirrored ? "Disable mirrored view" : "Enable mirrored view"
              }
              onClick={onToggleMirror}
            />
          }
        >
          <HugeiconsIcon
            icon={FlipHorizontalIcon}
            strokeWidth={2}
            aria-hidden="true"
          />
        </TooltipTrigger>
        <TooltipContent>
          {mirrored ? "Mirror on (M)" : "Mirror off (M)"}
        </TooltipContent>
      </Tooltip>

      <Tooltip>
        <TooltipTrigger
          render={
            <Button
              type="button"
              variant="secondary"
              size="sm"
              onClick={onStopCamera}
            />
          }
        >
          <HugeiconsIcon
            icon={StopIcon}
            strokeWidth={2}
            data-icon="inline-start"
            aria-hidden="true"
          />
          <span className="hidden sm:inline">Stop Camera</span>
          <span className="sm:hidden">Stop</span>
        </TooltipTrigger>
        <TooltipContent>Stop camera</TooltipContent>
      </Tooltip>
    </div>
  );
}
