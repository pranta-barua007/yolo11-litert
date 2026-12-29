"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useCamera } from "@/hooks/use-camera";
import { useFps } from "@/hooks/use-fps";
import { useFullscreen } from "@/hooks/use-fullscreen";
import { useInferencePipeline } from "@/hooks/use-inference-pipeline";
import { useYoloModel } from "@/hooks/use-yolo-model";
import { DEFAULT_MODEL_ID } from "@/lib/yolo/catalog";
import { DEFAULT_INFERENCE_CONFIG } from "@/lib/yolo/constants";
import type { Accelerator, InferenceResult } from "@/lib/yolo/types";
import { toast } from "@/components/ui/toast";
import { AddModelDialog } from "@/components/workspace/add-model-dialog";
import { DetectionsPanel } from "@/components/workspace/detections-panel";
import { MediaViewport } from "@/components/workspace/media-viewport";
import { StatusToolbar } from "@/components/workspace/status-toolbar";

export function WorkspaceClient() {
  const stageRef = useRef<HTMLDivElement | null>(null);
  const imageRef = useRef<HTMLImageElement | null>(null);
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  const [scoreThreshold, setScoreThreshold] = useState(
    DEFAULT_INFERENCE_CONFIG.scoreThreshold
  );
  const [selectedDetectionIdx, setSelectedDetectionIdx] = useState<
    number | null
  >(null);
  const [selectedKeypointIdx, setSelectedKeypointIdx] = useState<number | null>(
    null
  );
  const [addDialogOpen, setAddDialogOpen] = useState(false);

  const {
    models,
    activeModel,
    selectedModelId,
    accelerator,
    runtimeState,
    webgpuAvailable,
    selectModel,
    selectAccelerator,
    reloadModel,
    addCustomModel,
    removeCustomModel,
    validateCustomModel,
  } = useYoloModel();

  const {
    cameras,
    selectedDeviceId,
    isStreaming,
    stream,
    error: cameraError,
    selectCamera,
    refreshCameras,
    startCamera,
    stopCamera,
  } = useCamera({ videoRef });

  const { fps, tick: tickFps, reset: resetFps } = useFps();
  const { isFullscreen, toggleFullscreen } = useFullscreen(stageRef);

  const inferenceConfig = useMemo(
    () => ({
      scoreThreshold,
      iouThreshold: DEFAULT_INFERENCE_CONFIG.iouThreshold,
    }),
    [scoreThreshold]
  );

  const handlePipelineDetections = useCallback((result: InferenceResult) => {
    setSelectedDetectionIdx((prev) => {
      if (prev === null) return null;
      if (prev >= result.detections.length) {
        setSelectedKeypointIdx(null);
        return null;
      }
      return prev;
    });
  }, []);

  const {
    mode,
    imageSrc,
    imageDimensions,
    detections,
    metrics,
    isProcessing,
    error: pipelineError,
    loadImageFile,
    loadImageUrl,
    clearImage,
    saveCompositeImage,
  } = useInferencePipeline({
    runtimeState,
    config: inferenceConfig,
    imageRef,
    videoRef,
    canvasRef,
    isStreaming,
    selectedDetectionIndex: selectedDetectionIdx,
    selectedKeypointIndex: selectedKeypointIdx,
    onDetections: handlePipelineDetections,
    onFrameComplete: tickFps,
  });

  const effectiveSelectedDetectionIdx =
    mode !== "idle" &&
    selectedDetectionIdx !== null &&
    selectedDetectionIdx < detections.length
      ? selectedDetectionIdx
      : null;

  const selectedDetection =
    effectiveSelectedDetectionIdx !== null
      ? detections[effectiveSelectedDetectionIdx]
      : null;

  const effectiveSelectedKeypointIdx =
    selectedDetection?.keypoints && selectedKeypointIdx !== null
      ? selectedKeypointIdx
      : null;

  const requestedAcceleratorRef = useRef<Accelerator | null>(null);
  const lastFallbackToastKeyRef = useRef<string | null>(null);
  const lastModelErrorToastKeyRef = useRef<string | null>(null);
  const lastCameraErrorToastRef = useRef<string | null>(null);

  useEffect(() => {
    const video = videoRef.current;
    if (!video) return;
    if (video.srcObject !== stream) {
      video.srcObject = stream;
    }
    if (stream && video.paused) {
      void video.play().catch(() => {});
    }
  }, [stream, mode, isFullscreen]);

  useEffect(() => {
    if (
      runtimeState.status === "loading" &&
      runtimeState.accelerator === "webgpu"
    ) {
      requestedAcceleratorRef.current = "webgpu";
    }

    if (
      runtimeState.status === "ready" &&
      runtimeState.accelerator === "wasm" &&
      requestedAcceleratorRef.current === "webgpu"
    ) {
      const toastKey = `${runtimeState.modelId}:wasm-fallback`;
      if (lastFallbackToastKeyRef.current !== toastKey) {
        lastFallbackToastKeyRef.current = toastKey;
        toast.add({
          type: "warning",
          title: "Switched to WASM",
          description: `WebGPU could not run ${activeModel.label}. Running on XNNPACK WASM instead.`,
        });
      }
      requestedAcceleratorRef.current = "wasm";
    }

    if (
      runtimeState.status === "ready" &&
      runtimeState.accelerator === "webgpu"
    ) {
      lastFallbackToastKeyRef.current = null;
    }

    if (runtimeState.status === "error") {
      const errorKey = `${runtimeState.modelId}:${runtimeState.accelerator}:${runtimeState.message}`;
      if (lastModelErrorToastKeyRef.current !== errorKey) {
        lastModelErrorToastKeyRef.current = errorKey;
        toast.add({
          type: "error",
          title: "Model load error",
          description: runtimeState.message,
        });
      }
    } else if (runtimeState.status === "ready") {
      lastModelErrorToastKeyRef.current = null;
    }
  }, [activeModel.label, runtimeState]);

  useEffect(() => {
    if (cameraError && lastCameraErrorToastRef.current !== cameraError) {
      lastCameraErrorToastRef.current = cameraError;
      toast.add({
        type: "error",
        title: "Camera error",
        description: cameraError,
      });
    } else if (!cameraError) {
      lastCameraErrorToastRef.current = null;
    }
  }, [cameraError]);

  const clearSelections = useCallback(() => {
    setSelectedDetectionIdx(null);
    setSelectedKeypointIdx(null);
  }, []);

  const handleSelectModel = useCallback(
    (modelId: string) => {
      clearSelections();
      selectModel(modelId);
    },
    [clearSelections, selectModel]
  );

  const handleSelectAccelerator = useCallback(
    (nextAccelerator: Accelerator) => {
      requestedAcceleratorRef.current = nextAccelerator;
      selectAccelerator(nextAccelerator);
    },
    [selectAccelerator]
  );

  const handleDeleteCustomModel = useCallback(
    async (modelId: string) => {
      const target = models.find((model) => model.id === modelId);
      clearSelections();
      await removeCustomModel(modelId);
      toast.add({
        type: "info",
        title: "Custom model removed",
        description: target
          ? `${target.label} was deleted from browser cache.`
          : "Custom model deleted from browser cache.",
      });
    },
    [clearSelections, models, removeCustomModel]
  );

  const handleSelectImageFile = useCallback(
    (file: File) => {
      if (isStreaming) {
        stopCamera();
      }
      resetFps();
      clearSelections();
      loadImageFile(file);
    },
    [clearSelections, isStreaming, loadImageFile, resetFps, stopCamera]
  );

  const handleSelectExampleImage = useCallback(
    (url: string) => {
      if (isStreaming) {
        stopCamera();
      }
      resetFps();
      clearSelections();
      loadImageUrl(url);
    },
    [clearSelections, isStreaming, loadImageUrl, resetFps, stopCamera]
  );

  const handleStartCamera = useCallback(() => {
    clearImage();
    resetFps();
    clearSelections();
    void startCamera();
  }, [clearImage, clearSelections, resetFps, startCamera]);

  const handleStopCamera = useCallback(() => {
    stopCamera();
    resetFps();
    clearSelections();
  }, [clearSelections, resetFps, stopCamera]);

  const handleClearImage = useCallback(() => {
    clearImage();
    resetFps();
    clearSelections();
  }, [clearImage, clearSelections, resetFps]);

  const handleScoreThresholdChange = useCallback(
    (nextThreshold: number) => {
      if (mode === "image") {
        clearSelections();
      }
      setScoreThreshold(nextThreshold);
    },
    [clearSelections, mode]
  );

  const handleSelectDetection = useCallback((idx: number | null) => {
    setSelectedDetectionIdx(idx);
    setSelectedKeypointIdx(null);
  }, []);

  const handleSelectKeypoint = useCallback((kpIdx: number | null) => {
    setSelectedKeypointIdx(kpIdx);
  }, []);

  const handleFallbackToDefaultModel = useCallback(() => {
    clearSelections();
    selectModel(DEFAULT_MODEL_ID);
  }, [clearSelections, selectModel]);

  const handleSaveComposite = useCallback(() => {
    const saved = saveCompositeImage();
    if (saved) {
      toast.add({
        type: "success",
        title: "Image exported",
        description: "Composite PNG downloaded with active overlays.",
      });
    } else {
      toast.add({
        type: "error",
        title: "Export unavailable",
        description: "Load an image or active camera frame before saving.",
      });
    }
  }, [saveCompositeImage]);

  return (
    <div className="mx-auto flex w-full max-w-7xl flex-1 flex-col gap-4 px-4 py-4 sm:px-6">
      <h1 className="sr-only">YOLO11 LiteRT Workspace</h1>
      <StatusToolbar
        models={models}
        activeModel={activeModel}
        selectedModelId={selectedModelId}
        accelerator={accelerator}
        webgpuAvailable={webgpuAvailable}
        runtimeState={runtimeState}
        cameras={cameras}
        selectedCameraId={selectedDeviceId}
        isStreaming={isStreaming}
        mode={mode}
        scoreThreshold={scoreThreshold}
        fps={fps}
        metrics={metrics}
        onSelectModel={handleSelectModel}
        onSelectAccelerator={handleSelectAccelerator}
        onReloadModel={reloadModel}
        onOpenAddModel={() => setAddDialogOpen(true)}
        onDeleteCustomModel={handleDeleteCustomModel}
        onSelectCamera={selectCamera}
        onRefreshCameras={refreshCameras}
        onScoreThresholdChange={handleScoreThresholdChange}
      />

      <div className="grid flex-1 grid-cols-1 gap-4 lg:h-[calc(100dvh-12.5rem)] lg:min-h-[520px] lg:flex-none lg:grid-cols-12 xl:h-[calc(100dvh-10rem)]">
        <aside className="order-2 flex min-h-0 flex-col lg:order-1 lg:col-span-4 lg:h-full xl:col-span-3">
          <DetectionsPanel
            mode={mode}
            detections={detections}
            selectedDetectionIdx={effectiveSelectedDetectionIdx}
            selectedKeypointIdx={effectiveSelectedKeypointIdx}
            onSelectDetection={handleSelectDetection}
            onSelectKeypoint={handleSelectKeypoint}
            onSaveComposite={handleSaveComposite}
          />
        </aside>

        <section
          aria-label="Inference viewport"
          className="order-1 flex min-h-0 flex-col lg:order-2 lg:col-span-8 lg:h-full xl:col-span-9"
        >
          <MediaViewport
            stageRef={stageRef}
            imageRef={imageRef}
            videoRef={videoRef}
            canvasRef={canvasRef}
            mode={mode}
            activeModelSource={activeModel.source}
            imageSrc={imageSrc}
            imageDimensions={imageDimensions}
            runtimeState={runtimeState}
            isProcessing={isProcessing}
            pipelineError={pipelineError}
            cameraError={cameraError}
            isFullscreen={isFullscreen}
            onSelectImageFile={handleSelectImageFile}
            onSelectExampleImage={handleSelectExampleImage}
            onStartCamera={handleStartCamera}
            onStopCamera={handleStopCamera}
            onClearImage={handleClearImage}
            onRetryModel={reloadModel}
            onFallbackToDefaultModel={handleFallbackToDefaultModel}
            onToggleFullscreen={() => {
              void toggleFullscreen();
            }}
          />
        </section>
      </div>

      <AddModelDialog
        open={addDialogOpen}
        onOpenChange={setAddDialogOpen}
        onValidateCustomModel={validateCustomModel}
        onAddCustomModel={addCustomModel}
      />
    </div>
  );
}
