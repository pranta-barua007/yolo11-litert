"use client";

import { useCallback, useRef, useState } from "react";

const WINDOW_MS = 1000;
const MIN_EMIT_INTERVAL_MS = 120;

export interface UseFpsResult {
  fps: number;
  tick: () => void;
  reset: () => void;
}

export function useFps(): UseFpsResult {
  const [fps, setFps] = useState(0);
  const timestampsRef = useRef<number[]>([]);
  const lastEmitRef = useRef(0);

  const tick = useCallback(() => {
    const now = performance.now();
    const timestamps = timestampsRef.current;
    timestamps.push(now);

    const cutoff = now - WINDOW_MS;
    while (timestamps.length > 0 && timestamps[0] < cutoff) {
      timestamps.shift();
    }

    if (now - lastEmitRef.current < MIN_EMIT_INTERVAL_MS && timestamps.length > 2) {
      return;
    }

    lastEmitRef.current = now;
    if (timestamps.length >= 2) {
      const elapsed = now - timestamps[0];
      const nextFps =
        elapsed >= 200
          ? Math.round(((timestamps.length - 1) * WINDOW_MS) / elapsed)
          : timestamps.length;
      setFps(nextFps);
      return;
    }

    setFps(timestamps.length);
  }, []);

  const reset = useCallback(() => {
    timestampsRef.current = [];
    lastEmitRef.current = 0;
    setFps(0);
  }, []);

  return { fps, tick, reset };
}
