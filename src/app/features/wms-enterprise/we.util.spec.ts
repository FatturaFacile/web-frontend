import { HttpErrorResponse } from '@angular/common/http';
import { describe, expect, it } from 'vitest';
import { WeLoadUnit, WeMapBin, WeTreeNode } from '@core';
import {
  apiMessage,
  binSummary,
  bucketClass,
  bucketIcon,
  bulkTotal,
  failure,
  flattenTree,
  formatCountdown,
  legendOf,
  loadUnitStatusColor,
  normalizeScan,
  sameCode,
  scorePercent,
  scoreTotal,
  shipmentStatusColor,
  success,
  toNumber,
  trimQuantity,
  unitAbilities,
} from './we.util';

const node = (id: string, children: WeTreeNode[] = []): WeTreeNode => ({
  id,
  lpn: id,
  sscc: null,
  container_type: 'euro_pallet',
  status: 'open',
  bin: null,
  metrics: {
    net_weight_kg: '0',
    gross_weight_kg: '0',
    volume_m3: '0',
    item_lines: 0,
    units: 1,
    quantity: '0',
  },
  items: [],
  children,
});

describe('map helpers', () => {
  it('builds a css class from a bucket and never repeats the colour without an icon', () => {
    expect(bucketClass('full')).toBe('we-bucket we-bucket--full');
    expect(bucketClass('A')).toBe('we-bucket we-bucket--a');
    expect(bucketIcon('occupancy', 'blocked')).toBe('fa-solid fa-lock');
    expect(bucketIcon('temperature', 'frozen')).toBe('fa-regular fa-snowflake');
    expect(bucketIcon('abc', 'B')).toBe('fa-solid fa-gauge-high');
    expect(bucketIcon('blocked', 'free')).toBe('fa-solid fa-lock-open');
  });

  it('lists the buckets of every lens, the API ones included', () => {
    expect(legendOf('occupancy')).toEqual([
      'empty',
      'low',
      'medium',
      'high',
      'full',
      'blocked',
      'unknown',
    ]);
    expect(legendOf('abc')).toEqual(['A', 'B', 'C', 'none']);
    expect(legendOf('temperature')).toContain('frozen');
    expect(legendOf('blocked')).toEqual(['blocked', 'free']);
  });

  it('describes a bin for assistive technology', () => {
    const bin = {
      code: 'B01',
      full_path_code: 'WH-A01-B01',
      occupancy_pct: 50,
      is_locked: true,
      block_reason: 'Damaged',
    } as WeMapBin;
    expect(binSummary(bin)).toBe('WH-A01-B01 · 50% · Damaged');
    expect(
      binSummary({
        ...bin,
        full_path_code: null,
        occupancy_pct: null,
        is_locked: false,
      } as WeMapBin),
    ).toBe('B01');
  });

  it('counts the bins of a bulk layout', () => {
    expect(bulkTotal({ aisles: 2, racks: 3, shelves: 4, bins: 5 })).toBe(120);
  });
});

describe('load unit helpers', () => {
  it('allows each operation only where the API would', () => {
    const open = unitAbilities({ status: 'open', parent_load_unit_id: null, bin_id: 'bin' });
    expect(open).toMatchObject({
      pack: true,
      nest: true,
      move: true,
      split: true,
      seal: true,
      reopen: false,
      remove: true,
    });

    expect(
      unitAbilities({ status: 'sealed', parent_load_unit_id: null, bin_id: 'bin' }),
    ).toMatchObject({ pack: false, move: true, seal: false, reopen: true });
    expect(
      unitAbilities({ status: 'open', parent_load_unit_id: 'parent', bin_id: 'bin' }).move,
    ).toBe(false);
    expect(
      unitAbilities({ status: 'created', parent_load_unit_id: null, bin_id: null }),
    ).toMatchObject({ pack: false, move: false });
    expect(
      unitAbilities({ status: 'shipped', parent_load_unit_id: null, bin_id: null }),
    ).toMatchObject({ move: false, remove: false });
    expect(
      unitAbilities({ status: 'staged', parent_load_unit_id: null, bin_id: 'bin' }).remove,
    ).toBe(false);
  });

  it('flattens the tree depth first with the depth of every row', () => {
    const tree = node('pallet', [node('carton-1', [node('inner')]), node('carton-2')]);

    expect(flattenTree(tree).map((row) => `${row.depth}:${row.node.id}`)).toEqual([
      '0:pallet',
      '1:carton-1',
      '2:inner',
      '1:carton-2',
    ]);
  });

  it('gives every status a tag colour', () => {
    expect(loadUnitStatusColor('damaged')).toBe('error');
    expect(loadUnitStatusColor('staged')).toBe('gold');
    expect(shipmentStatusColor('dispatched')).toBe('success');
    expect(shipmentStatusColor('cancelled')).toBe('error');
  });

  it('strips the trailing zeros of a quantity', () => {
    expect(trimQuantity('10.0000')).toBe('10');
    expect(trimQuantity('2.5000')).toBe('2.5');
    expect(trimQuantity('100')).toBe('100');
    expect(trimQuantity(null)).toBe('0');
    expect(trimQuantity(0.25)).toBe('0.25');
  });
});

