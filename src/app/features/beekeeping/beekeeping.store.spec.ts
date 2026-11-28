import { HttpErrorResponse } from '@angular/common/http';
import { TestBed } from '@angular/core/testing';
import { Observable, of, throwError } from 'rxjs';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { BeekeepingApiService } from '@core';
import { BeekeepingStore } from './beekeeping.store';
import { apiary, hive, lookups, mapData, wrap } from './beekeeping.testing';
import { EMPTY_INSPECTION_FORM, inspectionPayloadOf } from './beekeeping.util';

describe('BeekeepingStore', () => {
  let api: Record<string, ReturnType<typeof vi.fn>>;
  let store: InstanceType<typeof BeekeepingStore>;

  beforeEach(() => {
    api = {
      getLookups: vi.fn(() => of(wrap(lookups))),
      getDashboard: vi.fn(() =>
        of(
          wrap({
            apiaries: 2,
            hives: 8,
            nuclei: 1,
            orphaned_hives: 0,
            active_withdrawals: 1,
            batches_in_maturation: 0,
          }),
        ),
      ),
      getMap: vi.fn(() => of(wrap(mapData))),
      listApiaries: vi.fn(() => of(wrap([apiary('a-1'), apiary('a-2')]))),
      listHives: vi.fn(() =>
        of(
          wrap([
            hive('h-1'),
            hive('h-2', { alerts: ['swarming_risk'] }),
            hive('h-3', {
              withdrawal_lock: { until: '2026-07-10', product: 'amitraz', days_left: 5 },
            }),
          ]),
        ),
      ),
      createApiary: vi.fn(() => of(wrap(apiary('a-9')))),
      updateApiary: vi.fn(() => of(wrap(apiary('a-1')))),
      deleteApiary: vi.fn(() => of(wrap(null))),
      createHive: vi.fn(() => of(wrap(hive('h-9')))),
      updateHive: vi.fn(() => of(wrap(hive('h-1')))),
      deleteHive: vi.fn(() => of(wrap(null))),
      createInspection: vi.fn(() => of(wrap({ id: 'i-1' }))),
      createBatchInspection: vi.fn(() => of(wrap([{ id: 'i-1' }, { id: 'i-2' }]))),
      listInspections: vi.fn(() => of(wrap([{ id: 'i-1' }]))),
      downloadDocument: vi.fn(() => of(new Blob(['pdf']))),
    };
    TestBed.configureTestingModule({
      providers: [BeekeepingStore, { provide: BeekeepingApiService, useValue: api }],
    });
    store = TestBed.inject(BeekeepingStore);
  });

  it('loads the overview: the counts, the map and the apiaries', async () => {
    await store.loadOverview();

    expect(store.dashboard()?.hives).toBe(8);
    expect(store.map()?.apiaries).toHaveLength(3);
    expect(store.apiaries()).toHaveLength(2);
    expect(store.loading()).toBe(false);
    expect(store.error()).toBeNull();
  });

  it('reports a failed overview with the key of the problem code', async () => {
    api['getMap'].mockReturnValue(
      throwError(() => new HttpErrorResponse({ status: 500, error: { code: 'generic' } })),
    );

    await store.loadOverview();

    expect(store.error()).toBe('beekeeping.error.generic');
    expect(store.loading()).toBe(false);
  });

  it('reads the lookups once', async () => {
    await store.loadLookups();
    await store.loadLookups();

    expect(api['getLookups']).toHaveBeenCalledTimes(1);
    expect(store.lookups()?.jar_formats_g).toEqual([250, 500, 1000]);
  });

  it('loads the hives of an apiary and tells the locked and the alerted ones', async () => {
    await store.loadHives('a-1');

    expect(api['listHives']).toHaveBeenCalledWith({ apiary_id: 'a-1' });
    expect(store.hives()).toHaveLength(3);
    expect(store.lockedHives().map((entry) => entry.id)).toEqual(['h-3']);
    expect(store.alertedHives().map((entry) => entry.id)).toEqual(['h-2']);
    expect(store.hiveFilterApiaryId()).toBe('a-1');
  });

  it('offers the apiaries as select options', async () => {
    await store.loadApiaries();

    expect(store.apiaryOptions()).toEqual([
      { value: 'a-1', label: 'A-1 · Apiary a-1' },
      { value: 'a-2', label: 'A-2 · Apiary a-2' },
    ]);
  });

  it('keeps only the answer of the latest hive load', async () => {
    let release: (value: unknown) => void = () => undefined;
    api['listHives'].mockReturnValueOnce(
      new Observable((subscriber) => {
        release = (value) => {
          subscriber.next(value);
          subscriber.complete();
        };
      }),
    );

    const slow = store.loadHives('a-2');
    await store.loadHives('a-1');
    release(wrap([hive('stale')]));
    await slow;

    expect(store.hives().map((entry) => entry.id)).toEqual(['h-1', 'h-2', 'h-3']);
  });

  it('creates or updates an apiary and reads the list again', async () => {
    const created = await store.saveApiary(null, {} as never);
    const updated = await store.saveApiary('a-1', {} as never);

    expect(created.ok).toBe(true);
    expect(api['createApiary']).toHaveBeenCalledTimes(1);
    expect(updated.ok).toBe(true);
    expect(api['updateApiary']).toHaveBeenCalledWith('a-1', {});
    expect(api['listApiaries']).toHaveBeenCalledTimes(2);
    expect(store.saving()).toBe(false);
  });

  it('answers the translated refusal when an apiary still has hives', async () => {
    api['deleteApiary'].mockReturnValue(
      throwError(() => new HttpErrorResponse({ status: 422, error: { code: 'apiary_has_hives' } })),
    );

    const result = await store.deleteApiary('a-1');

    expect(result.ok).toBe(false);
    expect(result.errorKey).toBe('beekeeping.error.apiary_has_hives');
    expect(api['listApiaries']).not.toHaveBeenCalled();
  });

  it('records an inspection and reloads the hives', async () => {
    const result = await store.inspect('h-1', inspectionPayloadOf(EMPTY_INSPECTION_FORM));

    expect(result.ok).toBe(true);
    expect(api['createInspection']).toHaveBeenCalledWith(
      'h-1',
      expect.objectContaining({ strength_score: 3 }),
    );
    expect(api['listHives']).toHaveBeenCalledTimes(1);
  });

  it('shows the end of the withdrawal when supers are refused on a locked hive', async () => {
    api['createInspection'].mockReturnValue(
      throwError(
        () =>
          new HttpErrorResponse({
            status: 422,
            error: {
              code: 'supers_blocked_by_withdrawal',
              context: { hive: 'H-3', until: '2026-07-10', product: 'amitraz' },
            },
          }),
      ),
    );

    const result = await store.inspect(
      'h-3',
      inspectionPayloadOf({ ...EMPTY_INSPECTION_FORM, supers_added: 1 }),
    );

    expect(result.errorKey).toBe('beekeeping.error.supers_blocked_by_withdrawal');
    expect(result.context['until']).toBe('2026-07-10');
  });

  it('inspects several hives of an apiary in one call', async () => {
    const result = await store.inspectMany(
      'a-1',
      ['h-1', 'h-2'],
      inspectionPayloadOf(EMPTY_INSPECTION_FORM),
    );

    expect(result.ok).toBe(true);
    expect(api['createBatchInspection']).toHaveBeenCalledWith(
      expect.objectContaining({ apiary_id: 'a-1', hive_ids: ['h-1', 'h-2'] }),
    );
  });

  it('answers an empty history when the call fails', async () => {
    expect(await store.history('h-1')).toHaveLength(1);
    api['listInspections'].mockReturnValue(throwError(() => new Error('x')));
    expect(await store.history('h-1')).toEqual([]);
  });

  it('downloads the QR sheet of an apiary', async () => {
    const result = await store.downloadQrSheet('a-1', 'it');

    expect(api['downloadDocument']).toHaveBeenCalledWith('hive-qr-sheet', {
      apiary_id: 'a-1',
      locale: 'it',
    });
    expect(result.value).toBeInstanceOf(Blob);
  });
});
