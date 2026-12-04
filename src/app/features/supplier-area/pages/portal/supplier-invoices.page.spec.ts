import { ComponentFixture, TestBed } from '@angular/core/testing';
import { NzMessageService } from 'ng-zorro-antd/message';
import { of, throwError } from 'rxjs';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { I18nService } from '@core/i18n/i18n.service';
import { SupplierPortalExtrasRepository } from '../../data-access/repositories/supplier-portal-extras.repository';
import { InvoiceMatching, PortalInvoiceDetail, PortalInvoiceRow } from '../../domain/portal-extras.model';
import { httpError, i18nStub } from '../../testing/supplier-area-fixtures';
import { SupplierInvoicesPageComponent } from './supplier-invoices.page';

const ROW: PortalInvoiceRow = {
  id: 'i1',
  invoice_number: 'F-1',
  document_type: 'TD01',
  date: '2030-01-10',
  due_date: null,
  total_amount: '305.00',
  total_paid: '0.00',
  currency: 'EUR',
  processing_status: 'received',
  payment_status: 'unpaid',
};

const MATCHING: InvoiceMatching = {
  status: 'price_variance',
  purchase_order_id: 'po-1',
  evaluated_at: '2030-01-11T08:00:00Z',
  totals: { ordered_value: '650.00', received_value: '150.00', invoice_net: '250.00', variance_amount: '100.00', variance_percentage: '66.67' },
  lines: [
    {
      line_number: 1,
      description: 'Bolts',
      uom: 'pcs',
      unit_price: '2.5000',
      quantity_ordered: '100.0000',
      quantity_received: '60.0000',
      quantity_invoiced: '80.0000',
      quantity_to_invoice: '0.0000',
      quantity_over_invoiced: '20.0000',
      received_value: '150.00',
      flags: ['invoiced_beyond_received'],
    },
    {
      line_number: 2,
      description: 'Nuts',
      uom: 'pcs',
      unit_price: '10.0000',
      quantity_ordered: '40.0000',
      quantity_received: '0.0000',
      quantity_invoiced: '0.0000',
      quantity_to_invoice: '0.0000',
      quantity_over_invoiced: '0.0000',
      received_value: '0.00',
      flags: ['not_received'],
    },
  ],
};

function detail(matching: InvoiceMatching | null): PortalInvoiceDetail {
  return {
    ...ROW,
    purchase_order_id: matching ? 'po-1' : null,
    asn_id: null,
    timeline: [{ step: 'received', reached: true, at: '2030-01-10T09:00:00Z' }],
    payments: [],
    matching,
  };
}

describe('SupplierInvoicesPageComponent', () => {
  let repository: { invoices: ReturnType<typeof vi.fn>; invoice: ReturnType<typeof vi.fn>; submitInvoice: ReturnType<typeof vi.fn> };
  let messages: { success: ReturnType<typeof vi.fn>; error: ReturnType<typeof vi.fn> };

  async function setup(): Promise<ComponentFixture<SupplierInvoicesPageComponent>> {
    TestBed.configureTestingModule({
      imports: [SupplierInvoicesPageComponent],
      providers: [
        { provide: SupplierPortalExtrasRepository, useValue: repository },
        { provide: I18nService, useValue: i18nStub() },
        { provide: NzMessageService, useValue: messages },
      ],
    });
    const fixture = TestBed.createComponent(SupplierInvoicesPageComponent);
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();
    return fixture;
  }

  async function openFirst(fixture: ComponentFixture<SupplierInvoicesPageComponent>): Promise<void> {
    const button = fixture.nativeElement.querySelector('tbody button') as HTMLButtonElement;
    button.click();
    await fixture.whenStable();
    fixture.detectChanges();
  }

  beforeEach(() => {
    messages = { success: vi.fn(), error: vi.fn() };
    repository = {
      invoices: vi.fn().mockReturnValue(of([ROW])),
      invoice: vi.fn().mockReturnValue(of(detail(MATCHING))),
      submitInvoice: vi.fn(),
    };
  });

  it('lists the invoices of the supplier', async () => {
    const fixture = await setup();

    expect(repository.invoices).toHaveBeenCalledTimes(1);
    expect(fixture.nativeElement.textContent).toContain('F-1');
    expect(fixture.nativeElement.querySelector('[data-test="matching-lines"]')).toBeNull();
  });

  it('shows the line quantities and the result of the match read only when an invoice is opened', async () => {
    const fixture = await setup();
    await openFirst(fixture);

    expect(repository.invoice).toHaveBeenCalledWith('i1');
    const root: HTMLElement = fixture.nativeElement;
    expect(root.querySelector('[data-test="matching-status"]')).not.toBeNull();
    expect(root.querySelector('[data-test="matching-totals"]')?.textContent).toContain('650.00');
    expect(root.querySelector('[data-test="matching-totals"]')?.textContent).toContain('66.67');

    const lines = root.querySelectorAll('[data-test="matching-lines"] tbody tr');
    expect(lines.length).toBe(2);
    expect(lines[0].textContent).toContain('Bolts');
    expect(lines[0].textContent).toContain('60.0000');
    expect(lines[0].textContent).toContain('SUPPLIER_SELF.INVOICE.MATCHING.FLAG.invoiced_beyond_received');
    expect(lines[1].textContent).toContain('SUPPLIER_SELF.INVOICE.MATCHING.FLAG.not_received');
    expect(root.querySelector('[data-test="matching-lines"] input, [data-test="matching-lines"] button')).toBeNull();
  });

  it('shows no match section for an invoice that is not tied to an order', async () => {
    repository.invoice.mockReturnValue(of(detail(null)));
    const fixture = await setup();
    await openFirst(fixture);

    expect(fixture.nativeElement.textContent).toContain('SUPPLIER_SELF.INVOICE.STEP.received');
    expect(fixture.nativeElement.querySelector('[data-test="matching-lines"]')).toBeNull();
    expect(fixture.nativeElement.querySelector('[data-test="matching-status"]')).toBeNull();
  });

  it('shows the match lines without totals while the match has not been evaluated', async () => {
    repository.invoice.mockReturnValue(of(detail({ ...MATCHING, status: null, evaluated_at: null, totals: null })));
    const fixture = await setup();
    await openFirst(fixture);

    expect(fixture.nativeElement.querySelector('[data-test="matching-status"]')).toBeNull();
    expect(fixture.nativeElement.querySelector('[data-test="matching-totals"]')).toBeNull();
    expect(fixture.nativeElement.querySelectorAll('[data-test="matching-lines"] tbody tr').length).toBe(2);
  });

  it('reports a failure to open the invoice', async () => {
    repository.invoice.mockReturnValue(throwError(() => httpError(404)));
    const fixture = await setup();
    await openFirst(fixture);

    expect(messages.error).toHaveBeenCalledTimes(1);
    expect(fixture.nativeElement.querySelector('[data-test="matching-lines"]')).toBeNull();
  });
});
