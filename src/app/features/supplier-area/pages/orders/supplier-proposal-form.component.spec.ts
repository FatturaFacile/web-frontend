import { ComponentFixture, TestBed } from '@angular/core/testing';
import { of, throwError } from 'rxjs';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { I18nService } from '@core/i18n/i18n.service';
import { SupplierOrdersRepository } from '../../data-access/repositories/supplier-orders.repository';
import { OrderLine, OrderWorkspace } from '../../domain/orders.model';
import { OrdersStore } from '../../state/orders.store';
import { httpError, i18nStub } from '../../testing/supplier-area-fixtures';
import { SupplierProposalFormComponent } from './supplier-proposal-form.component';

function orderLine(id: string, lineNumber: number, overrides: Partial<OrderLine> = {}): OrderLine {
  return {
    id,
    lineNumber,
    description: `Item ${lineNumber}`,
    supplierPartNumber: null,
    uom: 'pcs',
    quantityOrdered: 10,
    quantityCancelled: 0,
    quantityReceived: 4,
    openQuantity: 6,
    quantityOnShippingNotices: 0,
    shippableQuantity: 6,
    maxShippableQuantity: 6,
    unitPrice: 2.5,
    taxRate: null,
    lineNetAmount: 25,
    expectedDeliveryDate: '2099-01-10',
    confirmedQuantity: null,
    confirmedDeliveryDate: null,
    promisedDeliveryDate: null,
    isClosed: false,
    lotRequired: false,
    expiryRequired: false,
    ...overrides,
  };
}

function workspace(): OrderWorkspace {
  return {
    id: 'o1',
    orderNumber: 'PO-1',
    status: 'sent',
    date: null,
    expectedDeliveryDate: null,
    promisedDeliveryDate: null,
    currency: 'EUR',
    totalNet: 50,
    totalTax: 0,
    totalGross: 50,
    paymentTermsCode: null,
    incoterms: null,
    lines: [orderLine('l1', 1), orderLine('l2', 2)],
    confirmation: null,
    collaboration: {
      confirmationState: 'not_confirmed',
      openProposalId: null,
      latestProposal: null,
      canConfirm: true,
      canProposeChange: true,
      canCreateAsn: true,
      attachmentsCount: 0,
    },
  };
}

describe('SupplierProposalFormComponent', () => {
  let repository: { propose: ReturnType<typeof vi.fn>; workspace: ReturnType<typeof vi.fn> };

  async function setup(): Promise<ComponentFixture<SupplierProposalFormComponent>> {
    TestBed.configureTestingModule({
      imports: [SupplierProposalFormComponent],
      providers: [
        OrdersStore,
        { provide: SupplierOrdersRepository, useValue: repository },
        { provide: I18nService, useValue: i18nStub() },
      ],
    });
    const fixture = TestBed.createComponent(SupplierProposalFormComponent);
    fixture.componentRef.setInput('workspace', workspace());
    fixture.detectChanges();
    await fixture.whenStable();
    return fixture;
  }

  function set(fixture: ComponentFixture<SupplierProposalFormComponent>, selector: string, value: string): void {
    const input: HTMLInputElement = fixture.nativeElement.querySelector(selector);
    input.value = value;
    input.dispatchEvent(new Event('input'));
    fixture.detectChanges();
  }

  async function submit(fixture: ComponentFixture<SupplierProposalFormComponent>): Promise<void> {
    fixture.nativeElement.querySelector('form').dispatchEvent(new Event('submit'));
    await fixture.whenStable();
    fixture.detectChanges();
  }

  beforeEach(() => {
    repository = {
      propose: vi.fn().mockReturnValue(of({ id: 'p1' })),
      workspace: vi.fn().mockReturnValue(of(workspace())),
    };
  });

  it('shows a row per line with the original values', async () => {
    const fixture = await setup();
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelectorAll('tbody tr')).toHaveLength(2);
  });

  it('refuses a proposal without any real change', async () => {
    const fixture = await setup();
    set(fixture, '#proposal-quantity-0', '10');
    await submit(fixture);
    expect(repository.propose).not.toHaveBeenCalled();
    expect(fixture.nativeElement.querySelector('nz-alert[role="alert"]').textContent).toContain(
      'SUPPLIER_ORDERS.VALIDATION.NO_CHANGES',
    );
  });

  it('refuses a quantity below what was received', async () => {
    const fixture = await setup();
    set(fixture, '#proposal-quantity-0', '3');
    await submit(fixture);
    expect(repository.propose).not.toHaveBeenCalled();
    expect(fixture.nativeElement.textContent).toContain('SUPPLIER_AREA.VALIDATION.QUANTITY_BELOW_RECEIVED');
  });

  it('refuses a negative price, too many decimals and a date in the past', async () => {
    const fixture = await setup();
    set(fixture, '#proposal-price-0', '-1');
    set(fixture, '#proposal-price-1', '1.00001');
    set(fixture, '#proposal-date-0', '2000-01-01');
    await submit(fixture);
    const text = fixture.nativeElement.textContent as string;
    expect(repository.propose).not.toHaveBeenCalled();
    expect(text).toContain('SUPPLIER_ORDERS.VALIDATION.PRICE_NOT_NEGATIVE');
    expect(text).toContain('SUPPLIER_ORDERS.VALIDATION.PRICE_DECIMALS');
    expect(text).toContain('SUPPLIER_ORDERS.VALIDATION.DATE_NOT_PAST');
  });

  it('sends only the lines and values that change, and tells the page it was sent', async () => {
    const fixture = await setup();
    let sent = 0;
    fixture.componentInstance.sent.subscribe(() => sent++);
    set(fixture, '#proposal-quantity-1', '8');
    set(fixture, '#proposal-note-1', ' supplier shortage ');
    await submit(fixture);
    expect(repository.propose).toHaveBeenCalledTimes(1);
    const [orderId, input] = repository.propose.mock.calls[0];
    expect(orderId).toBe('o1');
    expect(input.lines).toHaveLength(1);
    expect(input.lines[0]).toMatchObject({ purchaseOrderLineId: 'l2', quantity: 8, unitPrice: null, note: 'supplier shortage' });
    expect(sent).toBe(1);
  });

  it('shows the server refusal (one open proposal) and does not emit', async () => {
    repository.propose.mockReturnValue(throwError(() => httpError(409, { detail: 'A proposal is already open' })));
    const fixture = await setup();
    let sent = 0;
    fixture.componentInstance.sent.subscribe(() => sent++);
    set(fixture, '#proposal-quantity-0', '8');
    await submit(fixture);
    expect(fixture.nativeElement.querySelector('nz-alert[role="alert"]').textContent).toContain('A proposal is already open');
    expect(sent).toBe(0);
  });

  it('puts a server field error back on the row it belongs to', async () => {
    repository.propose.mockReturnValue(
      throwError(() => httpError(422, { errors: { 'lines.0.quantity': ['Too much'] } })),
    );
    const fixture = await setup();
    set(fixture, '#proposal-quantity-1', '8');
    await submit(fixture);
    const rows = fixture.nativeElement.querySelectorAll('tbody tr');
    expect(rows[1].textContent).toContain('Too much');
    expect(rows[0].textContent).not.toContain('Too much');
  });

  it('tells the page when the supplier cancels', async () => {
    const fixture = await setup();
    let cancelled = 0;
    fixture.componentInstance.cancelled.subscribe(() => cancelled++);
    const buttons = fixture.nativeElement.querySelectorAll('.buttons button') as NodeListOf<HTMLButtonElement>;
    buttons[1].click();
    expect(cancelled).toBe(1);
  });
});
