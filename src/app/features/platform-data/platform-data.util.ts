import type { NzTableSortOrder } from 'ng-zorro-antd/table';
import type { PlatformDataQuery } from '@core/models/platform-scale.model';

export interface SortState {
  key: string | null;
  direction: 'asc' | 'desc';
}

/** The sort the table reports (one column at most) as the API's `sort` and `direction`. */
export function nextSortState(
  sort: readonly { key: string; value: NzTableSortOrder }[],
): SortState {
  const active = sort.find((item) => item.value === 'ascend' || item.value === 'descend');

  return active === undefined
    ? { key: null, direction: 'asc' }
    : { key: active.key, direction: active.value === 'ascend' ? 'asc' : 'desc' };
}

/** The sort order a column header shows. */
export function sortOrderOf(sort: SortState, column: string): NzTableSortOrder {
  if (sort.key !== column) {
    return null;
  }

  return sort.direction === 'asc' ? 'ascend' : 'descend';
}

/** The query of one page of the data endpoint: empty values are left out, so the server defaults apply. */
export function buildDataParams(input: {
  page: number;
  perPage: number;
  sort: SortState;
  search: string;
}): PlatformDataQuery {
  return {
    page: input.page,
    per_page: input.perPage,
    ...(input.sort.key !== null ? { sort: input.sort.key, direction: input.sort.direction } : {}),
    ...(input.search !== '' ? { search: input.search } : {}),
  };
}
