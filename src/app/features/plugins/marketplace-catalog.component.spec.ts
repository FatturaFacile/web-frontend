import { HttpErrorResponse } from '@angular/common/http';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { en_US, provideNzI18n } from 'ng-zorro-antd/i18n';
import { provideNzIcons } from 'ng-zorro-antd/icon';
import { throwError } from 'rxjs';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { I18nService, PlgCatalogPlugin, PluginsApiService } from '@core';
import { ToastService } from '@shared';
import { icons } from '../../icons-provider';
import { MarketplaceCatalogComponent } from './marketplace-catalog.component';
import { catalogPlugin, installedPlugin, paged, translateSpy, wrap } from './plugins.testing';

const problem = (code: string, detail: string) =>
  throwError(() => new HttpErrorResponse({ status: 422, error: { code, detail } }));

describe('MarketplaceCatalogComponent', () => {
  let fixture: ComponentFixture<MarketplaceCatalogComponent>;
  let api: Record<string, ReturnType<typeof vi.fn>>;
  let toast: { show: ReturnType<typeof vi.fn> };

  const plugins = [
    catalogPlugin(),
    catalogPlugin({
      plugin_id: 'community.example.widgets',
      name: 'Community Widgets',
      is_verified: false,
      version: '0.9.0',
      category: 'analytics',
    }),
    catalogPlugin({
      plugin_id: 'ch.example.ebill',
      name: 'eBill',
      version: '2.0.0',
      category: 'banking',
      installed: {
        id: 'i-7',
        installed_version: '1.4.0',
        is_enabled: true,
        circuit_breaker_state: 'CLOSED',
      },
      update_available: true,
    }),
    catalogPlugin({
      plugin_id: 'ch.example.logistics',
      name: 'Logistics',
      category: 'logistics',
      installed: {
        id: 'i-8',
        installed_version: '1.2.0',
        is_enabled: true,
        circuit_breaker_state: 'CLOSED',
      },
      update_available: false,
    }),
  ];

  const setup = async (response = paged(plugins, plugins.length)) => {
    api = {
      getCatalog: vi.fn().mockReturnValue(response),
      getCatalogPlugin: vi.fn((id: string) =>
        wrap(plugins.find((p) => p.plugin_id === id) ?? plugins[0]),
      ),
      getInstalled: vi.fn().mockReturnValue(paged([installedPlugin()])),
      install: vi.fn().mockReturnValue(wrap(installedPlugin())),
      upgrade: vi.fn().mockReturnValue(wrap(installedPlugin({ installed_version: '2.0.0' }))),
    };
    toast = { show: vi.fn() };
    TestBed.configureTestingModule({
      imports: [MarketplaceCatalogComponent],
      providers: [
        provideRouter([]),
        provideNzIcons(icons),
        provideNzI18n(en_US),
        { provide: PluginsApiService, useValue: api },
        { provide: I18nService, useValue: translateSpy() },
        { provide: ToastService, useValue: toast },
      ],
    });
    fixture = TestBed.createComponent(MarketplaceCatalogComponent);
    await settle();
  };

  const settle = async () => {
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();
  };

  const root = () => fixture.nativeElement as HTMLElement;
  const query = <T extends Element>(selector: string) => root().querySelector<T>(selector);
  const text = (selector: string) =>
    query(selector)?.textContent?.replace(/\s+/g, ' ').trim() ?? '';
  const card = (id: string) => `[data-test="plugin-${id}"]`;

  const click = async (selector: string) => {
    query<HTMLElement>(selector)?.click();
    await settle();
  };

  const lastFilters = () => api['getCatalog'].mock.lastCall?.[0] as Record<string, unknown>;

  beforeEach(() => TestBed.resetTestingModule());

  it('loads the first page of the catalog and shows a card per plugin', async () => {
    await setup();

    expect(api['getCatalog']).toHaveBeenCalledTimes(1);
    expect(lastFilters()).toMatchObject({
      page: 1,
      category: null,
      search: null,
      verified: null,
      installed: null,
    });
    expect(root().querySelectorAll('[data-test^="plugin-"]')).toHaveLength(4);
    expect(text(card('com.example.invoice-notes'))).toContain('Invoice Notes');
    expect(text(card('com.example.invoice-notes'))).toContain('Adds notes to issued invoices.');
  });

  it('marks verified and community plugins and shows the SemVer tag', async () => {
    await setup();

    expect(
      query(`${card('com.example.invoice-notes')} [data-test="verified-badge"]`),
    ).not.toBeNull();
    expect(query(`${card('com.example.invoice-notes')} [data-test="community-badge"]`)).toBeNull();
    expect(
      query(`${card('community.example.widgets')} [data-test="community-badge"]`),
    ).not.toBeNull();
    expect(query(`${card('community.example.widgets')} [data-test="verified-badge"]`)).toBeNull();
    expect(text(`${card('community.example.widgets')} [data-test="version-tag"]`)).toBe(
      'PLUGINS.CAT.version',
    );
    expect(text(`${card('com.example.invoice-notes')}`)).toContain('PLUGINS.CATEGORY.productivity');
  });

  it('shows the installed and update available badges and the matching button', async () => {
    await setup();

    expect(query(`${card('com.example.invoice-notes')} [data-test="installed-badge"]`)).toBeNull();
    expect(query(`${card('com.example.invoice-notes')} [data-test="install"]`)).not.toBeNull();

    expect(query(`${card('ch.example.ebill')} [data-test="installed-badge"]`)).not.toBeNull();
    expect(query(`${card('ch.example.ebill')} [data-test="update-badge"]`)).not.toBeNull();
    expect(query(`${card('ch.example.ebill')} [data-test="upgrade"]`)).not.toBeNull();
    expect(query(`${card('ch.example.ebill')} [data-test="install"]`)).toBeNull();

    expect(query(`${card('ch.example.logistics')} [data-test="installed-badge"]`)).not.toBeNull();
    expect(query(`${card('ch.example.logistics')} [data-test="update-badge"]`)).toBeNull();
    expect(query(`${card('ch.example.logistics')} [data-test="upgrade"]`)).toBeNull();
    expect(query(`${card('ch.example.logistics')} [data-test="install"]`)).toBeNull();
  });

  it('filters by category through the tabs', async () => {
    await setup();

    await click('[data-test="tab-banking"] input');

    expect(lastFilters()).toMatchObject({ category: 'banking', page: 1 });

    await click('[data-test="category-tabs"] label:first-child input');

    expect(lastFilters()).toMatchObject({ category: null });
  });

  it('filters by verification and installation status', async () => {
    await setup();

    await click('[data-test="verified-only"] button');
    expect(lastFilters()).toMatchObject({ verified: true });

    await click('[data-test="verified-only"] button');
    expect(lastFilters()).toMatchObject({ verified: null });

    const catalog = fixture.componentInstance as unknown as { onInstalled(value: string): void };
    catalog.onInstalled('yes');
    await settle();
    expect(lastFilters()).toMatchObject({ installed: true });

    catalog.onInstalled('no');
    await settle();
    expect(lastFilters()).toMatchObject({ installed: false });

    catalog.onInstalled('');
    await settle();
    expect(lastFilters()).toMatchObject({ installed: null });
  });

  it('searches after a short pause and goes back to the first page', async () => {
    await setup();
    vi.useFakeTimers();

    try {
      const catalog = fixture.componentInstance as unknown as { onSearch(text: string): void };
      catalog.onSearch('post');
      catalog.onSearch('postfinance ');
      expect(api['getCatalog']).toHaveBeenCalledTimes(1);

      await vi.advanceTimersByTimeAsync(300);
    } finally {
      vi.useRealTimers();
    }
    await settle();

    expect(api['getCatalog']).toHaveBeenCalledTimes(2);
    expect(lastFilters()).toMatchObject({ search: 'postfinance', page: 1 });
  });

  it('opens the detail drawer with the README, license, permissions, domains and extension points', async () => {
    await setup();

    await click(`${card('com.example.invoice-notes')} [data-test="details"]`);

    expect(api['getCatalogPlugin']).toHaveBeenCalledWith('com.example.invoice-notes');
    expect(text('[data-test="readme"]')).toBe('README of Invoice Notes');
    expect(text('[data-test="license"]')).toBe('MIT');
    expect(text('[data-test="detail-permissions"]')).toContain('PLUGINS.PERM.WriteGlEntries');
    expect(text('[data-test="detail-domains"]')).toContain('https://api.example.com');
    expect(text('[data-test="detail-domains"]')).toContain('https://cdn.example.com');
    expect(text('[data-test="detail-extension-points"]')).toContain('PLUGINS.EXT.dashboard_widget');
  });

  it('asks for the permission review before installing and sends the consent after the confirmation', async () => {
    await setup();

    await click(`${card('com.example.invoice-notes')} [data-test="install"]`);

    expect(query('[data-test="review"]')).not.toBeNull();
    expect(api['install']).not.toHaveBeenCalled();

    await click('[data-test="consent"] input[type="checkbox"]');
    await click('[data-test="confirm"]');

    expect(api['install']).toHaveBeenCalledWith({
      plugin_id: 'com.example.invoice-notes',
      accepted_permissions: [
        'ReadInvoices',
        'ReadBankTransactions',
        'WriteGlEntries',
        'OutboundHttpDomains',
      ],
      accepted_domains: ['api.example.com', 'cdn.example.com'],
      settings: {},
    });
    expect(toast.show).toHaveBeenCalledWith('PLUGINS.MSG.installed', { tone: 'success' });
    expect(query('[data-test="review"]')).toBeNull();
    expect(api['getCatalogPlugin']).toHaveBeenCalledWith('com.example.invoice-notes');
  });

  it('keeps the review open and shows the refusal when the installation is refused', async () => {
    await setup();
    api['install'].mockReturnValue(
      problem('package_signature_invalid', 'The signature is not valid.'),
    );

    await click(`${card('com.example.invoice-notes')} [data-test="install"]`);
    await click('[data-test="consent"] input[type="checkbox"]');
    await click('[data-test="confirm"]');

    expect(query('[data-test="review"]')).not.toBeNull();
    expect(text('[data-test="error"]')).toContain('PLUGINS.ERR.package_signature_invalid');
    expect(toast.show).not.toHaveBeenCalled();
  });

  it('upgrades through the review, accepting the breaking change of a new major version', async () => {
    await setup();

    await click(`${card('ch.example.ebill')} [data-test="upgrade"]`);

    expect(query('[data-test="breaking"]')).not.toBeNull();

    await click('[data-test="consent"] input[type="checkbox"]');
    await click('[data-test="accept-breaking"] input[type="checkbox"]');
    await click('[data-test="confirm"]');

    expect(api['upgrade']).toHaveBeenCalledWith('i-7', {
      accepted_permissions: [
        'ReadInvoices',
        'ReadBankTransactions',
        'WriteGlEntries',
        'OutboundHttpDomains',
      ],
      accepted_domains: ['api.example.com', 'cdn.example.com'],
      accept_breaking: true,
      settings: {},
    });
    expect(toast.show).toHaveBeenCalledWith('PLUGINS.MSG.upgraded', { tone: 'success' });
  });

  it('shows an empty catalog', async () => {
    await setup(paged<PlgCatalogPlugin>([]));

    expect(query('[data-test="empty"]')).not.toBeNull();
    expect(root().querySelectorAll('[data-test^="plugin-"]')).toHaveLength(0);
  });

  it('shows why the catalog could not be loaded', async () => {
    await setup(problem('plugin_not_found', 'Nothing here.'));

    expect(text('[data-test="load-error"]')).toContain('PLUGINS.CAT.load_error');
    expect(text('[data-test="load-error"]')).toContain('PLUGINS.ERR.plugin_not_found');
    expect(query('[data-test="empty"]')).toBeNull();
  });
});
