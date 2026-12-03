import { describe, expect, it } from 'vitest';
import { Collaboration, OrderLine } from './orders.model';
import {
  buildProposal,
  deliveryDateProblem,
  hasAtMostDecimals,
  isIsoDate,
  priceProblem,
  proposalBlock,
  quantityProblem,
  rowHasChange,
  todayIso,
} from './proposal-rules';

function line(overrides: Partial<OrderLine> = {}): OrderLine {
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
    ...overrides,
  };
}

function collaboration(overrides: Partial<Collaboration> = {}): Collaboration {
  return {
    confirmationState: 'not_confirmed',
    openProposalId: null,
    latestProposal: null,
    canConfirm: true,
    canProposeChange: true,
    canCreateAsn: true,
    attachmentsCount: 0,
    ...overrides,
  };
}

const unchanged = { quantity: null, unitPrice: null, deliveryDate: null, note: null };

describe('proposal rules', () => {
  it('checks decimals and dates', () => {
    expect(hasAtMostDecimals(1.2345, 4)).toBe(true);
    expect(hasAtMostDecimals(1.23456, 4)).toBe(false);
    expect(isIsoDate('2030-02-28')).toBe(true);
    expect(isIsoDate('2030-02-30')).toBe(false);
    expect(isIsoDate('28/02/2030')).toBe(false);
    expect(todayIso(new Date(2030, 0, 5))).toBe('2030-01-05');
  });

  it('validates quantity, price and date like the server', () => {
    expect(quantityProblem(0, 0)).toBe('quantityPositive');
    expect(quantityProblem(1.00001, 0)).toBe('quantityDecimals');
    expect(quantityProblem(3, 5)).toBe('quantityBelowReceived');
    expect(quantityProblem(5, 5)).toBeNull();
    expect(priceProblem(-1)).toBe('priceNegative');
    expect(priceProblem(1.00001)).toBe('priceDecimals');
    expect(priceProblem(0)).toBeNull();
    expect(deliveryDateProblem('nope', '2030-01-01')).toBe('dateFormat');
    expect(deliveryDateProblem('2029-12-31', '2030-01-01')).toBe('datePast');
    expect(deliveryDateProblem('2030-01-01', '2030-01-01')).toBeNull();
  });

  it('sends only the lines and values that really change', () => {
    const lines = [line(), line({ id: 'l2', lineNumber: 2 }), line({ id: 'l3', lineNumber: 3, isClosed: true })];
    const built = buildProposal(lines, {
      headerNote: '  later  ',
      rows: [
        { quantity: 8, unitPrice: 2.5, deliveryDate: '2030-01-10', note: ' short ' },
        unchanged,
        { quantity: 99, unitPrice: null, deliveryDate: null, note: null },
      ],
    });
    expect(built).not.toBeNull();
    expect(built?.rowIndexes).toEqual([0]);
    expect(built?.input.headerNote).toBe('later');
    expect(built?.input.lines).toEqual([
      { purchaseOrderLineId: 'l1', quantity: 8, unitPrice: null, deliveryDate: null, note: 'short' },
    ]);
  });

  it('builds nothing when no value differs from the order', () => {
    expect(
      buildProposal([line()], { headerNote: 'x', rows: [{ quantity: 10, unitPrice: 2.5, deliveryDate: '2030-01-10', note: 'n' }] }),
    ).toBeNull();
    expect(rowHasChange(line(), { ...unchanged, unitPrice: 3 })).toBe(true);
    expect(rowHasChange(line(), unchanged)).toBe(false);
  });

  describe('one open proposal per order', () => {
    it('allows a proposal when none is open', () => {
      expect(proposalBlock(collaboration())).toBeNull();
    });

    it('blocks a new proposal while one is open', () => {
      expect(proposalBlock(collaboration({ openProposalId: 'p1' }))).toBe('openProposal');
      expect(proposalBlock(collaboration({ confirmationState: 'change_pending' }))).toBe('openProposal');
    });

    it('blocks by order status when the order cannot change any more', () => {
      expect(proposalBlock(collaboration({ canProposeChange: false }))).toBe('status');
    });
  });
});
