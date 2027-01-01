export interface WakeLockController {
  readonly supported: boolean;
  setActive(active: boolean): void;
  dispose(): void;
}

export function isWakeLockSupported(): boolean {
  return (
    typeof navigator !== "undefined" &&
    "wakeLock" in navigator &&
    typeof navigator.wakeLock?.request === "function"
  );
}

function isExpectedWakeLockError(error: unknown): boolean {
  return (
    error instanceof DOMException &&
    (error.name === "NotAllowedError" ||
      error.name === "AbortError" ||
      error.name === "InvalidStateError")
  );
}

async function releaseSentinelSafely(
  target: WakeLockSentinel
): Promise<void> {
  if (target.released) {
    return;
  }

  try {
    await target.release();
  } catch (error: unknown) {
    if (isExpectedWakeLockError(error)) {
      return;
    }
    throw error;
  }
}

export function createWakeLockController(): WakeLockController {
  const supported = isWakeLockSupported();
  if (!supported) {
    return {
      supported: false,
      setActive() {},
      dispose() {},
    };
  }

  let active = false;
  let disposed = false;
  let generation = 0;
  let pendingGeneration: number | null = null;
  let sentinel: WakeLockSentinel | null = null;
  let sentinelReleaseListener: (() => void) | null = null;
  let listeningVisibility = false;

  function detachSentinelListener(target: WakeLockSentinel): void {
    if (sentinelReleaseListener !== null) {
      target.removeEventListener("release", sentinelReleaseListener);
    }
    sentinelReleaseListener = null;
  }

  function releaseHeldSentinel(): void {
    if (sentinel === null) {
      return;
    }

    const current = sentinel;
    sentinel = null;
    detachSentinelListener(current);
    void releaseSentinelSafely(current);
  }

  async function requestLock(): Promise<void> {
    if (disposed || !active) {
      return;
    }

    if (sentinel !== null && !sentinel.released) {
      return;
    }

    if (
      typeof document !== "undefined" &&
      document.visibilityState === "hidden"
    ) {
      return;
    }

    if (pendingGeneration === generation) {
      return;
    }

    const requestGeneration = generation;
    pendingGeneration = requestGeneration;

    try {
      const acquired = await navigator.wakeLock.request("screen");
      if (disposed || !active || requestGeneration !== generation) {
        await releaseSentinelSafely(acquired);
        return;
      }

      sentinel = acquired;
      const handleSentinelRelease = () => {
        if (sentinel === acquired) {
          detachSentinelListener(acquired);
          sentinel = null;
        }
      };
      sentinelReleaseListener = handleSentinelRelease;
      acquired.addEventListener("release", handleSentinelRelease);
    } catch (error: unknown) {
      if (isExpectedWakeLockError(error)) {
        return;
      }
      throw error;
    } finally {
      if (pendingGeneration === requestGeneration) {
        pendingGeneration = null;
      }
    }
  }

  function handleVisibilityChange(): void {
    if (disposed || !active) {
      return;
    }

    if (
      typeof document !== "undefined" &&
      document.visibilityState === "visible"
    ) {
      if (sentinel !== null && sentinel.released) {
        detachSentinelListener(sentinel);
        sentinel = null;
      }

      if (sentinel === null) {
        void requestLock();
      }
    }
  }

  function attachVisibilityListener(): void {
    if (listeningVisibility || typeof document === "undefined") {
      return;
    }

    document.addEventListener("visibilitychange", handleVisibilityChange);
    listeningVisibility = true;
  }

  function detachVisibilityListener(): void {
    if (!listeningVisibility || typeof document === "undefined") {
      return;
    }

    document.removeEventListener("visibilitychange", handleVisibilityChange);
    listeningVisibility = false;
  }

  function setActive(nextActive: boolean): void {
    if (disposed) {
      return;
    }

    if (nextActive) {
      active = true;
      attachVisibilityListener();
      void requestLock();
      return;
    }

    active = false;
    generation += 1;
    pendingGeneration = null;
    detachVisibilityListener();
    releaseHeldSentinel();
  }

  function dispose(): void {
    if (disposed) {
      return;
    }

    disposed = true;
    active = false;
    generation += 1;
    pendingGeneration = null;
    detachVisibilityListener();
    releaseHeldSentinel();
  }

  return {
    supported: true,
    setActive,
    dispose,
  };
}
