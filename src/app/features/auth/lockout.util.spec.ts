import { HttpErrorResponse, HttpHeaders } from '@angular/common/http';
import { DestroyRef } from '@angular/core';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createLockoutCountdown, formatCountdown, lockoutSecondsOf } from './lockout.util';

function locked(error: unknown, headers?: Record<string, string>): HttpErrorResponse {
  return new HttpErrorResponse({ status: 423, error, headers: new HttpHeaders(headers) });
}

function fakeDestroyRef(callbacks: (() => void)[]): DestroyRef {
  return { onDestroy: (cb: () => void) => callbacks.push(cb) } as unknown as DestroyRef;
}

describe('lockoutSecondsOf', () => {
  it('prefers retry_after of the problem body', () => {
    expect(lockoutSecondsOf(locked({ retry_after: 90.2, locked_until: '2030-01-01T00:00:00Z' }, { 'Retry-After': '5' }))).toBe(91);
  });

  it('falls back to the Retry-After header, then to locked_until', () => {
    expect(lockoutSecondsOf(locked({}, { 'Retry-After': '30' }))).toBe(30);
    const now = Date.parse('2030-01-01T00:00:00Z');
    expect(lockoutSecondsOf(locked({ locked_until: '2030-01-01T00:02:00Z' }), now)).toBe(120);
    expect(lockoutSecondsOf(locked({ locked_until: '2029-12-31T23:00:00Z' }), now)).toBe(0);
  });

  it('is null when the API said nothing usable', () => {
    expect(lockoutSecondsOf(locked(null))).toBeNull();
    expect(lockoutSecondsOf(locked({ retry_after: 'soon' }))).toBeNull();
  });
});

describe('formatCountdown', () => {
  it('formats minutes and hours', () => {
    expect(formatCountdown(0)).toBe('0:00');
    expect(formatCountdown(65)).toBe('1:05');
    expect(formatCountdown(3725)).toBe('1:02:05');
    expect(formatCountdown(-4)).toBe('0:00');
  });
});

describe('createLockoutCountdown', () => {
  beforeEach(() => vi.useFakeTimers());
  afterEach(() => vi.useRealTimers());

  it('counts down every second and stops at zero', () => {
    const countdown = createLockoutCountdown(fakeDestroyRef([]));

    countdown.start(3);
    expect(countdown.remaining()).toBe(3);
    vi.advanceTimersByTime(2000);
    expect(countdown.remaining()).toBe(1);
    vi.advanceTimersByTime(5000);
    expect(countdown.remaining()).toBe(0);
    expect(vi.getTimerCount()).toBe(0);
  });

  it('clears its interval when the owner is destroyed and can be stopped', () => {
    const callbacks: (() => void)[] = [];
    const countdown = createLockoutCountdown(fakeDestroyRef(callbacks));

    countdown.start(60);
    expect(vi.getTimerCount()).toBe(1);
    callbacks.forEach((cb) => cb());
    expect(vi.getTimerCount()).toBe(0);

    countdown.start(10);
    countdown.stop();
    expect(countdown.remaining()).toBe(0);
    expect(vi.getTimerCount()).toBe(0);
  });
});
