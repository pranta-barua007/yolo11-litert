export interface UltralyticsMetadata {
  names?: string[];
  task?: string;
  imgsz?: [number, number];
}

const EOCD_SIGNATURE = 0x06054b50;
const CD_SIGNATURE = 0x02014b50;
const LOCAL_HEADER_SIGNATURE = 0x04034b50;
const EOCD_MIN_SIZE = 22;
const MAX_ZIP_COMMENT = 65535;
const MAX_ENTRIES = 4096;
const MAX_METADATA_BYTES = 2 * 1024 * 1024;
const METADATA_FILENAMES = new Set(["metadata.json", "temp_meta.txt"]);

interface ZipEntryRef {
  name: string;
  compressionMethod: number;
  compressedSize: number;
  uncompressedSize: number;
  localHeaderOffset: number;
}

function findEocdOffset(bytes: Uint8Array, view: DataView): number {
  if (bytes.length < EOCD_MIN_SIZE) return -1;
  const minPos = Math.max(0, bytes.length - EOCD_MIN_SIZE - MAX_ZIP_COMMENT);
  for (let pos = bytes.length - EOCD_MIN_SIZE; pos >= minPos; pos--) {
    if (view.getUint32(pos, true) === EOCD_SIGNATURE) {
      const commentLen = view.getUint16(pos + 20, true);
      if (pos + EOCD_MIN_SIZE + commentLen === bytes.length) {
        return pos;
      }
    }
  }
  return -1;
}

function isSafeEntryName(name: string): boolean {
  return (
    name.length > 0 &&
    !name.includes("..") &&
    !name.startsWith("/") &&
    !name.includes("\\")
  );
}

async function inflateRawBounded(
  compressed: Uint8Array,
  maxBytes: number
): Promise<Uint8Array | null> {
  if (typeof DecompressionStream === "undefined") {
    return null;
  }

  const stream = new DecompressionStream("deflate-raw");
  const writer = stream.writable.getWriter();
  const reader = stream.readable.getReader();

  const writePromise = writer
    .write(
      compressed.slice().buffer as ArrayBuffer
    )
    .then(() => writer.close())
    .catch(() => {});

  const chunks: Uint8Array[] = [];
  let total = 0;

  try {
    while (true) {
      const { value, done } = await reader.read();
      if (done) break;
      if (value) {
        total += value.byteLength;
        if (total > maxBytes) {
          await reader.cancel();
          return null;
        }
        chunks.push(value);
      }
    }
  } catch {
    return null;
  } finally {
    await writePromise;
  }

  const output = new Uint8Array(total);
  let offset = 0;
  for (const chunk of chunks) {
    output.set(chunk, offset);
    offset += chunk.byteLength;
  }
  return output;
}

function parseNamesField(rawNames: unknown): string[] | undefined {
  if (Array.isArray(rawNames)) {
    const names = rawNames.filter(
      (item): item is string => typeof item === "string" && item.length > 0
    );
    return names.length === rawNames.length && names.length > 0
      ? names
      : undefined;
  }

  if (rawNames && typeof rawNames === "object") {
    const entries = Object.entries(rawNames as Record<string, unknown>);
    if (entries.length === 0) return undefined;

    const indexed: Array<{ index: number; label: string }> = [];
    for (const [key, value] of entries) {
      const idx = Number(key);
      if (
        !Number.isInteger(idx) ||
        idx < 0 ||
        typeof value !== "string" ||
        value.length === 0
      ) {
        return undefined;
      }
      indexed.push({ index: idx, label: value });
    }

    indexed.sort((a, b) => a.index - b.index);
    return indexed.map((entry) => entry.label);
  }

  return undefined;
}

function parseImgszField(rawImgsz: unknown): [number, number] | undefined {
  if (
    typeof rawImgsz === "number" &&
    Number.isInteger(rawImgsz) &&
    rawImgsz > 0
  ) {
    return [rawImgsz, rawImgsz];
  }

  if (
    Array.isArray(rawImgsz) &&
    rawImgsz.length === 2 &&
    Number.isInteger(rawImgsz[0]) &&
    Number.isInteger(rawImgsz[1]) &&
    rawImgsz[0] > 0 &&
    rawImgsz[1] > 0
  ) {
    return [rawImgsz[0], rawImgsz[1]];
  }

  return undefined;
}

