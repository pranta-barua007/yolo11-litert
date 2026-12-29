"use client";

import { type ChangeEvent, type RefObject, useRef } from "react";
import Image from "next/image";
import { HugeiconsIcon } from "@hugeicons/react";
import {
  Alert02Icon,
  Camera01Icon,
  Cancel01Icon,
  RefreshCwIcon,
  StopIcon,
  Upload01Icon,
} from "@hugeicons/core-free-icons";
import type { MediaMode } from "@/hooks/use-inference-pipeline";
import type { ModelRuntimeState } from "@/lib/yolo/types";
import { withBasePath } from "@/lib/base-path";
import { cn } from "@/lib/utils";
import { FullscreenButton } from "@/components/fullscreen-button";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Spinner } from "@/components/ui/spinner";

export interface MediaViewportProps {
  stageRef: RefObject<HTMLDivElement | null>;
  imageRef: RefObject<HTMLImageElement | null>;
  videoRef: RefObject<HTMLVideoElement | null>;
  canvasRef: RefObject<HTMLCanvasElement | null>;
  mode: MediaMode;
  activeModelSource: "builtin" | "custom";
  imageSrc: string | null;
  imageDimensions: { width: number; height: number } | null;
  runtimeState: ModelRuntimeState;
  isProcessing: boolean;
  pipelineError: string | null;
  cameraError: string | null;
  isFullscreen: boolean;
  onSelectImageFile: (file: File) => void;
  onSelectExampleImage: (url: string) => void;
  onStartCamera: () => void;
  onStopCamera: () => void;
  onClearImage: () => void;
  onRetryModel: () => void;
  onFallbackToDefaultModel: () => void;
  onToggleFullscreen: () => void;
}

const EXAMPLE_IMAGES = [
  {
    id: 1,
    src: withBasePath("/ex1.jpg"),
    alt: "Example scene 1",
    width: 1508,
    height: 1006,
  },
  {
    id: 2,
    src: withBasePath("/ex2.jpg"),
    alt: "Example scene 2",
    width: 1085,
    height: 1085,
  },
  {
    id: 3,
    src: withBasePath("/ex3.jpg"),
    alt: "Example scene 3",
    width: 1700,
    height: 955,
  },
  {
    id: 4,
    src: withBasePath("/ex4.jpg"),
    alt: "Example scene 4",
    width: 1662,
    height: 1107,
  },
] as const;

function formatStatusMessage(message: string): string {
  return message.replace(/\.{3}$/, "…");
}

