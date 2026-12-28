import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { of, throwError } from 'rxjs';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { NzMessageService } from 'ng-zorro-antd/message';
import { provideNzIcons } from 'ng-zorro-antd/icon';
import { TranslateService } from '@core';
import { icons } from '../../../icons-provider';
import { ReturnsLookupsService } from '../returns-lookups.service';
import { RmaApiService } from './rma-api.service';
import { RmaAnalyticsComponent } from './rma-analytics.component';
import { RmaInspectionPanelComponent } from './rma-inspection-panel.component';
import { RmaSettlementPanelComponent } from './rma-settlement-panel.component';
import { RmaWorkbenchComponent } from './rma-workbench.component';
import { RmaAnalytics, RmaAuthorization, RmaLine, RmaSettlementPlan, RmaSummary } from './rma.models';

const summary: RmaSummary = {
  pending_approval: { count: 3, overdue: 1 },
  in_transit: { count: 2, overdue: 0 },
  awaiting_inspection: { count: 4, overdue: 0 },
  ready_for_settlement: { count: 5, overdue: 2 },
  settled_this_month: 7,
  refunded_this_month: '1200.00',
};

const rma: RmaAuthorization = {
  id: 'r1',
  rma_number: 'RMA-2028-00001',
  legal_entity_id: null,
  customer_id: 'c1',
  customer_name: 'Cliente Reso Srl',
  original_sales_order_id: null,
  original_sales_invoice_id: 'inv-1',
  original_pos_order_id: null,
  return_channel: 'ecommerce',
  status: 'inspected',
  allowed_transitions: ['settled'],
  fiscal_country: 'IT',
  currency: 'EUR',
  carrier_code: 'gls',
  tracking_number: '12345678901',
  return_label_url: null,
  rma_barcode: 'RMA-2028-00001',
  requested_at: '2028-10-01T09:00:00Z',
  approved_at: null,
  settled_at: null,
  notes: null,
  rejection_reason: null,
  window_overridden: false,
  total_refund_amount: '0.00',
  lines: [
    {
      id: 'l1',
      original_order_line_id: null,
      original_invoice_line_id: 'il1',
      original_pos_line_id: null,
      product_id: 'p1',
      description: 'Cordless drill',
      supplier_id: null,
      lot_number: null,
      serial_number: null,
      requested_qty: '1.0000',
      approved_qty: '1.0000',
      received_qty: '1.0000',
      unit_price: '120.0000',
      tax_rate: '22.00',
      return_reason_code: 'customer_remorse',
      inspection_disposition: 'restock_sellable',
      financial_resolution: null,
      restocking_fee_percent: '10.00',
      restocking_fee_amount: '0.00',
      net_refund_amount: '0.00',
      inspection_notes: null,
      photo_attachments: [],
    },
  ],
};

const plan: RmaSettlementPlan = {
  lines: [
    {
      line_id: 'l1',
      description: 'Cordless drill',
      quantity: '1.0000',
      financial_resolution: 'credit_note_refund',
      restocking_fee_percent: '10.00',
      restocking_fee_amount: '12.00',
      base_amount: '120.00',
      net_refund_amount: '108.00',
      tax_rate: '0.00',
      vat_amount: '0.00',
      gross_refund_amount: '108.00',
      natura: 'N2.2',
    },
  ],
  totals: { gross: '108.00' },
  fiscal: {
    country: 'IT',
    document_type: 'TD04',
    original_document_number: 'INV-2027-001',
    original_document_date: '2027-06-01',
    days_elapsed: 500,
    art26_one_year_exceeded: true,
    vat_recoverable: false,
    natura: 'N2.2',
    warning_code: 'IT_ART26_OVER_ONE_YEAR_N2_2',
    warning_message: 'Art. 26 warning text',
  },
  clawbacks: { ratio: '1.0000', commission_entries: 2, loyalty_points: 0 },
};

const messageSpy = { success: vi.fn(), error: vi.fn(), warning: vi.fn(), info: vi.fn() };
const translateSpy = { instant: vi.fn((key: string) => key), translate: vi.fn((key: string) => key) };
const lookupsSpy = {
  customers: () => [],
  suppliers: () => [],
  products: () => [],
  warehouses: () => [],
  reasons: () => [],
  searchCustomers: vi.fn(),
  searchProducts: vi.fn(),
  loadSuppliers: vi.fn(),
  loadWarehouses: vi.fn(),
  loadReasons: vi.fn(),
};

