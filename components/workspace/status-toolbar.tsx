"use client";

import { useId, useState } from "react";
import { HugeiconsIcon } from "@hugeicons/react";
import {
  Add01Icon,
  Camera01Icon,
  CpuIcon,
  Delete02Icon,
  RefreshCwIcon,
  SlidersHorizontalIcon,
} from "@hugeicons/core-free-icons";
import type { CameraDevice } from "@/hooks/use-camera";
import type { MediaMode } from "@/hooks/use-inference-pipeline";
import {
  SCORE_THRESHOLD_MAX,
  SCORE_THRESHOLD_MIN,
  SCORE_THRESHOLD_STEP,
} from "@/lib/yolo/constants";
import type {
  Accelerator,
  InferenceMetrics,
  ModelDefinition,
  ModelRuntimeState,
} from "@/lib/yolo/types";
import { cn } from "@/lib/utils";
import { CapabilityBadge } from "@/components/capability-badge";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Select,
  SelectContent,
  SelectGroup,
  SelectItem,
  SelectLabel,
  SelectSeparator,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Separator } from "@/components/ui/separator";
import { Slider } from "@/components/ui/slider";
import { Spinner } from "@/components/ui/spinner";
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "@/components/ui/tooltip";

export interface StatusToolbarProps {
  models: readonly ModelDefinition[];
  activeModel: ModelDefinition;
  selectedModelId: string;
  accelerator: Accelerator;
  webgpuAvailable: boolean | null;
  runtimeState: ModelRuntimeState;
  cameras: readonly CameraDevice[];
  selectedCameraId: string;
  isStreaming: boolean;
  mode: MediaMode;
  scoreThreshold: number;
  fps: number;
  metrics: InferenceMetrics | null;
  onSelectModel: (modelId: string) => void;
  onSelectAccelerator: (accelerator: Accelerator) => void;
  onReloadModel: () => void;
  onOpenAddModel: () => void;
  onDeleteCustomModel: (modelId: string) => Promise<void>;
  onSelectCamera: (deviceId: string) => void;
  onRefreshCameras: (requestPermission?: boolean) => Promise<CameraDevice[]>;
  onScoreThresholdChange: (nextThreshold: number) => void;
}

function getStatusDotClass(status: ModelRuntimeState["status"]): string {
  switch (status) {
    case "ready":
      return "bg-status-ready";
    case "loading":
      return "bg-status-warning animate-pulse motion-reduce:animate-none";
    case "error":
      return "bg-destructive";
    case "idle":
      return "bg-muted-foreground/40";
  }
}

function formatLoadingMessage(message: string): string {
  return message.replace(/\.{3}$/, "…");
}

function formatDurationMs(ms: number): string {
  if (ms >= 1000) {
    return `${(ms / 1000).toFixed(1)}s`;
  }
  return `${Math.round(ms)}ms`;
}

