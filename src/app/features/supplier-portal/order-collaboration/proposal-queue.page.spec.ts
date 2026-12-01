import { TestBed } from '@angular/core/testing';
import { OrderCollaborationApiService } from '@data-access/supplier-portal/order-collaboration-api.service';
import { of } from 'rxjs';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { bodyRows, messageSpy, pageOf, screenProviders, settle } from '../../../../testing/supplier-portal';
import { ProposalQueuePageComponent } from './proposal-queue.page';

const proposal = (patch: Record<string, unknown>) => ({
  id: 'p-1',
  status: 'PENDING',
  supplierName: 'Alfa Srl',
  submittedAt: '2028-03-01T10:00:00Z',
  originalTotalNet: '100.00',
  proposedTotalNet: '110.00',
  totalVariancePercent: 10,
  purchaseOrder: { orderNumber: 'PO-1', currency: 'EUR' },
  lines: [],
  ...patch,
});

describe('ProposalQueuePageComponent', () => {
  const api = { proposals: vi.fn() };

  beforeEach(() => {
    vi.clearAllMocks();
    api.proposals.mockReturnValue(of(pageOf([proposal({}), proposal({ id: 'p-2', status: 'APPROVED', totalVariancePercent: -5 })])));
    TestBed.configureTestingModule({ providers: [...screenProviders(messageSpy()), { provide: OrderCollaborationApiService, useValue: api }] });
  });

  it('opens on the pending proposals and links each one to its review', async () => {
    const fixture = TestBed.createComponent(ProposalQueuePageComponent);
    await settle(fixture);

    expect(api.proposals).toHaveBeenCalledWith({ status: 'PENDING', page: 1, perPage: 25 });
    const rows = bodyRows(fixture.nativeElement);
    expect(rows).toHaveLength(2);
    expect(rows[0].textContent).toContain('PO-1');
    expect(rows[0].textContent).toContain('+10');
    expect(rows[1].textContent).toContain('-5');
    expect(rows[0].querySelector('a')?.getAttribute('href')).toBe('/supplier-portal/order-collaboration/proposals/p-1');
  });

  it('asks for every status when the filter is cleared', async () => {
    const fixture = TestBed.createComponent(ProposalQueuePageComponent);
    await settle(fixture);

    fixture.componentInstance.setStatus(null);

    expect(api.proposals).toHaveBeenLastCalledWith({ status: null, page: 1, perPage: 25 });
  });

  it('shows the empty state when no proposal is waiting', async () => {
    api.proposals.mockReturnValue(of(pageOf([])));
    const fixture = TestBed.createComponent(ProposalQueuePageComponent);
    await settle(fixture);

    expect((fixture.nativeElement as HTMLElement).textContent).toContain('SUPPLIER_ORDERS.PROPOSAL.NO_PROPOSALS');
  });
});
