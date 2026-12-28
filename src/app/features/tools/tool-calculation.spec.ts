import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { Observable, of, Subject, throwError } from 'rxjs';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { ApiResponse } from '@core/models';
import { TOOL_CALCULATION_DELAY_MS, toolCalculation } from './tool-calculation';

const answer = (data: string) => of({ data } as ApiResponse<string>);

describe('toolCalculation', () => {
  const input = signal<string | null>(null);

  const rest = async () => {
    TestBed.tick();
    await vi.advanceTimersByTimeAsync(TOOL_CALCULATION_DELAY_MS);
  };

  beforeEach(() => {
    vi.useFakeTimers();
    input.set(null);
  });

  afterEach(() => vi.useRealTimers());

  const create = (call: (value: string) => Observable<ApiResponse<string>>) =>
    TestBed.runInInjectionContext(() => toolCalculation(input, call));

  it('calculates once the input rests', async () => {
    const call = vi.fn((value: string) => answer(value.toUpperCase()));
    const calculation = create(call);

    input.set('a');
    TestBed.tick();
    input.set('ab');
    await rest();

    expect(call).toHaveBeenCalledTimes(1);
    expect(calculation.result()).toBe('AB');
    expect(calculation.loading()).toBe(false);
  });

  it('clears the result of an incomplete input without calling', async () => {
    const call = vi.fn((value: string) => answer(value));
    const calculation = create(call);
    input.set('a');
    await rest();

    input.set(null);
    await rest();

    expect(calculation.result()).toBeNull();
    expect(call).toHaveBeenCalledTimes(1);
  });

  it('reports a failure and recovers with the next input', async () => {
    const calculation = create((value) =>
      value === 'bad' ? throwError(() => new Error('refused')) : answer(value),
    );

    input.set('bad');
    await rest();
    expect(calculation.error()).toBe('TOOLS.CALCULATION.ERROR');
    expect(calculation.result()).toBeNull();

    input.set('good');
    await rest();
    expect(calculation.error()).toBeNull();
    expect(calculation.result()).toBe('good');
  });

  it('ignores the answer to an older input', async () => {
    const first = new Subject<ApiResponse<string>>();
    const calculation = create((value) => (value === 'first' ? first : answer(value)));
    input.set('first');
    await rest();
    expect(calculation.loading()).toBe(true);

    input.set('second');
    await rest();
    first.next({ data: 'late' } as ApiResponse<string>);

    expect(calculation.result()).toBe('second');
  });
});