export function StatusToolbar({
  models,
  activeModel,
  selectedModelId,
  accelerator,
  webgpuAvailable,
  runtimeState,
  cameras,
  selectedCameraId,
  isStreaming,
  mode,
  scoreThreshold,
  fps,
  metrics,
  onSelectModel,
  onSelectAccelerator,
  onReloadModel,
  onOpenAddModel,
  onDeleteCustomModel,
  onSelectCamera,
  onRefreshCameras,
  onScoreThresholdChange,
}: StatusToolbarProps) {
  const confidenceLabelId = useId();
  const [optionsOpen, setOptionsOpen] = useState(false);
  const [deleteDialogOpen, setDeleteDialogOpen] = useState(false);
  const [isDeleting, setIsDeleting] = useState(false);

  const builtInModels = models.filter((model) => model.source === "builtin");
  const customModels = models.filter((model) => model.source === "custom");

  const acceleratorItems = [
    {
      value: "webgpu" as const,
      label: webgpuAvailable === false ? "WebGPU (Unavailable)" : "WebGPU",
    },
    {
      value: "wasm" as const,
      label: "WASM",
    },
  ];

  const modelItems = models.map((model) => ({
    value: model.id,
    label: model.label,
  }));

  const realCameras = cameras.filter((cam) => cam.deviceId.length > 0);
  const cameraItems =
    realCameras.length > 0
      ? realCameras.map((cam) => ({
          value: cam.deviceId,
          label: cam.label,
        }))
      : [
          {
            value: null,
            label: cameras.length > 0 ? "Default camera" : "No cameras found",
          },
        ];

  const selectedCameraValue =
    realCameras.length > 0
      ? realCameras.some((cam) => cam.deviceId === selectedCameraId)
        ? selectedCameraId
        : realCameras[0].deviceId
      : null;

  const confidencePercent = Math.round(scoreThreshold * 100);
  const isCustomModel = activeModel.source === "custom";
  const reloadDisabled =
    isStreaming || isCustomModel || runtimeState.status === "loading";

  const reloadTooltip = isCustomModel
    ? "Custom models are stored locally and cannot be re-fetched"
    : isStreaming
      ? "Stop camera to reload model"
      : runtimeState.status === "loading"
        ? "Model is loading…"
        : "Force reload model weights";

  const handleCameraMenuOpen = (open: boolean) => {
    if (!open) return;
    const needsLabels =
      realCameras.length === 0 ||
      realCameras.every((cam) => /^Camera \d+$/.test(cam.label));
    if (needsLabels) {
      void onRefreshCameras(true);
    }
  };

  const handleConfirmDelete = async () => {
    if (!isCustomModel || isDeleting) return;
    setIsDeleting(true);
    try {
      await onDeleteCustomModel(activeModel.id);
      setDeleteDialogOpen(false);
    } finally {
      setIsDeleting(false);
    }
  };

  return (
    <section
      aria-label="Workspace controls"
      className="flex flex-col gap-3 rounded-2xl border border-border bg-card px-3 py-2.5 shadow-xs sm:px-3.5"
    >
      <div className="flex items-center justify-between gap-2 md:hidden">
        <div className="flex min-w-0 items-center gap-2">
          <span
            aria-hidden="true"
            className={cn(
              "size-2 shrink-0 rounded-full",
              getStatusDotClass(runtimeState.status)
            )}
          />
          <span className="truncate text-sm font-medium text-foreground">
            {activeModel.label}
          </span>
          <Badge variant="outline" className="shrink-0 font-mono text-[11px]">
            {accelerator === "webgpu" ? "WebGPU" : "WASM"}
          </Badge>
          {runtimeState.status === "ready" && metrics ? (
            <span className="hidden font-mono text-xs tabular-nums text-muted-foreground sm:inline">
              {formatDurationMs(metrics.inferenceMs)}
            </span>
          ) : null}
        </div>

        <Button
          type="button"
          variant="outline"
          size="sm"
          aria-expanded={optionsOpen}
          onClick={() => setOptionsOpen((prev) => !prev)}
        >
          <HugeiconsIcon
            icon={SlidersHorizontalIcon}
            strokeWidth={2}
            data-icon="inline-start"
            aria-hidden="true"
          />
          {optionsOpen ? "Hide" : "Controls"}
        </Button>
      </div>

      <div
        className={cn(
          "flex-col gap-2.5 md:flex xl:flex-row xl:items-center xl:justify-between xl:gap-3",
          optionsOpen ? "flex" : "hidden"
        )}
      >
        <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 md:flex md:flex-wrap md:items-center xl:flex-nowrap">
          <Select
            items={acceleratorItems}
            value={accelerator}
            onValueChange={(next) => {
              if (next === "webgpu" || next === "wasm") {
                onSelectAccelerator(next);
              }
            }}
          >
            <SelectTrigger
              size="sm"
              aria-label="Inference accelerator"
              className="w-full md:w-36"
            >
              <span className="flex min-w-0 flex-1 items-center gap-1.5 overflow-hidden">
                <span
                  aria-hidden="true"
                  className={cn(
                    "size-2 shrink-0 rounded-full",
                    getStatusDotClass(runtimeState.status)
                  )}
                />
                <HugeiconsIcon
                  icon={CpuIcon}
                  strokeWidth={2}
                  className="shrink-0 text-muted-foreground"
                  aria-hidden="true"
                />
                <SelectValue className="block min-w-0 flex-1 truncate text-left" />
              </span>
            </SelectTrigger>
            <SelectContent align="start" alignItemWithTrigger={false}>
              <SelectGroup>
                <SelectLabel>Accelerator</SelectLabel>
                <SelectItem
                  value="webgpu"
                  disabled={webgpuAvailable === false}
                >
                  {webgpuAvailable === false ? "WebGPU (Unavailable)" : "WebGPU"}
                </SelectItem>
                <SelectItem value="wasm">WASM</SelectItem>
              </SelectGroup>
            </SelectContent>
          </Select>

          <div className="flex min-w-0 items-center gap-1.5 sm:col-span-2 md:col-span-1">
            <Select
              items={modelItems}
              value={selectedModelId}
              onValueChange={(next) => {
                if (typeof next === "string") {
                  onSelectModel(next);
                }
              }}
            >
              <SelectTrigger
                size="sm"
                aria-label="YOLO11 model"
                className="min-w-0 flex-1 md:w-44 xl:w-46"
              >
                <SelectValue className="block min-w-0 flex-1 truncate text-left" />
              </SelectTrigger>
              <SelectContent
                align="start"
                alignItemWithTrigger={false}
                className="w-64"
              >
                <SelectGroup>
                  <SelectLabel>Built-in Models</SelectLabel>
                  {builtInModels.map((model) => (
                    <SelectItem key={model.id} value={model.id}>
                      <span className="flex min-w-0 flex-1 items-center justify-between gap-2">
                        <span className="truncate">{model.label}</span>
                        <span className="flex shrink-0 items-center gap-1">
                          {model.capabilities.map((cap) => (
                            <CapabilityBadge key={cap} capability={cap} />
                          ))}
                        </span>
                      </span>
                    </SelectItem>
                  ))}
                </SelectGroup>

                {customModels.length > 0 ? (
                  <>
                    <SelectSeparator />
                    <SelectGroup>
                      <SelectLabel>Custom Models</SelectLabel>
                      {customModels.map((model) => (
                        <SelectItem key={model.id} value={model.id}>
                          <span className="flex min-w-0 flex-1 items-center justify-between gap-2">
                            <span className="truncate">{model.label}</span>
                            <span className="flex shrink-0 items-center gap-1">
                              {model.capabilities.map((cap) => (
                                <CapabilityBadge key={cap} capability={cap} />
                              ))}
                            </span>
                          </span>
                        </SelectItem>
                      ))}
                    </SelectGroup>
                  </>
                ) : null}
              </SelectContent>
            </Select>

            <Tooltip>
              <TooltipTrigger
                render={
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    aria-label="Add custom model"
                    onClick={onOpenAddModel}
                    className="shrink-0 xl:size-8 xl:px-0"
                  />
                }
              >
                <HugeiconsIcon
                  icon={Add01Icon}
                  strokeWidth={2}
                  aria-hidden="true"
                />
                <span className="xl:sr-only">Add Model</span>
              </TooltipTrigger>
              <TooltipContent>Upload a custom .tflite model</TooltipContent>
            </Tooltip>

            {isCustomModel ? (
              <Tooltip>
                <TooltipTrigger
                  render={
                    <Button
                      type="button"
                      variant="ghost"
                      size="icon-sm"
                      aria-label={`Delete custom model ${activeModel.label}`}
                      onClick={() => setDeleteDialogOpen(true)}
                    />
                  }
                >
                  <HugeiconsIcon
                    icon={Delete02Icon}
                    strokeWidth={2}
                    aria-hidden="true"
                  />
                </TooltipTrigger>
                <TooltipContent>Delete custom model</TooltipContent>
              </Tooltip>
            ) : null}
          </div>

          <Select
            items={cameraItems}
            value={selectedCameraValue}
            onOpenChange={handleCameraMenuOpen}
            onValueChange={(next) => {
              if (typeof next === "string" && next.length > 0) {
                onSelectCamera(next);
              }
            }}
          >
            <SelectTrigger
              size="sm"
              aria-label="Camera device"
              className="w-full md:w-44 xl:w-42"
            >
              <span className="flex min-w-0 flex-1 items-center gap-1.5 overflow-hidden">
                <HugeiconsIcon
                  icon={Camera01Icon}
                  strokeWidth={2}
                  className="shrink-0 text-muted-foreground"
                  aria-hidden="true"
                />
                <SelectValue className="block min-w-0 flex-1 truncate text-left" />
              </span>
            </SelectTrigger>
            <SelectContent align="start" alignItemWithTrigger={false}>
              <SelectGroup>
                <SelectLabel>Camera</SelectLabel>
                {cameraItems.map((item) => (
                  <SelectItem
                    key={item.value ?? "default-camera"}
                    value={item.value}
                    disabled={item.value === null}
                  >
                    {item.label}
                  </SelectItem>
                ))}
              </SelectGroup>
            </SelectContent>
          </Select>
        </div>

        <Separator
          orientation="vertical"
          className="hidden h-5 data-vertical:self-center xl:block"
        />

        <div className="flex flex-col gap-2.5 border-t border-border/60 pt-2.5 sm:flex-row sm:flex-wrap sm:items-center sm:justify-between xl:flex-1 xl:flex-nowrap xl:items-center xl:justify-between xl:gap-3 xl:border-t-0 xl:pt-0">
          <div className="flex min-w-0 flex-1 items-center gap-2.5 sm:max-w-xs xl:mx-auto xl:max-w-none xl:flex-none">
            <span
              id={confidenceLabelId}
              className="shrink-0 text-xs leading-none font-medium text-muted-foreground"
            >
              Conf.
            </span>
            <div className="flex min-w-28 flex-1 items-center xl:w-28 xl:flex-none">
              <Slider
                aria-labelledby={confidenceLabelId}
                value={[confidencePercent]}
                min={Math.round(SCORE_THRESHOLD_MIN * 100)}
                max={Math.round(SCORE_THRESHOLD_MAX * 100)}
                step={Math.round(SCORE_THRESHOLD_STEP * 100)}
                onValueChange={(next) => {
                  const value = Array.isArray(next) ? next[0] : next;
                  if (typeof value === "number" && Number.isFinite(value)) {
                    onScoreThresholdChange(value / 100);
                  }
                }}
              />
            </div>
            <span className="w-9 shrink-0 text-right font-mono text-xs leading-none font-medium tabular-nums text-foreground">
              {confidencePercent}%
            </span>
          </div>

          <Separator
            orientation="vertical"
            className="hidden h-5 data-vertical:self-center xl:block"
          />

          <div className="flex flex-wrap items-center justify-between gap-2 sm:justify-end">
            {runtimeState.status === "loading" ? (
              <div
                role="status"
                aria-live="polite"
                className="flex min-w-0 items-center gap-2 text-xs text-muted-foreground"
              >
                <Spinner />
                <span className="truncate">
                  {formatLoadingMessage(runtimeState.message)}
                </span>
              </div>
            ) : runtimeState.status === "ready" ? (
              <div className="flex flex-wrap items-center gap-1.5">
                <div className="flex flex-wrap items-center gap-2 rounded-full bg-muted/60 px-2.5 py-1 font-mono text-xs tabular-nums text-muted-foreground">
                  {mode === "camera" ? (
                    <>
                      <span>
                        FPS{" "}
                        <span className="font-semibold text-foreground">
                          {fps}
                        </span>
                      </span>
                      <span aria-hidden="true" className="h-3 w-px bg-border" />
                    </>
                  ) : null}
                  <span>
                    Inf{" "}
                    <span className="font-semibold text-foreground">
                      {metrics ? formatDurationMs(metrics.inferenceMs) : "—"}
                    </span>
                  </span>
                  <span aria-hidden="true" className="h-3 w-px bg-border" />
                  <span>
                    Warmup{" "}
                    <span className="font-semibold text-foreground">
                      {formatDurationMs(runtimeState.warmupMs)}
                    </span>
                  </span>
                </div>

                <Badge
                  variant="outline"
                  className="gap-1.5 border-status-ready/30 bg-status-ready/10 text-status-ready"
                >
                  <span
                    aria-hidden="true"
                    className="size-1.5 rounded-full bg-status-ready"
                  />
                  Ready
                </Badge>
              </div>
            ) : runtimeState.status === "error" ? (
              <Badge variant="destructive">Load Error</Badge>
            ) : (
              <Badge variant="secondary">Initializing…</Badge>
            )}

            <Tooltip>
              <TooltipTrigger
                render={
                  <span
                    className="inline-flex rounded-4xl outline-none focus-visible:ring-3 focus-visible:ring-ring/30"
                    tabIndex={reloadDisabled ? 0 : undefined}
                  />
                }
              >
                <Button
                  type="button"
                  variant="outline"
                  size="icon-sm"
                  disabled={reloadDisabled}
                  aria-label="Reload model"
                  onClick={onReloadModel}
                >
                  <HugeiconsIcon
                    icon={RefreshCwIcon}
                    strokeWidth={2}
                    aria-hidden="true"
                  />
                </Button>
              </TooltipTrigger>
              <TooltipContent>{reloadTooltip}</TooltipContent>
            </Tooltip>
          </div>
        </div>
      </div>

      <AlertDialog open={deleteDialogOpen} onOpenChange={setDeleteDialogOpen}>
        <AlertDialogContent size="sm">
          <AlertDialogHeader>
            <AlertDialogTitle>Delete custom model?</AlertDialogTitle>
            <AlertDialogDescription>
              Remove{" "}
              <span className="font-medium text-foreground">
                {activeModel.label}
              </span>{" "}
              from browser cache and custom model list. You can upload the
              .tflite file again later.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={isDeleting}>Cancel</AlertDialogCancel>
            <AlertDialogAction
              variant="destructive"
              disabled={isDeleting}
              onClick={() => {
                void handleConfirmDelete();
              }}
            >
              {isDeleting ? "Deleting…" : "Delete Model"}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </section>
  );
}
