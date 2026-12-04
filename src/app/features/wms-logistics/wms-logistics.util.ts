import { WlDockStatus, WlProposedParcel } from '@core';

/** Anything with the three dimensions of the API (a carton type, a proposed parcel, an item profile). */
interface Dimensioned {
  length_cm: string | null;
  width_cm: string | null;
  height_cm: string | null;
}

/** A decimal string of the API as a number (an empty or invalid value is 0). */
export function num(value: string | number | null | undefined): number {
  const parsed = typeof value === 'number' ? value : Number.parseFloat(value ?? '');
  return Number.isFinite(parsed) ? parsed : 0;
}

/** Length x width x height of a carton type as text: `40 × 30 × 20`. */
export function dimensions(type: Dimensioned): string {
  return [type.length_cm, type.width_cm, type.height_cm].map((value) => String(num(value))).join(' × ');
}

/** Inner volume in litres of a carton type (cm3 / 1000), rounded to one decimal. */
export function volumeLitres(type: Dimensioned): number {
  return Math.round((num(type.length_cm) * num(type.width_cm) * num(type.height_cm)) / 100) / 10;
}

/** Tag colour of how full a carton or a pallet is: an almost empty one wastes material, an overfull one is a risk. */
export function fillColor(percent: string | number): string {
  const value = num(percent);
  if (value >= 95) {
    return 'warning';
  }
  if (value >= 60) {
    return 'success';
  }
  return value >= 30 ? 'processing' : 'default';
}

/** Tag colour of the days left before a lot expires. */
export function expiryColor(daysLeft: number): string {
  if (daysLeft < 0) {
    return 'error';
  }
  return daysLeft <= 7 ? 'warning' : 'processing';
}

/** Tag colour of a dock bay. */
export function dockColor(status: WlDockStatus): string {
  switch (status) {
    case 'free':
      return 'success';
    case 'occupied':
      return 'processing';
    case 'blocked':
      return 'error';
  }
}

/** Icon of a dock bay: the colour is never the only cue. */
export function dockIcon(status: WlDockStatus): string {
  switch (status) {
    case 'free':
      return 'fa-solid fa-circle-check';
    case 'occupied':
      return 'fa-solid fa-truck-ramp-box';
    case 'blocked':
      return 'fa-solid fa-ban';
  }
}

/** The parcels of a planned pallet by layer, the bottom layer first. */
export function byLayer<T extends { layer_number: number; position: number }>(
  parcels: readonly T[],
): { layer: number; parcels: T[] }[] {
  const layers = new Map<number, T[]>();
  for (const parcel of parcels) {
    layers.set(parcel.layer_number, [...(layers.get(parcel.layer_number) ?? []), parcel]);
  }
  return [...layers.entries()]
    .sort(([a], [b]) => a - b)
    .map(([layer, items]) => ({ layer, parcels: items.sort((a, b) => a.position - b.position) }));
}

/** Items of a proposed parcel as `SKU ×qty`, the quantity without trailing zeros. */
export function itemsText(parcel: WlProposedParcel): string {
  return parcel.items
    .map((item) => `${item.sku} ×${String(Number.parseFloat(item.quantity))}`)
    .join(', ');
}
