import { HttpErrorResponse } from '@angular/common/http';
import { DestroyRef, Signal, signal } from '@angular/core';

/**
 * Seconds a locked account (423) has still to wait: `retry_after` of the problem body, else `Retry-After`, else the
 * distance to `locked_until`. Null when the API said nothing usable.
 */
export function lockoutSecondsOf(err: HttpErrorResponse, now: number = Date.now()): number | null {
  const body = err.error as { retry_after?: unknown; locked_until?: unknown } | null;
  const fromBody = typeof body?.retry_after === 'number' ? body.retry_after : Number.NaN;
  if (Number.isFinite(fromBody) && fromBody >= 0) {
    return Math.ceil(fromBody);
  }
  const header = Number(err.headers?.get('Retry-After'));
  if (err.headers?.get('Retry-After') != null && Number.isFinite(header) && header >= 0) {
    return Math.ceil(header);
  }
  if (typeof body?.locked_until === 'string') {
    const until = Date.parse(body.locked_until);
    if (Number.isFinite(until)) {
      return Math.max(0, Math.ceil((until - now) / 1000));
    }
  }
  return null;
}

/** `m:ss` (or `h:mm:ss`) of a number of seconds, for the lock countdown. */
export function formatCountdown(totalSeconds: number): string {
  const seconds = Math.max(0, Math.floor(totalSeconds));
  const h = Math.floor(seconds / 3600);
  const m = Math.floor((seconds % 3600) / 60);
  const s = seconds % 60;
  const two = (value: number): string => String(value).padStart(2, '0');
  return h > 0 ? `${h}:${two(m)}:${two(s)}` : `${m}:${two(s)}`;
}

export interface LockoutCountdown {
  /** Seconds left; 0 when nothing is locked. */
  readonly remaining: Signal<number>;
  start(seconds: number): void;
  stop(): void;
}

/** A one-second countdown that cleans its interval when the owner is destroyed. */
export function createLockoutCountdown(destroyRef: DestroyRef): LockoutCountdown {
  const remaining = signal(0);
  let timer: ReturnType<typeof setInterval> | null = null;

  const stop = (): void => {
    if (timer !== null) {
      clearInterval(timer);
      timer = null;
    }
    remaining.set(0);
  };

  destroyRef.onDestroy(() => {
    if (timer !== null) {
      clearInterval(timer);
      timer = null;
    }
  });

  return {
    remaining: remaining.asReadonly(),
    stop,
    start(seconds: number): void {
      if (timer !== null) {
        clearInterval(timer);
        timer = null;
      }
      remaining.set(Math.max(0, Math.ceil(seconds)));
      if (remaining() === 0) {
        return;
      }
      timer = setInterval(() => {
        remaining.update((value) => Math.max(0, value - 1));
        if (remaining() === 0 && timer !== null) {
          clearInterval(timer);
          timer = null;
        }
      }, 1000);
    },
  };
}