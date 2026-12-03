import { HttpErrorResponse } from '@angular/common/http';
import { describe, expect, it } from 'vitest';
import {
  TE_OK,
  TILE_GRID,
  attempt,
  choroplethLevel,
  determinationPayload,
  errorText,
  failureOf,
  gaugeStatus,
  mapTiles,
  overlapsAny,
  parseQuarter,
  passedShare,
  quarterOf,
  quartersOfYear,
  rateOn,
  timelineSegments,
  toAmount,
  toIsoDate,
  type TeSimulatorForm,
} from './tax-engine.util';

const form: TeSimulatorForm = {
  seller_country: 'IT',
  ship_from_country: '',
  ship_to_country: 'DE',
  buyer_type: 'B2C_PrivateConsumer',
  product_tax_group: 'StandardGoods',
  net_amount: 1000,
  currency: 'eur',
  invoice_date: new Date(2026, 1, 10),
  service_start: null,
  service_end: null,
  vies_valid: true,
  allocation_method: 'day_count',
  document_locale: 'it',
};

describe('tax engine util', () => {
  it('builds the request of the simulator', () => {
    const payload = determinationPayload(form);

    expect(payload.ship_from_country).toBe('IT');
    expect(payload.currency).toBe('EUR');
    expect(payload.net_amount).toBe('1000.00');
    expect(payload.invoice_date).toBe('2026-02-10');
    expect(payload.service_period_start_date).toBeNull();
    expect(payload.buyer_vies_valid).toBeNull();
    expect(determinationPayload({ ...form, buyer_type: 'B2B_ValidViesOrUid' }).buyer_vies_valid).toBe(true);
  });

  it('uses today when the invoice date is blank', () => {
    expect(determinationPayload({ ...form, invoice_date: null }, new Date(2026, 3, 15)).invoice_date).toBe('2026-04-15');
  });

  it('formats dates and amounts', () => {
    expect(toIsoDate(new Date(2024, 0, 5))).toBe('2024-01-05');
    expect(toAmount('12.345')).toBe('12.35');
    expect(toAmount(null)).toBe('0.00');
  });

  it('works out quarters', () => {
    expect(quarterOf(new Date(2026, 3, 1))).toBe('2026-Q2');
    expect(quartersOfYear(2026)).toEqual(['2026-Q4', '2026-Q3', '2026-Q2', '2026-Q1']);
    expect(parseQuarter('2026-Q3')).toEqual({ year: 2026, quarter: 3 });
    expect(parseQuarter('2026-Q5')).toBeNull();
  });

  it('turns a refusal of the API into an outcome and then into text', async () => {
    const error = new HttpErrorResponse({
      status: 422,
      error: { code: 'no_rate_for_date', detail: 'No rate', context: { date: '2009-01-01', ignored: { a: 1 } } },
    });

    expect(failureOf(error)).toEqual({ ok: false, code: 'no_rate_for_date', message: 'No rate', context: { date: '2009-01-01' } });
    expect(await attempt(() => Promise.resolve())).toEqual(TE_OK);
    expect((await attempt(() => Promise.reject(error))).code).toBe('no_rate_for_date');

    const translate = (key: string): string => (key === 'TAXENG.ERR.no_rate_for_date' ? 'No rate on that date' : key);

    expect(errorText(failureOf(error), translate)).toBe('No rate on that date');
    expect(errorText({ ok: false, code: 'other', message: 'Server text', context: undefined }, translate)).toBe('Server text');
    expect(errorText({ ok: false, code: null, message: null, context: undefined }, translate)).toBe('TAXENG.FEEDBACK.unknown');
  });

  it('shares the criteria that held', () => {
    expect(passedShare([])).toBe(0);
    expect(passedShare([{ passed: true }, { passed: false }, { passed: true }, { passed: true }])).toBe(75);
  });

  it('lays the split on a bar by allocation units', () => {
    const segments = timelineSegments([{ allocation_units: 184 }, { allocation_units: 182 }] as never);

    expect(segments[0].left).toBe(0);
    expect(segments[0].width + segments[1].width).toBeCloseTo(100);
    expect(segments[1].left).toBeCloseTo(segments[0].width);
  });

  it('finds the rate of a date and the overlap of an interval', () => {
    const intervals = [
      { id: 'a', valid_from_date: '2018-01-01', valid_to_date: '2023-12-31', percentage_rate: '7.700' },
      { id: 'b', valid_from_date: '2024-01-01', valid_to_date: null, percentage_rate: '8.100' },
    ];

    expect(rateOn({ intervals } as never, '2023-12-31')).toBe('7.700');
    expect(rateOn({ intervals } as never, '2024-01-01')).toBe('8.100');
    expect(rateOn({ intervals } as never, '2010-01-01')).toBeNull();
    expect(overlapsAny(intervals, '2028-01-01', null)).toBe(true);
    expect(overlapsAny(intervals, '2028-01-01', null, 'b')).toBe(false);
    expect(overlapsAny([intervals[0]], '2024-01-01', null)).toBe(false);
  });

  it('colours the map by revenue against the best country', () => {
    expect(choroplethLevel(0, 100)).toBe(0);
    expect(choroplethLevel(1, 100)).toBe(1);
    expect(choroplethLevel(100, 100)).toBe(5);

    const tiles = mapTiles([
      { country_iso2: 'DE', revenue_eur: '1500.00' },
      { country_iso2: 'FR', revenue_eur: '300.00' },
    ] as never);

    expect(tiles).toHaveLength(Object.keys(TILE_GRID).length);
    expect(tiles.find((tile) => tile.iso === 'DE')?.level).toBe(5);
    expect(tiles.find((tile) => tile.iso === 'FR')?.level).toBe(1);
    expect(tiles.find((tile) => tile.iso === 'IT')?.level).toBe(0);
  });

  it('gives every EU Member State and Switzerland its own tile', () => {
    const cells = Object.values(TILE_GRID).map(([column, row]) => `${column}:${row}`);

    expect(new Set(cells).size).toBe(cells.length);
    expect(Object.keys(TILE_GRID)).toHaveLength(28);
    expect(TILE_GRID).toHaveProperty('CH');
  });

  it('flags a reached threshold and warns above 80 percent', () => {
    expect(gaugeStatus(100, true)).toBe('exception');
    expect(gaugeStatus(85, false)).toBe('active');
    expect(gaugeStatus(20, false)).toBe('success');
  });
});
