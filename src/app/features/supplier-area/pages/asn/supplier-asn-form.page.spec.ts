import { ComponentFixture, TestBed } from '@angular/core/testing';
import { ActivatedRoute, convertToParamMap, provideRouter, Router } from '@angular/router';
import { NzMessageService } from 'ng-zorro-antd/message';
import { BehaviorSubject, of, throwError } from 'rxjs';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { I18nService } from '@core/i18n/i18n.service';
import { SupplierOrdersRepository } from '../../data-access/repositories/supplier-orders.repository';
import { OrderLine, OrderWorkspace } from '../../domain/orders.model';
import { httpError, i18nStub, messageStub } from '../../testing/supplier-area-fixtures';
import { SupplierAsnFormPageComponent } from './supplier-asn-form.page';

const VALID_SSCC = '106141411234567897';
const OTHER_VALID_SSCC = '006141411234567890';

function orderLine(): OrderLine {
  return {
    id: 'l1',
    lineNumber: 1,
    description: 'Bolt',
    supplierPartNumber: null,
    uom: 'pcs',
    quantityOrdered: 10,
    quantityCancelled: 0,
    quantityReceived: 0,
    openQuantity: 10,
    quantityOnShippingNotices: 0,
    shippableQuantity: 10,
    maxShippableQuantity: 10,
    unitPrice: 1,
    taxRate: null,
    lineNetAmount: 10,
    expectedDeliveryDate: null,
    confirmedQuantity: null,
    confirmedDeliveryDate: null,
    promisedDeliveryDate: null,
    isClosed: false,
    lotRequired: false,
    expiryRequired: false,
  };
}

