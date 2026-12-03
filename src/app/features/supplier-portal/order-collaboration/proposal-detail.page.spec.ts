import { TestBed } from '@angular/core/testing';
import { RouterTestingHarness } from '@angular/router/testing';
import { OrderCollaborationApiService } from '@data-access/supplier-portal/order-collaboration-api.service';
import { NzMessageService } from 'ng-zorro-antd/message';
import { of, throwError } from 'rxjs';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { messageSpy, problemError, screenProviders } from '../../../../testing/supplier-portal';
import { ProposalDetailPageComponent } from './proposal-detail.page';

const line = {
  id: 'l-1',
  lineNumber: 1,
  description: 'Steel plate',
  note: null,
  original: { quantity: 10, unitPrice: 5, deliveryDate: '2028-04-01' },
  proposed: { quantity: 12, unitPrice: null, deliveryDate: '2028-04-10' },
  variance: { quantityPercent: 20, pricePercent: null, deliveryDays: 9 },
};

const proposal = (patch: Record<string, unknown> = {}) => ({
  id: 'p-1',
  status: 'PENDING',
  supplierName: 'Alfa Srl',
  submittedAt: '2028-03-01T10:00:00Z',
  originalTotalNet: '50.00',
  proposedTotalNet: '60.00',
  totalVariancePercent: 20,
  headerNote: null,
  decidedAt: null,
  decisionReason: null,
  purchaseOrder: { orderNumber: 'PO-7', currency: 'EUR' },
  lines: [line],
  ...patch,
});

describe('ProposalDetailPageComponent', () => {
  const api = { proposal: vi.fn(), approveProposal: vi.fn(), rejectProposal: vi.fn() };
  const message = messageSpy();

  async function open(): Promise<{ root: HTMLElement; component: ProposalDetailPageComponent }> {
    const harness = await RouterTestingHarness.create();
    const component = await harness.navigateByUrl('/proposal/p-1', ProposalDetailPageComponent);
    harness.detectChanges();
    await harness.fixture.whenStable();
    harness.detectChanges();
    return { root: harness.routeNativeElement as HTMLElement, component };
  }

  beforeEach(() => {
    vi.clearAllMocks();
    api.proposal.mockReturnValue(of(proposal()));
    api.approveProposal.mockReturnValue(of(proposal({ status: 'APPROVED' })));
    api.rejectProposal.mockReturnValue(of(proposal({ status: 'REJECTED' })));
    TestBed.configureTestingModule({
      providers: [...screenProviders(message, [{ path: 'proposal/:id', component: ProposalDetailPageComponent }]), { provide: OrderCollaborationApiService, useValue: api }, { provide: NzMessageService, useValue: message }],
    });
  });

  it('shows original against proposed per line, marking only the values the supplier changed', async () => {
    const { root } = await open();

    expect(api.proposal).toHaveBeenCalledWith('p-1');
    expect(root.textContent).toContain('PO-7');
    const quantity = root.querySelector('[data-testid="proposed-quantity"]') as HTMLElement;
    expect(quantity.classList.contains('changed')).toBe(true);
    expect(quantity.textContent).toContain('+20.00 %');
    expect((root.querySelector('[data-testid="proposed-price"]') as HTMLElement).classList.contains('changed')).toBe(false);
    expect((root.querySelector('[data-testid="proposed-date"]') as HTMLElement).textContent).toContain('+9');
  });

  it('offers approve and reject only while the proposal is pending', async () => {
    const pending = await open();
    expect(pending.root.querySelector('[data-testid="approve-button"]')).not.toBeNull();
    expect(pending.root.querySelector('[data-testid="reject-button"]')).not.toBeNull();
    TestBed.resetTestingModule();

    api.proposal.mockReturnValue(of(proposal({ status: 'REJECTED', decisionReason: 'Too expensive' })));
    TestBed.configureTestingModule({
      providers: [...screenProviders(message, [{ path: 'proposal/:id', component: ProposalDetailPageComponent }]), { provide: OrderCollaborationApiService, useValue: api }, { provide: NzMessageService, useValue: message }],
    });
    const decided = await open();
    expect(decided.root.querySelector('[data-testid="approve-button"]')).toBeNull();
    expect(decided.root.querySelector('[data-testid="decision-reason"]')?.textContent).toContain('Too expensive');
  });

  it('approves and tells the user', async () => {
    const { component } = await open();

    component.approve();

    expect(api.approveProposal).toHaveBeenCalledWith('p-1', null);
    expect(message.success).toHaveBeenCalledTimes(1);
  });

  it('does not send a rejection without a reason', async () => {
    const { component } = await open();
    component.openReject();

    component.reason.setValue('   ');
    component.reject();

    expect(api.rejectProposal).not.toHaveBeenCalled();
    expect(component.reason.touched).toBe(true);
    expect(component.rejectVisible()).toBe(true);
  });

  it('rejects with the reason, closes the modal and tells the user', async () => {
    const { component } = await open();
    component.openReject();
    component.reason.setValue('Price not acceptable');

    component.reject();

    expect(api.rejectProposal).toHaveBeenCalledWith('p-1', 'Price not acceptable');
    expect(component.rejectVisible()).toBe(false);
    expect(message.success).toHaveBeenCalledTimes(1);
  });

  it('keeps the modal open when the proposal changed meanwhile and shows the problem', async () => {
    api.rejectProposal.mockReturnValue(throwError(() => problemError(422, { code: 'PROPOSAL_STALE' })));
    const { component } = await open();
    component.openReject();
    component.reason.setValue('No');

    component.reject();

    expect(component.rejectVisible()).toBe(true);
    expect(message.success).not.toHaveBeenCalled();
  });
});
