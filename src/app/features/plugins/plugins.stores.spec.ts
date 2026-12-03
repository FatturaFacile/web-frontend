import { HttpErrorResponse } from '@angular/common/http';
import { TestBed } from '@angular/core/testing';
import { throwError } from 'rxjs';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { PluginsApiService } from '@core';
import { catalogPlugin, execution, installedPlugin, paged, wrap } from './plugins.testing';
import {
  DEFAULT_CATALOG_FILTERS,
  InstalledPluginsStore,
  PluginExecutionLogStore,
  PluginSlotStore,
  PluginsCatalogStore,
} from './plugins.stores';

const refusal = (code: string) =>
  throwError(() => new HttpErrorResponse({ status: 422, error: { code, detail: 'Refused.' } }));

describe('plugin stores', () => {
  let api: Record<string, ReturnType<typeof vi.fn>>;

  const setup = (overrides: Record<string, ReturnType<typeof vi.fn>> = {}) => {
    api = {
      getCatalog: vi.fn().mockReturnValue(paged([catalogPlugin()], 12)),
      getCatalogPlugin: vi.fn().mockReturnValue(wrap(catalogPlugin({ name: 'Renamed' }))),
      getInstalled: vi.fn().mockReturnValue(paged([installedPlugin()])),
      install: vi.fn().mockReturnValue(wrap(installedPlugin())),
      upgrade: vi.fn().mockReturnValue(wrap(installedPlugin({ installed_version: '1.3.0' }))),
      configure: vi.fn().mockReturnValue(wrap(installedPlugin({ settings: { account: '1234' } }))),
      setEnabled: vi.fn().mockReturnValue(wrap(installedPlugin({ is_enabled: false }))),
      resetCircuitBreaker: vi
        .fn()
        .mockReturnValue(wrap(installedPlugin({ circuit_breaker_state: 'CLOSED' }))),
      getExecutions: vi.fn().mockReturnValue(paged([execution()], 25, 1, 10)),
      getSlot: vi.fn().mockReturnValue(wrap({ slot: 'dashboard.widgets', plugins: [] })),
      ...overrides,
    };
    TestBed.configureTestingModule({
      providers: [
        PluginsCatalogStore,
        InstalledPluginsStore,
        PluginExecutionLogStore,
        PluginSlotStore,
        { provide: PluginsApiService, useValue: api },
      ],
    });
  };

  beforeEach(() => TestBed.resetTestingModule());

  describe('PluginsCatalogStore', () => {
    it('loads the catalog with the default filters', async () => {
      setup();
      const store = TestBed.inject(PluginsCatalogStore);

      await store.load();

      expect(api['getCatalog']).toHaveBeenCalledWith(DEFAULT_CATALOG_FILTERS);
      expect(store.items()).toHaveLength(1);
      expect(store.total()).toBe(12);
      expect(store.page()).toBe(1);
      expect(store.loading()).toBe(false);
      expect(store.error()).toBeNull();
    });

    it('goes back to the first page when a filter changes but keeps the page when it is the change', async () => {
      setup();
      const store = TestBed.inject(PluginsCatalogStore);

      await store.setFilters({ page: 3 });
      expect(store.page()).toBe(3);

      await store.setFilters({ category: 'banking' });
      expect(store.page()).toBe(1);
      expect(store.filters().category).toBe('banking');
    });

    it('keeps the refusal and stops loading when the catalog cannot be read', async () => {
      setup({ getCatalog: vi.fn().mockReturnValue(refusal('plugin_not_found')) });
      const store = TestBed.inject(PluginsCatalogStore);

      await store.load();

      expect(store.error()?.code).toBe('plugin_not_found');
      expect(store.loading()).toBe(false);
    });

    it('replaces only the refreshed row', async () => {
      setup({
        getCatalog: vi
          .fn()
          .mockReturnValue(
            paged([
              catalogPlugin(),
              catalogPlugin({ plugin_id: 'other.vendor.plugin', name: 'Other' }),
            ]),
          ),
      });
      const store = TestBed.inject(PluginsCatalogStore);
      await store.load();

      await store.refreshItem('com.example.invoice-notes');

      expect(store.items().map((item) => item.name)).toEqual(['Renamed', 'Other']);
    });

    it('ignores a row that can no longer be read', async () => {
      setup({ getCatalogPlugin: vi.fn().mockReturnValue(refusal('plugin_not_found')) });
      const store = TestBed.inject(PluginsCatalogStore);
      await store.load();

      await store.refreshItem('com.example.invoice-notes');

      expect(store.items()[0].name).toBe('Invoice Notes');
    });
  });

  describe('InstalledPluginsStore', () => {
    it('loads the installed plugins and counts the updates available', async () => {
      setup({
        getInstalled: vi
          .fn()
          .mockReturnValue(
            paged([installedPlugin({ update_available: true }), installedPlugin({ id: 'i-2' })]),
          ),
      });
      const store = TestBed.inject(InstalledPluginsStore);

      await store.load();

      expect(store.items()).toHaveLength(2);
      expect(store.updatesAvailable()).toBe(1);
    });

    it('installs and reloads the list', async () => {
      setup();
      const store = TestBed.inject(InstalledPluginsStore);
      const payload = {
        plugin_id: 'com.example.invoice-notes',
        accepted_permissions: [],
        accepted_domains: [],
        settings: {},
      };

      const outcome = await store.install(payload);

      expect(outcome.ok).toBe(true);
      expect(api['install']).toHaveBeenCalledWith(payload);
      expect(api['getInstalled']).toHaveBeenCalledTimes(1);
      expect(store.busyId()).toBeNull();
    });

    it('answers the refusal of an installation instead of throwing', async () => {
      setup({ install: vi.fn().mockReturnValue(refusal('missing_consent')) });
      const store = TestBed.inject(InstalledPluginsStore);

      const outcome = await store.install({
        plugin_id: 'com.example.invoice-notes',
        accepted_permissions: [],
        accepted_domains: [],
        settings: {},
      });

      expect(outcome).toMatchObject({ ok: false, code: 'missing_consent' });
      expect(api['getInstalled']).not.toHaveBeenCalled();
      expect(store.busyId()).toBeNull();
    });

    it('replaces the row with the answer of each write', async () => {
      setup();
      const store = TestBed.inject(InstalledPluginsStore);
      await store.load();

      await store.upgrade('i-1', {
        accepted_permissions: [],
        accepted_domains: [],
        accept_breaking: false,
        settings: {},
      });
      expect(store.items()[0].installed_version).toBe('1.3.0');

      await store.configure('i-1', { account: '1234' });
      expect(api['configure']).toHaveBeenCalledWith('i-1', { account: '1234' });
      expect(store.items()[0].settings).toEqual({ account: '1234' });

      await store.setEnabled('i-1', false);
      expect(api['setEnabled']).toHaveBeenCalledWith('i-1', false);
      expect(store.items()[0].is_enabled).toBe(false);

      await store.resetCircuitBreaker('i-1');
      expect(api['resetCircuitBreaker']).toHaveBeenCalledWith('i-1');
      expect(store.items()[0].circuit_breaker_state).toBe('CLOSED');
      expect(store.busyId()).toBeNull();
    });

    it('marks the installation busy while a write runs and leaves the row alone when it is refused', async () => {
      setup({ setEnabled: vi.fn().mockReturnValue(refusal('not_installed')) });
      const store = TestBed.inject(InstalledPluginsStore);
      await store.load();

      const pending = store.setEnabled('i-1', false);
      expect(store.busyId()).toBe('i-1');
      const outcome = await pending;

      expect(outcome).toMatchObject({ ok: false, code: 'not_installed' });
      expect(store.items()[0].is_enabled).toBe(true);
      expect(store.busyId()).toBeNull();
    });
  });

  describe('PluginExecutionLogStore', () => {
    it('opens the audit of a plugin on the first page without filter', async () => {
      setup();
      const store = TestBed.inject(PluginExecutionLogStore);

      await store.open('com.example.invoice-notes');

      expect(api['getExecutions']).toHaveBeenCalledWith({
        plugin_id: 'com.example.invoice-notes',
        success: null,
        page: 1,
        per_page: 10,
      });
      expect(store.items()).toHaveLength(1);
      expect(store.meta()?.total).toBe(25);
    });

    it('filters by outcome and pages, going back to the first page on a filter change', async () => {
      setup();
      const store = TestBed.inject(PluginExecutionLogStore);
      await store.open('com.example.invoice-notes');

      await store.setPage(2);
      expect(api['getExecutions']).toHaveBeenLastCalledWith(expect.objectContaining({ page: 2 }));

      await store.setSuccess(false);
      expect(api['getExecutions']).toHaveBeenLastCalledWith(
        expect.objectContaining({ success: false, page: 1 }),
      );
    });

    it('keeps the refusal when the audit cannot be read', async () => {
      setup({ getExecutions: vi.fn().mockReturnValue(refusal('plugin_not_found')) });
      const store = TestBed.inject(PluginExecutionLogStore);

      await store.open('com.example.invoice-notes');

      expect(store.error()?.code).toBe('plugin_not_found');
      expect(store.loading()).toBe(false);
    });
  });

  describe('PluginSlotStore', () => {
    it('loads the plugins of a slot', async () => {
      setup({
        getSlot: vi.fn().mockReturnValue(
          wrap({
            slot: 'dashboard.widgets',
            plugins: [
              {
                plugin_id: 'a.b.c',
                i18n_prefix: 'PLG.a_b_c.',
                name: 'ABC',
                available: true,
                widgets: [],
              },
            ],
          }),
        ),
      });
      const store = TestBed.inject(PluginSlotStore);

      await store.load('dashboard.widgets');

      expect(api['getSlot']).toHaveBeenCalledWith('dashboard.widgets');
      expect(store.plugins()).toHaveLength(1);
      expect(store.failed()).toBe(false);
    });

    it('never throws when the slot cannot be read', async () => {
      setup({ getSlot: vi.fn().mockReturnValue(refusal('plugin_not_found')) });
      const store = TestBed.inject(PluginSlotStore);

      await store.load('dashboard.widgets');

      expect(store.plugins()).toEqual([]);
      expect(store.failed()).toBe(true);
      expect(store.loading()).toBe(false);
    });
  });
});
