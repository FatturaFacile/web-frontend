import { HttpErrorResponse } from '@angular/common/http';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { WpLocation, WpPackingLine, WpParcel, WpTaskLine } from '@core';
import {
  apiMessage,
  blankPlanner,
  buildRouteMap,
  buildWaveRequest,
  closedLineCount,
  failure,
  formatMeters,
  lineStatusColor,
  locationAddress,
  nextLine,
  openBlob,
  openLines,
  orderStatusColor,
  packedElsewhere,
  parcelWeight,
  plannerReady,
  progressPercent,
  remainingUnits,
  requiredSteps,
  saveBlob,
  theoreticalWeight,
  toNumber,
  trimQuantity,
  waveStatusColor,
  waveStatusIcon,
} from './wms-picking.util';

const line = (overrides: Partial<WpTaskLine>): WpTaskLine =>
  ({
    id: 'l',
    route_sequence: 1,
    status: 'pending',
    target_cart_slot_id: null,
    allocations: [],
    ...overrides,
  }) as WpTaskLine;

describe('wave picking util', () => {
  it('computes a whole percentage that never leaves 0 to 100', () => {
    expect(progressPercent('3', '4')).toBe(75);
    expect(progressPercent('9', '4')).toBe(100);
    expect(progressPercent(null, '0')).toBe(0);
  });

  it('formats meters and trims quantities', () => {
    expect(formatMeters('12.34')).toBe('12.3 m');
    expect(formatMeters(1500)).toBe('1.50 km');
    expect(trimQuantity('4.0000')).toBe('4');
    expect(trimQuantity('1.5000')).toBe('1.5');
  });

  it('writes the aisle-bay-level address of a location', () => {
    expect(locationAddress({ aisle: 'A1', bay: 3, level: 2 } as never)).toBe('A1-3-2');
    expect(locationAddress(null)).toBe('-');
  });

  it('asks for the compartment scan only when the stop has a compartment', () => {
    expect(requiredSteps({ target_cart_slot_id: null, allocations: [] })).toEqual([
      'location',
      'item',
    ]);
    expect(requiredSteps({ target_cart_slot_id: 's1', allocations: [] })).toEqual([
      'location',
      'item',
      'slot',
    ]);
  });

  it('walks the pending stops in route order, then the skipped ones', () => {
    const task = {
      lines: [
        line({ id: 'c', route_sequence: 3 }),
        line({ id: 'a', route_sequence: 1, status: 'skipped' }),
        line({ id: 'b', route_sequence: 2 }),
        line({ id: 'd', route_sequence: 4, status: 'picked' }),
      ],
    };

    expect(nextLine(task)?.id).toBe('b');
    expect(nextLine({ lines: [line({ id: 'a', status: 'skipped' })] })?.id).toBe('a');
    expect(nextLine({ lines: [line({ status: 'picked' })] })).toBeNull();
    expect(closedLineCount(task)).toBe(1);
  });

  it('sums what is left to pack and what other parcels already hold', () => {
    const lines = [
      { remaining: '2.0000', sales_order_line_id: 'x', unit_weight_kg: '0.500' },
      { remaining: '1.0000' },
    ] as WpPackingLine[];
    const parcels = [
      { id: 'p1', items: [{ sales_order_line_id: 'x', quantity: '2.0000' }] },
      { id: 'p2', items: [{ sales_order_line_id: 'x', quantity: '1.0000' }] },
    ] as WpParcel[];

    expect(remainingUnits(lines)).toBe(3);
    expect(packedElsewhere('x', parcels, 'p2')).toBe(2);
    expect(theoreticalWeight([{ sales_order_line_id: 'x', quantity: 3 }], lines, 0.2)).toBe(1.7);
  });

  afterEach(() => {
    vi.restoreAllMocks();
    vi.useRealTimers();
  });

  it('prefers the actual weight of a parcel to the theoretical one', () => {
    expect(parcelWeight({ actual_weight_kg: '2.100', theoretical_weight_kg: '1.900' })).toBe(2.1);
    expect(parcelWeight({ actual_weight_kg: null, theoretical_weight_kg: '1.900' })).toBe(1.9);
  });

  it('extracts API error messages and builds failure feedback', () => {
    expect(apiMessage(new Error('nope'))).toBeNull();
    expect(
      apiMessage(
        new HttpErrorResponse({
          status: 422,
          error: { errors: { qty: ['Too high'] }, detail: 'd', message: 'm' },
        }),
      ),
    ).toBe('Too high');
    expect(
      apiMessage(new HttpErrorResponse({ status: 400, error: { detail: 'Detail msg' } })),
    ).toBe('Detail msg');
    expect(
      apiMessage(new HttpErrorResponse({ status: 400, error: { message: 'Message msg' } })),
    ).toBe('Message msg');
    expect(apiMessage(new HttpErrorResponse({ status: 500, error: null }))).toBeNull();

    expect(failure(new Error('x'))).toEqual({ type: 'error', key: 'WMSPICK.UI.error.unknown' });
    expect(
      failure(new HttpErrorResponse({ status: 400, error: { message: 'Bad' } }), 'CUSTOM.KEY'),
    ).toEqual({ type: 'error', key: 'CUSTOM.KEY', text: 'Bad' });
  });

  it('maps wave, line, and order statuses to colours and icons', () => {
    expect(waveStatusColor('draft')).toBe('default');
    expect(waveStatusColor('released')).toBe('blue');
    expect(waveStatusColor('in_progress')).toBe('processing');
    expect(waveStatusColor('partially_picked')).toBe('processing');
    expect(waveStatusColor('picked')).toBe('cyan');
    expect(waveStatusColor('packing')).toBe('purple');
    expect(waveStatusColor('completed')).toBe('success');
    expect(waveStatusColor('cancelled')).toBe('error');

    expect(waveStatusIcon('draft')).toBe('fa-solid fa-pen-ruler');
    expect(waveStatusIcon('released')).toBe('fa-solid fa-paper-plane');
    expect(waveStatusIcon('in_progress')).toBe('fa-solid fa-person-walking');
    expect(waveStatusIcon('partially_picked')).toBe('fa-solid fa-hourglass-half');
    expect(waveStatusIcon('picked')).toBe('fa-solid fa-boxes-stacked');
    expect(waveStatusIcon('packing')).toBe('fa-solid fa-box');
    expect(waveStatusIcon('completed')).toBe('fa-solid fa-circle-check');
    expect(waveStatusIcon('cancelled')).toBe('fa-solid fa-ban');

    expect(lineStatusColor('pending')).toBe('default');
    expect(lineStatusColor('picked')).toBe('success');
    expect(lineStatusColor('short_picked')).toBe('warning');
    expect(lineStatusColor('skipped')).toBe('orange');

    expect(orderStatusColor('pending')).toBe('default');
    expect(orderStatusColor('picking')).toBe('processing');
    expect(orderStatusColor('picked')).toBe('cyan');
    expect(orderStatusColor('staged')).toBe('cyan');
    expect(orderStatusColor('packed')).toBe('success');
    expect(orderStatusColor('short_picked')).toBe('warning');
  });

  it('handles edge cases in numbers, locations, steps, and lines', () => {
    expect(progressPercent('abc', '10')).toBe(0);
    expect(formatMeters('abc')).toBe('0');
    expect(toNumber('abc')).toBe(0);
    expect(locationAddress({ aisle: 'B2', bay: null, level: null } as never)).toBe('B2----');
    expect(
      requiredSteps({
        target_cart_slot_id: null,
        allocations: [{ target_cart_slot_id: 'slot-2' }] as never,
      }),
    ).toEqual(['location', 'item', 'slot']);
    expect(openLines(null)).toEqual([]);
    expect(nextLine(null)).toBeNull();
    expect(closedLineCount(null)).toBe(0);
    expect(
      packedElsewhere('x', [{ id: 'p1' } as WpParcel], null),
    ).toBe(0);
    expect(
      theoreticalWeight(
        [{ sales_order_line_id: 'missing', quantity: 2 }],
        [],
        0.5,
      ),
    ).toBe(0.5);
  });

  it('builds an SVG route map with aisles, bins, steps, and arrows', () => {
    const locations: WpLocation[] = [
      {
        bin_id: 'b1',
        bin_code: 'A1-01',
        zone_code: 'Z1',
        aisle: 'A1',
        level: 1,
        x: 10,
        y: 20,
      } as WpLocation,
      {
        bin_id: 'b2',
        bin_code: 'A2-02',
        zone_code: 'Z1',
        aisle: 'A2',
        level: 2,
        x: 30,
        y: 40,
      } as WpLocation,
    ];
    const lines: WpTaskLine[] = [
      line({ id: 'l1', route_sequence: 1, source_location_id: 'b1', status: 'picked' }),
      line({ id: 'l2', route_sequence: 2, source_location_id: 'b1', status: 'pending' }),
      line({ id: 'l3', route_sequence: 3, source_location_id: 'b2', status: 'pending' }),
      line({ id: 'l4', route_sequence: 4, source_location_id: null }),
    ];

    const map = buildRouteMap(lines, locations);
    expect(map.bins).toHaveLength(2);
    expect(map.bins[0].sequences).toEqual([1, 2]);
    expect(map.aisles).toHaveLength(2);
    expect(map.steps).toHaveLength(3);
    // l1 and l2 share bin b1 so zero-length segment between them is skipped
    expect(map.arrows).toHaveLength(3);
    expect(map.path).toContain(`${map.depot.x},${map.depot.y}`);
  });

  it('saves and opens blobs using browser APIs', () => {
    const createUrl = vi.fn().mockReturnValue('blob:mock');
    const revokeUrl = vi.fn();
    vi.stubGlobal('URL', { createObjectURL: createUrl, revokeObjectURL: revokeUrl });

    const click = vi.fn();
    const anchor = { href: '', download: '', click };
    const doc = { createElement: vi.fn().mockReturnValue(anchor) } as unknown as Document;

    saveBlob(new Blob(['hi']), 'label.pdf', doc);
    expect(anchor.href).toBe('blob:mock');
    expect(anchor.download).toBe('label.pdf');
    expect(click).toHaveBeenCalledTimes(1);
    expect(revokeUrl).toHaveBeenCalledWith('blob:mock');

    vi.useFakeTimers();
    const winOk = { open: vi.fn().mockReturnValue({}) } as unknown as Window;
    expect(openBlob(new Blob(['pdf']), winOk)).toBe(true);
    vi.advanceTimersByTime(60_000);
    expect(revokeUrl).toHaveBeenCalledTimes(2);

    const winBlocked = { open: vi.fn().mockReturnValue(null) } as unknown as Window;
    expect(openBlob(new Blob(['pdf']), winBlocked)).toBe(false);
  });

  it('builds wave planner requests and checks readiness', () => {
    const blank = blankPlanner();
    expect(plannerReady(blank)).toBe(false);
    expect(buildWaveRequest(blank)).toEqual({ strategy: 'wave' });

    const full = {
      ...blank,
      ruleId: 'r1',
      warehouseId: 'w1',
      customerId: 'c1',
      carrierIds: ['car1'],
      deliveryFrom: '2026-05-01',
      deliveryTo: '2026-05-02',
      cutoffTime: '14:00',
      categoryId: 'cat1',
      singleLineOnly: true,
      cartId: 'cart1',
      operatorId: 'op1',
      autoRelease: true,
    };
    expect(plannerReady(full)).toBe(true);
    expect(buildWaveRequest(full)).toEqual({
      rule_id: 'r1',
      warehouse_id: 'w1',
      strategy: 'wave',
      customer_id: 'c1',
      carrier_ids: ['car1'],
      delivery_date_from: '2026-05-01',
      delivery_date_to: '2026-05-02',
      cutoff_time: '14:00',
      product_category_id: 'cat1',
      cart_id: 'cart1',
      assigned_user_id: 'op1',
      single_line_only: true,
      auto_release: true,
    });
  });
});
