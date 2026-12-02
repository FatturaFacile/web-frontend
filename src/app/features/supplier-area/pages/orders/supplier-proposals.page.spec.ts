import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { NzMessageService } from 'ng-zorro-antd/message';
import { of, throwError } from 'rxjs';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { I18nService } from '@core/i18n/i18n.service';
import { SupplierOrdersRepository } from '../../data-access/repositories/supplier-orders.repository';
import { ChangeProposal } from '../../domain/orders.model';
import { httpError, i18nStub, messageStub } from '../../testing/supplier-area-fixtures';
import { SupplierProposalsPageComponent } from './supplier-proposals.page';

function proposal(overrides: Partial<ChangeProposal> = {}): ChangeProposal {
  return {
    id: 'p1',
    status: 'PENDING',
    purchaseOrderId: 'o1',
    order: { id: 'o1', orderNumber: 'PO-1', status: 'sent', currency: 'EUR' },
    headerNote: null,
    submittedAt: '2030-01-02T10:00:00Z',
    originalTotalNet: 100,
    proposedTotalNet: 110,
    totalVariancePercent: 10,
    decidedAt: null,
    decisionReason: null,
    withdrawnAt: null,
    canWithdraw: true,
    lines: [],
    ...overrides,
  };
}

describe('SupplierProposalsPageComponent', () => {
  let repository: { proposals: ReturnType<typeof vi.fn>; withdrawProposal: ReturnType<typeof vi.fn>; workspace: ReturnType<typeof vi.fn> };
  let messages: ReturnType<typeof messageStub>;

  async function setup(): Promise<ComponentFixture<SupplierProposalsPageComponent>> {
    TestBed.configureTestingModule({
      imports: [SupplierProposalsPageComponent],
      providers: [
        provideRouter([]),
        { provide: SupplierOrdersRepository, useValue: repository },
        { provide: I18nService, useValue: i18nStub() },
        { provide: NzMessageService, useValue: messages },
      ],
    });
    const fixture = TestBed.createComponent(SupplierProposalsPageComponent);
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();
    return fixture;
  }

  beforeEach(() => {
    messages = { success: vi.fn(), error: vi.fn(), warning: vi.fn(), info: vi.fn() } as unknown as ReturnType<typeof messageStub>;
    repository = {
      proposals: vi.fn().mockReturnValue(of({ items: [proposal()], total: 1, perPage: 25 })),
      withdrawProposal: vi.fn().mockReturnValue(of(proposal({ status: 'WITHDRAWN', canWithdraw: false }))),
      workspace: vi.fn(),
    };
  });

  it('loads the first page and shows the proposal with its order', async () => {
    const fixture = await setup();
    expect(repository.proposals).toHaveBeenCalledWith({ page: 1, status: null });
    expect(fixture.nativeElement.textContent).toContain('PO-1');
  });

  it('asks the server again, from page 1, when the status filter changes', async () => {
    const fixture = await setup();
    (fixture.componentInstance as unknown as { filter(status: string): void }).filter('APPROVED');
    await fixture.whenStable();
    expect(repository.proposals).toHaveBeenLastCalledWith({ page: 1, status: 'APPROVED' });
  });

  it('offers to withdraw only a proposal that can be withdrawn, and withdraws it', async () => {
    const fixture = await setup();
    const buttons = Array.from(fixture.nativeElement.querySelectorAll('button')) as HTMLButtonElement[];
    const withdraw = buttons.find((button) => button.textContent?.includes('SUPPLIER_ORDERS.ACTION.WITHDRAW'));
    expect(withdraw).toBeDefined();
    await (fixture.componentInstance as unknown as { withdraw(p: ChangeProposal): Promise<void> }).withdraw(proposal());
    expect(repository.withdrawProposal).toHaveBeenCalledWith('p1');
    expect(messages.success).toHaveBeenCalled();
  });

  it('shows no withdraw button for a decided proposal', async () => {
    repository.proposals.mockReturnValue(
      of({ items: [proposal({ status: 'APPROVED', canWithdraw: false })], total: 1, perPage: 25 }),
    );
    const fixture = await setup();
    expect(fixture.nativeElement.textContent).not.toContain('SUPPLIER_ORDERS.ACTION.WITHDRAW');
  });

  it('reports a refused withdrawal', async () => {
    repository.withdrawProposal.mockReturnValue(throwError(() => httpError(409, { detail: 'Already decided' })));
    const fixture = await setup();
    await (fixture.componentInstance as unknown as { withdraw(p: ChangeProposal): Promise<void> }).withdraw(proposal());
    expect(messages.error).toHaveBeenCalledWith('Already decided');
  });

  it('shows the empty state', async () => {
    repository.proposals.mockReturnValue(of({ items: [], total: 0, perPage: 25 }));
    const fixture = await setup();
    expect(fixture.nativeElement.textContent).toContain('SUPPLIER_ORDERS.PROPOSAL.NO_PROPOSALS');
  });

  it('shows the error state', async () => {
    repository.proposals.mockReturnValue(throwError(() => httpError(500)));
    const fixture = await setup();
    expect(fixture.nativeElement.textContent).toContain('SUPPLIER_AREA.ERROR.GENERIC');
  });
});
