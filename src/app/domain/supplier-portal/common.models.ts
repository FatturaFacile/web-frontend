/** Pagination block of a list answered by the supplier portal API. */
export interface PageMeta {
  currentPage: number;
  perPage: number;
  total: number;
  lastPage: number;
}

/** One server-side page of a list. */
export interface Page<T> {
  items: T[];
  meta: PageMeta;
}

/** Page used before the first answer of the API. */
export const EMPTY_PAGE_META: PageMeta = { currentPage: 1, perPage: 25, total: 0, lastPage: 1 };

/** Parses a decimal string of the API ("97.50") into a number; empty and unparsable values become null. */
export function toNumber(value: string | number | null | undefined): number | null {
  if (value === null || value === undefined || value === '') {
    return null;
  }
  const parsed = typeof value === 'number' ? value : Number(value);
  return Number.isFinite(parsed) ? parsed : null;
}
