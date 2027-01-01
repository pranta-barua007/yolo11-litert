"use client";

import {
  type RefObject,
  useCallback,
  useEffect,
  useRef,
  useState,
} from "react";
import { InferError, getLiteRtClient } from "@/lib/litert/client";
import { drawDetectionsOverlay } from "@/lib/yolo/render";
import type {
  Detection,
  InferenceConfig,
  InferenceMetrics,
  InferenceResult,
  ModelRuntimeState,
} from "@/lib/yolo/types";

export type MediaMode = "idle" | "image" | "camera";

export interface OverlaySnapshot {
  detections: Detection[];
  maskPixels: Uint8ClampedArray | null;
  maskWidth: number;
  maskHeight: number;
  width: number;
  height: number;
}

export interface UseInferencePipelineOptions {
  runtimeState: ModelRuntimeState;
  config: InferenceConfig;
  imageRef?: RefObject<HTMLImageElement | null>;
  videoRef: RefObject<HTMLVideoElement | null>;
  canvasRef: RefObject<HTMLCanvasElement | null>;
  isStreaming: boolean;
  selectedDetectionIndex?: number | null;
  selectedKeypointIndex?: number | null;
  onDetections?: (result: InferenceResult) => void;
  renderOverlay?: (
    ctx: CanvasRenderingContext2D,
    snapshot: OverlaySnapshot,
    width: number,
    height: number
  ) => void;
  onAfterDraw?: (
    ctx: CanvasRenderingContext2D,
    detections: Detection[],
    width: number,
    height: number
  ) => void;
  onFrameComplete?: () => void;
}

export interface UseInferencePipelineResult {
  mode: MediaMode;
  imageSrc: string | null;
  imageDimensions: { width: number; height: number } | null;
  detections: Detection[];
  metrics: InferenceMetrics | null;
  isProcessing: boolean;
  error: string | null;
  loadImageFile: (file: File) => void;
  loadImageUrl: (url: string) => void;
  clearImage: () => void;
  runImageInference: () => Promise<void>;
  redrawOverlay: () => void;
  saveCompositeImage: () => boolean;
}

const EMPTY_DETECTIONS: Detection[] = [];

function formatInferenceError(error: unknown): string {
  if (error instanceof Error && error.message.trim().length > 0) {
    return error.message;
  }
  return "Inference failed.";
}

