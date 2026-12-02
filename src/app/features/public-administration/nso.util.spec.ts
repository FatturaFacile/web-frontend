import { HttpErrorResponse } from '@angular/common/http';
import { NsoOrder, NsoOrderLine, NsoOrderStatus } from '@core';
import { describe, expect, it } from 'vitest';
import {
  allowedActions,
  buildResolveLines,
  buildRespondPayload,
  canGenerateInvoice,
  canResolve,
  changedLines,
  draftsOf,
  ipaStatusColor,
  isActionAllowed,
  noteRequired,
  refusalText,
  respondProblems,
  statusColor,
  unmatchedLines,
} from './nso.util';

const line = (id: string, over: Partial<NsoOrderLine> = {}): NsoOrderLine =>
  ({
    id: `l-${id}`,
    line_id: id,
    quantity: '10',
    unit_price: '2.50',
    product_id: null,
    ...over,
  }) as NsoOrderLine;

const order = (over: Partial<NsoOrder> = {}): NsoOrder =>
  ({
    id: 'o-1',
    status: 'received',
    match_status: 'matched',
    sales_order_id: 's-1',
    invoice_id: null,
    lines: [line('1', { product_id: 'p-1' }), line('2')],
    ...over,
  }) as NsoOrder;

describe('NSO allowed answers', () => {
  it('lets a received or modified order be accepted, rejected, changed or cancelled', () => {
    for (const status of ['received', 'modified'] as NsoOrderStatus[]) {
      expect(allowedActions(status)).toEqual(['accept', 'reject', 'change', 'cancel']);
    }
  });

  it('lets an accepted order only be changed or cancelled', () => {
    expect(allowedActions('accepted')).toEqual(['change', 'cancel']);
    expect(isActionAllowed('accepted', 'accept')).toBe(false);
    expect(isActionAllowed('accepted', 'reject')).toBe(false);
  });

  it('offers no answer once the order is closed', () => {
    for (const status of ['rejected', 'cancelled', 'invoiced'] as NsoOrderStatus[]) {
      expect(allowedActions(status)).toEqual([]);
    }
  });

  it('asks the reason of a rejection and of a cancellation only', () => {
    expect(noteRequired('reject')).toBe(true);
    expect(noteRequired('cancel')).toBe(true);
    expect(noteRequired('accept')).toBe(false);
    expect(noteRequired('change')).toBe(false);
  });
});

describe('NSO invoice and resolution rules', () => {
  it('generates the invoice of an accepted order with a sales order and no invoice', () => {
    expect(canGenerateInvoice(order({ status: 'accepted' }))).toBe(true);
    expect(canGenerateInvoice(order({ status: 'received' }))).toBe(false);
    expect(canGenerateInvoice(order({ status: 'accepted', sales_order_id: null }))).toBe(false);
    expect(canGenerateInvoice(order({ status: 'accepted', invoice_id: 'i-1' }))).toBe(false);
  });

  it('resolves an order that is not fully matched and still open', () => {
    expect(canResolve(order({ match_status: 'partial' }))).toBe(true);
    expect(canResolve(order({ match_status: 'unmatched' }))).toBe(true);
    expect(canResolve(order({ match_status: 'matched' }))).toBe(false);
    expect(canResolve(order({ match_status: 'unmatched', status: 'cancelled' }))).toBe(false);
  });

  it('lists the lines without a product', () => {
    expect(unmatchedLines(order()).map((l) => l.line_id)).toEqual(['2']);
  });

  it('sends only the products the user chose', () => {
    expect(buildResolveLines({ '1': 'p-1', '2': null, '3': 'p-3' })).toEqual({
      '1': 'p-1',
      '3': 'p-3',
    });
  });
});

describe('NSO respond payload', () => {
  it('needs a note to reject and at least one changed line to change', () => {
    const o = order();

    expect(respondProblems(o, { action: 'reject', note: '  ', drafts: draftsOf(o) })).toEqual([
      'note',
    ]);
    expect(
      respondProblems(o, { action: 'reject', note: 'Out of stock', drafts: draftsOf(o) }),
    ).toEqual([]);
    expect(respondProblems(o, { action: 'change', note: '', drafts: draftsOf(o) })).toEqual([
      'lines',
    ]);
    expect(respondProblems(o, { action: 'accept', note: '', drafts: draftsOf(o) })).toEqual([]);
  });

  it('sends the lines whose quantity or price changed', () => {
    const o = order();
    const drafts = draftsOf(o).map((d) => (d.line_id === '2' ? { ...d, quantity: '8' } : d));

    expect(changedLines(o, drafts)).toEqual([{ line_id: '2', quantity: '8', unit_price: '2.50' }]);
    expect(buildRespondPayload(o, { action: 'change', note: '', drafts })).toEqual({
      action: 'change',
      lines: [{ line_id: '2', quantity: '8', unit_price: '2.50' }],
    });
  });

  it('sends the trimmed note and no lines for a rejection', () => {
    const o = order();

    expect(
      buildRespondPayload(o, { action: 'reject', note: ' no stock ', drafts: draftsOf(o) }),
    ).toEqual({
      action: 'reject',
      note: 'no stock',
    });
  });
});

describe('NSO display helpers', () => {
  it('colours statuses', () => {
    expect(statusColor('accepted')).toBe('green');
    expect(statusColor('received')).toBe('blue');
    expect(statusColor('modified')).toBe('gold');
    expect(statusColor('rejected')).toBe('red');
    expect(ipaStatusColor('verified')).toBe('green');
    expect(ipaStatusColor('unavailable')).toBe('gold');
    expect(ipaStatusColor('not_found')).toBe('red');
    expect(ipaStatusColor(null)).toBe('default');
  });

  it('reads the refusal of the NSO as the API localised it', () => {
    const nso = new HttpErrorResponse({
      status: 422,
      error: { message: 'x', errors: { nso: ['Order closed'] } },
    });
    const field = new HttpErrorResponse({
      status: 422,
      error: { message: 'x', errors: { note: ['Note required'] } },
    });
    const plain = new HttpErrorResponse({ status: 500, error: { message: 'Server error' } });

    expect(refusalText(nso)).toBe('Order closed');
    expect(refusalText(field)).toBe('Note required');
    expect(refusalText(plain)).toBe('Server error');
    expect(refusalText(new Error('boom'))).toBeNull();
  });
});
