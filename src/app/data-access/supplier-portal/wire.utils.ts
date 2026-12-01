import { Page, PageMeta, toNumber } from '@domain/supplier-portal/common.models';

/** Pagination block of the supplier portal lists (the Laravel paginator, possibly without `from` and `to`). */
export interface WireMeta {
  current_page?: number;
  per_page?: number;
  total?: number;
  last_page?: number;
}

/** A list answer: the items, plus the pagination block when the endpoint paginates. */
export interface WireList<T> {
  data: T[];
  meta?: WireMeta;
}

/** A single record answer. */
export interface WireItem<T> {
  data: T;
}

export function mapMeta(meta: WireMeta | undefined, count: number): PageMeta {
  return {
    currentPage: meta?.current_page ?? 1,
    perPage: meta?.per_page ?? Math.max(count, 25),
    total: meta?.total ?? count,
    lastPage: meta?.last_page ?? 1,
  };
}

export function mapPage<D, T>(body: WireList<D>, mapItem: (dto: D) => T): Page<T> {
  const data = body.data ?? [];
  return { items: data.map(mapItem), meta: mapMeta(body.meta, data.length) };
}

/** Number of a decimal string; 0 when it is missing, for values the API always sends. */
export function num(value: string | number | null | undefined): number {
  return toNumber(value) ?? 0;
}

/** Number of a decimal string that may be absent. */
export function numOrNull(value: string | number | null | undefined): number | null {
  return toNumber(value);
}

/** The API sends strings for decimals but the endpoints have been seen to answer numbers too: both end up as text. */
export function text(value: string | number | null | undefined, fallback = '0.00'): string {
  return value === null || value === undefined || value === '' ? fallback : String(value);
}