export function useInferencePipeline(
  options: UseInferencePipelineOptions
): UseInferencePipelineResult {
  const {
    runtimeState,
    config,
    imageRef,
    videoRef,
    canvasRef,
    isStreaming,
    selectedDetectionIndex = null,
    selectedKeypointIndex = null,
    onDetections,
    renderOverlay,
    onAfterDraw,
    onFrameComplete,
  } = options;

  const [imageSrc, setImageSrc] = useState<string | null>(null);
  const [imageDimensions, setImageDimensions] = useState<{
    width: number;
    height: number;
  } | null>(null);
  const [detections, setDetections] = useState<Detection[]>(EMPTY_DETECTIONS);
  const [metrics, setMetrics] = useState<InferenceMetrics | null>(null);
  const [isProcessing, setIsProcessing] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const mode: MediaMode = isStreaming
    ? "camera"
    : imageSrc !== null
      ? "image"
      : "idle";

  const isModelReady = runtimeState.status === "ready";
  const readyModelId =
    runtimeState.status === "ready" ? runtimeState.modelId : "";
  const readyAccelerator =
    runtimeState.status === "ready" ? runtimeState.accelerator : "";
  const readyInputWidth =
    runtimeState.status === "ready" ? runtimeState.inputWidth : 0;
  const readyInputHeight =
    runtimeState.status === "ready" ? runtimeState.inputHeight : 0;

  const configRef = useRef<InferenceConfig>(config);
  const runtimeStateRef = useRef<ModelRuntimeState>(runtimeState);
  const isStreamingRef = useRef<boolean>(isStreaming);
  const imageSrcRef = useRef<string | null>(imageSrc);
  const selectedDetectionIndexRef = useRef<number | null>(
    selectedDetectionIndex
  );
  const selectedKeypointIndexRef = useRef<number | null>(selectedKeypointIndex);
  const onDetectionsRef = useRef(onDetections);
  const renderOverlayRef = useRef(renderOverlay);
  const onAfterDrawRef = useRef(onAfterDraw);
  const onFrameCompleteRef = useRef(onFrameComplete);

  const objectUrlRef = useRef<string | null>(null);
  const captureCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const maskCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const recycledBufferRef = useRef<ArrayBuffer | null>(null);
  const snapshotRef = useRef<OverlaySnapshot | null>(null);
  const busyRef = useRef(false);
  const pendingImageReinferRef = useRef(false);
  const imageRunTokenRef = useRef(0);
  const mountedRef = useRef(true);

  useEffect(() => {
    configRef.current = config;
  }, [config]);

  useEffect(() => {
    runtimeStateRef.current = runtimeState;
  }, [runtimeState]);

  useEffect(() => {
    isStreamingRef.current = isStreaming;
  }, [isStreaming]);

  useEffect(() => {
    imageSrcRef.current = imageSrc;
  }, [imageSrc]);

  useEffect(() => {
    selectedDetectionIndexRef.current = selectedDetectionIndex;
  }, [selectedDetectionIndex]);

  useEffect(() => {
    selectedKeypointIndexRef.current = selectedKeypointIndex;
  }, [selectedKeypointIndex]);

  useEffect(() => {
    onDetectionsRef.current = onDetections;
  }, [onDetections]);

  useEffect(() => {
    renderOverlayRef.current = renderOverlay;
  }, [renderOverlay]);

  useEffect(() => {
    onAfterDrawRef.current = onAfterDraw;
  }, [onAfterDraw]);

  useEffect(() => {
    onFrameCompleteRef.current = onFrameComplete;
  }, [onFrameComplete]);

  const clearOverlayCanvas = useCallback(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    ctx.clearRect(0, 0, canvas.width, canvas.height);
  }, [canvasRef]);

  const revokeCurrentObjectUrl = useCallback(() => {
    if (objectUrlRef.current) {
      URL.revokeObjectURL(objectUrlRef.current);
      objectUrlRef.current = null;
    }
  }, []);

  const drawSnapshot = useCallback(
    (
      snapshot: OverlaySnapshot,
      activeDetectionIdx: number | null,
      activeKeypointIdx: number | null
    ) => {
      const canvas = canvasRef.current;
      if (!canvas) return;

      if (canvas.width !== snapshot.width) {
        canvas.width = snapshot.width;
      }
      if (canvas.height !== snapshot.height) {
        canvas.height = snapshot.height;
      }

      const ctx = canvas.getContext("2d");
      if (!ctx) return;

      ctx.clearRect(0, 0, snapshot.width, snapshot.height);

      if (renderOverlayRef.current) {
        renderOverlayRef.current(ctx, snapshot, snapshot.width, snapshot.height);
        return;
      }

      if (
        snapshot.maskPixels &&
        snapshot.maskWidth > 0 &&
        snapshot.maskHeight > 0
      ) {
        if (
          snapshot.maskWidth === snapshot.width &&
          snapshot.maskHeight === snapshot.height
        ) {
          const imageData = ctx.createImageData(
            snapshot.maskWidth,
            snapshot.maskHeight
          );
          imageData.data.set(snapshot.maskPixels);
          ctx.putImageData(imageData, 0, 0);
        } else {
          if (!maskCanvasRef.current) {
            maskCanvasRef.current = document.createElement("canvas");
          }
          const maskCanvas = maskCanvasRef.current;
          if (maskCanvas.width !== snapshot.maskWidth) {
            maskCanvas.width = snapshot.maskWidth;
          }
          if (maskCanvas.height !== snapshot.maskHeight) {
            maskCanvas.height = snapshot.maskHeight;
          }
          const maskCtx = maskCanvas.getContext("2d");
          if (maskCtx) {
            const imageData = maskCtx.createImageData(
              snapshot.maskWidth,
              snapshot.maskHeight
            );
            imageData.data.set(snapshot.maskPixels);
            maskCtx.putImageData(imageData, 0, 0);
            ctx.drawImage(maskCanvas, 0, 0, snapshot.width, snapshot.height);
          }
        }
      }

      drawDetectionsOverlay(ctx, snapshot.detections, {
        width: snapshot.width,
        height: snapshot.height,
        selectedDetectionIndex: activeDetectionIdx,
        selectedKeypointIndex: activeKeypointIdx,
      });

      onAfterDrawRef.current?.(
        ctx,
        snapshot.detections,
        snapshot.width,
        snapshot.height
      );
    },
    [canvasRef]
  );

  const redrawOverlay = useCallback(() => {
    const snapshot = snapshotRef.current;
    if (!snapshot) return;
    drawSnapshot(
      snapshot,
      selectedDetectionIndexRef.current,
      selectedKeypointIndexRef.current
    );
  }, [drawSnapshot]);

  const captureSourceRgba = useCallback(
    (
      source: HTMLImageElement | HTMLVideoElement,
      targetWidth: number,
      targetHeight: number
    ): ArrayBuffer | null => {
      if (targetWidth <= 0 || targetHeight <= 0) return null;

      if (!captureCanvasRef.current) {
        captureCanvasRef.current = document.createElement("canvas");
      }
      const captureCanvas = captureCanvasRef.current;
      if (captureCanvas.width !== targetWidth) {
        captureCanvas.width = targetWidth;
      }
      if (captureCanvas.height !== targetHeight) {
        captureCanvas.height = targetHeight;
      }

      const ctx = captureCanvas.getContext("2d", { willReadFrequently: true });
      if (!ctx) return null;

      ctx.drawImage(source, 0, 0, targetWidth, targetHeight);
      const imageData = ctx.getImageData(0, 0, targetWidth, targetHeight);
      const expectedBytes = imageData.data.byteLength;

      const recycled = recycledBufferRef.current;
      if (recycled && recycled.byteLength === expectedBytes) {
        recycledBufferRef.current = null;
        new Uint8ClampedArray(recycled).set(imageData.data);
        return recycled;
      }

      return imageData.data.buffer;
    },
    []
  );

  const executeImageInference = useCallback(async () => {
    const initialState = runtimeStateRef.current;
    if (isStreamingRef.current || initialState.status !== "ready") {
      return;
    }

    if (busyRef.current) {
      pendingImageReinferRef.current = true;
      return;
    }

    busyRef.current = true;
    setIsProcessing(true);

    try {
      do {
        pendingImageReinferRef.current = false;
        const state = runtimeStateRef.current;
        if (isStreamingRef.current || state.status !== "ready") {
          break;
        }

        const img = imageRef?.current;
        if (
          !img ||
          !img.complete ||
          img.naturalWidth === 0 ||
          img.naturalHeight === 0
        ) {
          break;
        }

        const token = ++imageRunTokenRef.current;
        const width = img.naturalWidth;
        const height = img.naturalHeight;
        const rgbaBuffer = captureSourceRgba(
          img,
          state.inputWidth,
          state.inputHeight
        );
        if (!rgbaBuffer) {
          break;
        }

        setImageDimensions((prev) =>
          prev && prev.width === width && prev.height === height
            ? prev
            : { width, height }
        );

        const client = getLiteRtClient();
        try {
          const { result, originalBuffer } = await client.infer({
            rgbaBuffer,
            srcWidth: state.inputWidth,
            srcHeight: state.inputHeight,
            overlayWidth: width,
            overlayHeight: height,
            config: configRef.current,
          });

          if (originalBuffer.byteLength > 0) {
            recycledBufferRef.current = originalBuffer;
          }

          if (
            !mountedRef.current ||
            isStreamingRef.current ||
            token !== imageRunTokenRef.current
          ) {
            break;
          }

          const snapshot: OverlaySnapshot = {
            detections: result.detections,
            maskPixels: result.maskPixels,
            maskWidth: result.maskWidth,
            maskHeight: result.maskHeight,
            width,
            height,
          };

          snapshotRef.current = snapshot;
          onDetectionsRef.current?.(result);
          drawSnapshot(
            snapshot,
            selectedDetectionIndexRef.current,
            selectedKeypointIndexRef.current
          );
          setDetections(result.detections);
          setMetrics(result.metrics);
          setError(null);
        } catch (err: unknown) {
          if (err instanceof InferError && err.originalBuffer.byteLength > 0) {
            recycledBufferRef.current = err.originalBuffer;
          }
          if (
            !mountedRef.current ||
            isStreamingRef.current ||
            (err instanceof InferError && err.aborted)
          ) {
            break;
          }
          setError(formatInferenceError(err));
        }
      } while (
        mountedRef.current &&
        pendingImageReinferRef.current &&
        !isStreamingRef.current &&
        imageSrcRef.current !== null &&
        runtimeStateRef.current.status === "ready"
      );
    } finally {
      busyRef.current = false;
      if (mountedRef.current) {
        setIsProcessing(false);
      }
    }
  }, [captureSourceRgba, drawSnapshot, imageRef]);

  const loadImageFile = useCallback(
    (file: File) => {
      revokeCurrentObjectUrl();
      const nextUrl = URL.createObjectURL(file);
      objectUrlRef.current = nextUrl;
      imageSrcRef.current = nextUrl;
      snapshotRef.current = null;
      clearOverlayCanvas();
      setImageSrc(nextUrl);
      setImageDimensions(null);
      setDetections(EMPTY_DETECTIONS);
      setMetrics(null);
      setError(null);
    },
    [clearOverlayCanvas, revokeCurrentObjectUrl]
  );

  const loadImageUrl = useCallback(
    (url: string) => {
      if (url === imageSrcRef.current) {
        void executeImageInference();
        return;
      }
      revokeCurrentObjectUrl();
      imageSrcRef.current = url;
      snapshotRef.current = null;
      clearOverlayCanvas();
      setImageSrc(url);
      setImageDimensions(null);
      setDetections(EMPTY_DETECTIONS);
      setMetrics(null);
      setError(null);
    },
    [clearOverlayCanvas, executeImageInference, revokeCurrentObjectUrl]
  );

  const clearImage = useCallback(() => {
    imageRunTokenRef.current += 1;
    pendingImageReinferRef.current = false;
    revokeCurrentObjectUrl();
    imageSrcRef.current = null;
    snapshotRef.current = null;
    clearOverlayCanvas();
    setImageSrc(null);
    setImageDimensions(null);
    setDetections(EMPTY_DETECTIONS);
    setMetrics(null);
    setError(null);
  }, [clearOverlayCanvas, revokeCurrentObjectUrl]);

  useEffect(() => {
    if (snapshotRef.current) {
      drawSnapshot(
        snapshotRef.current,
        selectedDetectionIndex,
        selectedKeypointIndex
      );
    }
  }, [drawSnapshot, selectedDetectionIndex, selectedKeypointIndex]);

  useEffect(() => {
    if (mode === "idle") {
      snapshotRef.current = null;
      clearOverlayCanvas();
    }
  }, [clearOverlayCanvas, mode]);

  useEffect(() => {
    if (isStreaming || !imageSrc || !isModelReady) {
      return;
    }

    const img = imageRef?.current;
    if (!img) return;

    let cancelled = false;
    const scheduleInference = () => {
      if (cancelled) return;
      queueMicrotask(() => {
        if (!cancelled) {
          void executeImageInference();
        }
      });
    };

    if (img.complete && img.naturalWidth > 0) {
      scheduleInference();
      return () => {
        cancelled = true;
      };
    }

    img.addEventListener("load", scheduleInference, { once: true });
    return () => {
      cancelled = true;
      img.removeEventListener("load", scheduleInference);
    };
  }, [
    config.iouThreshold,
    config.scoreThreshold,
    executeImageInference,
    imageRef,
    imageSrc,
    isModelReady,
    isStreaming,
    readyAccelerator,
    readyInputHeight,
    readyInputWidth,
    readyModelId,
  ]);

  useEffect(() => {
    if (
      !isStreaming ||
      !isModelReady ||
      readyInputWidth <= 0 ||
      readyInputHeight <= 0
    ) {
      return;
    }

    let cancelled = false;
    let rafId = 0;
    let lastRecordedVideoTime = -1;
    const client = getLiteRtClient();

    snapshotRef.current = null;
    clearOverlayCanvas();

    const step = () => {
      if (cancelled) return;
      rafId = requestAnimationFrame(step);

      if (busyRef.current) return;

      const video = videoRef.current;
      if (
        !video ||
        video.paused ||
        video.ended ||
        video.readyState < HTMLMediaElement.HAVE_CURRENT_DATA ||
        video.videoWidth === 0 ||
        video.videoHeight === 0
      ) {
        return;
      }

      const isRecordedVideo = video.srcObject === null;
      if (isRecordedVideo && video.currentTime === lastRecordedVideoTime) {
        return;
      }

      const overlayWidth = video.videoWidth;
      const overlayHeight = video.videoHeight;
      const rgbaBuffer = captureSourceRgba(
        video,
        readyInputWidth,
        readyInputHeight
      );
      if (!rgbaBuffer) return;

      if (isRecordedVideo) {
        lastRecordedVideoTime = video.currentTime;
      }

      busyRef.current = true;

      void client
        .infer({
          rgbaBuffer,
          srcWidth: readyInputWidth,
          srcHeight: readyInputHeight,
          overlayWidth,
          overlayHeight,
          config: configRef.current,
        })
        .then(({ result, originalBuffer }) => {
          if (originalBuffer.byteLength > 0) {
            recycledBufferRef.current = originalBuffer;
          }
          busyRef.current = false;

          if (cancelled || !mountedRef.current) return;

          const snapshot: OverlaySnapshot = {
            detections: result.detections,
            maskPixels: result.maskPixels,
            maskWidth: result.maskWidth,
            maskHeight: result.maskHeight,
            width: overlayWidth,
            height: overlayHeight,
          };

          snapshotRef.current = snapshot;
          onDetectionsRef.current?.(result);
          drawSnapshot(
            snapshot,
            selectedDetectionIndexRef.current,
            selectedKeypointIndexRef.current
          );
          onFrameCompleteRef.current?.();
          setDetections(result.detections);
          setMetrics(result.metrics);
          setError(null);
        })
        .catch((err: unknown) => {
          if (err instanceof InferError && err.originalBuffer.byteLength > 0) {
            recycledBufferRef.current = err.originalBuffer;
          }
          busyRef.current = false;

          if (
            cancelled ||
            !mountedRef.current ||
            (err instanceof InferError && err.aborted)
          ) {
            return;
          }
          setError(formatInferenceError(err));
        });
    };

    rafId = requestAnimationFrame(step);

    return () => {
      cancelled = true;
      cancelAnimationFrame(rafId);
    };
  }, [
    captureSourceRgba,
    clearOverlayCanvas,
    drawSnapshot,
    isModelReady,
    isStreaming,
    readyAccelerator,
    readyInputHeight,
    readyInputWidth,
    readyModelId,
    videoRef,
  ]);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
      revokeCurrentObjectUrl();
    };
  }, [revokeCurrentObjectUrl]);

  const saveCompositeImage = useCallback((): boolean => {
    if (typeof document === "undefined") return false;

    let source: HTMLImageElement | HTMLVideoElement | null = null;
    let width = 0;
    let height = 0;

    if (
      isStreamingRef.current &&
      videoRef.current &&
      videoRef.current.videoWidth > 0 &&
      videoRef.current.videoHeight > 0
    ) {
      source = videoRef.current;
      width = videoRef.current.videoWidth;
      height = videoRef.current.videoHeight;
    } else if (
      imageRef?.current &&
      imageRef.current.complete &&
      imageRef.current.naturalWidth > 0 &&
      imageRef.current.naturalHeight > 0
    ) {
      source = imageRef.current;
      width = imageRef.current.naturalWidth;
      height = imageRef.current.naturalHeight;
    }

    if (!source || width <= 0 || height <= 0) {
      return false;
    }

    const offscreen = document.createElement("canvas");
    offscreen.width = width;
    offscreen.height = height;
    const ctx = offscreen.getContext("2d");
    if (!ctx) return false;

    ctx.drawImage(source, 0, 0, width, height);

    const overlay = canvasRef.current;
    if (overlay && overlay.width > 0 && overlay.height > 0) {
      ctx.drawImage(overlay, 0, 0, width, height);
    }

    const timestamp = new Date()
      .toISOString()
      .replace(/[:.]/g, "-");
    const filename = `yolo11-litert-result-${timestamp}.png`;

    offscreen.toBlob((blob) => {
      if (!blob) return;
      const downloadUrl = URL.createObjectURL(blob);
      const anchor = document.createElement("a");
      anchor.href = downloadUrl;
      anchor.download = filename;
      document.body.appendChild(anchor);
      anchor.click();
      anchor.remove();
      setTimeout(() => {
        URL.revokeObjectURL(downloadUrl);
      }, 1000);
    }, "image/png");

    return true;
  }, [canvasRef, imageRef, videoRef]);

  return {
    mode,
    imageSrc,
    imageDimensions,
    detections: mode === "idle" ? EMPTY_DETECTIONS : detections,
    metrics: mode === "idle" ? null : metrics,
    isProcessing: mode === "image" ? isProcessing : false,
    error: mode === "idle" ? null : error,
    loadImageFile,
    loadImageUrl,
    clearImage,
    runImageInference: executeImageInference,
    redrawOverlay,
    saveCompositeImage,
  };
}