describe('scan helpers', () => {
  it('reads the 18 digits of a scanned SSCC with or without its application identifier', () => {
    expect(normalizeScan('(00) 306141411234567893')).toBe('306141411234567893');
    expect(normalizeScan('00306141411234567893')).toBe('306141411234567893');
    expect(normalizeScan('306141411234567893')).toBe('306141411234567893');
    expect(normalizeScan(' LPN-000001 ')).toBe('LPN-000001');
  });

  it('compares codes ignoring case and spaces', () => {
    expect(sameCode(' wh-a01 ', 'WH-A01')).toBe(true);
    expect(sameCode('x', 'y')).toBe(false);
    expect(sameCode('x', null)).toBe(false);
    expect(sameCode('', undefined)).toBe(false);
  });
});

describe('putaway score helpers', () => {
  it('sums the parts of the score and expresses each as a share of its weight', () => {
    expect(scoreTotal({ velocity: 30, capacity: 12.5, consolidation: 0, distance: 7.25 })).toBe(
      49.8,
    );
    expect(scorePercent(15, 30)).toBe(50);
    expect(scorePercent(40, 30)).toBe(100);
    expect(scorePercent(-1, 30)).toBe(0);
    expect(scorePercent(5, 0)).toBe(0);
  });
});

describe('countdown', () => {
  it('formats the time left as hours, minutes and seconds', () => {
    expect(formatCountdown(3725)).toBe('01:02:05');
    expect(formatCountdown(59)).toBe('00:00:59');
    expect(formatCountdown(0)).toBe('00:00:00');
  });

  it('has no countdown once the cut-off has passed', () => {
    expect(formatCountdown(null)).toBeNull();
    expect(formatCountdown(-5)).toBeNull();
  });
});

describe('feedback', () => {
  it('prefers the problem detail, then the message, of the API', () => {
    expect(
      apiMessage(
        new HttpErrorResponse({ status: 422, error: { detail: 'Bin locked', message: 'Other' } }),
      ),
    ).toBe('Bin locked');
    expect(
      apiMessage(new HttpErrorResponse({ status: 422, error: { message: 'Not allowed' } })),
    ).toBe('Not allowed');
    expect(apiMessage(new HttpErrorResponse({ status: 500, error: null }))).toBeNull();
    expect(apiMessage(new Error('boom'))).toBeNull();
  });

  it('builds the feedback of a refusal and of a success', () => {
    expect(failure(new HttpErrorResponse({ status: 422, error: { message: 'No' } }))).toEqual({
      type: 'error',
      key: 'WMSENT.UI.error.unknown',
      text: 'No',
    });
    expect(failure(new Error('x'), 'WMSENT.UI.error.load')).toEqual({
      type: 'error',
      key: 'WMSENT.UI.error.load',
    });
    expect(success('WMSENT.UI.units.moved')).toEqual({
      type: 'success',
      key: 'WMSENT.UI.units.moved',
      params: {},
    });
  });
});

describe('numbers', () => {
  it('reads a form value as a number or null', () => {
    expect(toNumber('12.5')).toBe(12.5);
    expect(toNumber(0)).toBe(0);
    expect(toNumber('')).toBeNull();
    expect(toNumber(null)).toBeNull();
    expect(toNumber('abc')).toBeNull();
  });
});

describe('type guard of the fixtures', () => {
  it('keeps the unit shape the explorer reads', () => {
    const unit = { id: 'u', status: 'open', parent_load_unit_id: null, bin_id: 'b' } as WeLoadUnit;
    expect(unitAbilities(unit).pack).toBe(true);
  });
});
