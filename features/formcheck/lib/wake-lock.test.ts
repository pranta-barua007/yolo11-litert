import assert from "node:assert/strict";
import { afterEach, describe, it } from "node:test";
import { createWakeLockController, isWakeLockSupported } from "./wake-lock";

interface MockSentinel extends WakeLockSentinel {
  releaseCount: number;
  triggerExternalRelease: () => void;
}

interface MockDocumentEnv {
  visibilityState: DocumentVisibilityState;
  listenerCount: () => number;
  setVisibility: (next: DocumentVisibilityState) => void;
}

const originalNavigatorDescriptor = Object.getOwnPropertyDescriptor(
  globalThis,
  "navigator"
);
const originalDocumentDescriptor = Object.getOwnPropertyDescriptor(
  globalThis,
  "document"
);

function restoreGlobals(): void {
  if (originalNavigatorDescriptor) {
    Object.defineProperty(globalThis, "navigator", originalNavigatorDescriptor);
  } else {
    Reflect.deleteProperty(globalThis, "navigator");
  }

  if (originalDocumentDescriptor) {
    Object.defineProperty(globalThis, "document", originalDocumentDescriptor);
  } else {
    Reflect.deleteProperty(globalThis, "document");
  }
}

function createMockSentinel(): MockSentinel {
  const releaseListeners = new Set<EventListener>();
  let isReleased = false;
  let releaseCount = 0;

  const sentinel: MockSentinel = {
    type: "screen",
    onrelease: null,
    get released() {
      return isReleased;
    },
    get releaseCount() {
      return releaseCount;
    },
    set releaseCount(value: number) {
      releaseCount = value;
    },
    async release() {
      releaseCount += 1;
      isReleased = true;
    },
    addEventListener(type: string, listener: EventListenerOrEventListenerObject) {
      if (type === "release" && typeof listener === "function") {
        releaseListeners.add(listener);
      }
    },
    removeEventListener(
      type: string,
      listener: EventListenerOrEventListenerObject
    ) {
      if (type === "release" && typeof listener === "function") {
        releaseListeners.delete(listener);
      }
    },
    dispatchEvent() {
      return true;
    },
    triggerExternalRelease() {
      isReleased = true;
      for (const listener of [...releaseListeners]) {
        listener(new Event("release"));
      }
    },
  };

  return sentinel;
}

function installMockEnvironment(
  requestImpl: (type: WakeLockType) => Promise<WakeLockSentinel>
): MockDocumentEnv {
  const visibilityListeners = new Set<EventListener>();
  let visibilityState: DocumentVisibilityState = "visible";

  const mockDocument = {
    get visibilityState() {
      return visibilityState;
    },
    addEventListener(type: string, listener: EventListener) {
      if (type === "visibilitychange") {
        visibilityListeners.add(listener);
      }
    },
    removeEventListener(type: string, listener: EventListener) {
      if (type === "visibilitychange") {
        visibilityListeners.delete(listener);
      }
    },
  };

  Object.defineProperty(globalThis, "document", {
    configurable: true,
    value: mockDocument,
  });

  Object.defineProperty(globalThis, "navigator", {
    configurable: true,
    value: {
      wakeLock: {
        request: requestImpl,
      },
    },
  });

  return {
    get visibilityState() {
      return visibilityState;
    },
    set visibilityState(value: DocumentVisibilityState) {
      visibilityState = value;
    },
    listenerCount() {
      return visibilityListeners.size;
    },
    setVisibility(next: DocumentVisibilityState) {
      visibilityState = next;
      for (const listener of [...visibilityListeners]) {
        listener(new Event("visibilitychange"));
      }
    },
  };
}

function createDeferred<T>(): {
  promise: Promise<T>;
  resolve: (value: T) => void;
} {
  let resolvePromise: (value: T) => void = () => {};
  const promise = new Promise<T>((resolve) => {
    resolvePromise = resolve;
  });
  return { promise, resolve: resolvePromise };
}

function flushMicrotasks(): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, 0));
}

afterEach(() => {
  restoreGlobals();
});

describe("wake-lock", () => {
  it("treats unsupported environments as safe no-ops", () => {
    Object.defineProperty(globalThis, "navigator", {
      configurable: true,
      value: {},
    });

    assert.equal(isWakeLockSupported(), false);

    const controller = createWakeLockController();
    assert.equal(controller.supported, false);

    assert.doesNotThrow(() => {
      controller.setActive(true);
      controller.setActive(false);
      controller.dispose();
    });
  });

  it("acquires once without overlapping concurrent requests and releases on deactivate", async () => {
    const sentinels: MockSentinel[] = [];
    const requestedTypes: WakeLockType[] = [];
    const deferred = createDeferred<WakeLockSentinel>();

    const docEnv = installMockEnvironment((type) => {
      requestedTypes.push(type);
      const next = createMockSentinel();
      sentinels.push(next);
      return deferred.promise;
    });

    assert.equal(isWakeLockSupported(), true);

    const controller = createWakeLockController();
    assert.equal(controller.supported, true);

    controller.setActive(true);
    controller.setActive(true);
    assert.deepEqual(requestedTypes, ["screen"]);
    assert.equal(docEnv.listenerCount(), 1);

    deferred.resolve(sentinels[0]);
    await flushMicrotasks();

    assert.equal(sentinels[0].releaseCount, 0);

    controller.setActive(false);
    await flushMicrotasks();

    assert.equal(sentinels[0].releaseCount, 1);
    assert.equal(docEnv.listenerCount(), 0);
  });

  it("releases a late-resolving sentinel when deactivated or disposed mid-request", async () => {
    const lateSentinel = createMockSentinel();
    const deferred = createDeferred<WakeLockSentinel>();

    installMockEnvironment(() => deferred.promise);

    const controller = createWakeLockController();
    controller.setActive(true);
    controller.dispose();

    deferred.resolve(lateSentinel);
    await flushMicrotasks();

    assert.equal(lateSentinel.releaseCount, 1);

    controller.setActive(true);
    await flushMicrotasks();
    assert.equal(lateSentinel.releaseCount, 1);
  });

  it("re-acquires when the document becomes visible again and stops after release", async () => {
    const sentinels: MockSentinel[] = [];
    const docEnv = installMockEnvironment(async () => {
      const next = createMockSentinel();
      sentinels.push(next);
      return next;
    });

    const controller = createWakeLockController();
    controller.setActive(true);
    await flushMicrotasks();

    assert.equal(sentinels.length, 1);
    assert.equal(docEnv.listenerCount(), 1);

    docEnv.setVisibility("hidden");
    sentinels[0].triggerExternalRelease();

    docEnv.setVisibility("visible");
    await flushMicrotasks();

    assert.equal(sentinels.length, 2);

    controller.setActive(false);
    await flushMicrotasks();

    assert.equal(sentinels[1].releaseCount, 1);
    assert.equal(docEnv.listenerCount(), 0);

    docEnv.setVisibility("hidden");
    docEnv.setVisibility("visible");
    await flushMicrotasks();

    assert.equal(sentinels.length, 2);
  });
});
