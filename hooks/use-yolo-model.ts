"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  type LiteRtExecutionMode,
  getLiteRtClient,
} from "@/lib/litert/client";
import type { ValidatedModelInfo } from "@/lib/litert/protocol";
import {
  BUILT_IN_MODELS,
  DEFAULT_MODEL_ID,
  findModelById,
} from "@/lib/yolo/catalog";
import {
  deleteCachedModelBytes,
  loadCustomModels,
  putCachedModelBytes,
  saveCustomModels,
} from "@/lib/yolo/model-cache";
import type {
  Accelerator,
  BuiltInModelId,
  CustomModelDefinition,
  ModelCapability,
  ModelDefinition,
  ModelRuntimeState,
} from "@/lib/yolo/types";

export interface UseYoloModelOptions {
  fixedModelId?: BuiltInModelId;
  initialModelId?: string;
}

export interface AddCustomModelInput {
  name: string;
  description?: string;
  bytes: ArrayBuffer | Uint8Array;
  classes: readonly string[];
  capabilities: readonly ModelCapability[];
  sizeHint?: string;
}

export interface UseYoloModelResult {
  models: readonly ModelDefinition[];
  activeModel: ModelDefinition;
  selectedModelId: string;
  accelerator: Accelerator;
  runtimeState: ModelRuntimeState;
  webgpuAvailable: boolean | null;
  executionMode: LiteRtExecutionMode;
  selectModel: (modelId: string) => void;
  selectAccelerator: (accelerator: Accelerator) => void;
  reloadModel: () => void;
  addCustomModel: (input: AddCustomModelInput) => Promise<CustomModelDefinition>;
  removeCustomModel: (modelId: string) => Promise<void>;
  validateCustomModel: (
    bytes: ArrayBuffer | Uint8Array,
    classes?: readonly string[]
  ) => Promise<ValidatedModelInfo>;
}

let webGpuSupportPromise: Promise<boolean> | null = null;

function detectWebGpuSupport(): Promise<boolean> {
  if (typeof navigator === "undefined") {
    return Promise.resolve(false);
  }
  const nav = navigator as Navigator & {
    gpu?: { requestAdapter: () => Promise<unknown | null> };
  };
  if (!nav.gpu || typeof nav.gpu.requestAdapter !== "function") {
    return Promise.resolve(false);
  }
  if (!webGpuSupportPromise) {
    webGpuSupportPromise = nav.gpu
      .requestAdapter()
      .then((adapter) => adapter !== null)
      .catch(() => false);
  }
  return webGpuSupportPromise;
}

