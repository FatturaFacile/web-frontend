import {
  PD_FONTS,
  PD_SWISS_FONTS,
  PdElement,
  PdElementType,
  PdOrientation,
  PdPageSize,
  PdProtectedZone,
  PdZoneType,
} from '@core';

/** A rectangle in millimetres, origin top left of the page. */
export interface Rect {
  x: number;
  y: number;
  width: number;
  height: number;
}

export interface PageDimensions {
  width: number;
  height: number;
}

/** Height of the Swiss QR bill payment slip (SIX implementation guidelines). */
export const SWISS_QR_BILL_HEIGHT_MM = 105;
/** Height reserved for the Italian courtesy copy footer. */
export const ITALIAN_FOOTER_HEIGHT_MM = 20;
/** CSS pixels per millimetre at 100 % zoom (96 dpi). */
export const PX_PER_MM = 96 / 25.4;
export const ZOOM_LEVELS = [50, 75, 100, 125, 150] as const;
export const SNAP_STEPS = [0, 1, 5] as const;
const EPSILON = 0.001;

export type PlacementRefusal = 'outside_page' | 'locked_zone';
export interface PlacementResult {
  ok: boolean;
  reason?: PlacementRefusal;
}

export function pageDimensions(
  size: PdPageSize,
  orientation: PdOrientation,
  customWidth?: number | null,
  customHeight?: number | null,
): PageDimensions {
  let width: number;
  let height: number;
  switch (size) {
    case 'a4':
      width = 210;
      height = 297;
      break;
    case 'a5':
      width = 148;
      height = 210;
      break;
    case 'thermal_80mm':
      width = 80;
      height = customHeight && customHeight > 0 ? customHeight : 297;
      break;
    default:
      width = customWidth && customWidth > 0 ? customWidth : 100;
      height = customHeight && customHeight > 0 ? customHeight : 150;
  }
  return orientation === 'landscape' && size !== 'thermal_80mm'
    ? { width: height, height: width }
    : { width, height };
}

/** The rectangle a protected regulatory zone locks on a page. */
export function zoneRect(zone: PdZoneType, page: PageDimensions): Rect {
  const height =
    zone === 'swiss_qr_bill_bottom_105mm' ? SWISS_QR_BILL_HEIGHT_MM : ITALIAN_FOOTER_HEIGHT_MM;
  return { x: 0, y: page.height - height, width: page.width, height };
}

export function lockedRects(zones: readonly PdProtectedZone[], page: PageDimensions): Rect[] {
  return zones.filter((zone) => zone.is_locked).map((zone) => zoneRect(zone.zone_type, page));
}

export function intersects(a: Rect, b: Rect): boolean {
  return (
    a.x < b.x + b.width - EPSILON &&
    a.x + a.width > b.x + EPSILON &&
    a.y < b.y + b.height - EPSILON &&
    a.y + a.height > b.y + EPSILON
  );
}

export function snap(value: number, step: number): number {
  if (step <= 0) {
    return Math.round(value * 100) / 100;
  }
  return Math.round(value / step) * step;
}

export function mmToPx(mm: number, zoomPercent: number): number {
  return mm * PX_PER_MM * (zoomPercent / 100);
}

export function pxToMm(px: number, zoomPercent: number): number {
  return px / (PX_PER_MM * (zoomPercent / 100));
}

/** Zoom percentage that fits the page width in the container (px), within 10-400 %. */
export function fitZoom(containerPx: number, pageWidthMm: number): number {
  const zoom = (containerPx / (pageWidthMm * PX_PER_MM)) * 100;
  return Math.max(10, Math.min(400, Math.floor(zoom)));
}

/** Whether a rectangle may be dropped or resized to the place: inside the page and out of every locked zone. */
export function canPlace(
  rect: Rect,
  zones: readonly Rect[],
  page: PageDimensions,
): PlacementResult {
  if (
    rect.x < -EPSILON ||
    rect.y < -EPSILON ||
    rect.x + rect.width > page.width + EPSILON ||
    rect.y + rect.height > page.height + EPSILON
  ) {
    return { ok: false, reason: 'outside_page' };
  }
  return zones.some((zone) => intersects(rect, zone))
    ? { ok: false, reason: 'locked_zone' }
    : { ok: true };
}

/**
 * Moves a rectangle to the wanted position, kept inside the page; when it would end inside a locked zone it stops
 * right above it (anchored zones sit at the bottom of the page).
 */
export function resolveMove(
  rect: Rect,
  wanted: { x: number; y: number },
  zones: readonly Rect[],
  page: PageDimensions,
): Rect {
  const maxX = Math.max(0, page.width - rect.width);
  const maxY = Math.max(0, page.height - rect.height);
  const x = Math.min(Math.max(0, wanted.x), maxX);
  let y = Math.min(Math.max(0, wanted.y), maxY);
  for (const zone of zones) {
    if (intersects({ x, y, width: rect.width, height: rect.height }, zone)) {
      y = Math.max(0, zone.y - rect.height);
    }
  }
  return { x, y, width: rect.width, height: rect.height };
}

/** Limits a resize so the element never grows into a locked zone or out of the page. */
export function resolveResize(
  rect: Rect,
  wanted: { width: number; height: number },
  zones: readonly Rect[],
  page: PageDimensions,
  minimum = 1,
): Rect {
  let width = Math.max(minimum, Math.min(wanted.width, page.width - rect.x));
  let height = Math.max(minimum, Math.min(wanted.height, page.height - rect.y));
  for (const zone of zones) {
    if (intersects({ x: rect.x, y: rect.y, width, height }, zone) && rect.y < zone.y) {
      height = Math.max(minimum, zone.y - rect.y);
    }
  }
  width = Math.max(minimum, width);
  return { x: rect.x, y: rect.y, width, height };
}

