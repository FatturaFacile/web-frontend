import { TestBed } from '@angular/core/testing';
import { SupplierMasterApiService } from '@data-access/procurement/supplier-master-api.service';
import { RatingSettings, RegistryPage } from '@domain/procurement/supplier-master.models';
import { of, throwError } from 'rxjs';
import { describe, expect, it, vi } from 'vitest';
import { SupplierMasterStore } from './supplier-master.store';

function setup(api: Partial<SupplierMasterApiService>) {
  TestBed.configureTestingModule({
    providers: [SupplierMasterStore, { provide: SupplierMasterApiService, useValue: api }],
  });
  return TestBed.inject(SupplierMasterStore);
}

const settings = { weight_otif: 35, alert_days: [30, 15, 0] } as RatingSettings;

describe('SupplierMasterStore', () => {
  it('keeps the registry page and its meta', () => {
    const page = {
      data: [{ id: 's1' }],
      meta: { current_page: 1, per_page: 25, total: 1, last_page: 1 },
    } as RegistryPage;
    const registry = vi.fn(() => of(page));
    const store = setup({ registry });

    store.loadRegistry({ country: 'CH', page: 1 });

    expect(registry).toHaveBeenCalledWith({ country: 'CH', page: 1 });
    expect(store.rows()).toEqual(page.data);
    expect(store.meta()?.total).toBe(1);
    expect(store.loading()).toBe(false);
  });

  it('reports a registry error', () => {
    const store = setup({
      registry: vi.fn(() => throwError(() => ({ error: { message: 'Boom' } }))),
    });

    store.loadRegistry();

    expect(store.error()).toBe('Boom');
    expect(store.rows()).toEqual([]);
  });

  it('exports with the filters and clears the busy flag', () => {
    const exportRegistry = vi.fn(() => of(new Blob(['a'])));
    const click = vi.fn();
    const anchor = { click } as unknown as HTMLAnchorElement;
    vi.spyOn(document, 'createElement').mockReturnValue(anchor);
    URL.createObjectURL = vi.fn(() => 'blob:x');
    URL.revokeObjectURL = vi.fn();
    const store = setup({ exportRegistry });

    store.exportRegistry('pdf', { rating_tier: 'A' });

    expect(exportRegistry).toHaveBeenCalledWith('pdf', { rating_tier: 'A' });
    expect(click).toHaveBeenCalled();
    expect(store.exporting()).toBeNull();
    vi.restoreAllMocks();
  });

  it('saves the settings and calls back', () => {
    const done = vi.fn();
    const store = setup({ saveSettings: vi.fn(() => of(settings)) });

    store.saveSettings(settings, done);

    expect(store.settings()).toBe(settings);
    expect(done).toHaveBeenCalled();
    expect(store.settingsSaving()).toBe(false);
  });

  it('exposes the field errors and the permission refusal of the settings', () => {
    const store = setup({
      saveSettings: vi.fn(() =>
        throwError(() => ({ status: 403, error: { message: 'No', errors: { weight_otif: ['x'] } } })),
      ),
    });

    store.saveSettings(settings);

    expect(store.settingsForbidden()).toBe(true);
    expect(store.settingsFieldErrors()).toEqual({ weight_otif: 'x' });
    expect(store.settings()).toBeNull();
  });

  it('recalculates all ratings', () => {
    const store = setup({ recalculateAllRatings: vi.fn(() => of(12)) });

    store.recalculateAll();

    expect(store.recalculated()).toBe(12);
    expect(store.recalculating()).toBe(false);
  });
});
