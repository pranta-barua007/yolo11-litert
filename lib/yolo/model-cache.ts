import { CUSTOM_MODELS_STORAGE_KEY, MODEL_CACHE_NAME } from "./constants";
import type {
  CustomModelDefinition,
  ModelCapability,
  ModelDefinition,
} from "./types";

const VALID_CAPABILITIES = new Set<ModelCapability>(["D", "S", "P", "Q"]);

function hasCacheApi(): boolean {
  return typeof caches !== "undefined" && typeof caches.open === "function";
}

function hasLocalStorage(): boolean {
  return (
    typeof window !== "undefined" && typeof window.localStorage !== "undefined"
  );
}

export async function getCachedModelBytes(
  key: string
): Promise<ArrayBuffer | null> {
  if (!hasCacheApi()) return null;

  try {
    const cache = await caches.open(MODEL_CACHE_NAME);
    const response = await cache.match(key);
    if (!response) return null;
    return await response.arrayBuffer();
  } catch {
    return null;
  }
}

export async function putCachedModelBytes(
  key: string,
  bytes: ArrayBuffer | Uint8Array
): Promise<void> {
  if (!hasCacheApi()) return;

  const buffer =
    bytes instanceof Uint8Array
      ? bytes.slice().buffer
      : bytes.slice(0);

  try {
    const cache = await caches.open(MODEL_CACHE_NAME);
    const response = new Response(buffer, {
      headers: { "Content-Type": "application/octet-stream" },
    });
    await cache.put(key, response);
  } catch {
    return;
  }
}

export async function deleteCachedModelBytes(key: string): Promise<boolean> {
  if (!hasCacheApi()) return false;

  try {
    const cache = await caches.open(MODEL_CACHE_NAME);
    return await cache.delete(key);
  } catch {
    return false;
  }
}

export interface FetchModelBytesOptions {
  model: ModelDefinition;
  forceReload?: boolean;
  signal?: AbortSignal;
  onStatus?: (message: string) => void;
}

export async function fetchModelBytesWithCache(
  options: FetchModelBytesOptions
): Promise<{ bytes: ArrayBuffer; fromCache: boolean }> {
  const { model, forceReload = false, signal, onStatus } = options;

  if (model.source === "custom") {
    onStatus?.(`Loading ${model.label} from local cache...`);
    const cached = await getCachedModelBytes(model.cacheKey);
    if (!cached) {
      throw new Error(
        `Cached bytes for custom model "${model.label}" are missing. Upload the .tflite file again.`
      );
    }
    return { bytes: cached, fromCache: true };
  }

  if (forceReload) {
    await deleteCachedModelBytes(model.url);
  } else {
    const cached = await getCachedModelBytes(model.url);
    if (cached) {
      onStatus?.(`Loaded ${model.label} from cache.`);
      return { bytes: cached, fromCache: true };
    }
  }

  onStatus?.(`Downloading ${model.label}...`);
  const response = await fetch(model.url, {
    cache: forceReload ? "reload" : "default",
    signal,
  });

  if (!response.ok) {
    throw new Error(
      `Failed to fetch model "${model.label}" (${response.status} ${response.statusText}).`
    );
  }

  const bytes = await response.arrayBuffer();
  await putCachedModelBytes(model.url, bytes);
  return { bytes, fromCache: false };
}

function isCustomModelDefinition(value: unknown): value is CustomModelDefinition {
  if (!value || typeof value !== "object" || Array.isArray(value)) {
    return false;
  }

  const candidate = value as Record<string, unknown>;
  if (
    candidate.source !== "custom" ||
    typeof candidate.id !== "string" ||
    candidate.id.length === 0 ||
    typeof candidate.name !== "string" ||
    candidate.name.length === 0 ||
    typeof candidate.label !== "string" ||
    candidate.label.length === 0 ||
    typeof candidate.description !== "string" ||
    typeof candidate.cacheKey !== "string" ||
    candidate.cacheKey.length === 0 ||
    !Array.isArray(candidate.classes) ||
    !Array.isArray(candidate.capabilities)
  ) {
    return false;
  }

  if (
    candidate.sizeHint !== undefined &&
    typeof candidate.sizeHint !== "string"
  ) {
    return false;
  }

  const validClasses = candidate.classes.every(
    (entry) => typeof entry === "string" && entry.length > 0
  );
  const validCapabilities = candidate.capabilities.every(
    (entry): entry is ModelCapability =>
      typeof entry === "string" &&
      VALID_CAPABILITIES.has(entry as ModelCapability)
  );

  return validClasses && validCapabilities;
}

export function loadCustomModels(): CustomModelDefinition[] {
  if (!hasLocalStorage()) return [];

  try {
    const raw = window.localStorage.getItem(CUSTOM_MODELS_STORAGE_KEY);
    if (!raw) return [];
    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.filter(isCustomModelDefinition);
  } catch {
    return [];
  }
}

export function saveCustomModels(
  models: readonly CustomModelDefinition[]
): void {
  if (!hasLocalStorage()) return;

  try {
    window.localStorage.setItem(
      CUSTOM_MODELS_STORAGE_KEY,
      JSON.stringify(models)
    );
  } catch {
    return;
  }
}
