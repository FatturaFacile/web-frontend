import { TestBed } from '@angular/core/testing';
import { RouterTestingHarness } from '@angular/router/testing';
import { OrderCollaborationApiService } from '@data-access/supplier-portal/order-collaboration-api.service';
import { NzMessageService } from 'ng-zorro-antd/message';
import { of, throwError } from 'rxjs';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { messageSpy, problemError, screenProviders } from '../../../../testing/supplier-portal';
import { AsnDetailPageComponent } from './asn-detail.page';

const asn = (patch: Record<string, unknown> = {}) => ({
  id: 'a-1',
  asnNumber: 'ASN-1',
  status: 'SUBMITTED',
  supplierName: 'Alfa Srl',
  purchaseOrderNumber: 'PO-1',
  supplierDdtNumber: 'DDT-9',
  supplierDdtDate: '2028-03-01',
  shipDate: '2028-03-02',
  expectedArrivalDate: '2028-03-05',
  carrierName: 'DHL',
  trackingNumber: 'T-1',
  packagesCount: 2,
  grossWeightKg: 12.5,
  cancelReason: null,
  notes: null,
  lines: [{ id: 'l-1', lineNumber: 1, itemSku: 'SKU1', description: 'Steel', quantityShipped: 10, quantityReceived: 0, uom: 'PZ', supplierLotNumber: 'LOT-1', productionDate: null, lotExpiryDate: '2029-01-01' }],
  units: [{ id: 'u-1', sscc: '306141410000000014', unitType: 'PALLET', grossWeightKg: 6, lines: [{ lineNumber: 1, quantity: 10 }] }],
  ...patch,
});

const receiving = {
  asnId: 'a-1',
  receivable: true,
  logisticUnit: { sscc: '306141410000000014' },
  receipt: { supplierDeliveryNoteRef: 'DDT-9' },
  lines: [{ asnLineId: 'l-1', lineNumber: 1, sku: 'SKU1', description: 'Steel', quantityExpected: 10, quantityReceived: 0, uom: 'PZ', lotNumber: 'LOT-1', expirationDate: '2029-01-01' }],
};

describe('AsnDetailPageComponent', () => {
  const api = { asn: vi.fn(), receiving: vi.fn(), startReceiving: vi.fn(), linkReceipt: vi.fn(), asnDocument: vi.fn() };
  const message = messageSpy();

  async function open(url = '/asn/a-1'): Promise<{ root: HTMLElement; component: AsnDetailPageComponent }> {
    const harness = await RouterTestingHarness.create();
    const component = await harness.navigateByUrl(url, AsnDetailPageComponent);
    harness.detectChanges();
    await harness.fixture.whenStable();
    harness.detectChanges();
    return { root: harness.routeNativeElement as HTMLElement, component };
  }

  beforeEach(() => {
    vi.clearAllMocks();
    api.asn.mockReturnValue(of(asn()));
    api.receiving.mockReturnValue(of(receiving));
    api.startReceiving.mockReturnValue(of(asn({ status: 'RECEIVING' })));
    api.linkReceipt.mockReturnValue(of(asn({ status: 'RECEIVED' })));
    TestBed.configureTestingModule({
      providers: [...screenProviders(message, [{ path: 'asn/:id', component: AsnDetailPageComponent }]), { provide: OrderCollaborationApiService, useValue: api }, { provide: NzMessageService, useValue: message }],
    });
  });

  it('shows lots with expiry, SSCC units and the receiving data', async () => {
    const { root } = await open();

    expect(api.asn).toHaveBeenCalledWith('a-1');
    expect(root.querySelector('[data-testid="asn-line"]')?.textContent).toContain('LOT-1');
    expect(root.querySelector('[data-testid="asn-unit"]')?.textContent).toContain('306141410000000014');
    expect(root.querySelector('[data-testid="receiving"]')).not.toBeNull();
    expect(root.querySelector('[data-testid="receiving-line"]')?.textContent).toContain('SKU1');
  });

  it('keeps the notice readable when the warehouse data cannot be read', async () => {
    api.receiving.mockReturnValue(throwError(() => problemError(403, {})));
    const { root } = await open();

    expect(root.querySelector('[data-testid="asn-line"]')).not.toBeNull();
    expect(root.querySelector('[data-testid="receiving"]')).toBeNull();
    expect(root.querySelector('[data-testid="problem-alert"]')).toBeNull();
  });

  it('asks the receiving data of the SSCC given in the query', async () => {
    await open('/asn/a-1?sscc=306141410000000014');

    expect(api.receiving).toHaveBeenCalledWith('a-1', '306141410000000014');
  });

  it('offers to start the receiving only for a submitted notice and starts it', async () => {
    const { root, component } = await open();
    expect(root.querySelector('[data-testid="start-receiving"]')).not.toBeNull();

    component.startReceiving();

    expect(api.startReceiving).toHaveBeenCalledWith('a-1');
    expect(message.success).toHaveBeenCalledTimes(1);
  });

  it('has no start button and no receipt link for a notice already received', async () => {
    api.asn.mockReturnValue(of(asn({ status: 'RECEIVED' })));
    const { root } = await open();

    expect(root.querySelector('[data-testid="start-receiving"]')).toBeNull();
    expect(root.querySelector('[data-testid="link-receipt"]')).toBeNull();
  });

  it('does not link a blank goods receipt and links a given one', async () => {
    const { component } = await open();

    component.linkForm.setValue({ receiptId: '   ' });
    component.linkReceipt();
    expect(api.linkReceipt).not.toHaveBeenCalled();

    component.linkForm.setValue({ receiptId: 'rec-1' });
    component.linkReceipt();
    expect(api.linkReceipt).toHaveBeenCalledWith('a-1', 'rec-1');
    expect(message.success).toHaveBeenCalledTimes(1);
    expect(component.linkForm.getRawValue().receiptId).toBe('');
  });

  it('downloads the packing list and the labels, and reports a failure', async () => {
    const create = vi.fn(() => 'blob:asn');
    const click = vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => undefined);
    URL.createObjectURL = create;
    URL.revokeObjectURL = vi.fn();
    api.asnDocument.mockReturnValue(of(new Blob(['pdf'])));
    const { root } = await open();

    (root.querySelector('[data-testid="packing-list"]') as HTMLButtonElement).click();
    expect(api.asnDocument).toHaveBeenCalledWith('a-1', 'packing-list');
    expect(create).toHaveBeenCalledTimes(1);

    api.asnDocument.mockReturnValue(throwError(() => problemError(404, {})));
    (root.querySelector('[data-testid="sscc-labels"]') as HTMLButtonElement).click();
    expect(api.asnDocument).toHaveBeenCalledWith('a-1', 'sscc-labels');
    expect(message.error).toHaveBeenCalledTimes(1);
    click.mockRestore();
  });
});
