import { HttpErrorResponse } from '@angular/common/http';
import { ConsignmentConsumptionLine, ConsignmentLot } from '@core';
import { describe, expect, it } from 'vitest';
import {
  activeFilters,
  allocationsNet,
  consumedQty,
  daysUntil,
  deadlineLabel,
  ddtRoute,
  documentRoute,
  fifoAllocate,
  isOpenLot,
  isoDate,
  needsAttention,
  positionsOf,
  previewTotals,
  problemOf,
  shelfDifference,
  thresholdsValid,
  trafficLightColor,
  trafficLightOf,
} from './consignment-stock.util';

const lot = (id: string, overrides: Partial<ConsignmentLot> = {}): ConsignmentLot => ({
  id,
  agreement_id: 'a1',
  partner_name: 'Rossi Srl',
  direction: 'outbound_at_customer',
  source_delivery_note_ddt_id: `d-${id}`,
  ddt_number: `DDT-${id}`,
  ddt_date: '2026-01-10',
  delivery_date: '2026-01-10',
  statutory_1year_deadline_date: '2027-01-10',
  days_remaining: 40,
  traffic_light: 'green',
  product_id: 'p1',
  product_name: 'Widget',
  sku: 'W-1',
  batch_or_serial_number: null,
  initial_delivered_qty: 10,
  consumed_invoiced_qty: 0,
  returned_to_main_stock_qty: 0,
  remaining_open_qty_at_partner: 10,
  agreed_unit_price_at_delivery: 5,
  currency: 'EUR',
  tax_rate: 22,
  status: 'open',
  ...overrides,
});

