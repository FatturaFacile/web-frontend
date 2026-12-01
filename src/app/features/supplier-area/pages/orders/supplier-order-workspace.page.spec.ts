import { ComponentFixture, TestBed } from '@angular/core/testing';
import { ActivatedRoute, convertToParamMap, provideRouter } from '@angular/router';
import { NzMessageService } from 'ng-zorro-antd/message';
import { BehaviorSubject, of, throwError } from 'rxjs';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { I18nService } from '@core/i18n/i18n.service';
import { SupplierOrdersRepository } from '../../data-access/repositories/supplier-orders.repository';
import { Collaboration, OrderLine, OrderWorkspace } from '../../domain/orders.model';
import { httpError, i18nStub, messageStub } from '../../testing/supplier-area-fixtures';
import { SupplierOrderWorkspacePageComponent } from './supplier-order-workspace.page';

function line(): OrderLine {
  return {
    id: 'l1',
    lineNumber: 1,
    description: 'Bolt M8',
    supplierPartNumber: null,
    uom: 'pcs',
    quantityOrdered: 10,
    quantityCancelled: 0,
    quantityReceived: 0,
    openQuantity: 10,
    quantityOnShippingNotices: 0,
    shippableQuantity: 10,
    maxShippableQuantity: 10,
    unitPrice: 2.5,
    taxRate: 8.1,
    lineNetAmount: 25,
    expectedDeliveryDate: '2030-01-10',
    confirmedQuantity: null,
    confirmedDeliveryDate: null,
    promisedDeliveryDate: null,
    isClosed: false,
    lotRequired: false,
    expiryRequired: false,
  };
}

function workspace(collaboration: Partial<Collaboration> = {}): OrderWorkspace {
  return {
    id: 'o1',
    orderNumber: 'PO-1',
    status: 'sent',
    date: '2030-01-01',
    expectedDeliveryDate: '2030-01-10',
    promisedDeliveryDate: null,
    currency: 'EUR',
    totalNet: 25,
    totalTax: 2,
    totalGross: 27,
    paymentTermsCode: null,
    incoterms: null,
    lines: [line()],
    confirmation: null,
    collaboration: {
      confirmationState: 'not_confirmed',
      openProposalId: null,
      latestProposal: null,
      canConfirm: true,
      canProposeChange: true,
      canCreateAsn: true,
      attachmentsCount: 0,
      ...collaboration,
    },
  };
}