function order(): OrderWorkspace {
  return {
    id: 'o1',
    orderNumber: 'PO-1',
    status: 'sent',
    date: null,
    expectedDeliveryDate: null,
    promisedDeliveryDate: null,
    currency: 'EUR',
    totalNet: 10,
    totalTax: 0,
    totalGross: 10,
    paymentTermsCode: null,
    incoterms: null,
    lines: [orderLine()],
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

interface FormApi {
  form: {
    controls: Record<string, { setValue(value: unknown): void }>;
    get(path: string): { errors: Record<string, unknown> | null; setValue(value: unknown): void; valid: boolean } | null;
  };
  addUnit(): void;
  save(andSubmit: boolean): Promise<void>;
}

describe('SupplierAsnFormPageComponent', () => {
  let repository: {
    orders: ReturnType<typeof vi.fn>;
    workspace: ReturnType<typeof vi.fn>;
    createAsn: ReturnType<typeof vi.fn>;
    updateAsn: ReturnType<typeof vi.fn>;
    submitAsn: ReturnType<typeof vi.fn>;
    asn: ReturnType<typeof vi.fn>;
  };
  let navigate: ReturnType<typeof vi.fn>;

  async function setup(query: Record<string, string>): Promise<ComponentFixture<SupplierAsnFormPageComponent>> {
    TestBed.configureTestingModule({
      imports: [SupplierAsnFormPageComponent],
      providers: [
        provideRouter([]),
        { provide: SupplierOrdersRepository, useValue: repository },
        { provide: I18nService, useValue: i18nStub() },
        { provide: NzMessageService, useValue: messageStub() },
        {
          provide: ActivatedRoute,
          useValue: {
            paramMap: new BehaviorSubject(convertToParamMap({})),
            queryParamMap: new BehaviorSubject(convertToParamMap(query)),
          },
        },
      ],
    });
    navigate = vi.spyOn(TestBed.inject(Router), 'navigate').mockResolvedValue(true) as unknown as ReturnType<typeof vi.fn>;
    const fixture = TestBed.createComponent(SupplierAsnFormPageComponent);
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();
    return fixture;
  }

  function api(fixture: ComponentFixture<SupplierAsnFormPageComponent>): FormApi {
    return fixture.componentInstance as unknown as FormApi;
  }

  function fillHeader(fixture: ComponentFixture<SupplierAsnFormPageComponent>): void {
    const form = api(fixture).form;
    form.get('supplierDdtNumber')?.setValue('DDT-1');
    form.get('shipDate')?.setValue('2030-01-05');
    form.get('lines.0.quantityShipped')?.setValue(5);
  }

  beforeEach(() => {
    repository = {
      orders: vi.fn().mockReturnValue(of([])),
      workspace: vi.fn().mockReturnValue(of(order())),
      createAsn: vi.fn().mockReturnValue(of({ id: 'a1' })),
      updateAsn: vi.fn(),
      submitAsn: vi.fn(),
      asn: vi.fn(),
    };
  });

  it('starts with the lines of the order and one line to ship', async () => {
    const fixture = await setup({ order: 'o1' });
    expect(repository.workspace).toHaveBeenCalledWith('o1');
    expect(api(fixture).form.get('lines.0.purchaseOrderLineId')?.errors).toBeNull();
  });

  it('asks to pick an order when there is none in the address', async () => {
    const fixture = await setup({});
    expect(repository.orders).toHaveBeenCalled();
    expect(repository.workspace).not.toHaveBeenCalled();
    expect(fixture.componentInstance).toBeTruthy();
  });

  describe('SSCC of a logistic unit', () => {
    it('accepts a valid SSCC in plain, printed and scanned forms', async () => {
      const fixture = await setup({ order: 'o1' });
      api(fixture).addUnit();
      const control = api(fixture).form.get('logisticUnits.0.sscc');
      for (const value of [VALID_SSCC, '(00) 1 0614141 123456789 7', `00${VALID_SSCC}`]) {
        control?.setValue(value);
        expect(control?.errors).toBeNull();
      }
    });

    it('refuses a wrong check digit, a wrong length and letters', async () => {
      const fixture = await setup({ order: 'o1' });
      api(fixture).addUnit();
      const control = api(fixture).form.get('logisticUnits.0.sscc');
      for (const value of ['106141411234567898', '10614141123456789', '10614141123456789X']) {
        control?.setValue(value);
        expect(control?.errors).toEqual({ sscc: true });
      }
      control?.setValue('');
      expect(control?.errors).toEqual({ required: true });
    });

    it('does not save while an SSCC is invalid and says why next to the field', async () => {
      const fixture = await setup({ order: 'o1' });
      fillHeader(fixture);
      api(fixture).addUnit();
      api(fixture).form.get('logisticUnits.0.sscc')?.setValue('123');
      await api(fixture).save(false);
      fixture.detectChanges();
      expect(repository.createAsn).not.toHaveBeenCalled();
      expect(fixture.nativeElement.textContent).toContain('SUPPLIER_ORDERS.ERROR.ASN_SSCC_INVALID');
    });

    it('flags the same SSCC used by two units', async () => {
      const fixture = await setup({ order: 'o1' });
      fillHeader(fixture);
      api(fixture).addUnit();
      api(fixture).addUnit();
      api(fixture).form.get('logisticUnits.0.sscc')?.setValue(VALID_SSCC);
      api(fixture).form.get('logisticUnits.1.sscc')?.setValue(`(00) ${VALID_SSCC}`);
      await api(fixture).save(false);
      expect(repository.createAsn).not.toHaveBeenCalled();
      expect(api(fixture).form.get('logisticUnits.1.sscc')?.errors).toHaveProperty('ssccDuplicate');
    });

    it('saves a notice with valid, different SSCCs and sends the 18 digits', async () => {
      const fixture = await setup({ order: 'o1' });
      fillHeader(fixture);
      api(fixture).addUnit();
      api(fixture).addUnit();
      api(fixture).form.get('logisticUnits.0.sscc')?.setValue(`(00) ${VALID_SSCC}`);
      api(fixture).form.get('logisticUnits.1.sscc')?.setValue(OTHER_VALID_SSCC);
      await api(fixture).save(false);
      expect(repository.createAsn).toHaveBeenCalledTimes(1);
      const input = repository.createAsn.mock.calls[0][0];
      expect(input.purchaseOrderId).toBe('o1');
      expect(input.logisticUnits.map((unit: { sscc: string }) => unit.sscc)).toEqual([VALID_SSCC, OTHER_VALID_SSCC]);
      expect(navigate).toHaveBeenCalledWith(['/supplier-area', 'asns', 'a1']);
    });
  });

  it('refuses more than the shippable quantity of a line', async () => {
    const fixture = await setup({ order: 'o1' });
    fillHeader(fixture);
    api(fixture).form.get('lines.0.quantityShipped')?.setValue(11);
    await api(fixture).save(false);
    expect(repository.createAsn).not.toHaveBeenCalled();
    expect(api(fixture).form.get('lines.0.quantityShipped')?.errors).toHaveProperty('quantityExceedsOpen');
  });

  it('keeps the form and shows the server refusal of a save', async () => {
    repository.createAsn.mockReturnValue(throwError(() => httpError(422, { detail: 'DDT already used' })));
    const fixture = await setup({ order: 'o1' });
    fillHeader(fixture);
    await api(fixture).save(false);
    fixture.detectChanges();
    expect(fixture.nativeElement.textContent).toContain('DDT already used');
    expect(navigate).not.toHaveBeenCalled();
  });

  it('submits right after saving when asked to', async () => {
    repository.submitAsn.mockReturnValue(of({ id: 'a1' }));
    const fixture = await setup({ order: 'o1' });
    fillHeader(fixture);
    await api(fixture).save(true);
    expect(repository.submitAsn).toHaveBeenCalledWith('a1');
  });
});
