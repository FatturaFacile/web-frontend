import { TestBed } from '@angular/core/testing';
import { ActivatedRoute, provideRouter } from '@angular/router';
import { provideNzIcons } from 'ng-zorro-antd/icon';
import { of, throwError } from 'rxjs';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { icons } from '../../icons-provider';
import { TmsFreightInvoice, TranslateService, TransportationExtraApiService } from '@core';
import { TmsInvoiceDetailComponent } from './tms-invoice-detail.component';

const translateSpy = { instant: vi.fn().mockImplementation((key: string) => key), translate: vi.fn().mockImplementation((key: string) => key) };

const invoice: TmsFreightInvoice = {
  id: 'inv-1',
  carrier_id: 'car-1',
  invoice_number: 'FT-100',
  invoice_date: '2027-06-30',
  currency: 'EUR',
  total_amount: '100.00',
  expected_total: '100.00',
  variance_amount: '0.00',
  tolerance_percent: '2.00',
  audit_status: 'weight_discrepancy',
  dispute_status: 'none',
  dispute_reason: null,
  resolution_note: null,
  credited_amount: null,
  audited_at: null,
  notes: null,
  carrier: { id: 'car-1', code: 'FAC', name: 'Carrier FAC' },
  lines: [
    {
      id: 'line-1',
      freight_invoice_id: 'inv-1',
      transport_order_id: 'ord-1',
      description: null,
      billed_amount: '100.00',
      expected_amount: '100.00',
      variance_amount: '0.00',
      variance_percent: '0.00',
      audit_status: 'weight_discrepancy',
      billed_weight_kg: '700.000',
      expected_weight_kg: '666.000',
      chargeable_weight_kg: '666.000',
      weight_variance_kg: '34.000',
      weight_finding: 'overweight',
      purchase_order_id: null,
      delivery_note_reference: 'DDT-77',
      order_number: 'TO-1',
    },
  ],
};

describe('TmsInvoiceDetailComponent', () => {
  const api = { getFreightInvoice: vi.fn() };

  beforeEach(() => {
    vi.clearAllMocks();
    TestBed.configureTestingModule({
      imports: [TmsInvoiceDetailComponent],
      providers: [
        provideRouter([]),
        { provide: TransportationExtraApiService, useValue: api },
        { provide: TranslateService, useValue: translateSpy },
        { provide: ActivatedRoute, useValue: { snapshot: { paramMap: { get: () => 'inv-1' } } } },
        provideNzIcons(icons),
      ],
    });
  });

  it('shows the billed and chargeable weight, the variance, the finding and the delivery note of every line', () => {
    api.getFreightInvoice.mockReturnValue(of({ data: invoice }));
    const fixture = TestBed.createComponent(TmsInvoiceDetailComponent);
    fixture.detectChanges();

    const text = fixture.nativeElement.textContent as string;
    expect(api.getFreightInvoice).toHaveBeenCalledWith('inv-1');
    expect(text).toContain('700.000');
    expect(text).toContain('666.000');
    expect(text).toContain('34.000');
    expect(text).toContain('RES.V.overweight');
    expect(text).toContain('DDT-77');
  });

  it('shows the empty state when the invoice cannot be loaded', () => {
    api.getFreightInvoice.mockReturnValue(throwError(() => new Error('not found')));
    const fixture = TestBed.createComponent(TmsInvoiceDetailComponent);
    fixture.detectChanges();

    expect(fixture.componentInstance.invoice()).toBeNull();
    expect(fixture.componentInstance.loading()).toBe(false);
  });
});
