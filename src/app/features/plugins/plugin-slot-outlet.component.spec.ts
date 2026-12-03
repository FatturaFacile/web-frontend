import { HttpErrorResponse } from '@angular/common/http';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { en_US, provideNzI18n } from 'ng-zorro-antd/i18n';
import { provideNzIcons } from 'ng-zorro-antd/icon';
import { throwError } from 'rxjs';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { I18nService, PlgSlotPlugin, PluginsApiService } from '@core';
import { icons } from '../../icons-provider';
import { PluginSlotOutletComponent } from './plugin-slot-outlet.component';
import { translateSpy, wrap } from './plugins.testing';

const PREFIX = 'PLG.a_b_widgets.';

const entries: PlgSlotPlugin[] = [
  {
    plugin_id: 'a.b.widgets',
    i18n_prefix: PREFIX,
    name: 'Widgets',
    available: true,
    widgets: [
      { id: 'kpi-1', type: 'kpi', title_key: 'kpi_title', value: '42', unit: 'CHF' },
      {
        id: 'table-1',
        type: 'table',
        title_key: 'table_title',
        columns: [
          { key: 'client', label_key: 'col_client' },
          { key: 'total', label_key: 'col_total' },
        ],
        rows: [
          { client: 'Rossi SA', total: '100.00' },
          { client: 'Bianchi Srl', total: '250.00' },
        ],
      },
      { id: 'text-1', type: 'text', title_key: 'text_title', text_key: 'text_body' },
    ],
  },
  {
    plugin_id: 'c.d.broken',
    i18n_prefix: 'PLG.c_d_broken.',
    name: 'Broken',
    available: false,
    widgets: [{ id: 'never', type: 'text', title_key: 'x', text_key: 'y' }],
  },
];

describe('PluginSlotOutletComponent', () => {
  let fixture: ComponentFixture<PluginSlotOutletComponent>;
  let api: { getSlot: ReturnType<typeof vi.fn> };

  const setup = async (
    response: unknown = wrap({ slot: 'dashboard.widgets', plugins: entries }),
    texts = {},
  ) => {
    api = { getSlot: vi.fn().mockReturnValue(response) };
    TestBed.configureTestingModule({
      imports: [PluginSlotOutletComponent],
      providers: [
        provideNzIcons(icons),
        provideNzI18n(en_US),
        { provide: PluginsApiService, useValue: api },
        { provide: I18nService, useValue: translateSpy(texts) },
      ],
    });
    fixture = TestBed.createComponent(PluginSlotOutletComponent);
    fixture.componentRef.setInput('slot', 'dashboard.widgets');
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

  it('loads the slot it is placed in', async () => {
    await setup();

    expect(api.getSlot).toHaveBeenCalledWith('dashboard.widgets');
  });

  it('renders a card per widget of an available plugin', async () => {
    await setup();

    expect(query('[data-test="widget-kpi-1"]')).not.toBeNull();
    expect(query('[data-test="widget-table-1"]')).not.toBeNull();
    expect(query('[data-test="widget-text-1"]')).not.toBeNull();
    expect(query('[data-test="widget-never"]')).toBeNull();
  });

  it('shows a KPI with its value and unit', async () => {
    await setup();

    expect(text('[data-test="widget-kpi-1"]')).toContain('42');
    expect(text('[data-test="widget-kpi-1"]')).toContain('CHF');
  });

  it('shows a table with the translated headers and the rows as text', async () => {
    await setup(undefined, { [`${PREFIX}col_client`]: 'Client', [`${PREFIX}col_total`]: 'Total' });

    const table = '[data-test="widget-table-1"]';
    expect(
      Array.from(root().querySelectorAll(`${table} th`)).map((th) => th.textContent?.trim()),
    ).toEqual(['Client', 'Total']);
    expect(
      Array.from(root().querySelectorAll(`${table} tbody td`)).map((td) => td.textContent?.trim()),
    ).toEqual(['Rossi SA', '100.00', 'Bianchi Srl', '250.00']);
  });

  it('shows a text widget from the bundle of the plugin and falls back to the local key', async () => {
    await setup(undefined, { [`${PREFIX}text_body`]: 'Welcome back' });

    expect(text('[data-test="widget-text-1"]')).toContain('Welcome back');
    expect(text('[data-test="widget-text-1"]')).toContain('text_title');
  });

  it('shows a warning in place of a plugin that is not available', async () => {
    await setup();

    expect(text('[data-test="plugin-unavailable"]')).toContain('PLUGINS.SLOT.unavailable');
    expect(
      query('[data-test="slot-plugin-a.b.widgets"] [data-test="plugin-unavailable"]'),
    ).toBeNull();
  });

  it('never renders markup sent by a plugin', async () => {
    const hostile: PlgSlotPlugin[] = [
      {
        plugin_id: 'e.f.hostile',
        i18n_prefix: 'PLG.e_f_hostile.',
        name: 'Hostile',
        available: true,
        widgets: [
          {
            id: 'xss',
            type: 'kpi',
            title_key: 't',
            value: '<img src=x onerror=alert(1)>',
            unit: '',
          },
        ],
      },
    ];
    await setup(wrap({ slot: 'dashboard.widgets', plugins: hostile }));

    expect(query('[data-test="widget-xss"] img')).toBeNull();
  });

  it('renders nothing and does not break the page when the slot cannot be read', async () => {
    await setup(throwError(() => new HttpErrorResponse({ status: 500 })));

    expect(root().querySelectorAll('[data-test^="widget-"]')).toHaveLength(0);
    expect(query('[data-test="plugin-unavailable"]')).toBeNull();
  });

  it('reloads when the slot changes', async () => {
    await setup();

    fixture.componentRef.setInput('slot', 'invoice.sidebar');
    await settle();

    expect(api.getSlot).toHaveBeenLastCalledWith('invoice.sidebar');
  });
});