function configure(api: Record<string, unknown>, component: unknown): void {
  TestBed.configureTestingModule({
    imports: [component as never],
    providers: [
      provideRouter([]),
      { provide: RmaApiService, useValue: api },
      { provide: ReturnsLookupsService, useValue: lookupsSpy },
      { provide: NzMessageService, useValue: messageSpy },
      { provide: TranslateService, useValue: translateSpy },
      provideNzIcons(icons),
    ],
  });
}

describe('RmaInspectionPanelComponent', () => {
  it('opens a photo of an inspected line', () => {
    const revoke = vi.fn();
    URL.createObjectURL = vi.fn(() => 'blob:photo');
    URL.revokeObjectURL = revoke;
    const api = { getPhoto: vi.fn(() => of(new Blob(['x'], { type: 'image/jpeg' }))) };
    configure(api, RmaInspectionPanelComponent);
    const line = rma.lines?.[0] as RmaLine;
    const fixture = TestBed.createComponent(RmaInspectionPanelComponent);
    fixture.componentRef.setInput('rma', {
      ...rma,
      lines: [{ ...line, photo_attachments: [{ path: 'rma/t1/a.jpg', name: 'a.jpg' }] }],
    });
    fixture.detectChanges();

    const button = (fixture.nativeElement as HTMLElement).querySelector('[data-test="rma-photo"]') as HTMLButtonElement;
    expect(button.textContent).toContain('a.jpg');
    button.click();

    expect(api.getPhoto).toHaveBeenCalledWith('rma/t1/a.jpg');
    fixture.destroy();
    expect(revoke).toHaveBeenCalledWith('blob:photo');
  });
});

describe('RmaWorkbenchComponent', () => {
  const api = { getQueue: vi.fn(), getSummary: vi.fn(), getRma: vi.fn(), getSources: vi.fn() };

  beforeEach(() => {
    vi.clearAllMocks();
    api.getQueue.mockReturnValue(of({ success: true, message: '', data: [rma], meta: { current_page: 1, last_page: 1, per_page: 25, total: 1 } }));
    api.getSummary.mockReturnValue(of({ success: true, message: '', data: summary }));
    configure(api, RmaWorkbenchComponent);
  });

  it('loads the queue and the KPI strip and shows the returns with their number, customer and country', () => {
    const fixture = TestBed.createComponent(RmaWorkbenchComponent);
    fixture.detectChanges();

    const text = (fixture.nativeElement as HTMLElement).textContent ?? '';
    expect(api.getQueue).toHaveBeenCalledWith(expect.objectContaining({ page: 1, per_page: 25 }));
    expect(api.getSummary).toHaveBeenCalled();
    expect(text).toContain('RMA-2028-00001');
    expect(text).toContain('Cliente Reso Srl');
    expect(text).toContain('IT');
    expect(text).toContain('RMA_ENGINE.KPI_PENDING');
  });

  it('filters the queue by the stage of the clicked KPI card and clears it on a second click', () => {
    const fixture = TestBed.createComponent(RmaWorkbenchComponent);
    fixture.detectChanges();
    const cards = (fixture.nativeElement as HTMLElement).querySelectorAll<HTMLElement>('.kpi');

    cards[2].click();
    fixture.detectChanges();
    expect(api.getQueue).toHaveBeenLastCalledWith(expect.objectContaining({ stage: 'awaiting_inspection' }));

    cards[2].click();
    fixture.detectChanges();
    expect(api.getQueue).toHaveBeenLastCalledWith(expect.objectContaining({ stage: undefined }));
  });

  it('shows the error of a failed queue load', () => {
    api.getQueue.mockReturnValue(throwError(() => new Error('boom')));
    const fixture = TestBed.createComponent(RmaWorkbenchComponent);
    fixture.detectChanges();

    expect(messageSpy.error).toHaveBeenCalledWith('RMA_ENGINE.LOAD_ERROR');
  });
});

