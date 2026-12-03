import { HttpErrorResponse } from '@angular/common/http';
import { TestBed } from '@angular/core/testing';
import { NzNotificationService } from 'ng-zorro-antd/notification';
import { of, throwError } from 'rxjs';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { MpsApiService } from './mps-api.service';
import { bucket, HORIZON, matrix, row, SCHEDULE, VALIDATION } from './mps.fixtures';
import { MpsStore, warningKey } from './mps.store';

const ok = <T>(data: T) => of({ success: true, message: '', data });

const SUMMARY = {
  schedules: 1,
  buckets: 4,
  negative_pab_buckets: 0,
  below_safety_buckets: 1,
  overloaded_buckets: 1,
};

describe('MpsStore', () => {
  let api: Record<string, ReturnType<typeof vi.fn>>;
  let notification: {
    success: ReturnType<typeof vi.fn>;
    error: ReturnType<typeof vi.fn>;
    warning: ReturnType<typeof vi.fn>;
  };
  let store: MpsStore;

  beforeEach(() => {
    api = {
      horizons: vi.fn(() => ok([HORIZON])),
      saveHorizon: vi.fn(() => ok({ ...HORIZON, id: 'h2', code: 'MPS-2' })),
      matrix: vi.fn(() => ok(matrix())),
      saveSchedule: vi.fn(() => ok(SCHEDULE)),
      deleteSchedule: vi.fn(() => ok(null)),
      importDemand: vi.fn(() =>
        ok({
          import: {
            schedules: 1,
            forecast_buckets: 3,
            order_buckets: 2,
            skipped_frozen_buckets: 1,
            quota_fallback_buckets: 0,
          },
          recalculation: SUMMARY,
        }),
      ),
      recalculate: vi.fn(() => ok(SUMMARY)),
      validation: vi.fn(() => ok(VALIDATION)),
      release: vi.fn(() =>
        ok({
          released_buckets: 3,
          released_quantity: 240,
          released_items: 1,
          validation: VALIDATION,
        }),
      ),
      updateCell: vi.fn(() => ok({ bucket: bucket(3), warnings: [], summary: SUMMARY })),
    };
    notification = { success: vi.fn(), error: vi.fn(), warning: vi.fn() };

    TestBed.configureTestingModule({
      providers: [
        MpsStore,
        { provide: MpsApiService, useValue: api },
        { provide: NzNotificationService, useValue: notification },
      ],
    });
    store = TestBed.inject(MpsStore);
  });

  it('loads the horizons', () => {
    store.loadHorizons().subscribe();

    expect(store.horizons()).toEqual([HORIZON]);
    expect(store.horizonsLoading()).toBe(false);
  });

  it('selecting a horizon drops the matrix, the draft and the filters', () => {
    store.selectedHorizonId.set('h1');
    store.loadMatrix().subscribe();
    store.setFilters({ search: 'FG' });
    store.startDraft({ bucketId: 'b3', field: 'confirmed_mps_receipt_qty', value: 1 });

    store.selectHorizon('h2');

    expect(store.selectedHorizonId()).toBe('h2');
    expect(store.matrix()).toBeNull();
    expect(store.draft()).toBeNull();
    expect(store.filters()).toEqual({ warehouseId: null, search: '' });
  });

  it('loads the matrix of the selected horizon with the filters', () => {
    store.selectHorizon('h1');
    store.setFilters({ warehouseId: 'w1', search: 'FG' });
    store.loadMatrix().subscribe();

    expect(api['matrix']).toHaveBeenCalledWith('h1', { warehouseId: 'w1', search: 'FG' });
    expect(store.columns()).toHaveLength(4);
    expect(store.rows()).toHaveLength(1);
    expect(store.horizon()?.code).toBe('MPS-1');
    expect(store.matrixLoading()).toBe(false);
  });

  it('does nothing without a selected horizon', () => {
    let result: unknown = 'untouched';

    store.loadMatrix().subscribe((value) => (result = value));
    store.importDemand('Auto').subscribe();
    store.recalculate().subscribe();
    store.release(false).subscribe();

    expect(result).toBeNull();
    expect(api['matrix']).not.toHaveBeenCalled();
    expect(api['importDemand']).not.toHaveBeenCalled();
    expect(api['recalculate']).not.toHaveBeenCalled();
    expect(api['release']).not.toHaveBeenCalled();
  });

  it('derives the warehouses, the shortages, the overloads and the frozen buckets from the matrix', () => {
    store.matrix.set(
      matrix([
        row([{ projected_available_balance_pab: -5 }, { projected_available_balance_pab: -1 }]),
        row([], { id: 's2', warehouse_id: 'w2', warehouse_name: 'Second' }),
      ]),
    );

    expect(store.warehouses()).toEqual([
      { id: 'w1', name: 'Main warehouse' },
      { id: 'w2', name: 'Second' },
    ]);
    expect(store.shortageCount()).toBe(2);
    expect(store.overloadedCount()).toBe(1);
    expect(store.frozenCount()).toBe(1);
  });

  it('creates a horizon, selects it and reloads the matrix', () => {
    store.selectHorizon('h1');
    store.horizons.set([HORIZON]);

    store.saveHorizon({ ...HORIZON } as never, null).subscribe();

    expect(api['saveHorizon']).toHaveBeenCalledWith(expect.anything(), null);
    expect(store.horizons().map((horizon) => horizon.id)).toEqual(['h2', 'h1']);
    expect(store.selectedHorizonId()).toBe('h2');
    expect(api['matrix']).toHaveBeenCalledWith('h2', expect.anything());
    expect(notification.success).toHaveBeenCalled();
    expect(store.saving()).toBe(false);
  });

  it('adds and removes an item and reloads the matrix each time', () => {
    store.selectHorizon('h1');
    let removed: boolean | undefined;

    store.saveSchedule({ mfg_item_id: 'i1' } as never, null).subscribe();
    store.removeSchedule('s1').subscribe((done) => (removed = done));

    expect(api['saveSchedule']).toHaveBeenCalledWith({ mfg_item_id: 'i1' }, 'h1', null);
    expect(api['deleteSchedule']).toHaveBeenCalledWith('s1');
    expect(api['matrix']).toHaveBeenCalledTimes(2);
    expect(removed).toBe(true);
  });

  it('imports the demand and reports the frozen buckets that only got their orders', () => {
    store.selectHorizon('h1');

    store.importDemand('AiForecast').subscribe();

    expect(api['importDemand']).toHaveBeenCalledWith('h1', 'AiForecast');
    expect(api['matrix']).toHaveBeenCalled();
    expect(notification.success).toHaveBeenCalled();
    expect(store.importing()).toBe(false);
  });

  it('recalculates and refreshes the matrix and the RCCP series', () => {
    store.selectHorizon('h1');

    store.recalculate().subscribe();

    expect(api['recalculate']).toHaveBeenCalledWith('h1');
    expect(api['matrix']).toHaveBeenCalledTimes(1);
    expect(store.recalculating()).toBe(false);
  });

  it('loads the pre-release validation', () => {
    store.selectHorizon('h1');

    store.loadValidation().subscribe();

    expect(store.validation()).toEqual(VALIDATION);
    expect(store.validating()).toBe(false);
  });

  it('releases to MRP with the acknowledgement the planner gave', () => {
    store.selectHorizon('h1');
    let released: unknown;

    store.release(true).subscribe((result) => (released = result));

    expect(api['release']).toHaveBeenCalledWith('h1', true);
    expect(released).toMatchObject({ released_buckets: 3, released_quantity: 240 });
    expect(notification.success).toHaveBeenCalled();
    expect(store.releasing()).toBe(false);
  });

  it('reports a rejected release as a notification and emits null', () => {
    api['release'] = vi.fn(() =>
      throwError(
        () =>
          new HttpErrorResponse({
            status: 422,
            error: { detail: 'The plan cannot be released: nothing_to_release.' },
          }),
      ),
    );
    store.selectHorizon('h1');
    let released: unknown = 'untouched';

    store.release(false).subscribe((result) => (released = result));

    expect(released).toBeNull();
    expect(notification.error).toHaveBeenCalledWith(
      expect.anything(),
      'The plan cannot be released: nothing_to_release.',
    );
    expect(store.releasing()).toBe(false);
  });

  it('shows the permission message on a 403', () => {
    api['recalculate'] = vi.fn(() => throwError(() => new HttpErrorResponse({ status: 403 })));
    store.selectHorizon('h1');

    store.recalculate().subscribe();

    expect(notification.error).toHaveBeenCalled();
  });

  describe('updateCell', () => {
    beforeEach(() => store.selectHorizon('h1'));

    it('saves a liquid bucket through the plain endpoint, clears the draft and reloads the matrix', () => {
      store.startDraft({ bucketId: 'b3', field: 'confirmed_mps_receipt_qty', value: 60 });
      expect(store.dirty()).toBe(true);

      store.updateCell(bucket(3), { field: 'confirmed_mps_receipt_qty', value: 60 }).subscribe();

      expect(api['updateCell']).toHaveBeenCalledWith(
        'b3',
        { field: 'confirmed_mps_receipt_qty', value: 60 },
        false,
      );
      expect(store.draft()).toBeNull();
      expect(store.dirty()).toBe(false);
      expect(api['matrix']).toHaveBeenCalledTimes(1);
      expect(store.savingCell()).toBe(false);
    });

    it('sends a frozen, locked or released bucket through the management override', () => {
      store
        .updateCell(bucket(0), { field: 'confirmed_mps_receipt_qty', value: 40, note: 'Why' })
        .subscribe();
      store
        .updateCell(bucket(3, { is_manually_locked: true }), {
          field: 'forecast_demand_qty',
          value: 5,
          note: 'Why',
        })
        .subscribe();
      store
        .updateCell(bucket(3, { released_at: '2028-02-01T00:00:00+00:00' }), {
          field: 'confirmed_mps_receipt_qty',
          value: 5,
          note: 'Why',
        })
        .subscribe();

      expect(api['updateCell'].mock.calls.map((call) => call[2])).toEqual([true, true, true]);
    });

    it('locks and unlocks a bucket that is only locked by hand without the override', () => {
      store
        .updateCell(bucket(3), { field: 'is_manually_locked', value: null, locked: true })
        .subscribe();
      store
        .updateCell(bucket(3, { is_manually_locked: true }), {
          field: 'is_manually_locked',
          value: null,
          locked: false,
        })
        .subscribe();

      expect(api['updateCell'].mock.calls.map((call) => call[2])).toEqual([false, false]);
    });

    it('shows the capacity and material warning of a slushy edit', () => {
      api['updateCell'] = vi.fn(() =>
        ok({ bucket: bucket(1), warnings: ['slushy_zone_capacity_check'], summary: SUMMARY }),
      );

      store.updateCell(bucket(1), { field: 'confirmed_mps_receipt_qty', value: 80 }).subscribe();

      expect(notification.warning).toHaveBeenCalledTimes(1);
    });

    it('keeps the draft of another cell the planner moved on to', () => {
      store.startDraft({ bucketId: 'b2', field: 'confirmed_mps_receipt_qty', value: 7 });

      store.updateCell(bucket(3), { field: 'confirmed_mps_receipt_qty', value: 60 }).subscribe();

      expect(store.draft()?.bucketId).toBe('b2');
    });

    it('reports a refused edit and emits null', () => {
      api['updateCell'] = vi.fn(() =>
        throwError(
          () =>
            new HttpErrorResponse({
              status: 422,
              error: {
                detail: 'The bucket is frozen; a management override is required to change it.',
              },
            }),
        ),
      );
      let result: unknown = 'untouched';

      store
        .updateCell(bucket(3), { field: 'confirmed_mps_receipt_qty', value: 1 })
        .subscribe((value) => (result = value));

      expect(result).toBeNull();
      expect(notification.error).toHaveBeenCalled();
      expect(store.savingCell()).toBe(false);
    });
  });

  it('maps the governance warning codes to translation keys', () => {
    expect(warningKey('slushy_zone_capacity_check')).toBe('MPS.WARN_SLUSHY');
    expect(warningKey('frozen_zone_management_override')).toBe('MPS.WARN_OVERRIDE');
  });
});
