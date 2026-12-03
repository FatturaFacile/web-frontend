import { ComponentFixture, TestBed } from '@angular/core/testing';
import { en_US, provideNzI18n } from 'ng-zorro-antd/i18n';
import { provideNzIcons } from 'ng-zorro-antd/icon';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { I18nService, PlgInstalledPlugin, PluginsApiService } from '@core';
import { icons } from '../../icons-provider';
import { PluginHealthMonitorComponent } from './plugin-health-monitor.component';
import { execution, installedPlugin, paged, translateSpy } from './plugins.testing';

describe('PluginHealthMonitorComponent', () => {
  let fixture: ComponentFixture<PluginHealthMonitorComponent>;
  let api: { getExecutions: ReturnType<typeof vi.fn> };
  let resets: number;
  let toggles: boolean[];

  const rows = [
    execution({ id: 'e-1', duration_ms: 12 }),
    execution({
      id: 'e-2',
      success: false,
      duration_ms: 5003,
      extension_point: 'dashboard_widget',
      error_log: 'RuntimeException: boom\n#0 plugin.php(12): handler()\n#1 {main}',
    }),
  ];

  const setup = async (
    plugin: PlgInstalledPlugin = installedPlugin(),
    response = paged(rows, 25, 1, 10),
  ) => {
    api = { getExecutions: vi.fn().mockReturnValue(response) };
    TestBed.configureTestingModule({
      imports: [PluginHealthMonitorComponent],
      providers: [
        provideNzIcons(icons),
        provideNzI18n(en_US),
        { provide: PluginsApiService, useValue: api },
        { provide: I18nService, useValue: translateSpy() },
      ],
    });
    fixture = TestBed.createComponent(PluginHealthMonitorComponent);
    fixture.componentRef.setInput('plugin', plugin);
    resets = 0;
    toggles = [];
    fixture.componentInstance.resetRequested.subscribe(() => resets++);
    fixture.componentInstance.enabledChange.subscribe((enabled) => toggles.push(enabled));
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

  beforeEach(() => TestBed.resetTestingModule());

  it('shows a healthy plugin: CLOSED badge, no failures, reset not needed', async () => {
    await setup();

    expect(text('[data-test="state-tag"]')).toBe('PLUGINS.HEALTH.state_CLOSED');
    expect(query('[data-test="state-tag"]')?.getAttribute('data-health')).toBe('healthy');
    expect(text('[data-test="state-help"]')).toBe('PLUGINS.HEALTH.state_help_CLOSED');
    expect(text('[data-test="failures"]')).toContain('0');
    expect(query<HTMLButtonElement>('[data-test="reset"]')?.disabled).toBe(true);
    expect(query('[data-test="opened-at"]')).toBeNull();
  });

  it('shows a recovering plugin: HALF_OPEN badge', async () => {
    await setup(
      installedPlugin({
        circuit_breaker_state: 'HALF_OPEN',
        health: 'recovering',
        consecutive_failures: 5,
      }),
    );

    expect(text('[data-test="state-tag"]')).toBe('PLUGINS.HEALTH.state_HALF_OPEN');
    expect(query('[data-test="state-tag"]')?.getAttribute('data-health')).toBe('recovering');
    expect(query<HTMLButtonElement>('[data-test="reset"]')?.disabled).toBe(false);
  });

  it('shows a tripped plugin with its failure count, the opening time and a one-click reset', async () => {
    await setup(
      installedPlugin({
        circuit_breaker_state: 'OPEN',
        health: 'tripped',
        consecutive_failures: 5,
        circuit_opened_at: '2027-03-01T09:00:00+00:00',
      }),
    );

    expect(text('[data-test="state-tag"]')).toBe('PLUGINS.HEALTH.state_OPEN');
    expect(query('[data-test="state-tag"]')?.getAttribute('data-health')).toBe('tripped');
    expect(text('[data-test="failures"]')).toContain('5');
    expect(query('[data-test="opened-at"]')).not.toBeNull();

    query<HTMLButtonElement>('[data-test="reset"]')?.click();
    await settle();

    expect(resets).toBe(1);
  });

  it('reports the enable switch', async () => {
    await setup(installedPlugin({ is_enabled: true }));

    query<HTMLButtonElement>('[data-test="enabled-switch"] button')?.click();
    await settle();

    expect(toggles).toEqual([false]);
  });

  it('loads the execution audit of the plugin, ten rows a page', async () => {
    await setup();

    expect(api.getExecutions).toHaveBeenCalledWith({
      plugin_id: 'com.example.invoice-notes',
      success: null,
      page: 1,
      per_page: 10,
    });
  });

  it('lists every run with its duration and a success or failure tag', async () => {
    await setup();

    expect(text('[data-test="log-e-1"]')).toContain('invoice.issued');
    expect(text('[data-test="log-e-1"]')).toContain('PLUGINS.HEALTH.ms');
    expect(text('[data-test="log-e-1"] [data-test="result-tag"]')).toBe('PLUGINS.HEALTH.success');
    expect(text('[data-test="log-e-2"] [data-test="result-tag"]')).toBe('PLUGINS.HEALTH.failure');
    expect(text('[data-test="log-e-2"]')).toContain('dashboard_widget');
    expect(text('[data-test="log-e-2"]')).toContain('RuntimeException: boom');
  });

  it('keeps the stack trace of a failed run behind an expandable row', async () => {
    await setup();
    const monitor = fixture.componentInstance as unknown as {
      isExpanded(id: string): boolean;
      toggle(id: string, open: boolean): void;
    };

    expect(monitor.isExpanded('e-2')).toBe(false);
    expect(query('[data-test="trace-e-1"]')).toBeNull();
    expect(text('[data-test="trace-e-2"]')).toContain('#0 plugin.php(12): handler()');

    monitor.toggle('e-2', true);
    await settle();
    expect(monitor.isExpanded('e-2')).toBe(true);

    monitor.toggle('e-2', false);
    await settle();
    expect(monitor.isExpanded('e-2')).toBe(false);
  });

  it('filters the audit by outcome', async () => {
    await setup();
    const radios = root().querySelectorAll<HTMLInputElement>(
      '[data-test="filter"] input[type="radio"]',
    );

    radios[2].click();
    await settle();

    expect(api.getExecutions).toHaveBeenLastCalledWith({
      plugin_id: 'com.example.invoice-notes',
      success: false,
      page: 1,
      per_page: 10,
    });

    radios[1].click();
    await settle();

    expect(api.getExecutions).toHaveBeenLastCalledWith(expect.objectContaining({ success: true }));

    radios[0].click();
    await settle();

    expect(api.getExecutions).toHaveBeenLastCalledWith(expect.objectContaining({ success: null }));
  });

  it('asks for the next page of the audit', async () => {
    await setup();
    const monitor = fixture.componentInstance as unknown as {
      log: { setPage(page: number): Promise<void>; meta(): { total: number } | null };
    };

    expect(monitor.log.meta()?.total).toBe(25);

    await monitor.log.setPage(2);
    await settle();

    expect(api.getExecutions).toHaveBeenLastCalledWith(expect.objectContaining({ page: 2 }));
  });

  it('shows an empty audit', async () => {
    await setup(installedPlugin(), paged([]));

    expect(text('[data-test="log-table"]')).toContain('PLUGINS.HEALTH.empty');
  });

  it('reloads the audit when the host shows another plugin', async () => {
    await setup();

    fixture.componentRef.setInput(
      'plugin',
      installedPlugin({ id: 'i-2', plugin_id: 'ch.other.plugin-x' }),
    );
    await settle();

    expect(api.getExecutions).toHaveBeenLastCalledWith(
      expect.objectContaining({ plugin_id: 'ch.other.plugin-x' }),
    );
  });
});
