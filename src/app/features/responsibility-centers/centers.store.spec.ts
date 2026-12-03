import { HttpErrorResponse } from '@angular/common/http';
import { TestBed } from '@angular/core/testing';
import { of, throwError } from 'rxjs';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { RcCenterPayload, ResponsibilityCentersApiService } from '@core';
import { CentersStore } from './centers.store';

const wrap = <T>(data: T) => ({ success: true, message: '', data });

const pnl = {
  center: { id: 'a', code: 'A', name: 'Center A', center_type: 'PROFIT' },
  period: { from: '', to: '' },
  scorecard: {},
  children: [],
};

describe('CentersStore', () => {
  let api: Record<string, ReturnType<typeof vi.fn>>;
  let store: InstanceType<typeof CentersStore>;

  beforeEach(() => {
    api = {
      getDictionary: vi.fn(() =>
        of(
          wrap({
            center_types: [],
            pricing_rules: [],
            cost_centers: [],
            companies: [],
            currencies: ['CHF'],
          }),
        ),
      ),
      getTree: vi.fn(() => of(wrap([{ id: 'a', children: [] }]))),
      getPnlOverview: vi.fn(() => of(wrap([{ center: { id: 'a' }, scorecard: {} }]))),
      getPnl: vi.fn(() => of(wrap(pnl))),
      createCenter: vi.fn(() => of(wrap({ id: 'b' }))),
      updateCenter: vi.fn(() => of(wrap({ id: 'a' }))),
      deleteCenter: vi.fn(() => of(wrap(null))),
    };
    TestBed.configureTestingModule({
      providers: [CentersStore, { provide: ResponsibilityCentersApiService, useValue: api }],
    });
    store = TestBed.inject(CentersStore);
  });

  it('loads the dictionary, the tree and the overview of the year', async () => {
    await store.init();

    expect(store.tree()).toHaveLength(1);
    expect(store.overview()).toHaveLength(1);
    expect(store.dictionary()?.currencies).toEqual(['CHF']);
    expect(api['getPnl']).not.toHaveBeenCalled();
  });

  it('loads the scorecard of the selected center and follows the period', async () => {
    await store.init();
    await store.select('a');
    expect(store.pnl()?.center.id).toBe('a');

    await store.setPeriod({ from: '2028-01-01', to: '2028-03-31' });
    expect(api['getPnl']).toHaveBeenLastCalledWith('a', { from: '2028-01-01', to: '2028-03-31' });
    expect(api['getPnlOverview']).toHaveBeenLastCalledWith({
      from: '2028-01-01',
      to: '2028-03-31',
    });
  });

  it('creates or changes a center and refreshes the views', async () => {
    const payload = { code: 'B', name: 'B' } as RcCenterPayload;

    expect((await store.save(null, payload)).ok).toBe(true);
    expect(api['createCenter']).toHaveBeenCalledWith(payload);

    expect((await store.save('a', payload)).ok).toBe(true);
    expect(api['updateCenter']).toHaveBeenCalledWith('a', payload);
    expect(api['getTree']).toHaveBeenCalledTimes(2);
    expect(store.saving()).toBe(false);
  });

  it('answers the key of the refusal when a center cannot be deleted', async () => {
    api['deleteCenter'].mockReturnValue(
      throwError(
        () => new HttpErrorResponse({ status: 422, error: { code: 'center_has_children' } }),
      ),
    );

    const outcome = await store.remove('a');

    expect(outcome.ok).toBe(false);
    expect(outcome.errorKey).toBe('rc.error.center_has_children');
    expect(store.error()).toBe('rc.error.center_has_children');
  });

  it('clears the selection when the selected center is deleted', async () => {
    await store.init();
    await store.select('a');

    expect((await store.remove('a')).ok).toBe(true);
    expect(store.selectedId()).toBeNull();
    expect(store.pnl()).toBeNull();
  });
});
