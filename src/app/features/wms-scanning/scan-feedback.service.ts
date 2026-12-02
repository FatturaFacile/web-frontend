import { inject, Service, signal } from '@angular/core';
import { WsFeedback } from '@core';
import { readJson, WS_STORAGE, writeJson } from './ws.storage';

export const FEEDBACK_MUTE_KEY = 'ff.wms.scan.muted';

/** One note of a cue: when it starts and how long it lasts (seconds), its pitch, wave and loudness. */
export interface Tone {
  start: number;
  duration: number;
  frequency: number;
  wave: OscillatorType;
  gain: number;
}

/**
 * The notes of the three cues the API names: a crisp high chime (success), a double beep (warning) and a deep long buzz (error).
 * Unknown cues sound as the double beep, so a new cue of the API is never silent.
 */
export function toneSequence(cue: string): Tone[] {
  switch (cue) {
    case 'chime_high':
      return [
        { start: 0, duration: 0.09, frequency: 1568, wave: 'sine', gain: 0.35 },
        { start: 0.09, duration: 0.16, frequency: 2093, wave: 'sine', gain: 0.35 },
      ];
    case 'buzz_low':
      return [{ start: 0, duration: 0.7, frequency: 110, wave: 'sawtooth', gain: 0.5 }];
    default:
      return [
        { start: 0, duration: 0.11, frequency: 880, wave: 'square', gain: 0.2 },
        { start: 0.19, duration: 0.11, frequency: 880, wave: 'square', gain: 0.2 },
      ];
  }
}

/** The vibration pattern as the browser takes it: whole milliseconds, never negative. */
export function sanitizePattern(pattern: readonly number[] | null | undefined): number[] {
  const clean = (pattern ?? []).map((value) => Math.max(0, Math.round(value)));
  return clean.some((value) => value > 0) ? clean : [];
}

type AudioContextConstructor = new () => AudioContext;

function audioContextConstructor(): AudioContextConstructor | null {
  const scope = globalThis as unknown as {
    AudioContext?: AudioContextConstructor;
    webkitAudioContext?: AudioContextConstructor;
  };
  return scope.AudioContext ?? scope.webkitAudioContext ?? null;
}

/** Plays the feedback directive of the API: a tone through the Web Audio API and the vibration pattern, unless muted. */
@Service()
export class ScanFeedbackService {
  private readonly storage = inject(WS_STORAGE);
  private context: AudioContext | null = null;

  readonly muted = signal(
    readJson(this.storage, FEEDBACK_MUTE_KEY, false, (v): v is boolean => typeof v === 'boolean'),
  );
  /** Whether the browser can play sound / vibrate at all (the settings show what the device offers). */
  readonly audioSupported = audioContextConstructor() !== null;
  readonly vibrationSupported =
    typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function';

  setMuted(muted: boolean): void {
    this.muted.set(muted);
    writeJson(this.storage, FEEDBACK_MUTE_KEY, muted);
    if (muted && this.vibrationSupported) {
      navigator.vibrate(0);
    }
  }

  /**
   * Creates and resumes the audio context. A browser keeps audio suspended until the user has touched the page, so the terminal
   * calls this on the first gesture.
   */
  unlock(): void {
    const context = this.ensureContext();
    if (context !== null && context.state === 'suspended') {
      void context.resume().catch(() => undefined);
    }
  }

  /** Sound and vibration of a directive. */
  play(directive: Pick<WsFeedback, 'audio_cue' | 'haptic_pattern'>): void {
    if (this.muted()) {
      return;
    }
    this.playTone(directive.audio_cue);
    this.vibrate(directive.haptic_pattern);
  }

  vibrate(pattern: readonly number[] | null | undefined): void {
    if (this.muted() || !this.vibrationSupported) {
      return;
    }
    const clean = sanitizePattern(pattern);
    if (clean.length > 0) {
      navigator.vibrate(clean);
    }
  }

  playTone(cue: string): void {
    if (this.muted()) {
      return;
    }
    const context = this.ensureContext();
    if (context === null) {
      return;
    }
    if (context.state === 'suspended') {
      void context.resume().catch(() => undefined);
    }
    const origin = context.currentTime + 0.01;
    for (const tone of toneSequence(cue)) {
      const oscillator = context.createOscillator();
      const envelope = context.createGain();
      const start = origin + tone.start;
      const end = start + tone.duration;
      oscillator.type = tone.wave;
      oscillator.frequency.setValueAtTime(tone.frequency, start);
      envelope.gain.setValueAtTime(0.0001, start);
      envelope.gain.exponentialRampToValueAtTime(tone.gain, start + 0.01);
      envelope.gain.exponentialRampToValueAtTime(0.0001, end);
      oscillator.connect(envelope);
      envelope.connect(context.destination);
      oscillator.start(start);
      oscillator.stop(end + 0.02);
    }
  }

  private ensureContext(): AudioContext | null {
    if (this.context !== null) {
      return this.context;
    }
    const constructor = audioContextConstructor();
    if (constructor === null) {
      return null;
    }
    try {
      this.context = new constructor();
    } catch {
      this.context = null;
    }
    return this.context;
  }
}