describe('RmaSettlementPanelComponent', () => {
  const api = { previewSettlement: vi.fn(), settle: vi.fn() };

  beforeEach(() => {
    vi.clearAllMocks();
    api.previewSettlement.mockReturnValue(of({ success: true, message: '', data: plan }));
    api.settle.mockReturnValue(of({ success: true, message: '', data: { ...rma, status: 'settled', total_refund_amount: '108.00' } }));
    configure(api, RmaSettlementPanelComponent);
  });

  it('previews the refund, shows the Art. 26 alert with nature N2.2 and settles with the chosen resolution and fee', () => {
    const fixture = TestBed.createComponent(RmaSettlementPanelComponent);
    fixture.componentRef.setInput('rma', rma);
    const updated = vi.fn();
    fixture.componentInstance.updated.subscribe(updated);
    fixture.detectChanges();

    const buttons = (fixture.nativeElement as HTMLElement).querySelectorAll<HTMLButtonElement>('.panel-row button');
    buttons[0].click();
    fixture.detectChanges();

    expect(api.previewSettlement).toHaveBeenCalledWith('r1', expect.objectContaining({ resolutions: [{ line_id: 'l1', financial_resolution: 'credit_note_refund', restocking_fee_percent: 10 }], issue_credit_note_now: true }));
    const text = (fixture.nativeElement as HTMLElement).textContent ?? '';
    expect(text).toContain('RMA_ENGINE.ART26_TITLE');
    expect(text).toContain('Art. 26 warning text');
    expect(text).toContain('N2.2');
    expect(text).toContain('RMA_ENGINE.DOC_TD04');

    (fixture.nativeElement as HTMLElement).querySelectorAll<HTMLButtonElement>('.panel-row button')[1].click();
    fixture.detectChanges();

    expect(api.settle).toHaveBeenCalledWith('r1', expect.objectContaining({ refund_method: 'credit_note_only' }));
    expect(updated).toHaveBeenCalledWith(expect.objectContaining({ status: 'settled' }));
    expect(messageSpy.success).toHaveBeenCalledWith('RMA_ENGINE.SETTLED_OK');
  });
});

describe('RmaAnalyticsComponent', () => {
  const analytics: RmaAnalytics = {
    period: { from: '2028-01-01', to: '2028-10-15' },
    totals: { rma_count: 2, returned_units: '5.00', refund_amount: '500.00', restocking_fee_recovered: '25.00', write_off_units: '1.00', units_sold: '100.00', return_rate_percent: '5.00' },
    by_reason: [{ reason: 'defective', units: '3.00', share_percent: '60.00' }],
    by_disposition: [{ disposition: 'restock_sellable', units: '4.00', share_percent: '80.00' }],
    by_product: [{ product_id: 'p1', sku: 'DRILL-1', name: 'Cordless drill', units_sold: '100.00', returned_units: '5.00', return_rate_percent: '5.00', defective_rate_percent: '3.00', transit_damage_rate_percent: '0.00', remorse_rate_percent: '2.00', refund_amount: '500.00', restocking_fee_recovered: '25.00' }],
    by_category: [],
    by_vendor: [{ supplier_id: 's1', name: 'Acme Parts', units_sold: '100.00', returned_units: '5.00', return_rate_percent: '5.00', defective_rate_percent: '3.00', transit_damage_rate_percent: '0.00', remorse_rate_percent: '2.00', refund_amount: '500.00', restocking_fee_recovered: '25.00' }],
  };
  const api = { getAnalytics: vi.fn() };

  beforeEach(() => {
    vi.clearAllMocks();
    api.getAnalytics.mockReturnValue(of({ success: true, message: '', data: analytics }));
    configure(api, RmaAnalyticsComponent);
  });

  it('loads the analytics and shows the rates by product and vendor', () => {
    const fixture = TestBed.createComponent(RmaAnalyticsComponent);
    fixture.detectChanges();

    const text = (fixture.nativeElement as HTMLElement).textContent ?? '';
    expect(api.getAnalytics).toHaveBeenCalled();
    expect(lookupsSpy.loadSuppliers).toHaveBeenCalled();
    expect(text).toContain('DRILL-1');
    expect(text).toContain('Acme Parts');
    expect(text).toContain('RMA_ENGINE.REASON_DEFECTIVE');
  });
});
