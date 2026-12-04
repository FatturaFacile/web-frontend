import { describe, expect, it } from 'vitest';
import { buildDataParams, nextSortState, sortOrderOf } from './platform-data.util';

describe('platform data util', () => {
  it('turns the sort of the table into the API sort', () => {
    expect(nextSortState([{ key: 'company_name', value: 'ascend' }])).toEqual({
      key: 'company_name',
      direction: 'asc',
    });
    expect(nextSortState([{ key: 'created_at', value: 'descend' }])).toEqual({
      key: 'created_at',
      direction: 'desc',
    });
    expect(nextSortState([{ key: 'email', value: null }])).toEqual({ key: null, direction: 'asc' });
    expect(nextSortState([])).toEqual({ key: null, direction: 'asc' });
  });

  it('shows the sort order only on the sorted column', () => {
    const sort = { key: 'sku', direction: 'desc' as const };

    expect(sortOrderOf(sort, 'sku')).toBe('descend');
    expect(sortOrderOf(sort, 'name')).toBeNull();
    expect(sortOrderOf({ key: 'sku', direction: 'asc' }, 'sku')).toBe('ascend');
  });

  it('builds the query of a page and leaves empty values to the server defaults', () => {
    expect(
      buildDataParams({ page: 2, perPage: 50, sort: { key: null, direction: 'asc' }, search: '' }),
    ).toEqual({ page: 2, per_page: 50 });
    expect(
      buildDataParams({
        page: 1,
        perPage: 25,
        sort: { key: 'sku', direction: 'desc' },
        search: 'vite',
      }),
    ).toEqual({
      page: 1,
      per_page: 25,
      sort: 'sku',
      direction: 'desc',
      search: 'vite',
    });
  });
});
