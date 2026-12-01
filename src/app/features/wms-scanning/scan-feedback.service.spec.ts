import { TestBed } from '@angular/core/testing';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { MemoryStorage } from '../../../testing/memory-storage';
import {
  FEEDBACK_MUTE_KEY,
  sanitizePattern,
  ScanFeedbackService,
  toneSequence,
} from './scan-feedback.service';
import { WS_STORAGE } from './ws.storage';

interface FakeNode {
  connect: ReturnType<typeof vi.fn>;
}

function installAudio(state: 'running' | 'suspended' = 'running') {
  const oscillators: (FakeNode & {
    type: string;
    start: ReturnType<typeof vi.fn>;
    stop: ReturnType<typeof vi.fn>;
    frequency: { setValueAtTime: ReturnType<typeof vi.fn> };
  })[] = [];
  const resume = vi.fn().mockResolvedValue(undefined);

  class FakeAudioContext {
    state = state;
    currentTime = 1;
    destination = {};
    resume = resume;

    createOscillator() {
      const oscillator = {
        type: 'sine',
        connect: vi.fn(),
        start: vi.fn(),
        stop: vi.fn(),
        frequency: { setValueAtTime: vi.fn() },
      };
      oscillators.push(oscillator);
      return oscillator;
    }

    createGain() {
      return {
        connect: vi.fn(),
        gain: { setValueAtTime: vi.fn(), exponentialRampToValueAtTime: vi.fn() },
      };
    }
  }

  vi.stubGlobal('AudioContext', FakeAudioContext);
  return { oscillators, resume };
}

describe('toneSequence', () => {
  it('is a crisp rising chime for success, a double beep for warning and a deep long buzz for error', () => {
    const chime = toneSequence('chime_high');
    expect(chime).toHaveLength(2);
    expect(chime[1].frequency).toBeGreaterThan(chime[0].frequency);
    expect(chime[0].frequency).toBeGreaterThan(1000);

    const beeps = toneSequence('beep_double');
    expect(beeps).toHaveLength(2);
    expect(beeps[1].start).toBeGreaterThan(beeps[0].start + beeps[0].duration);

    const buzz = toneSequence('buzz_low');
    expect(buzz).toHaveLength(1);
    expect(buzz[0].frequency).toBeLessThan(200);
    expect(buzz[0].duration).toBeGreaterThan(0.5);
  });

  it('sounds an unknown cue as the double beep so it is never silent', () => {
    expect(toneSequence('something_new')).toEqual(toneSequence('beep_double'));
  });
});

describe('sanitizePattern', () => {
  it('keeps whole positive milliseconds and drops a pattern without any vibration', () => {
    expect(sanitizePattern([150.4, 80, 150])).toEqual([150, 80, 150]);
    expect(sanitizePattern([-5, 0])).toEqual([]);
    expect(sanitizePattern(null)).toEqual([]);
  });
});

describe('ScanFeedbackService', () => {
  let storage: MemoryStorage;

  beforeEach(() => {
    storage = new MemoryStorage();
    TestBed.configureTestingModule({ providers: [{ provide: WS_STORAGE, useValue: storage }] });
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('plays the tones of the cue and vibrates with the pattern of the directive', () => {
    const { oscillators } = installAudio();
    const vibrate = vi.fn().mockReturnValue(true);
    vi.stubGlobal('navigator', { vibrate });
    const service = TestBed.inject(ScanFeedbackService);

    service.play({ audio_cue: 'chime_high', haptic_pattern: [80] });

    expect(oscillators).toHaveLength(2);
    expect(oscillators[0].start).toHaveBeenCalled();
    expect(vibrate).toHaveBeenCalledWith([80]);
  });

  it('plays nothing while muted and remembers the mute', () => {
    const { oscillators } = installAudio();
    const vibrate = vi.fn().mockReturnValue(true);
    vi.stubGlobal('navigator', { vibrate });
    const service = TestBed.inject(ScanFeedbackService);

    service.setMuted(true);
    service.play({ audio_cue: 'buzz_low', haptic_pattern: [400, 120, 400] });

    expect(oscillators).toHaveLength(0);
    expect(vibrate).not.toHaveBeenCalledWith([400, 120, 400]);
    expect(storage.getItem(FEEDBACK_MUTE_KEY)).toBe('true');
  });

  it('resumes a suspended audio context on the first gesture', () => {
    const { resume } = installAudio('suspended');
    vi.stubGlobal('navigator', {});
    const service = TestBed.inject(ScanFeedbackService);

    service.unlock();

    expect(resume).toHaveBeenCalled();
  });

  it('does not fail when the browser has no audio and no vibration', () => {
    vi.stubGlobal('AudioContext', undefined);
    vi.stubGlobal('webkitAudioContext', undefined);
    vi.stubGlobal('navigator', {});
    const service = TestBed.inject(ScanFeedbackService);

    expect(service.audioSupported).toBe(false);
    expect(service.vibrationSupported).toBe(false);
    expect(() => service.play({ audio_cue: 'chime_high', haptic_pattern: [80] })).not.toThrow();
    expect(() => service.unlock()).not.toThrow();
  });
});
