import { HttpErrorResponse } from '@angular/common/http';
import { describe, expect, it } from 'vitest';
import { EwBagItem, EwLotStage } from '@core';
import {
  activeStage,
  addLine,
  attempt,
  availabilityColor,
  caliberLabel,
  countByStatus,
  errorKey,
  failureOf,
  feedbackOf,
  groupByTray,
  itemStatusColor,
  lotProgress,
  lotStatusColor,
  parseCaliber,
  progressPercent,
  round,
  scrapColor,
  scrapLevel,
  scrapOf,
  stageStatusColor,
  toNumber,
} from './eyewear.util';

function stage(overrides: Partial<EwLotStage> = {}): EwLotStage {
  return {
    id: 's1',
    lot_id: 'l1',
    sequence: 1,
    stage: 'CNC_MILLING',
    status: 'DONE',
    subcontractor_contact_id: null,
    subcontractor_name: null,
    quantity_in: 100,
    quantity_out: 94,
    scrap_quantity: 6,
    scrap_percent: '6.00',
    expected_scrap_percent: '6.00',
    scrap_variance: 0,
    scrap_alert: false,
    expected_end: null,
    started_at: null,
    completed_at: null,
    ...overrides,
  };
}

function item(overrides: Partial<EwBagItem> = {}): EwBagItem {
  return {
    id: 'i1',
    bag_id: 'b1',
    variant_id: 'v1',
    sku: 'AUR-01',
    tray_number: 1,
    barcode: 'HT00000001-01',
    status: 'IN_CONSIGNMENT',
    unit_price: '85.00',
    resolved_at: null,
    ...overrides,
  };
}

describe('eyewear util', () => {
  it('builds and parses the caliber label of a frame', () => {
    expect(caliberLabel({ lensWidth: 52, bridge: 18, templeLength: 145 })).toBe('52□18-145');
    expect(parseCaliber('52□18-145')).toEqual({ lensWidth: 52, bridge: 18, templeLength: 145 });
    expect(parseCaliber('52 18 145')).toEqual({ lensWidth: 52, bridge: 18, templeLength: 145 });
    expect(parseCaliber('52x18-145')?.bridge).toBe(18);
    expect(parseCaliber('52-18-145')?.templeLength).toBe(145);
  });

  it('refuses a caliber that is not a measure triple or is out of range', () => {
    expect(parseCaliber('abc')).toBeNull();
    expect(parseCaliber('52□18')).toBeNull();
    expect(parseCaliber('10□18-145')).toBeNull();
    expect(parseCaliber('52□40-145')).toBeNull();
    expect(parseCaliber('52□18-300')).toBeNull();
  });

  it('turns an API problem into the translation key and the placeholders of the error', () => {
    const error = new HttpErrorResponse({
      status: 422,
      error: { code: 'insufficient_stock', context: { sku: 'AUR-01', available: 2, requested: 5 } },
    });

    expect(failureOf(error)).toEqual({
      ok: false,
      errorKey: 'eyewear.error.insufficient_stock',
      code: 'insufficient_stock',
      params: { sku: 'AUR-01', available: '2', requested: '5' },
    });
    expect(errorKey(null)).toBe('eyewear.error.unknown');
    expect(failureOf(new Error('x')).errorKey).toBe('eyewear.error.unknown');
  });

  it('wraps a write in an outcome and a feedback message', async () => {
    const ok = await attempt(() => Promise.resolve(1));
    const failed = await attempt(() =>
      Promise.reject(new HttpErrorResponse({ error: { code: 'bag_closed' } })),
    );

    expect(feedbackOf(ok, 'eyewear.message.modelSaved')).toEqual({
      type: 'success',
      key: 'eyewear.message.modelSaved',
      params: {},
    });
    expect(feedbackOf(failed, '').key).toBe('eyewear.error.bag_closed');
    expect(feedbackOf(failed, '').type).toBe('error');
  });

  it('converts numbers and rounds', () => {
    expect(toNumber('12.5')).toBe(12.5);
    expect(toNumber(null)).toBe(0);
    expect(toNumber('x')).toBe(0);
    expect(round(1.005, 2)).toBe(1.01);
  });

  it('measures the progress of a lot and finds the stage in progress', () => {
    const stages = [
      stage(),
      stage({ id: 's2', status: 'IN_PROGRESS' }),
      stage({ id: 's3', status: 'PENDING' }),
    ];

    expect(lotProgress(stages)).toBe(33);
    expect(lotProgress([])).toBe(0);
    expect(activeStage(stages)?.id).toBe('s2');
    expect(activeStage([stage()])).toBeNull();
  });

  it('classifies the scrap of a finished stage against the expected one', () => {
    expect(scrapLevel(stage({ status: 'IN_PROGRESS' }))).toBe('none');
    expect(scrapLevel(stage())).toBe('ok');
    expect(scrapLevel(stage({ scrap_percent: '7.50' }))).toBe('warn');
    expect(scrapLevel(stage({ scrap_percent: '12.00', scrap_alert: true }))).toBe('alert');
    expect(scrapColor('alert')).toBe('red');
    expect(scrapColor('warn')).toBe('orange');
    expect(scrapColor('ok')).toBe('green');
    expect(scrapColor('none')).toBe('default');
  });

  it('computes the scrap of a hand over and never a negative one', () => {
    expect(scrapOf(100, 94)).toBe(6);
    expect(scrapOf(100, 120)).toBe(0);
  });

  it('groups the pieces of a bag by tray in tray order and counts the positions', () => {
    const items = [
      item({ id: 'a', tray_number: 2 }),
      item({ id: 'b', tray_number: 1, status: 'RETURNED_GOOD' }),
      item({ id: 'c', tray_number: 2, status: 'RETURNED_GOOD' }),
    ];

    expect(groupByTray(items).map((group) => [group.tray, group.items.length])).toEqual([
      [1, 1],
      [2, 2],
    ]);
    expect(countByStatus(items)).toEqual({ IN_CONSIGNMENT: 1, RETURNED_GOOD: 2 });
  });

  it('raises the quantity of a line that is already in the order', () => {
    const first = addLine([], { variant_id: 'v1', quantity: 1 });
    const second = addLine(first, { variant_id: 'v1', quantity: 2 });
    const scanned = addLine(second, { barcode: 'HT1', quantity: 1 });
    const again = addLine(scanned, { barcode: 'HT1', quantity: 4 });

    expect(second).toEqual([{ variant_id: 'v1', quantity: 3 }]);
    expect(again).toEqual([
      { variant_id: 'v1', quantity: 3 },
      { barcode: 'HT1', quantity: 5 },
    ]);
  });

  it('caps the progress bar of a POP rule between 0 and 100', () => {
    expect(progressPercent(0.456)).toBe(46);
    expect(progressPercent(1.7)).toBe(100);
    expect(progressPercent(-1)).toBe(0);
  });

  it('colours the statuses', () => {
    expect(stageStatusColor('DONE')).toBe('green');
    expect(stageStatusColor('IN_PROGRESS')).toBe('blue');
    expect(stageStatusColor('PENDING')).toBe('default');
    expect(lotStatusColor('COMPLETED')).toBe('green');
    expect(lotStatusColor('CANCELLED')).toBe('red');
    expect(itemStatusColor('MISSING_UNACCOUNTED')).toBe('red');
    expect(itemStatusColor('IN_CONSIGNMENT')).toBe('blue');
    expect(availabilityColor('READY_TO_SHIP')).toBe('green');
    expect(availabilityColor('IN_PRODUCTION')).toBe('orange');
    expect(availabilityColor('OUT_OF_STOCK')).toBe('red');
  });
});
