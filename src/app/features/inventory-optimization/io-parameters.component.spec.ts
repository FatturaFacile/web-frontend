import { ANIMATION_MODULE_TYPE, signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { I18nService, IoParameter, IoParameterDetail } from '@core';
import { IoParametersComponent } from './io-parameters.component';
import { InventoryOptimizationStore } from './io.store';

function parameter(id: string, overrides: Partial<IoParameter> = {}): IoParameter {
  return {
    id,
    stock_item_id: `item-${id}`,
    sku: `SKU-${id}`,
    name: `Item ${id}`,
    warehouse_id: 'w1',
    warehouse_name: 'Lugano',
    quadrant: 'AX',
    calculation_date: '2026-12-01',
    avg_daily_demand: 4.5,
    seasonal_daily_demand: 5.2,
    demand_std_dev: 1.1,
    avg_lead_time_days: 7,
    lead_time_std_dev_days: 1.5,
    target_service_level_pct: 99,
    z_score: 2.33,
    safety_stock_qty: 14,
    reorder_point_qty: 50,
    economic_order_quantity: 120,
    annual_demand: 1600,
    ordering_cost: 40,
    unit_holding_cost: 0.8,
    current_stock_qty: 80,
    suggested_action: 'OK',
    below_rop: false,
    ...overrides,
  };
}

const detail: IoParameterDetail = {
  ...parameter('1'),
  seasonality: [
    { month: 1, seasonality_index: 0.8, historical_avg_demand: 90, de_seasonalized_demand: 112 },
    { month: 7, seasonality_index: 1.3, historical_avg_demand: 150, de_seasonalized_demand: 115 },
  ],
  lead_time: {
    mean_days: 7.5,
    std_dev_days: 1.2,
    sample_size: 2,
    source: 'history',
    samples: [
      {
        supplier_name: 'Alfa',
        po_number: 'PO-1',
        ordered_on: '2026-10-01',
        received_on: '2026-10-08',
        days: 7,
      },
    ],
  },
};

function fakeStore() {
  return {
    parameters: signal<IoParameter[]>([
      parameter('1'),
      parameter('2', { below_rop: true, suggested_action: 'EXTERNAL_PO', quadrant: null }),
      parameter('3', { suggested_action: 'INTERNAL_TRANSFER' }),
    ]),
    parametersLoading: signal(false),
    parametersMeta: signal({ current_page: 1, last_page: 1, per_page: 25, total: 3 }),
    parameterFilters: signal<Record<string, string>>({}),
    recalculating: signal(false),
    detail: signal<IoParameterDetail | null>(null),
    detailLoading: signal(false),
    loadParameters: vi.fn(),
    recalculate: vi.fn(),
    openDetail: vi.fn(),
    closeDetail: vi.fn(),
  };
}

describe('IoParametersComponent', () => {
  let store: ReturnType<typeof fakeStore>;
  let fixture: ComponentFixture<IoParametersComponent>;

  const root = (): HTMLElement => fixture.nativeElement as HTMLElement;
  const settle = async (): Promise<void> => {
    fixture.detectChanges();
    await fixture.whenStable();
    await new Promise((resolve) => setTimeout(resolve, 0));
    fixture.detectChanges();
  };

  beforeEach(async () => {
    store = fakeStore();
    await TestBed.configureTestingModule({
      imports: [IoParametersComponent],
      providers: [
        { provide: ANIMATION_MODULE_TYPE, useValue: 'NoopAnimations' },
        { provide: InventoryOptimizationStore, useValue: store },
        {
          provide: I18nService,
          useValue: {
            translate: vi.fn((key: string) => key),
            instant: vi.fn((key: string) => key),
            currentLanguage: signal('en'),
          },
        },
      ],
    }).compileComponents();
    fixture = TestBed.createComponent(IoParametersComponent);
    await settle();
  });

  it('lists safety stock, reorder point and EOQ per item and warehouse', () => {
    const rows = root().querySelectorAll('tbody tr:not([nz-table-measure-row]):not([nz-table-fixed-row])');

    expect(rows).toHaveLength(3);
    expect(rows[0].textContent).toContain('SKU-1');
    expect(rows[0].textContent).toContain('Lugano');
    expect(rows[0].textContent).toContain('120');
    expect(rows[0].textContent).toContain('99.0%');
  });

  it('flags the items below the reorder point and colours the suggested action', () => {
    const rows = root().querySelectorAll('tbody tr:not([nz-table-measure-row]):not([nz-table-fixed-row])');

    expect(rows[0].textContent).toContain('MEIO.V.reorder_ok');
    expect(rows[1].textContent).toContain('MEIO.V.reorder_below_rop');
    expect(rows[1].textContent).toContain('MEIO.V.action_EXTERNAL_PO');
    expect(rows[1].querySelector('.below-rop')).not.toBeNull();
    expect(rows[1].querySelector('.ant-tag-orange')).not.toBeNull();
    expect(rows[2].querySelector('.ant-tag-blue')).not.toBeNull();
    expect(rows[0].querySelector('.ant-tag-green')).not.toBeNull();
  });

  it('recalculates the parameters', () => {
    (root().querySelector('[data-test="params-recalculate"]') as HTMLButtonElement).click();

    expect(store.recalculate).toHaveBeenCalledTimes(1);
  });

  it('searches when enter is pressed', () => {
    const search = root().querySelector('[data-test="params-search"]') as HTMLInputElement;
    search.value = 'SKU-2';
    search.dispatchEvent(new Event('input'));
    search.dispatchEvent(new KeyboardEvent('keyup', { key: 'Enter' }));

    expect(store.loadParameters).toHaveBeenCalledWith({ search: 'SKU-2' });
  });

  it('opens the detail of a row', () => {
    (root().querySelector('[data-test="detail-2"]') as HTMLButtonElement).click();

    expect(store.openDetail).toHaveBeenCalledWith('2');
  });

  it('shows the seasonality and the lead time of the open detail', async () => {
    store.detail.set(detail);
    await settle();

    expect(document.body.querySelector('[data-test="season-chart"]')).not.toBeNull();
    expect(document.body.querySelectorAll('[data-test="season-chart"] rect')).toHaveLength(2);
    expect(document.body.querySelector('[data-test="lt-mean"]')?.textContent).toContain('7.5');
    expect(document.body.querySelector('[data-test="lt-std"]')?.textContent).toContain('1.2');
    expect(document.body.textContent).toContain('MEIO.V.lt_history');
    expect(document.body.textContent).toContain('PO-1');
  });

  it('says that no lead time samples exist', async () => {
    store.detail.set({ ...detail, lead_time: { ...detail.lead_time, samples: [] } });
    await settle();

    expect(document.body.textContent).toContain('MEIO.UI.params.ltNoSamples');
  });
});
