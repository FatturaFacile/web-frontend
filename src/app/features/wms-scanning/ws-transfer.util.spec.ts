import { describe, expect, it } from 'vitest';
import { WsTransferLine, WsTransferOrder } from '@core';
import {
  addScanned,
  findOrderByNumber,
  firstTransferStep,
  openQuantity,
  orderSuitsLeg,
  transferComplete,
  transferRows,
} from './ws-transfer.util';

const line = (id: string, overrides: Partial<WsTransferLine> = {}): WsTransferLine => ({
  id,
  stock_item_id: 'item-1',
  sku: 'SKU-1',
  lot_id: null,
  lot_number: null,
  quantity: '10.0000',
  quantity_shipped: '0.0000',
  quantity_received: '0.0000',
  quantity_damaged: '0.0000',
  outstanding: '0.0000',
  ...overrides,
});

const order = (lines: WsTransferLine[], status = 'approved'): WsTransferOrder => ({
  id: 'order-1',
  transfer_number: 'TRF-0001',
  status,
  source_warehouse_id: 'wh-1',
  destination_warehouse_id: 'wh-2',
  transit_bin_id: null,
  lines,
});

describe('transfer flow helpers', () => {
  it('starts a move at the source bin and the legs on an order at the order', () => {
    expect(firstTransferStep('move')).toBe('source');
    expect(firstTransferStep('ship')).toBe('order');
    expect(firstTransferStep('receive')).toBe('order');
  });

  it('opens what is not shipped yet when shipping and what is in transit when receiving', () => {
    const shipped = line('l-1', {
      quantity: '10.0000',
      quantity_shipped: '10.0000',
      outstanding: '6.0000',
    });

    expect(openQuantity(shipped, 'ship')).toBe(0);
    expect(openQuantity(shipped, 'receive')).toBe(6);
    expect(openQuantity(line('l-2'), 'ship')).toBe(10);
  });

  it('fills the lines of an item in order with what was scanned', () => {
    const lines = [line('l-1', { quantity: '4.0000' }), line('l-2', { quantity: '6.0000' })];
    const rows = transferRows(order(lines), 'ship', [{ stock_item_id: 'item-1', quantity: 7 }]);

    expect(rows.map((row) => [row.open, row.scanned])).toEqual([
      [4, 4],
      [6, 3],
    ]);
    expect(transferComplete(rows)).toBe(false);
  });

  it('is complete when every line with something open is full', () => {
    const lines = [line('l-1', { quantity: '2.0000' })];

    expect(
      transferComplete(transferRows(order(lines), 'ship', [{ stock_item_id: 'item-1', quantity: 2 }])),
    ).toBe(true);
    expect(transferComplete(transferRows(order(lines), 'ship', []))).toBe(false);
    expect(transferComplete([])).toBe(false);
  });

  it('only fills a line that names a lot with that lot', () => {
    const lines = [line('l-1', { quantity: '5.0000', lot_id: 'lot-a', lot_number: 'A' })];
    const wrong = transferRows(order(lines), 'ship', [
      { stock_item_id: 'item-1', lot_id: 'lot-b', quantity: 5 },
    ]);
    const right = transferRows(order(lines), 'ship', [
      { stock_item_id: 'item-1', lot_id: 'lot-a', quantity: 5 },
    ]);

    expect(wrong[0].scanned).toBe(0);
    expect(right[0].scanned).toBe(5);
  });

  it('counts the damaged units of a receipt against the line', () => {
    const lines = [line('l-1', { quantity_shipped: '5.0000', outstanding: '5.0000' })];
    const rows = transferRows(order(lines, 'in_transit'), 'receive', [
      { stock_item_id: 'item-1', quantity: 3, damaged_qty: 2 },
    ]);

    expect(rows[0]).toMatchObject({ open: 5, scanned: 5 });
    expect(transferComplete(rows)).toBe(true);
  });

  it('adds up the same item and lot in one scanned entry', () => {
    const first = addScanned([], { stock_item_id: 'item-1', quantity: 1 });
    const second = addScanned(first, { stock_item_id: 'item-1', quantity: 2.5 });
    const other = addScanned(second, { stock_item_id: 'item-1', lot_id: 'lot-a', quantity: 1 });

    expect(second).toEqual([{ stock_item_id: 'item-1', lot_id: null, quantity: 3.5, damaged_qty: 0 }]);
    expect(other).toHaveLength(2);
  });

  it('finds an order of the snapshot by its number, ignoring the case', () => {
    const orders = [order([]), { ...order([]), id: 'order-2', transfer_number: 'TRF-0002' }];

    expect(findOrderByNumber(orders, ' trf-0002 ')?.id).toBe('order-2');
    expect(findOrderByNumber(orders, 'order-1')?.transfer_number).toBe('TRF-0001');
    expect(findOrderByNumber(orders, 'TRF-9999')).toBeNull();
  });

  it('ships approved orders and receives the ones in transit', () => {
    expect(orderSuitsLeg(order([], 'approved'), 'ship')).toBe(true);
    expect(orderSuitsLeg(order([], 'approved'), 'receive')).toBe(false);
    expect(orderSuitsLeg(order([], 'in_transit'), 'receive')).toBe(true);
    expect(orderSuitsLeg(order([], 'partially_received'), 'receive')).toBe(true);
    expect(orderSuitsLeg(order([], 'in_transit'), 'ship')).toBe(false);
  });
});