function parseMetadataJson(text: string): UltralyticsMetadata | null {
  let parsed: unknown;
  try {
    parsed = JSON.parse(text);
  } catch {
    return null;
  }

  if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
    return null;
  }

  const record = parsed as Record<string, unknown>;
  const result: UltralyticsMetadata = {};

  const names = parseNamesField(record.names);
  if (names) {
    result.names = names;
  }

  if (typeof record.task === "string" && record.task.trim().length > 0) {
    result.task = record.task.trim();
  }

  const imgsz = parseImgszField(record.imgsz);
  if (imgsz) {
    result.imgsz = imgsz;
  }

  if (!result.names && !result.task && !result.imgsz) {
    return null;
  }

  return result;
}

export async function extractUltralyticsMetadata(
  bytes: Uint8Array
): Promise<UltralyticsMetadata | null> {
  if (bytes.byteLength < EOCD_MIN_SIZE) return null;

  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const eocdPos = findEocdOffset(bytes, view);
  if (eocdPos === -1) return null;

  const entryCount = view.getUint16(eocdPos + 10, true);
  const cdSize = view.getUint32(eocdPos + 12, true);
  const cdOffset = view.getUint32(eocdPos + 16, true);

  if (entryCount === 0 || entryCount > MAX_ENTRIES) return null;

  const actualCdPos = eocdPos - cdSize;
  const baseOffset = actualCdPos - cdOffset;
  if (actualCdPos < 0 || baseOffset < 0) return null;

  const decoder = new TextDecoder("utf-8", { fatal: false });
  const candidates: ZipEntryRef[] = [];
  let cursor = actualCdPos;

  for (let i = 0; i < entryCount; i++) {
    if (cursor + 46 > eocdPos) return null;
    if (view.getUint32(cursor, true) !== CD_SIGNATURE) return null;

    const compressionMethod = view.getUint16(cursor + 10, true);
    const compressedSize = view.getUint32(cursor + 20, true);
    const uncompressedSize = view.getUint32(cursor + 24, true);
    const nameLen = view.getUint16(cursor + 28, true);
    const extraLen = view.getUint16(cursor + 30, true);
    const commentLen = view.getUint16(cursor + 32, true);
    const localHeaderOffset = view.getUint32(cursor + 42, true);

    const nextCursor = cursor + 46 + nameLen + extraLen + commentLen;
    if (nextCursor > eocdPos) return null;

    const name = decoder.decode(
      bytes.subarray(cursor + 46, cursor + 46 + nameLen)
    );

    if (isSafeEntryName(name) && METADATA_FILENAMES.has(name)) {
      candidates.push({
        name,
        compressionMethod,
        compressedSize,
        uncompressedSize,
        localHeaderOffset,
      });
    }

    cursor = nextCursor;
  }

  candidates.sort((a, b) =>
    a.name === "metadata.json" ? -1 : b.name === "metadata.json" ? 1 : 0
  );

  for (const entry of candidates) {
    if (
      entry.uncompressedSize > MAX_METADATA_BYTES ||
      entry.compressedSize > MAX_METADATA_BYTES
    ) {
      continue;
    }

    const localPos = baseOffset + entry.localHeaderOffset;
    if (localPos < 0 || localPos + 30 > actualCdPos) continue;
    if (view.getUint32(localPos, true) !== LOCAL_HEADER_SIGNATURE) continue;

    const localNameLen = view.getUint16(localPos + 26, true);
    const localExtraLen = view.getUint16(localPos + 28, true);
    const dataStart = localPos + 30 + localNameLen + localExtraLen;
    const dataEnd = dataStart + entry.compressedSize;
    if (dataEnd > actualCdPos) continue;

    const payload = bytes.subarray(dataStart, dataEnd);
    let rawBytes: Uint8Array | null = null;

    if (entry.compressionMethod === 0) {
      rawBytes = payload;
    } else if (entry.compressionMethod === 8) {
      rawBytes = await inflateRawBounded(payload, MAX_METADATA_BYTES);
    }

    if (!rawBytes) continue;

    const parsed = parseMetadataJson(decoder.decode(rawBytes));
    if (parsed) {
      return parsed;
    }
  }

  return null;
}
