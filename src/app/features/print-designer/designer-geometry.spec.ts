import { describe, expect, it } from 'vitest';
import { PdElement, PdProtectedZone } from '@core';
import {
  alignmentGuides,
  allowedFonts,
  canPlace,
  createElement,
  elementAt,
  fitZoom,
  lockedRects,
  mmToPx,
  pageDimensions,
  PX_PER_MM,
  pxToMm,
  resolveMove,
  resolveResize,
  snap,
  zoneRect,
} from './designer-geometry';

const A4 = pageDimensions('a4', 'portrait');

const swissZone = (locked = true): PdProtectedZone => ({
  id: 'z-1',
  zone_type: 'swiss_qr_bill_bottom_105mm',
  locked_dimensions_mm: { width: 210, height: 105, anchor: 'bottom_last_page' },
  enforced_font_family: 'Liberation Sans',
  perforation_scissors_line_enabled: true,
  is_locked: locked,
});

describe('page dimensions', () => {
  it('knows the standard sizes and swaps them in landscape', () => {
    expect(pageDimensions('a4', 'portrait')).toEqual({ width: 210, height: 297 });
    expect(pageDimensions('a5', 'portrait')).toEqual({ width: 148, height: 210 });
    expect(pageDimensions('a4', 'landscape')).toEqual({ width: 297, height: 210 });
  });

  it('uses 80 mm for the thermal roll and the custom size of a label', () => {
    expect(pageDimensions('thermal_80mm', 'portrait', null, 200)).toEqual({
      width: 80,
      height: 200,
    });
    expect(pageDimensions('thermal_80mm', 'landscape')).toEqual({ width: 80, height: 297 });
    expect(pageDimensions('custom_label', 'portrait', 100, 150)).toEqual({
      width: 100,
      height: 150,
    });
  });
});

describe('protected zones', () => {
  it('locks the bottom 105 mm of the A4 sheet for the Swiss QR bill', () => {
    expect(zoneRect('swiss_qr_bill_bottom_105mm', A4)).toEqual({
      x: 0,
      y: 192,
      width: 210,
      height: 105,
    });
  });

  it('locks the courtesy footer at the bottom and ignores unlocked zones', () => {
    expect(zoneRect('italian_fattura_pa_courtesy_footer', A4).y).toBe(277);
    expect(lockedRects([swissZone(false)], A4)).toEqual([]);
    expect(lockedRects([swissZone()], A4)).toHaveLength(1);
  });

  it('refuses a drop that touches the locked zone and accepts one that ends exactly at its edge', () => {
    const locks = lockedRects([swissZone()], A4);
    expect(canPlace({ x: 10, y: 190, width: 50, height: 5 }, locks, A4)).toEqual({
      ok: false,
      reason: 'locked_zone',
    });
    expect(canPlace({ x: 10, y: 187, width: 50, height: 5 }, locks, A4)).toEqual({ ok: true });
  });

  it('refuses an element outside the page', () => {
    expect(canPlace({ x: 200, y: 10, width: 20, height: 5 }, [], A4)).toEqual({
      ok: false,
      reason: 'outside_page',
    });
  });

  it('stops a move above the locked zone instead of entering it', () => {
    const locks = lockedRects([swissZone()], A4);
    const moved = resolveMove({ x: 0, y: 0, width: 50, height: 10 }, { x: 20, y: 250 }, locks, A4);
    expect(moved).toEqual({ x: 20, y: 182, width: 50, height: 10 });
  });

  it('keeps a resize out of the locked zone', () => {
    const locks = lockedRects([swissZone()], A4);
    const resized = resolveResize(
      { x: 10, y: 150, width: 50, height: 10 },
      { width: 60, height: 100 },
      locks,
      A4,
    );
    expect(resized.height).toBe(42);
    expect(resized.width).toBe(60);
  });
});

describe('grid, zoom and units', () => {
  it('snaps to the grid step, or only rounds without a step', () => {
    expect(snap(12.4, 5)).toBe(10);
    expect(snap(12.6, 5)).toBe(15);
    expect(snap(3.4, 1)).toBe(3);
    expect(snap(3.456, 0)).toBe(3.46);
  });

  it('converts millimetres and pixels both ways with the zoom', () => {
    expect(mmToPx(25.4, 100)).toBeCloseTo(96);
    expect(mmToPx(25.4, 50)).toBeCloseTo(48);
    expect(pxToMm(mmToPx(37.5, 125), 125)).toBeCloseTo(37.5);
  });

  it('fits the page width in a container', () => {
    const zoom = fitZoom(PX_PER_MM * 210 * 0.75, 210);
    expect(zoom).toBeGreaterThanOrEqual(74);
    expect(zoom).toBeLessThanOrEqual(75);
    expect(fitZoom(1, 210)).toBe(10);
  });
});

describe('alignment guides', () => {
  it('reports the edges and centres that line up within the tolerance', () => {
    const guides = alignmentGuides({ x: 20, y: 40, width: 30, height: 10 }, [
      { x: 20.4, y: 100, width: 60, height: 10 },
      { x: 100, y: 45.2, width: 10, height: 10 },
    ]);
    expect(guides.vertical).toContain(20.4);
    expect(guides.horizontal).toContain(45.2);
    expect(
      alignmentGuides({ x: 0, y: 0, width: 5, height: 5 }, [
        { x: 100, y: 100, width: 5, height: 5 },
      ]),
    ).toEqual({
      vertical: [],
      horizontal: [],
    });
  });
});

describe('fonts in the Swiss zone', () => {
  it('restricts the families inside the QR bill zone only', () => {
    const inside = { x: 5, y: 200, width: 50, height: 10 };
    const outside = { x: 5, y: 20, width: 50, height: 10 };
    expect(allowedFonts(inside, [swissZone()], A4)).toEqual([
      'Liberation Sans',
      'Arial',
      'Helvetica',
    ]);
    expect(allowedFonts(outside, [swissZone()], A4)).toContain('Times New Roman');
    expect(allowedFonts(inside, [], A4)).toContain('Courier New');
  });
});

describe('new elements', () => {
  it('creates an element inside the page with its defaults', () => {
    const element = createElement('table', 5, 290, A4, 3);
    expect(element.type).toBe('table');
    expect(element.y + element.height).toBeLessThanOrEqual(297);
    expect(element.table?.repeat_header).toBe(true);
    expect(element.z_index).toBe(3);
  });

  it('binds a field element and anchors the Swiss QR bill at the bottom', () => {
    expect(createElement('field', 10, 10, A4, 1, 'Document.Number').binding).toBe(
      'Document.Number',
    );
    const bill = createElement('swiss_qr_bill', 0, 0, A4);
    expect(bill).toMatchObject({ x: 0, y: 192, width: 210, height: 105 });
    expect(bill.qr_bill?.qr).toEqual({ size: 46, cross: 7 });
    expect(bill.qr_bill?.receipt.width).toBe(62);
    expect(bill.qr_bill?.payment.width).toBe(148);
  });

  it('gives every element a unique id', () => {
    const a = createElement('text', 0, 0, A4);
    const b = createElement('text', 0, 0, A4);
    expect(a.id).not.toBe(b.id);
  });

  it('finds the topmost element under a point', () => {
    const low: PdElement = { ...createElement('text', 10, 10, A4), id: 'low', z_index: 1 };
    const high: PdElement = { ...createElement('text', 10, 10, A4), id: 'high', z_index: 5 };
    expect(elementAt([low, high], 12, 12)?.id).toBe('high');
    expect(elementAt([low, high], 200, 200)).toBeNull();
  });
});