describe('SupplierOrderWorkspacePageComponent', () => {
  let repository: {
    workspace: ReturnType<typeof vi.fn>;
    attachments: ReturnType<typeof vi.fn>;
    confirm: ReturnType<typeof vi.fn>;
    withdrawProposal: ReturnType<typeof vi.fn>;
    propose: ReturnType<typeof vi.fn>;
    downloadAttachment: ReturnType<typeof vi.fn>;
  };

  async function setup(current: OrderWorkspace): Promise<ComponentFixture<SupplierOrderWorkspacePageComponent>> {
    repository.workspace.mockReturnValue(of(current));
    TestBed.configureTestingModule({
      imports: [SupplierOrderWorkspacePageComponent],
      providers: [
        provideRouter([]),
        { provide: SupplierOrdersRepository, useValue: repository },
        { provide: I18nService, useValue: i18nStub() },
        { provide: NzMessageService, useValue: messageStub() },
        { provide: ActivatedRoute, useValue: { paramMap: new BehaviorSubject(convertToParamMap({ id: 'o1' })) } },
      ],
    });
    const fixture = TestBed.createComponent(SupplierOrderWorkspacePageComponent);
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();
    return fixture;
  }

  function text(fixture: ComponentFixture<SupplierOrderWorkspacePageComponent>): string {
    return fixture.nativeElement.textContent as string;
  }

  function buttonLabelled(fixture: ComponentFixture<SupplierOrderWorkspacePageComponent>, key: string): HTMLButtonElement | null {
    const buttons = Array.from(fixture.nativeElement.querySelectorAll('button')) as HTMLButtonElement[];
    return buttons.find((button) => button.textContent?.includes(key)) ?? null;
  }

  beforeEach(() => {
    repository = {
      workspace: vi.fn(),
      attachments: vi.fn().mockReturnValue(of([])),
      confirm: vi.fn(),
      withdrawProposal: vi.fn(),
      propose: vi.fn(),
      downloadAttachment: vi.fn(),
    };
  });

  it('loads the order of the route and shows its lines', async () => {
    const fixture = await setup(workspace());
    expect(repository.workspace).toHaveBeenCalledWith('o1');
    expect(text(fixture)).toContain('PO-1');
    expect(text(fixture)).toContain('Bolt M8');
  });

  it('offers to confirm as it is and to propose a change when nothing is open', async () => {
    const fixture = await setup(workspace());
    expect(fixture.nativeElement.querySelector('#order-confirmation-number')).not.toBeNull();
    expect(buttonLabelled(fixture, 'SUPPLIER_ORDERS.ACTION.PROPOSE_CHANGE')).not.toBeNull();
  });

  it('opens the change proposal form on request', async () => {
    const fixture = await setup(workspace());
    buttonLabelled(fixture, 'SUPPLIER_ORDERS.ACTION.PROPOSE_CHANGE')?.click();
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelector('app-supplier-proposal-form')).not.toBeNull();
  });

  describe('one open proposal per order', () => {
    const open = workspace({
      confirmationState: 'change_pending',
      openProposalId: 'p1',
      canConfirm: false,
    });

    it('hides the proposal and confirm actions and explains the rule', async () => {
      const fixture = await setup(open);
      expect(buttonLabelled(fixture, 'SUPPLIER_ORDERS.ACTION.PROPOSE_CHANGE')).toBeNull();
      expect(fixture.nativeElement.querySelector('#order-confirmation-number')).toBeNull();
      expect(text(fixture)).toContain('SUPPLIER_ORDERS.TOOLTIP.ONE_OPEN_PROPOSAL');
      expect(text(fixture)).toContain('SUPPLIER_ORDERS.TOOLTIP.CONFIRM_BLOCKED');
    });

    it('offers to withdraw the open proposal and reloads the order afterwards', async () => {
      repository.withdrawProposal.mockReturnValue(of({ id: 'p1', status: 'WITHDRAWN' }));
      const fixture = await setup(open);
      buttonLabelled(fixture, 'SUPPLIER_ORDERS.ACTION.WITHDRAW')?.click();
      await fixture.whenStable();
      expect(repository.withdrawProposal).toHaveBeenCalledWith('p1');
      expect(repository.workspace).toHaveBeenCalledTimes(2);
    });
  });

  it('explains that the status of the order allows no change', async () => {
    const fixture = await setup(workspace({ canProposeChange: false, canConfirm: false }));
    expect(buttonLabelled(fixture, 'SUPPLIER_ORDERS.ACTION.PROPOSE_CHANGE')).toBeNull();
    expect(text(fixture)).toContain('SUPPLIER_ORDERS.ERROR.ORDER_STATUS_NOT_ALLOWED');
  });

  it('shows the error state when the order cannot be loaded', async () => {
    repository.workspace.mockReturnValue(throwError(() => httpError(404)));
    TestBed.configureTestingModule({
      imports: [SupplierOrderWorkspacePageComponent],
      providers: [
        provideRouter([]),
        { provide: SupplierOrdersRepository, useValue: repository },
        { provide: I18nService, useValue: i18nStub() },
        { provide: NzMessageService, useValue: messageStub() },
        { provide: ActivatedRoute, useValue: { paramMap: new BehaviorSubject(convertToParamMap({ id: 'missing' })) } },
      ],
    });
    const fixture = TestBed.createComponent(SupplierOrderWorkspacePageComponent);
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();
    expect(text(fixture)).toContain('SUPPLIER_AREA.ERROR.NOT_FOUND');
  });
});
