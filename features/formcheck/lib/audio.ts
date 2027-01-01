import type { AudioMode, TrainerEvent } from "./types";

export interface AudioCapabilities {
  readonly webAudio: boolean;
  readonly speechSynthesis: boolean;
}

export interface TrainerAudioCoach {
  readonly capabilities: AudioCapabilities;
  playEvent(event: TrainerEvent, mode: AudioMode): void;
  cancelSpeech(): void;
  dispose(): void;
}

interface WindowWithWebkitAudio extends Window {
  webkitAudioContext?: typeof AudioContext;
}

interface ToneSpec {
  readonly frequencyHz: number;
  readonly durationSec: number;
  readonly delaySec?: number;
  readonly gain?: number;
  readonly type?: OscillatorType;
}

function getAudioContextConstructor(): (typeof AudioContext) | null {
  if (typeof window === "undefined") {
    return null;
  }

  if (typeof window.AudioContext === "function") {
    return window.AudioContext;
  }

  const webkitCtor = (window as WindowWithWebkitAudio).webkitAudioContext;
  return typeof webkitCtor === "function" ? webkitCtor : null;
}

function hasSpeechSynthesisApi(): boolean {
  if (typeof window === "undefined") {
    return false;
  }

  return (
    "speechSynthesis" in window &&
    typeof window.speechSynthesis?.speak === "function" &&
    typeof window.speechSynthesis?.cancel === "function" &&
    typeof SpeechSynthesisUtterance === "function"
  );
}

export function getAudioCapabilities(): AudioCapabilities {
  return {
    webAudio: getAudioContextConstructor() !== null,
    speechSynthesis: hasSpeechSynthesisApi(),
  };
}

function tonesForEvent(event: TrainerEvent): readonly ToneSpec[] {
  switch (event.type) {
    case "ready_locked":
      return [
        { frequencyHz: 523.25, durationSec: 0.09, delaySec: 0, gain: 0.12 },
        { frequencyHz: 659.25, durationSec: 0.12, delaySec: 0.08, gain: 0.12 },
      ];
    case "countdown_tick":
      return [{ frequencyHz: 587.33, durationSec: 0.08, delaySec: 0, gain: 0.14 }];
    case "set_started":
      return [
        { frequencyHz: 659.25, durationSec: 0.09, delaySec: 0, gain: 0.15 },
        { frequencyHz: 880, durationSec: 0.18, delaySec: 0.07, gain: 0.16 },
      ];
    case "rep_completed":
      return event.rep.quality === "good"
        ? [
            { frequencyHz: 659.25, durationSec: 0.08, delaySec: 0, gain: 0.13 },
            { frequencyHz: 880, durationSec: 0.14, delaySec: 0.07, gain: 0.14 },
          ]
        : [
            { frequencyHz: 523.25, durationSec: 0.09, delaySec: 0, gain: 0.12 },
            { frequencyHz: 587.33, durationSec: 0.12, delaySec: 0.08, gain: 0.12 },
          ];
    case "partial_rep":
      return [
        {
          frequencyHz: 392,
          durationSec: 0.09,
          delaySec: 0,
          gain: 0.11,
          type: "triangle",
        },
        {
          frequencyHz: 329.63,
          durationSec: 0.12,
          delaySec: 0.09,
          gain: 0.11,
          type: "triangle",
        },
      ];
    case "form_cue":
      return [
        {
          frequencyHz: 440,
          durationSec: 0.08,
          delaySec: 0,
          gain: 0.1,
          type: "triangle",
        },
        {
          frequencyHz: 392,
          durationSec: 0.11,
          delaySec: 0.08,
          gain: 0.1,
          type: "triangle",
        },
      ];
    case "set_finished":
      return [
        { frequencyHz: 523.25, durationSec: 0.09, delaySec: 0, gain: 0.12 },
        { frequencyHz: 659.25, durationSec: 0.09, delaySec: 0.08, gain: 0.12 },
        { frequencyHz: 783.99, durationSec: 0.2, delaySec: 0.16, gain: 0.14 },
      ];
  }
}

function speechForEvent(event: TrainerEvent): string | null {
  switch (event.type) {
    case "ready_locked":
      return null;
    case "countdown_tick":
      return String(event.secondsLeft);
    case "set_started":
      return "Go";
    case "rep_completed":
      return String(event.rep.repNumber);
    case "partial_rep":
      return event.message;
    case "form_cue":
      return event.violation.message;
    case "set_finished":
      return event.repCount === 1
        ? "Set complete. 1 rep."
        : `Set complete. ${event.repCount} reps.`;
  }
}

export function createTrainerAudioCoach(): TrainerAudioCoach {
  const capabilities = getAudioCapabilities();
  let audioCtx: AudioContext | null = null;

  function ensureAudioContext(): AudioContext | null {
    if (!capabilities.webAudio) return null;

    if (audioCtx === null) {
      const Ctor = getAudioContextConstructor();
      if (Ctor === null) return null;
      audioCtx = new Ctor();
    }

    if (audioCtx.state === "suspended") {
      void audioCtx.resume();
    }

    return audioCtx;
  }

  function playTones(tones: readonly ToneSpec[]): void {
    const ctx = ensureAudioContext();
    if (ctx === null) return;

    const baseTime = ctx.currentTime;
    for (const tone of tones) {
      const startTime = baseTime + (tone.delaySec ?? 0);
      const stopTime = startTime + tone.durationSec;
      const peakGain = tone.gain ?? 0.12;

      const oscillator = ctx.createOscillator();
      const gainNode = ctx.createGain();
      oscillator.type = tone.type ?? "sine";
      oscillator.frequency.setValueAtTime(tone.frequencyHz, startTime);

      gainNode.gain.setValueAtTime(0.0001, startTime);
      gainNode.gain.exponentialRampToValueAtTime(peakGain, startTime + 0.015);
      gainNode.gain.exponentialRampToValueAtTime(0.0001, stopTime);

      oscillator.connect(gainNode);
      gainNode.connect(ctx.destination);

      oscillator.start(startTime);
      oscillator.stop(stopTime + 0.01);
    }
  }

  function cancelSpeech(): void {
    if (!capabilities.speechSynthesis) return;
    window.speechSynthesis.cancel();
  }

  function speakText(text: string): void {
    if (!capabilities.speechSynthesis) return;
    window.speechSynthesis.cancel();
    const utterance = new SpeechSynthesisUtterance(text);
    utterance.rate = 1.05;
    window.speechSynthesis.speak(utterance);
  }

  function playEvent(event: TrainerEvent, mode: AudioMode): void {
    if (mode === "muted") return;

    if (capabilities.webAudio) {
      playTones(tonesForEvent(event));
    }

    if (mode === "voice" && capabilities.speechSynthesis) {
      const phrase = speechForEvent(event);
      if (phrase !== null) {
        speakText(phrase);
      }
    }
  }

  function dispose(): void {
    cancelSpeech();
    if (audioCtx !== null) {
      const closing = audioCtx;
      audioCtx = null;
      void closing.close();
    }
  }

  return {
    capabilities,
    playEvent,
    cancelSpeech,
    dispose,
  };
}
