import { HttpErrorResponse } from '@angular/common/http';
import { describe, expect, it } from 'vitest';
import {
  absAmount,
  blendOutcome,
  bottlingLiters,
  categoryColor,
  deadlineColor,
  destinationDifference,
  destinationsBalanced,
  errorKey,
  failureOf,
  fillColor,
  fillStatus,
  groupByDay,
  groupByZone,
  isColdExtraction,
  isoDate,
  isTransmittable,
  kgFromLiters,
  litersFromKg,
  netWeightKg,
  qualityClass,
  spreadingPerHectare,
  toNumber,
  totalTareKg,
  yieldPercent,
} from './olive-mill.util';
import { movement } from './olive-mill.testing';

describe('olive mill weighbridge and yield maths', () => {
  it('subtracts the vehicle tare and the crates from the gross weight', () => {
    expect(netWeightKg(1200, 400, 10, 2)).toBe(780);
    expect(totalTareKg(400, 10, 2)).toBe(420);
    expect(netWeightKg(100, 90, 10, 2)).toBeLessThan(0);
  });

  it('computes the yield with two decimals and refuses a missing input', () => {
    expect(yieldPercent(180, 1000)).toBe(18);
    expect(yieldPercent(123.456, 1000)).toBe(12.35);
    expect(yieldPercent(10, 0)).toBe(0);
  });

  it('converts between kilograms and litres with the density', () => {
    expect(litersFromKg(916, 0.916)).toBe(1000);
    expect(kgFromLiters(1000, 0.916)).toBe(916);
    expect(litersFromKg(10, 0)).toBe(0);
  });

  it('flags the cold extraction at or below the limit', () => {
    expect(isColdExtraction(27, 27)).toBe(true);
    expect(isColdExtraction(27.1, 27)).toBe(false);
    expect(isColdExtraction(null, 27)).toBe(false);
  });

  it('requires pick-up, molenda and stock to add up to the output', () => {
    expect(destinationDifference(180, 100, 50, 30)).toBe(0);
    expect(destinationsBalanced(180, 100, 50, 30)).toBe(true);
    expect(destinationsBalanced(180, 100, 50, 29)).toBe(false);
    expect(destinationDifference(180, 100, 60, 30)).toBe(-10);
  });

  it('grades the oil from the acidity and the peroxides', () => {
    expect(qualityClass(0.5, 10)).toBe('EVO');
    expect(qualityClass(0.9, 10)).toBe('VERGINE');
    expect(qualityClass(0.8, 21)).toBe('LAMPANTE');
    expect(qualityClass(1.5, null)).toBe('VERGINE');
    expect(qualityClass(2.5, 5)).toBe('LAMPANTE');
    expect(qualityClass(null, 5)).toBeNull();
  });

  it('computes the spreading per hectare', () => {
    expect(spreadingPerHectare(100, 4)).toBe(25);
    expect(spreadingPerHectare(100, 0)).toBe(0);
  });
});

describe('olive mill tanks', () => {
  it('blocks the blends of protected categories and downgrades the plain ones', () => {
    expect(blendOutcome('EVO', 'EVO')).toBe('ok');
    expect(blendOutcome('EVO', null)).toBe('ok');
    expect(blendOutcome('EVO', 'VERGINE')).toBe('downgrade');
    expect(blendOutcome('VERGINE', 'LAMPANTE')).toBe('downgrade');
    expect(blendOutcome('DOP', 'EVO')).toBe('blocked');
    expect(blendOutcome('EVO', 'IGP')).toBe('blocked');
    expect(blendOutcome('BIO', 'EVO')).toBe('blocked');
  });

  it('computes the litres of a bottling', () => {
    expect(bottlingLiters('0.75L', 100)).toBe(75);
    expect(bottlingLiters('5L', 3)).toBe(15);
    expect(bottlingLiters('0.25L', -1)).toBe(0);
  });

  it('colours the fill level and the categories', () => {
    expect(fillStatus(50)).toBe('success');
    expect(fillStatus(85)).toBe('normal');
    expect(fillStatus(96)).toBe('exception');
    expect(fillColor(50)).toBe('#52c41a');
    expect(fillColor(96)).toBe('#f5222d');
    expect(categoryColor('LAMPANTE')).toBe('red');
    expect(categoryColor(null)).toBe('default');
  });

  it('groups the tanks by zone in grid order', () => {
    const groups = groupByZone([
      { zone_label: 'B', grid_row: 1, grid_col: 1 },
      { zone_label: null, grid_row: 2, grid_col: 1 },
      { zone_label: null, grid_row: 1, grid_col: 2 },
      { zone_label: null, grid_row: 1, grid_col: 1 },
    ]);

    expect(groups.map((group) => group.zone)).toEqual(['', 'B']);
    expect(groups[0].tanks.map((t) => [t.grid_row, t.grid_col])).toEqual([
      [1, 1],
      [1, 2],
      [2, 1],
    ]);
  });
});

describe('olive mill SIAN helpers', () => {
  it('colours the countdown', () => {
    expect(deadlineColor('overdue')).toBe('red');
    expect(deadlineColor('due_soon')).toBe('orange');
    expect(deadlineColor('ok')).toBe('green');
    expect(deadlineColor('none')).toBe('default');
  });

  it('lets only the operations still to be sent into the transmission', () => {
    expect(isTransmittable(movement('m-1', { status: 'DRAFT' }))).toBe(true);
    expect(isTransmittable(movement('m-2', { status: 'ACK_ERROR' }))).toBe(true);
    expect(isTransmittable(movement('m-3', { status: 'ACK_OK' }))).toBe(false);
    expect(isTransmittable(movement('m-4', { status: 'TRANSMITTED_SIAN' }))).toBe(false);
  });

  it('groups the bookings by day', () => {
    const days = groupByDay([
      { scheduled_at: '2027-11-03T08:00:00' },
      { scheduled_at: '2027-11-02T10:00:00' },
      { scheduled_at: '2027-11-02T09:00:00' },
    ]);

    expect(days.map((day) => day.day)).toEqual(['2027-11-02', '2027-11-03']);
    expect(days[0].items).toHaveLength(2);
  });
});

describe('olive mill outcomes and formatting', () => {
  it('turns a problem into the translation key and the placeholders', () => {
    const outcome = failureOf(
      new HttpErrorResponse({
        status: 422,
        error: {
          code: 'tank_capacity_exceeded',
          context: { capacity: 1000, stock: 900, incoming: null },
        },
      }),
    );

    expect(outcome.ok).toBe(false);
    expect(outcome.errorKey).toBe('oliveMill.error.tank_capacity_exceeded');
    expect(outcome.params).toEqual({ capacity: '1000', stock: '900', incoming: '' });
    expect(failureOf(new Error('boom')).errorKey).toBe('oliveMill.error.unknown');
    expect(errorKey(undefined)).toBe('oliveMill.error.unknown');
  });

  it('parses numbers defensively', () => {
    expect(toNumber('12.5')).toBe(12.5);
    expect(toNumber(null)).toBe(0);
    expect(toNumber('abc')).toBe(0);
    expect(absAmount('-23.60')).toBe(23.6);
    expect(isoDate(new Date(2027, 10, 2))).toBe('2027-11-02');
  });
});
