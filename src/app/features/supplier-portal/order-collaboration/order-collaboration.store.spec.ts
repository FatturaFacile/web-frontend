import { TestBed } from '@angular/core/testing';
import { OrderCollaborationApiService } from '@data-access/supplier-portal/order-collaboration-api.service';
import { Asn, ChangeProposal, ReceivingInfo } from '@domain/supplier-portal/order-collaboration.models';
import { of, throwError } from 'rxjs';
import { describe, expect, it, vi } from 'vitest';
import { pageOf, problemError } from '../../../../testing/supplier-portal';
import { OrderCollaborationStore } from './order-collaboration.store';

const proposal = (patch: Partial<ChangeProposal> = {}): ChangeProposal => ({ id: 'p-1', status: 'PENDING', lines: [], ...patch }) as ChangeProposal;
const asn = (patch: Partial<Asn> = {}): Asn => ({ id: 'a-1', status: 'SUBMITTED', lines: [], units: [], ...patch }) as Asn;
const receiving = { asnId: 'a-1', receivable: true, lines: [], units: [] } as unknown as ReceivingInfo;

function setup(api: Partial<Record<keyof OrderCollaborationApiService, unknown>>) {
  TestBed.configureTestingModule({ providers: [OrderCollaborationStore, { provide: OrderCollaborationApiService, useValue: api }] });
  return TestBed.inject(OrderCollaborationStore);
}

describe('OrderCollaborationStore', () => {
  it('loads the proposal queue and one proposal', () => {
    const proposals = vi.fn(() => of(pageOf([proposal(), proposal({ id: 'p-2' })])));
    const store = setup({ proposals, proposal: vi.fn(() => of(proposal())) });

    store.loadProposals({ status: 'PENDING' });
    store.loadProposal('p-1');

    expect(proposals).toHaveBeenCalledWith({ status: 'PENDING' });
    expect(store.proposals()).toHaveLength(2);
    expect(store.proposal()?.id).toBe('p-1');
  });

  it('keeps the decided proposal when it is approved', () => {
    const store = setup({ approveProposal: vi.fn(() => of(proposal({ status: 'APPROVED' }))) });

    store.approveProposal('p-1', null).subscribe();

    expect(store.proposal()?.status).toBe('APPROVED');
  });

  it('keeps the problem with its code when the proposal is stale', () => {
    const store = setup({ approveProposal: vi.fn(() => throwError(() => problemError(422, { code: 'PROPOSAL_STALE' }))) });
    let ok = true;

    store.approveProposal('p-1', null).subscribe((value) => (ok = value));

    expect(ok).toBe(false);
    expect(store.error()?.code).toBe('PROPOSAL_STALE');
  });

  it('keeps the rejected proposal and sends the reason', () => {
    const reject = vi.fn(() => of(proposal({ status: 'REJECTED', decisionReason: 'Price not acceptable' })));
    const store = setup({ rejectProposal: reject });

    store.rejectProposal('p-1', 'Price not acceptable').subscribe();

    expect(reject).toHaveBeenCalledWith('p-1', 'Price not acceptable');
    expect(store.proposal()?.decisionReason).toBe('Price not acceptable');
  });

  it('loads a notice with its receiving data, and keeps the notice when the warehouse data cannot be read', () => {
    const okStore = setup({ asn: vi.fn(() => of(asn())), receiving: vi.fn(() => of(receiving)) });
    okStore.loadAsn('a-1');
    expect(okStore.asn()?.id).toBe('a-1');
    expect(okStore.receiving()?.receivable).toBe(true);
    TestBed.resetTestingModule();

    const noInventory = setup({ asn: vi.fn(() => of(asn())), receiving: vi.fn(() => throwError(() => problemError(403, {}))) });
    noInventory.loadAsn('a-1');
    expect(noInventory.asn()?.id).toBe('a-1');
    expect(noInventory.receiving()).toBeNull();
    expect(noInventory.error()).toBeNull();
  });

  it('reports the failure of the receiving data of a pallet the user picked', () => {
    const store = setup({ asn: vi.fn(() => of(asn())), receiving: vi.fn().mockReturnValueOnce(of(receiving)).mockReturnValueOnce(throwError(() => problemError(404, { code: 'ASN_SSCC_NOT_ON_NOTICE' }))) });
    store.loadAsn('a-1');

    store.loadReceiving('a-1', '306141410000000014');

    expect(store.error()?.code).toBe('ASN_SSCC_NOT_ON_NOTICE');
  });

  it('looks a code up, starts the receiving and links a receipt', () => {
    const store = setup({
      asns: vi.fn(() => of(pageOf([asn()]))),
      lookup: vi.fn(() => of(receiving)),
      startReceiving: vi.fn(() => of(asn({ status: 'RECEIVING' }))),
      linkReceipt: vi.fn(() => of(asn({ status: 'RECEIVED' }))),
    });
    store.loadAsns({});

    store.lookup('306141410000000014').subscribe();
    expect(store.receiving()).toBe(receiving);

    store.startReceiving('a-1').subscribe();
    expect(store.asn()?.status).toBe('RECEIVING');

    store.linkReceipt('a-1', 'rec-1').subscribe();
    expect(store.asn()?.status).toBe('RECEIVED');
  });

  it('reports a code no notice matches', () => {
    const store = setup({ lookup: vi.fn(() => throwError(() => problemError(404, { code: 'ASN_NOT_FOUND' }))) });
    let ok = true;

    store.lookup('nope').subscribe((value) => (ok = value));

    expect(ok).toBe(false);
    expect(store.error()?.code).toBe('ASN_NOT_FOUND');
    expect(store.receiving()).toBeNull();
  });
});
