import { TestBed } from '@angular/core/testing';
import { of } from 'rxjs';
import { describe, expect, it, vi } from 'vitest';
import {
  PermissionsService,
  ResourceApiService,
  ShelfLifeApiService,
  ShelfLifeDashboard,
  ShelfLifeRow,
} from '@core';
import { ResourceLookupService } from '@shared/ui/resource-panel/resource-lookup.service';
import { inventoryTestProviders } from '../inventory/shared/inventory-valuation.testing';
import { ShelfLifeDashboardComponent } from './shelf-life-dashboard.component';

function row(overrides: Partial<ShelfLifeRow>): ShelfLifeRow {
  return {
    quant_id: 'q-1',
    lot_id: 'lot-1',
    lot_number: 'L-001',
    stock_item_id: 'i-1',
    sku: 'MILK',
    item_name: 'Milk 1l',
    warehouse_id: 'w-1',
    warehouse_name: 'Chiasso',
    bin_id: 'b-1',
    bin_code: 'A-01',
    zone_type: null,
    quantity_on_hand: '120.0000',
    quantity_reserved: '20.0000',
    stock_value: '240.00',
    production_date: '2027-01-01',
    best_before_date: null,
    expiration_date: '2027-03-01',
    removal_alert_date: '2027-02-20',
    compliance_status: 'released',
    is_quarantined_location: false,
    remaining_days: 25,
    total_days: 60,
    residual_percent: 41.6,
    traffic_light: 'red',
    ...overrides,
  };
}

const DASHBOARD: ShelfLifeDashboard = {
  kpis: {
    buckets: {
      green: { lots: 4, quantity: '400.0000', value: '800.00' },
      yellow: { lots: 3, quantity: '300.0000', value: '600.00' },
      red: { lots: 2, quantity: '120.0000', value: '240.00' },
      black: { lots: 1, quantity: '10.0000', value: '20.00' },
    },
    expiring_soon_value: '240.00',
    quarantine_value: '20.00',
    total_value: '1660.00',
    as_of: '2027-02-04',
  },
  data: [row({}), row({ quant_id: 'q-2', lot_id: 'lot-2', lot_number: 'L-002', traffic_light: 'black', compliance_status: 'expired', remaining_days: -3 })],
  meta: { current_page: 1, last_page: 1, per_page: 20, total: 2 },
};

describe('ShelfLifeDashboardComponent', () => {
  let api: Record<string, ReturnType<typeof vi.fn>>;

  function setup(canWrite: boolean) {
    api = {
      getDashboard: vi.fn(() => of(DASHBOARD)),
      getLot: vi.fn(() => of({ id: 'lot-1' })),
      quarantineLot: vi.fn(() => of({ id: 'lot-1' })),
      runQuarantineCheck: vi.fn(() => of({ lots: 1, quantity_moved: '10', reservations_released: 0, pick_lines_released: 0 })),
    };
    TestBed.configureTestingModule({
      imports: [ShelfLifeDashboardComponent],
      providers: [
        ...inventoryTestProviders(),
        { provide: ShelfLifeApiService, useValue: api },
        { provide: PermissionsService, useValue: { canWrite: () => canWrite, canRead: () => true } },
        { provide: ResourceLookupService, useValue: { options: () => of([]) } },
        { provide: ResourceApiService, useValue: { list: () => of({ rows: [], total: 0, raw: null }) } },
      ],
    });
    const fixture = TestBed.createComponent(ShelfLifeDashboardComponent);
    fixture.detectChanges();
    return fixture;
  }

  async function settle(fixture: ReturnType<typeof setup>): Promise<HTMLElement> {
    await fixture.whenStable();
    fixture.detectChanges();
    return fixture.nativeElement as HTMLElement;
  }

  it('shows the four traffic-light cards with the lots, quantity and value of each bucket', async () => {
    const root = await settle(setup(true));

    for (const light of ['green', 'yellow', 'red', 'black']) {
      expect(root.querySelector(`[data-test="light-${light}"]`), light).not.toBeNull();
    }
    expect(root.querySelector('[data-test="light-red"]')?.textContent).toContain('2');
    expect(root.querySelector('[data-test="kpi-expiring-soon"]')).not.toBeNull();
    expect(root.querySelector('[data-test="kpi-quarantine"]')).not.toBeNull();
  });

  it('filters the table by the card clicked and clears the filter on a second click', async () => {
    const fixture = setup(true);
    const root = await settle(fixture);
    const red = root.querySelector<HTMLButtonElement>('[data-test="light-red"]')!;

    red.click();
    await settle(fixture);
    expect(api['getDashboard']).toHaveBeenLastCalledWith(expect.objectContaining({ traffic_light: 'red' }));
    expect(red.getAttribute('aria-pressed')).toBe('true');

    red.click();
    await settle(fixture);
    expect(api['getDashboard']).toHaveBeenLastCalledWith(expect.objectContaining({ traffic_light: null }));
  });

  it('lists the lots of the page', async () => {
    const root = await settle(setup(true));

    expect(root.querySelector('[data-test="row-L-001"]')).not.toBeNull();
    expect(root.querySelector('[data-test="row-L-002"]')).not.toBeNull();
  });

  it('offers the quarantine move and the sweep to those who can write', async () => {
    const root = await settle(setup(true));

    expect(root.querySelector('[data-test="run-sweep"]')).not.toBeNull();
    expect(root.querySelectorAll('[data-test="quarantine"]').length).toBeGreaterThan(0);
  });

  it('hides the quarantine move and the sweep from read-only members', async () => {
    const root = await settle(setup(false));

    expect(root.querySelector('[data-test="run-sweep"]')).toBeNull();
    expect(root.querySelector('[data-test="quarantine"]')).toBeNull();
  });
});
