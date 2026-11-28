import { HttpErrorResponse } from '@angular/common/http';
import { describe, expect, it } from 'vitest';
import { ApSizeTableRow } from '@core';
import {
  alertTagColor,
  capacityLevel,
  failureOf,
  lifespanColor,
  openAssignments,
  recommendSize,
  todayParam,
  wristbandHex,
} from './adventure-parks.util';

const table: ApSizeTableRow[] = [
  { size: 'BABY', min_height_cm: 80, max_height_cm: 110, min_weight_kg: 10, max_weight_kg: 22 },
  { size: 'JUNIOR', min_height_cm: 110, max_height_cm: 140, min_weight_kg: 20, max_weight_kg: 45 },
  { size: 'ADULT', min_height_cm: 140, max_height_cm: 190, min_weight_kg: 40, max_weight_kg: 100 },
  { size: 'XL', min_height_cm: 170, max_height_cm: 230, min_weight_kg: 90, max_weight_kg: 160 },
];

describe('recommendSize', () => {
  it('picks the smallest size that fits both height and weight', () => {
    expect(recommendSize(table, 125, 28)).toBe('JUNIOR');
    expect(recommendSize(table, 175, 70)).toBe('ADULT');
    expect(recommendSize(table, 195, 120)).toBe('XL');
  });

  it('answers nothing without both measures or outside the table', () => {
    expect(recommendSize(table, null, 70)).toBeNull();
    expect(recommendSize(table, 175, null)).toBeNull();
    expect(recommendSize(table, 60, 5)).toBeNull();
  });
});

describe('capacityLevel', () => {
  it('goes from ok to low, critical and sold out as the harnesses run out', () => {
    expect(capacityLevel({ total: 10, booked: 0, remaining: 10 })).toBe('ok');
    expect(capacityLevel({ total: 10, booked: 8, remaining: 2 })).toBe('low');
    expect(capacityLevel({ total: 20, booked: 19, remaining: 1 })).toBe('critical');
    expect(capacityLevel({ total: 10, booked: 10, remaining: 0 })).toBe('soldout');
  });
});

describe('failureOf', () => {
  it('maps the code of the problem to a translation key and keeps the context of a block', () => {
    const outcome = failureOf(
      new HttpErrorResponse({
        status: 422,
        error: {
          code: 'ppe_blocked',
          context: { serial_code: 'HAR-1' },
          errors: { ppe_blocked: ['x'] },
        },
      }),
    );

    expect(outcome.ok).toBe(false);
    expect(outcome.code).toBe('ppe_blocked');
    expect(outcome.errorKey).toBe('adventureParks.error.ppe_blocked');
    expect(outcome.context['serial_code']).toBe('HAR-1');
  });

  it('falls back to the generic key and to a validation key for field errors', () => {
    expect(failureOf(new Error('boom')).errorKey).toBe('adventureParks.error.generic');
    expect(
      failureOf(new HttpErrorResponse({ status: 422, error: { errors: { name: ['Required'] } } }))
        .errorKey,
    ).toBe('adventureParks.error.validation');
  });
});

describe('small helpers', () => {
  it('formats a local date as YYYY-MM-DD', () => {
    expect(todayParam(new Date(2026, 5, 7))).toBe('2026-06-07');
  });

  it('colours the lifespan bar and the alerts by severity', () => {
    expect(lifespanColor(10)).toBe('success');
    expect(lifespanColor(85)).toBe('warning');
    expect(lifespanColor(100)).toBe('exception');
    expect(alertTagColor('LIFESPAN_EXPIRED')).toBe('red');
    expect(alertTagColor('INSPECTION_DUE_SOON')).toBe('orange');
  });

  it('knows a physical wristband colour and falls back for an unknown one', () => {
    expect(wristbandHex('red')).toBe('#e03131');
    expect(wristbandHex('TEAL')).toBe('#868e96');
  });

  it('counts the open assignments of the participants', () => {
    expect(
      openAssignments([
        { assignments: [{ returned_at: null }, { returned_at: '2026-06-01T10:00:00Z' }] },
        { assignments: [{ returned_at: null }] },
      ]),
    ).toBe(2);
  });
});
