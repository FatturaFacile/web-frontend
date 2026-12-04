import { ComponentFixture, TestBed } from '@angular/core/testing';
import { HttpResponse } from '@angular/common/http';
import { ActivatedRoute, convertToParamMap, provideRouter } from '@angular/router';
import { NzMessageService } from 'ng-zorro-antd/message';
import { BehaviorSubject, of, throwError } from 'rxjs';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { I18nService } from '@core/i18n/i18n.service';
import { SupplierOrdersRepository } from '../../data-access/repositories/supplier-orders.repository';
import { Asn } from '../../domain/orders.model';
import { httpError, i18nStub, messageStub } from '../../testing/supplier-area-fixtures';
import { SupplierAsnDetailPageComponent } from './supplier-asn-detail.page';

function asn(overrides: Partial<Asn> = {}): Asn {
  return {
    id: 'a1',
    asnNumber: 'ASN-1',
    status: 'DRAFT',
    purchaseOrderId: 'o1',
    order: { id: 'o1', orderNumber: 'PO-1' },
    supplierDdtNumber: 'DDT-1',
    supplierDdtDate: null,
    shipDate: '2030-01-05',
    expectedArrivalDate: null,
    carrierName: null,
    trackingNumber: null,
    packagesCount: null,
    grossWeightKg: null,
    notes: null,
    submittedAt: null,
    receivingStartedAt: null,
    receivedAt: null,
    cancelledAt: null,
    cancelReason: null,
    canEdit: true,
    canSubmit: true,
    canCancel: true,
    lines: [],
    logisticUnits: [],
    createdAt: null,
    ...overrides,
  };
}

describe('SupplierAsnDetailPageComponent', () => {
  let repository: {
    asn: ReturnType<typeof vi.fn>;
    submitAsn: ReturnType<typeof vi.fn>;
    cancelAsn: ReturnType<typeof vi.fn>;
    downloadAsnDocument: ReturnType<typeof vi.fn>;
  };
  let messages: ReturnType<typeof messageStub>;

  async function setup(): Promise<ComponentFixture<SupplierAsnDetailPageComponent>> {
    TestBed.configureTestingModule({
      imports: [SupplierAsnDetailPageComponent],
      providers: [
        provideRouter([]),
        { provide: SupplierOrdersRepository, useValue: repository },
        { provide: I18nService, useValue: i18nStub() },
        { provide: NzMessageService, useValue: messages },
        { provide: ActivatedRoute, useValue: { paramMap: new BehaviorSubject(convertToParamMap({ id: 'a1' })) } },
      ],
    });
    const fixture = TestBed.createComponent(SupplierAsnDetailPageComponent);
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();
    return fixture;
  }

  function api(fixture: ComponentFixture<SupplierAsnDetailPageComponent>) {
    return fixture.componentInstance as unknown as {
      submit(id: string): Promise<void>;
      cancel(id: string): Promise<void>;
      reason: { setValue(value: string): void };
    };
  }

  beforeEach(() => {
    messages = { success: vi.fn(), error: vi.fn(), warning: vi.fn(), info: vi.fn() } as unknown as ReturnType<typeof messageStub>;
    repository = {
      asn: vi.fn().mockReturnValue(of(asn())),
      submitAsn: vi.fn().mockReturnValue(of(asn({ status: 'SUBMITTED', canSubmit: false, canEdit: false }))),
      cancelAsn: vi.fn().mockReturnValue(of(asn({ status: 'CANCELLED', canCancel: false }))),
      downloadAsnDocument: vi.fn(),
    };
  });

  it('loads the notice of the route', async () => {
    const fixture = await setup();
    expect(repository.asn).toHaveBeenCalledWith('a1');
    expect(fixture.nativeElement.textContent).toContain('ASN-1');
    expect(fixture.nativeElement.textContent).toContain('DDT-1');
  });

  it('submits the draft and shows the confirmation', async () => {
    const fixture = await setup();
    await api(fixture).submit('a1');
    fixture.detectChanges();
    expect(repository.submitAsn).toHaveBeenCalledWith('a1');
    expect(messages.success).toHaveBeenCalled();
  });

  it('shows the reason the server gave when the submission is refused', async () => {
    repository.submitAsn.mockReturnValue(throwError(() => httpError(422, { detail: 'Lot missing' })));
    const fixture = await setup();
    await api(fixture).submit('a1');
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelector('[role="alert"]').textContent).toContain('Lot missing');
  });

  it('cancels with the reason typed by the supplier', async () => {
    const fixture = await setup();
    api(fixture).reason.setValue(' wrong goods ');
    await api(fixture).cancel('a1');
    expect(repository.cancelAsn).toHaveBeenCalledWith('a1', 'wrong goods');
    expect(messages.success).toHaveBeenCalled();
  });

  it('shows the error state when the notice cannot be loaded', async () => {
    repository.asn.mockReturnValue(throwError(() => httpError(404)));
    const fixture = await setup();
    expect(fixture.nativeElement.textContent).toContain('SUPPLIER_AREA.ERROR.NOT_FOUND');
  });

  it('downloads the packing list and the label sheet of the notice, or the label of one unit', async () => {
    const blob = new Blob(['%PDF'], { type: 'application/pdf' });
    repository.downloadAsnDocument.mockReturnValue(of(new HttpResponse({ body: blob })));
    URL.createObjectURL = vi.fn().mockReturnValue('blob:x');
    URL.revokeObjectURL = vi.fn();
    repository.asn.mockReturnValue(
      of(asn({ logisticUnits: [{ id: 'u1', sscc: '306141411234567897', unitType: 'pallet', grossWeightKg: null, lines: [] }] })),
    );
    const fixture = await setup();
    fixture.nativeElement.querySelector('[data-test="download-packing-list"]').click();
    await fixture.whenStable();
    fixture.nativeElement.querySelector('[data-test="print-sscc-labels"]').click();
    await fixture.whenStable();
    fixture.nativeElement.querySelector('[data-test="print-unit-label"]').click();
    await fixture.whenStable();
    expect(repository.downloadAsnDocument).toHaveBeenCalledWith('a1', 'packing-list', null);
    expect(repository.downloadAsnDocument).toHaveBeenCalledWith('a1', 'sscc-labels', null);
    expect(repository.downloadAsnDocument).toHaveBeenCalledWith('a1', 'sscc-labels', '306141411234567897');
  });

  it('disables the label sheet while the notice has no logistic units', async () => {
    const fixture = await setup();
    expect(fixture.nativeElement.querySelector('[data-test="print-sscc-labels"]').disabled).toBe(true);
  });

  it('shows the error when the document cannot be downloaded', async () => {
    repository.downloadAsnDocument.mockReturnValue(throwError(() => httpError(500)));
    const fixture = await setup();
    fixture.nativeElement.querySelector('[data-test="download-packing-list"]').click();
    await fixture.whenStable();
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelector('[role="alert"]')).not.toBeNull();
  });
});
