import type { TensorLayout } from "./types";

const INV_255 = 1 / 255;

export function rgbaToFloatTensor(
  rgba: Uint8ClampedArray | Uint8Array,
  srcWidth: number,
  srcHeight: number,
  dstWidth: number,
  dstHeight: number,
  layout: TensorLayout,
  out?: Float32Array
): Float32Array {
  if (
    !Number.isInteger(srcWidth) ||
    !Number.isInteger(srcHeight) ||
    !Number.isInteger(dstWidth) ||
    !Number.isInteger(dstHeight) ||
    srcWidth <= 0 ||
    srcHeight <= 0 ||
    dstWidth <= 0 ||
    dstHeight <= 0
  ) {
    throw new RangeError(
      `Invalid dimensions (${srcWidth}x${srcHeight} -> ${dstWidth}x${dstHeight}): all dimensions must be positive integers.`
    );
  }

  const requiredInputLen = srcWidth * srcHeight * 4;
  if (rgba.length < requiredInputLen) {
    throw new RangeError(
      `RGBA buffer length ${rgba.length} is smaller than expected ${requiredInputLen}.`
    );
  }

  const pixelCount = dstWidth * dstHeight;
  const requiredOutputLen = pixelCount * 3;
  if (out && out.length < requiredOutputLen) {
    throw new RangeError(
      `Output buffer length ${out.length} is smaller than expected ${requiredOutputLen}.`
    );
  }

  const target = out ?? new Float32Array(requiredOutputLen);

  if (srcWidth === dstWidth && srcHeight === dstHeight) {
    if (layout === "nhwc") {
      for (let p = 0, s = 0, d = 0; p < pixelCount; p++, s += 4, d += 3) {
        target[d] = rgba[s] * INV_255;
        target[d + 1] = rgba[s + 1] * INV_255;
        target[d + 2] = rgba[s + 2] * INV_255;
      }
      return target;
    }

    const gOffset = pixelCount;
    const bOffset = pixelCount * 2;
    for (let p = 0, s = 0; p < pixelCount; p++, s += 4) {
      target[p] = rgba[s] * INV_255;
      target[gOffset + p] = rgba[s + 1] * INV_255;
      target[bOffset + p] = rgba[s + 2] * INV_255;
    }
    return target;
  }

  const scaleX = srcWidth / dstWidth;
  const scaleY = srcHeight / dstHeight;
  const maxSrcX = srcWidth - 1;
  const maxSrcY = srcHeight - 1;

  const x0Table = new Int32Array(dstWidth);
  const x1Table = new Int32Array(dstWidth);
  const fxTable = new Float32Array(dstWidth);

  for (let dx = 0; dx < dstWidth; dx++) {
    const sx = Math.min(maxSrcX, Math.max(0, (dx + 0.5) * scaleX - 0.5));
    const x0 = Math.floor(sx);
    x0Table[dx] = x0;
    x1Table[dx] = Math.min(x0 + 1, maxSrcX);
    fxTable[dx] = sx - x0;
  }

  const gOffset = pixelCount;
  const bOffset = pixelCount * 2;

  for (let dy = 0; dy < dstHeight; dy++) {
    const sy = Math.min(maxSrcY, Math.max(0, (dy + 0.5) * scaleY - 0.5));
    const y0 = Math.floor(sy);
    const y1 = Math.min(y0 + 1, maxSrcY);
    const fy = sy - y0;
    const iy = 1 - fy;

    const row0 = y0 * srcWidth;
    const row1 = y1 * srcWidth;
    const dstRow = dy * dstWidth;

    if (layout === "nhwc") {
      for (let dx = 0; dx < dstWidth; dx++) {
        const x0 = x0Table[dx];
        const x1 = x1Table[dx];
        const fx = fxTable[dx];
        const ix = 1 - fx;

        const w00 = iy * ix;
        const w01 = iy * fx;
        const w10 = fy * ix;
        const w11 = fy * fx;

        const o00 = (row0 + x0) * 4;
        const o01 = (row0 + x1) * 4;
        const o10 = (row1 + x0) * 4;
        const o11 = (row1 + x1) * 4;

        const d = (dstRow + dx) * 3;
        target[d] =
          (rgba[o00] * w00 +
            rgba[o01] * w01 +
            rgba[o10] * w10 +
            rgba[o11] * w11) *
          INV_255;
        target[d + 1] =
          (rgba[o00 + 1] * w00 +
            rgba[o01 + 1] * w01 +
            rgba[o10 + 1] * w10 +
            rgba[o11 + 1] * w11) *
          INV_255;
        target[d + 2] =
          (rgba[o00 + 2] * w00 +
            rgba[o01 + 2] * w01 +
            rgba[o10 + 2] * w10 +
            rgba[o11 + 2] * w11) *
          INV_255;
      }
    } else {
      for (let dx = 0; dx < dstWidth; dx++) {
        const x0 = x0Table[dx];
        const x1 = x1Table[dx];
        const fx = fxTable[dx];
        const ix = 1 - fx;

        const w00 = iy * ix;
        const w01 = iy * fx;
        const w10 = fy * ix;
        const w11 = fy * fx;

        const o00 = (row0 + x0) * 4;
        const o01 = (row0 + x1) * 4;
        const o10 = (row1 + x0) * 4;
        const o11 = (row1 + x1) * 4;

        const p = dstRow + dx;
        target[p] =
          (rgba[o00] * w00 +
            rgba[o01] * w01 +
            rgba[o10] * w10 +
            rgba[o11] * w11) *
          INV_255;
        target[gOffset + p] =
          (rgba[o00 + 1] * w00 +
            rgba[o01 + 1] * w01 +
            rgba[o10 + 1] * w10 +
            rgba[o11 + 1] * w11) *
          INV_255;
        target[bOffset + p] =
          (rgba[o00 + 2] * w00 +
            rgba[o01 + 2] * w01 +
            rgba[o10 + 2] * w10 +
            rgba[o11 + 2] * w11) *
          INV_255;
      }
    }
  }

  return target;
}