export interface Guides {
  vertical: number[];
  horizontal: number[];
}

/** Alignment guides (mm) where an edge or centre of the moving rectangle lines up with another element. */
export function alignmentGuides(moving: Rect, others: readonly Rect[], tolerance = 0.75): Guides {
  const vertical = new Set<number>();
  const horizontal = new Set<number>();
  const xs = [moving.x, moving.x + moving.width / 2, moving.x + moving.width];
  const ys = [moving.y, moving.y + moving.height / 2, moving.y + moving.height];
  for (const other of others) {
    const oxs = [other.x, other.x + other.width / 2, other.x + other.width];
    const oys = [other.y, other.y + other.height / 2, other.y + other.height];
    for (const a of xs) {
      for (const b of oxs) {
        if (Math.abs(a - b) <= tolerance) {
          vertical.add(Math.round(b * 100) / 100);
        }
      }
    }
    for (const a of ys) {
      for (const b of oys) {
        if (Math.abs(a - b) <= tolerance) {
          horizontal.add(Math.round(b * 100) / 100);
        }
      }
    }
  }
  return {
    vertical: [...vertical].sort((a, b) => a - b),
    horizontal: [...horizontal].sort((a, b) => a - b),
  };
}

/** Font families an element may use: only the SIX certified ones when it lies in a Swiss QR bill zone. */
export function allowedFonts(
  rect: Rect,
  zones: readonly PdProtectedZone[],
  page: PageDimensions,
): readonly string[] {
  const swiss = zones.find(
    (zone) => zone.zone_type === 'swiss_qr_bill_bottom_105mm' && zone.is_locked,
  );
  if (swiss === undefined) {
    return PD_FONTS;
  }
  return intersects(rect, zoneRect(swiss.zone_type, page)) ? PD_SWISS_FONTS : PD_FONTS;
}

const DEFAULT_SIZES: Record<PdElementType, { width: number; height: number }> = {
  text: { width: 60, height: 8 },
  rich_text: { width: 80, height: 30 },
  field: { width: 60, height: 6 },
  table: { width: 190, height: 80 },
  image: { width: 40, height: 20 },
  barcode: { width: 50, height: 15 },
  qr_code: { width: 25, height: 25 },
  container: { width: 80, height: 30 },
  divider: { width: 190, height: 0.5 },
  page_number: { width: 40, height: 5 },
  swiss_qr_bill: { width: 210, height: SWISS_QR_BILL_HEIGHT_MM },
  signature_box: { width: 55, height: 20 },
  legal_footer: { width: 190, height: 12 },
};

let sequence = 0;

export function newElementId(): string {
  sequence += 1;
  return `e-${Date.now().toString(36)}-${sequence}`;
}

/** A new element of the palette, placed at (x, y) and kept inside the page. */
export function createElement(
  type: PdElementType,
  x: number,
  y: number,
  page: PageDimensions,
  zIndex = 1,
  binding?: string,
): PdElement {
  const size = DEFAULT_SIZES[type];
  const width = Math.min(size.width, page.width);
  const element: PdElement = {
    id: newElementId(),
    type,
    x: Math.min(Math.max(0, x), Math.max(0, page.width - width)),
    y: Math.min(Math.max(0, y), Math.max(0, page.height - size.height)),
    width,
    height: size.height,
    z_index: zIndex,
    style: {
      font_family: 'Arial',
      font_size_pt: 10,
      font_weight: 'normal',
      text_align: 'left',
      line_height: 1.2,
      color: '#000000',
    },
  };
  if (type === 'field' && binding !== undefined) {
    element.binding = binding;
  }
  if (type === 'text' || type === 'rich_text') {
    element.content = '';
  }
  if (type === 'divider') {
    element.divider = { orientation: 'horizontal' };
  }
  if (type === 'table') {
    element.table = {
      source: 'Lines',
      columns: [],
      repeat_header: true,
      carry_forward: true,
      row_height: 6,
    };
  }
  if (type === 'barcode') {
    element.barcode = { symbology: 'code128', value: '' };
  }
  if (type === 'image') {
    element.image = { source: 'letterhead_logo', fit: 'contain' };
  }
  if (type === 'signature_box') {
    element.role = 'recipient';
  }
  if (type === 'swiss_qr_bill') {
    element.x = 0;
    element.y = page.height - SWISS_QR_BILL_HEIGHT_MM;
    element.width = 210;
    element.qr_bill = defaultQrBill();
  }
  return element;
}

export function defaultQrBill(): NonNullable<PdElement['qr_bill']> {
  return {
    perforation_scissors_line: true,
    font_family: 'Liberation Sans',
    title_pt: 11,
    receipt_heading_pt: 6,
    receipt_value_pt: 8,
    payment_heading_pt: 8,
    payment_value_pt: 10,
    receipt: { width: 62, height: 105 },
    payment: { width: 148, height: 105 },
    qr: { size: 46, cross: 7 },
    reference_type: 'QRR',
    fields: ['account', 'reference', 'additional_information', 'payable_by', 'currency', 'amount'],
  };
}

export function rectOf(element: PdElement): Rect {
  return { x: element.x, y: element.y, width: element.width, height: element.height };
}

/** The element whose box contains the point, the one drawn last (highest z-index) first. */
export function elementAt(elements: readonly PdElement[], x: number, y: number): PdElement | null {
  const hits = elements.filter(
    (el) => x >= el.x && x <= el.x + el.width && y >= el.y && y <= el.y + el.height,
  );
  hits.sort((a, b) => b.z_index - a.z_index);
  return hits[0] ?? null;
}