function createCustomModelId(): string {
  if (
    typeof crypto !== "undefined" &&
    typeof crypto.randomUUID === "function"
  ) {
    return `custom-${crypto.randomUUID()}`;
  }
  return `custom-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
}

function formatByteSize(byteLength: number): string {
  const mb = byteLength / (1024 * 1024);
  if (mb >= 1) {
    return `${mb.toFixed(1)} MB`;
  }
  return `${Math.max(1, Math.round(byteLength / 1024))} KB`;
}

export function useYoloModel(
  options: UseYoloModelOptions = {}
): UseYoloModelResult {
  const { fixedModelId, initialModelId } = options;
  const defaultModelId = fixedModelId ?? initialModelId ?? DEFAULT_MODEL_ID;

  const [customModels, setCustomModels] = useState<CustomModelDefinition[]>([]);
  const [selectedModelId, setSelectedModelId] = useState<string>(defaultModelId);
  const [accelerator, setAccelerator] = useState<Accelerator>("webgpu");
  const [webgpuAvailable, setWebgpuAvailable] = useState<boolean | null>(null);
  const [runtimeState, setRuntimeState] = useState<ModelRuntimeState>({
    status: "idle",
  });
  const [executionMode, setExecutionMode] =
    useState<LiteRtExecutionMode>("worker");
  const [hydrated, setHydrated] = useState(false);
  const [reloadNonce, setReloadNonce] = useState(0);

  const effectiveModelId = fixedModelId ?? selectedModelId;

  const models = useMemo<readonly ModelDefinition[]>(
    () => [...BUILT_IN_MODELS, ...customModels],
    [customModels]
  );

  const activeModel = useMemo<ModelDefinition>(
    () =>
      findModelById(effectiveModelId, customModels) ??
      findModelById(DEFAULT_MODEL_ID) ??
      BUILT_IN_MODELS[0],
    [effectiveModelId, customModels]
  );

  const customModelsRef = useRef<CustomModelDefinition[]>(customModels);
  const activeModelRef = useRef<ModelDefinition>(activeModel);
  const selectedModelIdRef = useRef<string>(effectiveModelId);
  const webgpuAvailableRef = useRef<boolean | null>(webgpuAvailable);
  const pendingForceReloadRef = useRef(false);

  useEffect(() => {
    customModelsRef.current = customModels;
  }, [customModels]);

  useEffect(() => {
    activeModelRef.current = activeModel;
  }, [activeModel]);

  useEffect(() => {
    selectedModelIdRef.current = effectiveModelId;
  }, [effectiveModelId]);

  useEffect(() => {
    webgpuAvailableRef.current = webgpuAvailable;
  }, [webgpuAvailable]);

  useEffect(() => {
    let cancelled = false;
    const client = getLiteRtClient();

    const unsubscribe = client.subscribeRuntimeState((nextState) => {
      if (!cancelled) {
        setRuntimeState(nextState);
        setExecutionMode(client.getExecutionMode());
      }
    });

    const bootstrap = async () => {
      const storedCustom = loadCustomModels();
      const hasWebGpu = await detectWebGpuSupport();
      if (cancelled) return;

      const currentState = client.getRuntimeState();
      const initialAccelerator: Accelerator =
        !hasWebGpu || client.hasWebGpuRuntimeFailed() ? "wasm" : "webgpu";

      customModelsRef.current = storedCustom;
      webgpuAvailableRef.current = hasWebGpu;

      setCustomModels(storedCustom);
      setWebgpuAvailable(hasWebGpu);
      setAccelerator(initialAccelerator);
      setRuntimeState(currentState);
      setExecutionMode(client.getExecutionMode());
      setHydrated(true);
    };

    void bootstrap();

    return () => {
      cancelled = true;
      unsubscribe();
    };
  }, []);

  useEffect(() => {
    if (!hydrated) return;

    let cancelled = false;
    const client = getLiteRtClient();
    const forceReload =
      pendingForceReloadRef.current && activeModel.source === "builtin";
    pendingForceReloadRef.current = false;

    void client
      .loadModel({
        model: activeModel,
        accelerator,
        forceReload,
      })
      .then((outcome) => {
        if (cancelled) return;
        setRuntimeState(outcome.state);
        setExecutionMode(client.getExecutionMode());
        if (outcome.fellBackToWasm) {
          setAccelerator("wasm");
        }
      });

    return () => {
      cancelled = true;
    };
  }, [hydrated, activeModel, accelerator, reloadNonce]);

  const selectModel = useCallback(
    (modelId: string) => {
      if (fixedModelId) return;
      selectedModelIdRef.current = modelId;
      setSelectedModelId(modelId);
    },
    [fixedModelId]
  );

  const selectAccelerator = useCallback((nextAccelerator: Accelerator) => {
    if (nextAccelerator === "webgpu" && webgpuAvailableRef.current === false) {
      return;
    }
    setAccelerator(nextAccelerator);
  }, []);

  const reloadModel = useCallback(() => {
    if (activeModelRef.current.source === "custom") {
      return;
    }
    pendingForceReloadRef.current = true;
    setReloadNonce((prev) => prev + 1);
  }, []);

  const validateCustomModel = useCallback(
    async (
      bytes: ArrayBuffer | Uint8Array,
      classes?: readonly string[]
    ): Promise<ValidatedModelInfo> => {
      const client = getLiteRtClient();
      const validation = await client.validateModel(bytes, classes);
      setExecutionMode(client.getExecutionMode());
      return validation;
    },
    []
  );

  const addCustomModel = useCallback(
    async (input: AddCustomModelInput): Promise<CustomModelDefinition> => {
      const trimmedName = input.name.trim();
      if (!trimmedName) {
        throw new Error("Model name cannot be empty.");
      }

      const id = createCustomModelId();
      const cacheKey = `/custom-models/${id}.tflite`;
      await putCachedModelBytes(cacheKey, input.bytes);

      const cleanedClasses = input.classes
        .map((entry) => entry.trim())
        .filter((entry) => entry.length > 0);
      const capabilities: ModelCapability[] =
        input.capabilities.length > 0 ? [...input.capabilities] : ["D"];

      const definition: CustomModelDefinition = {
        source: "custom",
        id,
        name: trimmedName,
        label: trimmedName,
        description:
          input.description?.trim() ||
          `Custom uploaded TFLite model (${cleanedClasses.length} classes).`,
        classes: cleanedClasses.length > 0 ? cleanedClasses : ["object"],
        capabilities,
        sizeHint: input.sizeHint ?? formatByteSize(input.bytes.byteLength),
        cacheKey,
      };

      const nextCustomModels = [...customModelsRef.current, definition];
      customModelsRef.current = nextCustomModels;
      setCustomModels(nextCustomModels);
      saveCustomModels(nextCustomModels);

      if (!fixedModelId) {
        selectedModelIdRef.current = id;
        setSelectedModelId(id);
      }

      return definition;
    },
    [fixedModelId]
  );

  const removeCustomModel = useCallback(
    async (modelId: string): Promise<void> => {
      const target = customModelsRef.current.find(
        (model) => model.id === modelId
      );
      if (!target) return;

      const nextCustomModels = customModelsRef.current.filter(
        (model) => model.id !== modelId
      );
      customModelsRef.current = nextCustomModels;
      setCustomModels(nextCustomModels);
      saveCustomModels(nextCustomModels);

      if (!fixedModelId && selectedModelIdRef.current === modelId) {
        selectedModelIdRef.current = DEFAULT_MODEL_ID;
        setSelectedModelId(DEFAULT_MODEL_ID);
      }

      await deleteCachedModelBytes(target.cacheKey);
    },
    [fixedModelId]
  );

  const scopedRuntimeState: ModelRuntimeState =
    runtimeState.status === "idle" || runtimeState.modelId === activeModel.id
      ? runtimeState
      : {
          status: "loading",
          message: `Preparing ${activeModel.label}...`,
          accelerator,
          modelId: activeModel.id,
        };

  return {
    models,
    activeModel,
    selectedModelId: effectiveModelId,
    accelerator,
    runtimeState: scopedRuntimeState,
    webgpuAvailable,
    executionMode,
    selectModel,
    selectAccelerator,
    reloadModel,
    addCustomModel,
    removeCustomModel,
    validateCustomModel,
  };
}