export function MediaViewport({
  stageRef,
  imageRef,
  videoRef,
  canvasRef,
  mode,
  activeModelSource,
  imageSrc,
  imageDimensions,
  runtimeState,
  isProcessing,
  pipelineError,
  cameraError,
  isFullscreen,
  onSelectImageFile,
  onSelectExampleImage,
  onStartCamera,
  onStopCamera,
  onClearImage,
  onRetryModel,
  onFallbackToDefaultModel,
  onToggleFullscreen,
}: MediaViewportProps) {
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const handleFileChange = (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (!file) return;
    onSelectImageFile(file);
  };

  const openFilePicker = () => {
    fileInputRef.current?.click();
  };

  const isLoadingModel = runtimeState.status === "loading";
  const isModelError = runtimeState.status === "error";
  const inlineNotice = cameraError ?? pipelineError;

  return (
    <div
      ref={stageRef}
      className={cn(
        "relative flex min-h-[380px] flex-1 items-center justify-center overflow-hidden bg-stage text-stage-foreground lg:h-full lg:min-h-0",
        isFullscreen
          ? "rounded-none border-0 p-4"
          : "rounded-2xl border border-border p-3 sm:p-5"
      )}
    >
      <input
        ref={fileInputRef}
        type="file"
        accept="image/*"
        aria-label="Upload image for inference"
        className="sr-only"
        onChange={handleFileChange}
      />

      {mode !== "idle" ? (
        <div className="pointer-events-none absolute inset-x-3 top-3 z-20 flex items-center justify-between gap-2">
          <div>
            {isProcessing && mode === "image" ? (
              <div
                role="status"
                aria-live="polite"
                className="pointer-events-auto inline-flex items-center gap-2 rounded-full bg-card/90 px-3 py-1.5 text-xs font-medium text-card-foreground shadow-sm backdrop-blur-sm"
              >
                <Spinner />
                <span>Analyzing…</span>
              </div>
            ) : null}
          </div>

          <div className="pointer-events-auto flex items-center gap-1.5 sm:gap-2">
            {mode === "image" ? (
              <>
                <Button
                  type="button"
                  variant="secondary"
                  size="sm"
                  aria-label="Replace image"
                  onClick={openFilePicker}
                  className="px-2.5 sm:px-3"
                >
                  <HugeiconsIcon
                    icon={Upload01Icon}
                    strokeWidth={2}
                    aria-hidden="true"
                  />
                  <span className="hidden sm:inline">Replace Image</span>
                </Button>
                <Button
                  type="button"
                  variant="secondary"
                  size="sm"
                  aria-label="Clear image"
                  onClick={onClearImage}
                  className="px-2.5 sm:px-3"
                >
                  <HugeiconsIcon
                    icon={Cancel01Icon}
                    strokeWidth={2}
                    aria-hidden="true"
                  />
                  <span className="hidden sm:inline">Clear Image</span>
                </Button>
              </>
            ) : (
              <Button
                type="button"
                variant="destructive"
                size="sm"
                aria-label="Stop camera"
                onClick={onStopCamera}
              >
                <HugeiconsIcon
                  icon={StopIcon}
                  strokeWidth={2}
                  data-icon="inline-start"
                  aria-hidden="true"
                />
                <span>Stop</span>
              </Button>
            )}
            <FullscreenButton
              isFullscreen={isFullscreen}
              onToggle={onToggleFullscreen}
            />
          </div>
        </div>
      ) : null}

      {mode === "idle" ? (
        <div className="flex w-full max-w-xl flex-col items-center gap-7 px-2 py-6 text-center">
          <div className="flex flex-col items-center gap-2">
            <h2 className="text-xl font-semibold tracking-tight text-balance text-stage-foreground sm:text-2xl">
              Run YOLO11 locally in your browser
            </h2>
            <p className="max-w-md text-sm leading-relaxed text-stage-foreground/70">
              Upload a photo, start your camera, or pick a sample scene. Every
              frame stays on your device.
            </p>
          </div>

          <div className="grid w-full max-w-md grid-cols-1 gap-3 sm:grid-cols-2">
            <Button
              type="button"
              size="lg"
              className="h-12 w-full rounded-2xl"
              onClick={openFilePicker}
            >
              <HugeiconsIcon
                icon={Upload01Icon}
                strokeWidth={2}
                data-icon="inline-start"
                aria-hidden="true"
              />
              Upload Image
            </Button>
            <Button
              type="button"
              variant="secondary"
              size="lg"
              className="h-12 w-full rounded-2xl"
              onClick={onStartCamera}
            >
              <HugeiconsIcon
                icon={Camera01Icon}
                strokeWidth={2}
                data-icon="inline-start"
                aria-hidden="true"
              />
              Open Camera
            </Button>
          </div>

          <div className="flex w-full flex-col gap-3">
            <p className="text-xs font-medium text-stage-foreground/65">
              Or try a sample scene
            </p>
            <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4">
              {EXAMPLE_IMAGES.map((example) => (
                <button
                  key={example.id}
                  type="button"
                  aria-label={`Run inference on example image ${example.id}`}
                  onClick={() => onSelectExampleImage(example.src)}
                  className="group relative aspect-[4/3] overflow-hidden rounded-xl border border-stage-foreground/15 bg-stage-foreground/5 outline-none transition-[border-color,box-shadow] hover:border-primary focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50"
                >
                  <Image
                    src={example.src}
                    alt={example.alt}
                    width={example.width}
                    height={example.height}
                    sizes="(max-width: 640px) 45vw, 140px"
                    className="size-full object-cover transition-transform duration-200 group-hover:scale-105 motion-reduce:transform-none"
                  />
                </button>
              ))}
            </div>
          </div>
        </div>
      ) : (
        <div className="relative inline-flex max-h-full max-w-full items-center justify-center">
          {mode === "camera" ? (
            <video
              ref={videoRef}
              autoPlay
              playsInline
              muted
              className={cn(
                "block h-auto w-auto max-w-full rounded-lg object-contain",
                isFullscreen
                  ? "max-h-[calc(100dvh-2rem)] max-w-[calc(100vw-2rem)]"
                  : "max-h-[65vh] lg:max-h-[calc(100dvh-15rem)] xl:max-h-[calc(100dvh-12.5rem)]"
              )}
            />
          ) : imageSrc ? (
            <Image
              key={imageSrc}
              ref={imageRef}
              src={imageSrc}
              alt="Uploaded image for inference"
              width={imageDimensions?.width ?? 640}
              height={imageDimensions?.height ?? 640}
              unoptimized
              loading="eager"
              className={cn(
                "block h-auto w-auto max-w-full rounded-lg object-contain",
                isFullscreen
                  ? "max-h-[calc(100dvh-2rem)] max-w-[calc(100vw-2rem)]"
                  : "max-h-[65vh] lg:max-h-[calc(100dvh-15rem)] xl:max-h-[calc(100dvh-12.5rem)]"
              )}
            />
          ) : null}

          <canvas
            ref={canvasRef}
            aria-label="Detection overlay"
            className="pointer-events-none absolute inset-0 size-full rounded-lg"
          />
        </div>
      )}

      {isLoadingModel ? (
        <div
          role="status"
          aria-live="polite"
          className="absolute inset-0 z-30 flex flex-col items-center justify-center gap-3 bg-stage/80 px-6 text-center backdrop-blur-sm"
        >
          <Spinner className="size-6 text-stage-foreground" />
          <p className="max-w-sm text-sm font-medium text-stage-foreground">
            {formatStatusMessage(runtimeState.message)}
          </p>
        </div>
      ) : null}

      {isModelError ? (
        <div className="absolute inset-0 z-30 flex items-center justify-center bg-stage/85 p-6 backdrop-blur-sm">
          <Alert variant="destructive" className="max-w-md shadow-lg">
            <HugeiconsIcon icon={Alert02Icon} strokeWidth={2} aria-hidden="true" />
            <AlertTitle>Model failed to load</AlertTitle>
            <AlertDescription className="flex flex-col gap-3">
              <span>{runtimeState.message}</span>
              <div>
                {activeModelSource === "custom" ? (
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={onFallbackToDefaultModel}
                  >
                    Switch to Default Model
                  </Button>
                ) : (
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={onRetryModel}
                  >
                    <HugeiconsIcon
                      icon={RefreshCwIcon}
                      strokeWidth={2}
                      data-icon="inline-start"
                      aria-hidden="true"
                    />
                    Retry
                  </Button>
                )}
              </div>
            </AlertDescription>
          </Alert>
        </div>
      ) : null}

      {!isModelError && inlineNotice ? (
        <div className="absolute inset-x-3 bottom-3 z-20 mx-auto max-w-md">
          <Alert variant="destructive" className="shadow-md">
            <HugeiconsIcon icon={Alert02Icon} strokeWidth={2} aria-hidden="true" />
            <AlertTitle>
              {cameraError ? "Camera unavailable" : "Inference error"}
            </AlertTitle>
            <AlertDescription>{inlineNotice}</AlertDescription>
          </Alert>
        </div>
      ) : null}
    </div>
  );
}
