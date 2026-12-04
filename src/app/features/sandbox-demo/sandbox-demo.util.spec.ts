import { describe, expect, it } from 'vitest';
import {
  badgeColor,
  formatCountdown,
  interpolate,
  lookupText,
  prettyPayload,
  secondsUntil,
  toDemoLocale,
} from './sandbox-demo.util';

describe('sandbox-demo util', () => {
  it('interpolates {name} placeholders and drops missing values', () => {
    expect(interpolate('a {x} b {y}', { x: 3, y: null })).toBe('a 3 b ');
    expect(interpolate('plain')).toBe('plain');
  });

  it('looks texts up in order and never returns a technical key', () => {
    expect(lookupText([{ k: 'first' }, { k: 'second' }], 'k')).toBe('first');
    expect(lookupText([null, { k: 'n={n}' }], 'k', { n: 2 })).toBe('n=2');
    expect(lookupText([{}], 'missing')).toBe('');
  });

  it('formats a countdown', () => {
    expect(formatCountdown(3661)).toBe('01:01:01');
    expect(formatCountdown(-5)).toBe('00:00:00');
  });

  it('computes seconds until expiry', () => {
    const now = Date.parse('2026-01-01T00:00:00Z');
    expect(secondsUntil('2026-01-01T00:01:00Z', now)).toBe(60);
    expect(secondsUntil('2025-12-31T00:00:00Z', now)).toBe(0);
    expect(secondsUntil(null, now)).toBeNull();
  });

  it('maps languages and badges', () => {
    expect(toDemoLocale('de-CH')).toBe('de');
    expect(toDemoLocale('xx')).toBe('it');
    expect(badgeColor('STAGING_SANDBOX_PII_MASKED')).toBe('orange');
    expect(badgeColor('HOLDING_CH_IT')).toBe('purple');
  });

  it('pretty prints payloads', () => {
    expect(prettyPayload({ a: 1 })).toBe('{\n  "a": 1\n}');
    expect(prettyPayload('{"a":1}')).toBe('{\n  "a": 1\n}');
    expect(prettyPayload('raw')).toBe('raw');
    expect(prettyPayload(null)).toBe('');
  });
});
