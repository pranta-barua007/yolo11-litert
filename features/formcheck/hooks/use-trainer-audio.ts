"use client";

import {
  useCallback,
  useEffect,
  useRef,
  useState,
  useSyncExternalStore,
} from "react";
import {
  type AudioCapabilities,
  type TrainerAudioCoach,
  createTrainerAudioCoach,
  getAudioCapabilities,
} from "@/features/formcheck/lib/audio";
import { DEFAULT_AUDIO_MODE } from "@/features/formcheck/lib/constants";
import type { AudioMode, TrainerEvent } from "@/features/formcheck/lib/types";

const SERVER_AUDIO_CAPABILITIES: AudioCapabilities = {
  webAudio: false,
  speechSynthesis: false,
};

let cachedClientAudioCapabilities: AudioCapabilities | null = null;

function getClientAudioCapabilities(): AudioCapabilities {
  if (cachedClientAudioCapabilities === null) {
    cachedClientAudioCapabilities = getAudioCapabilities();
  }
  return cachedClientAudioCapabilities;
}

function subscribeAudioCapabilities(): () => void {
  return () => {};
}

function getAvailableAudioModes(
  capabilities: AudioCapabilities
): readonly AudioMode[] {
  const modes: AudioMode[] = [];
  if (capabilities.webAudio) {
    modes.push("chimes");
  }
  if (capabilities.speechSynthesis) {
    modes.push("voice");
  }
  modes.push("muted");
  return modes;
}

function getNextAudioMode(
  current: AudioMode,
  capabilities: AudioCapabilities
): AudioMode {
  const available = getAvailableAudioModes(capabilities);
  const currentIndex = available.indexOf(current);
  if (currentIndex === -1) {
    return available[0];
  }
  return available[(currentIndex + 1) % available.length];
}

function resolveAvailableAudioMode(
  desired: AudioMode,
  capabilities: AudioCapabilities
): AudioMode {
  if (desired === "voice") {
    if (capabilities.speechSynthesis) return "voice";
    return capabilities.webAudio ? "chimes" : "muted";
  }
  if (desired === "chimes") {
    return capabilities.webAudio ? "chimes" : "muted";
  }
  return "muted";
}

export interface UseTrainerAudioResult {
  readonly capabilities: AudioCapabilities;
  readonly audioMode: AudioMode;
  readonly resolvedAudioMode: AudioMode;
  readonly availableAudioModes: readonly AudioMode[];
  readonly nextAudioMode: AudioMode;
  readonly setAudioMode: (mode: AudioMode) => void;
  readonly cycleAudioMode: () => void;
  readonly playTrainerEvents: (events: readonly TrainerEvent[]) => void;
  readonly cancelSpeech: () => void;
}

export function useTrainerAudio(): UseTrainerAudioResult {
  const capabilities = useSyncExternalStore(
    subscribeAudioCapabilities,
    getClientAudioCapabilities,
    () => SERVER_AUDIO_CAPABILITIES
  );

  const [audioMode, setAudioModeState] =
    useState<AudioMode>(DEFAULT_AUDIO_MODE);

  const resolvedAudioMode = resolveAvailableAudioMode(audioMode, capabilities);
  const availableAudioModes = getAvailableAudioModes(capabilities);
  const nextAudioMode = getNextAudioMode(resolvedAudioMode, capabilities);

  const audioModeRef = useRef<AudioMode>(resolvedAudioMode);
  const audioCoachRef = useRef<TrainerAudioCoach | null>(null);

  useEffect(() => {
    audioModeRef.current = resolvedAudioMode;
  }, [resolvedAudioMode]);

  useEffect(() => {
    const coach = createTrainerAudioCoach();
    audioCoachRef.current = coach;
    return () => {
      coach.dispose();
      audioCoachRef.current = null;
    };
  }, []);

  const setAudioMode = useCallback(
    (nextMode: AudioMode) => {
      const resolved = resolveAvailableAudioMode(nextMode, capabilities);
      setAudioModeState(nextMode);
      audioModeRef.current = resolved;
      if (resolved !== "voice") {
        audioCoachRef.current?.cancelSpeech();
      }
    },
    [capabilities]
  );

  const cycleAudioMode = useCallback(() => {
    setAudioMode(nextAudioMode);
  }, [nextAudioMode, setAudioMode]);

  const playTrainerEvents = useCallback((events: readonly TrainerEvent[]) => {
    const coach = audioCoachRef.current;
    if (!coach || events.length === 0) return;
    const mode = audioModeRef.current;
    for (const event of events) {
      coach.playEvent(event, mode);
    }
  }, []);

  const cancelSpeech = useCallback(() => {
    audioCoachRef.current?.cancelSpeech();
  }, []);

  return {
    capabilities,
    audioMode,
    resolvedAudioMode,
    availableAudioModes,
    nextAudioMode,
    setAudioMode,
    cycleAudioMode,
    playTrainerEvents,
    cancelSpeech,
  };
}