describe('consignment stock util', () => {
  describe('trafficLightOf', () => {
    it('is green above 30 days', () => {
      expect(trafficLightOf(31)).toBe('green');
      expect(trafficLightOf(365)).toBe('green');
    });

    it('is amber from 30 down to 8 days', () => {
      expect(trafficLightOf(30)).toBe('amber');
      expect(trafficLightOf(8)).toBe('amber');
    });

    it('is red at 7 days or less and once expired', () => {
      expect(trafficLightOf(7)).toBe('red');
      expect(trafficLightOf(0)).toBe('red');
      expect(trafficLightOf(-12)).toBe('red');
    });

    it('maps the lights to tag colours', () => {
      expect(trafficLightColor('green')).toBe('green');
      expect(trafficLightColor('amber')).toBe('orange');
      expect(trafficLightColor('red')).toBe('red');
    });
  });

  describe('deadlines', () => {
    it('counts whole calendar days to the deadline', () => {
      const today = new Date(2026, 11, 1, 18, 30);
      expect(daysUntil('2026-12-31', today)).toBe(30);
      expect(daysUntil('2026-12-01', today)).toBe(0);
      expect(daysUntil('2026-11-28T00:00:00Z', today)).toBe(-3);
    });

    it('labels the countdown with the dictionary key and the day count', () => {
      expect(deadlineLabel(12)).toEqual({ key: 'CONSIGNMENT.UI.days_left', params: { days: 12 } });
      expect(deadlineLabel(0).key).toBe('CONSIGNMENT.UI.due_today');
      expect(deadlineLabel(-3)).toEqual({
        key: 'CONSIGNMENT.UI.days_overdue',
        params: { days: 3 },
      });
    });

    it('formats a local date as ISO', () => {
      expect(isoDate(new Date(2026, 0, 5))).toBe('2026-01-05');
    });
  });

  describe('shelfDifference', () => {
    it('is the open quantity minus the counted shelf', () => {
      expect(shelfDifference(10, 4)).toEqual({ consumed: 6, invalid: false });
      expect(shelfDifference(10, 10)).toEqual({ consumed: 0, invalid: false });
      expect(shelfDifference(2.5, 0.25)).toEqual({ consumed: 2.25, invalid: false });
    });

    it('rejects a shelf that holds more than the books', () => {
      expect(shelfDifference(10, 12)).toEqual({ consumed: 0, invalid: true });
    });

    it('waits for the count and rejects a negative one', () => {
      expect(shelfDifference(10, null)).toEqual({ consumed: 0, invalid: false });
      expect(shelfDifference(10, -1)).toEqual({ consumed: 0, invalid: true });
    });

    it('picks the quantity by mode and never exceeds the open quantity', () => {
      expect(consumedQty('shelf_difference', 10, { consumed: 99, counted: 3 })).toBe(7);
      expect(consumedQty('direct', 10, { consumed: 4, counted: 1 })).toBe(4);
      expect(consumedQty('direct', 10, { consumed: 99, counted: null })).toBe(10);
      expect(consumedQty('direct', 10, { consumed: null, counted: null })).toBe(0);
      expect(consumedQty('direct', 10, { consumed: -2, counted: null })).toBe(0);
    });
  });

  describe('fifoAllocate', () => {
    const lots = [
      lot('b', {
        ddt_date: '2026-03-01',
        remaining_open_qty_at_partner: 5,
        agreed_unit_price_at_delivery: 6,
      }),
      lot('a', {
        ddt_date: '2026-01-10',
        remaining_open_qty_at_partner: 4,
        agreed_unit_price_at_delivery: 5,
      }),
      lot('c', { ddt_date: '2026-02-01', remaining_open_qty_at_partner: 0 }),
    ];

    it('consumes the oldest DDT first and splits across positions', () => {
      const { allocations, shortfall } = fifoAllocate(lots, 6);

      expect(allocations.map((row) => [row.ddt_number, row.quantity])).toEqual([
        ['DDT-a', 4],
        ['DDT-b', 2],
      ]);
      expect(shortfall).toBe(0);
      expect(allocationsNet(allocations)).toBe(32);
    });

    it('reports the quantity that no position can cover', () => {
      const { allocations, shortfall } = fifoAllocate(lots, 12);

      expect(allocations).toHaveLength(2);
      expect(shortfall).toBe(3);
    });

    it('allocates nothing for a zero quantity and does not mutate the input', () => {
      const before = lots.map((row) => row.id);
      expect(fifoAllocate(lots, 0).allocations).toEqual([]);
      expect(lots.map((row) => row.id)).toEqual(before);
    });
  });

  describe('previewTotals', () => {
    it('sums quantity, net amount and DDT attributions of the preview lines', () => {
      const lines: ConsignmentConsumptionLine[] = [
        {
          product_id: 'p1',
          product_name: 'Widget',
          remaining_open_qty: 10,
          counted_remaining_qty: 4,
          consumed_qty: 6,
          allocations: [
            {
              lot_position_id: 'a',
              ddt_number: 'DDT-a',
              ddt_date: '2026-01-10',
              quantity: 4,
              unit_price: 5,
              batch_or_serial_number: null,
            },
            {
              lot_position_id: 'b',
              ddt_number: 'DDT-b',
              ddt_date: '2026-03-01',
              quantity: 2,
              unit_price: 6,
              batch_or_serial_number: null,
            },
          ],
        },
        {
          product_id: 'p2',
          product_name: 'Gadget',
          remaining_open_qty: 1,
          counted_remaining_qty: null,
          consumed_qty: 0,
          allocations: [],
        },
      ];

      expect(previewTotals(lines)).toEqual({ quantity: 6, net: 32, allocationCount: 2 });
    });
  });

  describe('lot predicates and positions', () => {
    it('flags a red lot that is still at the partner', () => {
      expect(needsAttention(lot('a', { traffic_light: 'red' }))).toBe(true);
      expect(
        needsAttention(lot('a', { traffic_light: 'red', remaining_open_qty_at_partner: 0 })),
      ).toBe(false);
      expect(needsAttention(lot('a', { traffic_light: 'amber' }))).toBe(false);
    });

    it('treats open and partially consumed lots with quantity as actionable', () => {
      expect(isOpenLot(lot('a'))).toBe(true);
      expect(isOpenLot(lot('a', { status: 'partially_consumed' }))).toBe(true);
      expect(isOpenLot(lot('a', { status: 'closed' }))).toBe(false);
      expect(isOpenLot(lot('a', { remaining_open_qty_at_partner: 0 }))).toBe(false);
    });

    it('groups the open quantity of each product', () => {
      const positions = positionsOf([
        lot('a', { remaining_open_qty_at_partner: 4 }),
        lot('b', { remaining_open_qty_at_partner: 3 }),
        lot('c', { product_id: 'p2', product_name: 'Another', remaining_open_qty_at_partner: 1 }),
        lot('d', { status: 'closed', remaining_open_qty_at_partner: 0 }),
      ]);

      expect(
        positions.map((row) => [row.product_id, row.remaining_open_qty, row.lots.length]),
      ).toEqual([
        ['p2', 1, 1],
        ['p1', 7, 2],
      ]);
    });
  });

  describe('thresholdsValid', () => {
    it('accepts empty thresholds and a maximum at or above the minimum', () => {
      expect(thresholdsValid(null, null)).toBe(true);
      expect(thresholdsValid(5, null)).toBe(true);
      expect(thresholdsValid(5, 5)).toBe(true);
      expect(thresholdsValid(5, 20)).toBe(true);
    });

    it('rejects a maximum below the minimum', () => {
      expect(thresholdsValid(10, 4)).toBe(false);
    });
  });

  describe('links and filters', () => {
    it('links the DDT editor and the generated documents', () => {
      expect(ddtRoute('d1')).toEqual(['/logistics', 'delivery-notes', 'd1', 'edit']);
      expect(documentRoute('sales_invoice')).toEqual(['/sales', 'invoices']);
      expect(documentRoute('purchase_order')).toEqual(['/procurement', 'orders']);
      expect(documentRoute(null)).toBeNull();
    });

    it('drops the empty filters', () => {
      expect(activeFilters({ a: '', b: null, c: undefined, d: 'x', e: 0 })).toEqual({
        d: 'x',
        e: 0,
      });
    });
  });

  describe('problemOf', () => {
    it('reads the detail and the invalid fields of a problem body', () => {
      const error = new HttpErrorResponse({
        status: 422,
        error: { code: 'X', message: 'Invalid', errors: { 'lines.0.quantity': ['Too much'] } },
      });

      expect(problemOf(error)).toEqual({
        code: 'X',
        detail: 'Invalid',
        fields: ['lines.0.quantity'],
      });
    });

    it('falls back to the first field error and to an empty problem', () => {
      const error = new HttpErrorResponse({ status: 422, error: { errors: { q: ['Bad'] } } });

      expect(problemOf(error).detail).toBe('Bad');
      expect(problemOf(new Error('x'))).toEqual({ code: null, detail: null, fields: [] });
    });
  });
});
