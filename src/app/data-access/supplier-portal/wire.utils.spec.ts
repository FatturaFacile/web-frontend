import { describe, expect, it } from 'vitest';
import { mapMeta, mapPage, num, numOrNull, text } from './wire.utils';

describe('wire utils', () => {
  it('maps the paginator block and falls back on the item count when the endpoint does not paginate', () => {
    expect(mapMeta({ current_page: 2, per_page: 10, total: 31, last_page: 4 }, 10)).toEqual({ currentPage: 2, perPage: 10, total: 31, lastPage: 4 });
    expect(mapMeta(undefined, 3)).toEqual({ currentPage: 1, perPage: 25, total: 3, lastPage: 1 });
    expect(mapMeta(undefined, 40).perPage).toBe(40);
  });

  it('maps every item of a page and tolerates a missing data array', () => {
    expect(mapPage({ data: [1, 2], meta: { total: 2 } }, (value) => value * 2).items).toEqual([2, 4]);
    expect(mapPage({ meta: undefined } as unknown as { data: number[] }, (value: number) => value).items).toEqual([]);
  });

  it('reads decimals sent as strings or numbers', () => {
    expect(num('12.50')).toBe(12.5);
    expect(num(3)).toBe(3);
    expect(num(null)).toBe(0);
    expect(numOrNull('7.25')).toBe(7.25);
    expect(numOrNull(undefined)).toBeNull();
  });

  it('keeps a decimal as text and uses the fallback when it is absent', () => {
    expect(text(12.5)).toBe('12.5');
    expect(text('9.99')).toBe('9.99');
    expect(text(null)).toBe('0.00');
    expect(text('', '1.00')).toBe('1.00');
  });
});
