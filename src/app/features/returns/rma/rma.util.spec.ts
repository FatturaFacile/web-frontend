import { describe, expect, it } from 'vitest';
import { RMA_LIFECYCLE } from './rma.models';
import { ageInDays, channelIcon, countryColor, documentLink, labelDataUrl, lifecycleIndex, needsSupplier, photosOfKind, refundPreview, statusColor } from './rma.util';

describe('rma util', () => {
  it('places every status on the lifecycle tracker and parks a rejected return on the first step', () => {
    expect(RMA_LIFECYCLE.map((status) => lifecycleIndex(status))).toEqual([0, 1, 2, 3, 4, 5]);
    expect(lifecycleIndex('rejected')).toBe(0);
  });

  it('colours statuses and countries and picks a channel icon', () => {
    expect(statusColor('settled')).toBe('green');
    expect(statusColor('rejected')).toBe('red');
    expect(countryColor('CH')).toBe('red');
    expect(countryColor('IT')).toBe('green');
    expect(channelIcon('pos')).toContain('cash-register');
  });

  it('counts the age of open returns only', () => {
    const now = new Date('2028-10-15T12:00:00Z');

    expect(ageInDays({ requested_at: '2028-10-10T12:00:00Z', status: 'requested' }, now)).toBe(5);
    expect(ageInDays({ requested_at: '2028-10-10T12:00:00Z', status: 'settled' }, now)).toBe(0);
    expect(ageInDays({ requested_at: null, status: 'requested' }, now)).toBe(0);
  });

  it('computes the restocking fee and the net refund in cents', () => {
    expect(refundPreview(2, 120, 10)).toEqual({ base: 240, fee: 24, net: 216 });
    expect(refundPreview(1, 99.99, 15)).toEqual({ base: 99.99, fee: 15, net: 84.99 });
    expect(refundPreview(3, 10, 0)).toEqual({ base: 30, fee: 0, net: 30 });
  });

  it('splits customer and warehouse photos and defaults to customer', () => {
    const line = { photo_attachments: [{ path: 'a' }, { path: 'b', kind: 'warehouse' as const }, { path: 'c', kind: 'customer' as const }] };

    expect(photosOfKind(line, 'customer').map((photo) => photo.path)).toEqual(['a', 'c']);
    expect(photosOfKind(line, 'warehouse').map((photo) => photo.path)).toEqual(['b']);
  });

  it('asks for the supplier only when the goods go back to the supplier', () => {
    expect(needsSupplier('return_to_supplier')).toBe(true);
    expect(needsSupplier('restock_sellable')).toBe(false);
    expect(needsSupplier(null)).toBe(false);
  });

  it('links the generated documents to their pages', () => {
    expect(documentLink({ document_type: 'replacement_order', document_id: 'o1', reference: 'SO-1' })).toEqual({ commands: ['/sales/workspace/orders', 'o1'] });
    expect(documentLink({ document_type: 'credit_note', document_id: 'c1', reference: 'CN-1' })?.query).toEqual({ search: 'CN-1' });
    expect(documentLink({ document_type: 'stock_movement', document_id: 'm1', reference: null })).toBeNull();
  });

  it('wraps the label markup in a data url', () => {
    expect(labelDataUrl('<b>x</b>')).toBe('data:text/html;charset=utf-8,%3Cb%3Ex%3C%2Fb%3E');
  });
});
