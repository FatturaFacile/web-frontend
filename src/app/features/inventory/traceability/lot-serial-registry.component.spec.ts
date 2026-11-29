import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { provideHttpClientTesting } from '@angular/common/http/testing';
import { NoopAnimationsModule } from '@angular/platform-browser/animations';
import { of } from 'rxjs';
import { describe, it, expect, beforeEach, vi } from 'vitest';
import { LotTraceabilityApiService, TranslateService } from '@core';
import { LotSerialRegistryComponent } from './lot-serial-registry.component';

describe('LotSerialRegistryComponent', () => {
  let fixture: ComponentFixture<LotSerialRegistryComponent>;
  let component: LotSerialRegistryComponent;

  const apiMock = {
    listLots: vi.fn(() =>
      of({
        data: [
          {
            id: 'lot-1',
            stock_item_id: 'item-1',
            lot_number: 'LOT-2026-01',
            sku: 'SKU-01',
            item_name: 'Widget A',
            compliance_status: 'released',
            is_quarantined: false,
            on_hand_quantity: '25.0000',
            available_quantity: '25.0000',
          },
        ],
      }),
    ),
    listSerials: vi.fn(() => of({ data: [] })),
    blockLot: vi.fn(() =>
      of({
        id: 'lot-1',
        stock_item_id: 'item-1',
        lot_number: 'LOT-2026-01',
        compliance_status: 'blocked',
        is_quarantined: true,
      }),
    ),
    getLotGraph: vi.fn(() =>
      of({
        root: { id: 'lot-1', node_id: 'lot:lot-1', type: 'lot', label: 'LOT-2026-01', code: 'LOT-2026-01', compliance_status: 'released' },
        direction: 'both',
        nodes: [],
        edges: [],
        summary: {
          total_nodes: 1,
          total_edges: 0,
          upstream_depth: 0,
          downstream_depth: 0,
          raw_material_lots_count: 0,
          production_orders_count: 0,
          affected_lots_count: 1,
          affected_serials_count: 0,
          affected_customers_count: 0,
          affected_ddts_count: 0,
          affected_invoices_count: 0,
          blocked_or_quarantined_count: 0,
          elapsed_ms: 4,
        },
      }),
    ),
    getLotRecallReport: vi.fn(() =>
      of({
        lot_id: 'lot-1',
        lot_number: 'LOT-2026-01',
        quarantined: false,
        compliance_status: 'released',
        generated_at: '2026-11-29T12:00:00Z',
        affected_lots: [],
        customers: [],
        totals: { lots: 1, on_hand: '25.0000', delivered: '0.0000' },
        kpis: {
          total_received: '25.0000',
          total_produced: '0.0000',
          total_consumed_in_production: '0.0000',
          total_shipped: '0.0000',
          remaining_on_hand: '25.0000',
          remaining_available: '25.0000',
          quarantined_or_blocked_qty: '0.0000',
          affected_lots_count: 1,
          affected_serials_count: 0,
          affected_customers_count: 0,
          affected_ddts_count: 0,
          affected_invoices_count: 0,
        },
        warehouse_breakdown: [],
        customer_deliveries: [],
        affected_serials: [],
      }),
    ),
  };

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [LotSerialRegistryComponent, NoopAnimationsModule],
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        { provide: LotTraceabilityApiService, useValue: apiMock },
        { provide: TranslateService, useValue: { instant: (k: string) => k, stream: (k: string) => of(k) } },
      ],
    }).compileComponents();

    fixture = TestBed.createComponent(LotSerialRegistryComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
  });

  it('loads lots on init and opens precautionary block modal', () => {
    expect(component.lots().length).toBe(1);
    component.openBlockModal('lot', 'lot-1', 'LOT-2026-01');
    expect(component.blockModalVisible()).toBe(true);
    component.blockForm.patchValue({ reason: 'Quality defect' });
    component.submitBlock();
    expect(apiMock.blockLot).toHaveBeenCalledWith('lot-1', {
      compliance_status: 'blocked',
      reason: 'Quality defect',
      cascade_downstream: true,
    });
  });

  it('opens genealogy DAG and recall dossier tabs', () => {
    component.openGenealogy('lot', 'lot-1');
    expect(component.activeTabIndex()).toBe(2);
    expect(apiMock.getLotGraph).toHaveBeenCalledWith('lot-1', 'both');

    component.openRecall('lot', 'lot-1');
    expect(component.activeTabIndex()).toBe(3);
    expect(apiMock.getLotRecallReport).toHaveBeenCalledWith('lot-1');
  });
});
