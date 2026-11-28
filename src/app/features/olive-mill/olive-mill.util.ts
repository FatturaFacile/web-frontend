import { HttpErrorResponse } from '@angular/common/http';
import {
  OmDeliveryStatus,
  OmMolendaCalculation,
  OmOilCategory,
  OmProblem,
  OmSianMovement,
  OmSianStatus,
} from '@core';

/** Module key of the access map (`MODULE_ACCESS`): finance, warehouse and operations managers write. */
export const OLIVE_MILL_MODULE = 'olive_mill';

/** Default cold extraction limit (Celsius) until the reference constants are loaded; the API value wins. */
export const DEFAULT_COLD_EXTRACTION_MAX_C = 27;

/** Tolerance (kg) between the output of a cycle and the sum of its destinations (same as the API). */
export const DESTINATION_TOLERANCE_KG = 0.002;

/** What a store write answers: the screens show the translated error. */
export interface OmOutcome {
  ok: boolean;
  /** Translation key of the refusal (`oliveMill.error.<code>`), null on success. */
  errorKey: string | null;
  code: string | null;
  /** Values the API reports with the refusal: the placeholders of the text. */
  params: Record<string, string>;
}

export const OM_OK: OmOutcome = { ok: true, errorKey: null, code: null, params: {} };

export function errorKey(code: string | null | undefined): string {
  return `oliveMill.error.${code ? code : 'unknown'}`;
}

export function problemOf(error: unknown): OmProblem | null {
  if (!(error instanceof HttpErrorResponse)) {
    return null;
  }
  const body: unknown = error.error;
  return body !== null && typeof body === 'object' ? (body as OmProblem) : null;
}

/** The outcome of a failed call: the `code` of the problem picks the key, its context fills the placeholders. */
export function failureOf(error: unknown): OmOutcome {
  const problem = problemOf(error);
  const params: Record<string, string> = {};
  for (const [key, value] of Object.entries(problem?.context ?? {})) {
    params[key] = value === null || value === undefined ? '' : String(value);
  }
  return { ok: false, errorKey: errorKey(problem?.code), code: problem?.code ?? null, params };
}

export function toNumber(value: string | number | null | undefined): number {
  const parsed = typeof value === 'number' ? value : Number.parseFloat(value ?? '');
  return Number.isFinite(parsed) ? parsed : 0;
}

export function round(value: number, decimals: number): number {
  const factor = 10 ** decimals;
  return Math.round((value + Number.EPSILON) * factor) / factor;
}

/** Net weight of a delivery: gross - vehicle tare - crates x unit tare (same maths as the API). */
export function netWeightKg(
  grossKg: number,
  tareKg: number,
  crateCount: number,
  crateUnitTareKg: number,
): number {
  return round(grossKg - tareKg - crateCount * crateUnitTareKg, 3);
}

/** Total tare: the vehicle and the crates. */
export function totalTareKg(tareKg: number, crateCount: number, crateUnitTareKg: number): number {
  return round(tareKg + crateCount * crateUnitTareKg, 3);
}

/** Yield of a cycle in percent with two decimals; 0 without a positive input. */
export function yieldPercent(outputKg: number, inputKg: number): number {
  return inputKg > 0 && outputKg >= 0 ? round((outputKg / inputKg) * 100, 2) : 0;
}

export function litersFromKg(kg: number, density: number): number {
  return density > 0 ? round(kg / density, 3) : 0;
}

export function kgFromLiters(liters: number, density: number): number {
  return round(liters * density, 3);
}

/** Cold extraction ("estratto a freddo"): malaxation at or below the limit. */
export function isColdExtraction(temperatureC: number | null, maxC: number): boolean {
  return temperatureC !== null && temperatureC <= maxC;
}

/** What is left to route when the destinations are compared with the output (negative: too much). */
export function destinationDifference(
  outputKg: number,
  pickupKg: number,
  molendaKg: number,
  stockKg: number,
): number {
  return round(outputKg - (pickupKg + molendaKg + stockKg), 3);
}

export function destinationsBalanced(
  outputKg: number,
  pickupKg: number,
  molendaKg: number,
  stockKg: number,
): boolean {
  return (
    Math.abs(destinationDifference(outputKg, pickupKg, molendaKg, stockKg)) <=
    DESTINATION_TOLERANCE_KG
  );
}

/** Quality class the lab values allow (EU thresholds passed in), or null without an acidity. */
export function qualityClass(
  acidity: number | null,
  peroxides: number | null,
  limits: { evoAcidity: number; virginAcidity: number; peroxides: number } = {
    evoAcidity: 0.8,
    virginAcidity: 2,
    peroxides: 20,
  },
): 'EVO' | 'VERGINE' | 'LAMPANTE' | null {
  if (acidity === null) {
    return null;
  }
  const peroxidesOk = peroxides === null || peroxides <= limits.peroxides;
  if (acidity <= limits.evoAcidity && peroxidesOk) {
    return 'EVO';
  }
  return acidity <= limits.virginAcidity && peroxidesOk ? 'VERGINE' : 'LAMPANTE';
}

/** Direction of the cash balance of a settlement as a translation key suffix. */
export function cashDirectionKey(calculation: OmMolendaCalculation | null): string {
  return calculation?.cash_direction ?? 'none';
}

/** Absolute cash amount of a signed balance string. */
export function absAmount(value: string | number | null | undefined): number {
  return Math.abs(toNumber(value));
}

/** NG-ZORRO tag colour of an oil category. */
export function categoryColor(category: OmOilCategory | string | null | undefined): string {
  switch (category) {
    case 'EVO':
      return 'green';
    case 'VERGINE':
      return 'gold';
    case 'LAMPANTE':
      return 'red';
    case 'DOP':
      return 'purple';
    case 'IGP':
      return 'geekblue';
    case 'BIO':
      return 'lime';
    default:
      return 'default';
  }
}

export function deliveryStatusColor(status: OmDeliveryStatus | string | null | undefined): string {
  switch (status) {
    case 'BOOKED':
      return 'blue';
    case 'WEIGHED':
      return 'cyan';
    case 'IN_HOPPER':
      return 'orange';
    case 'MILLED':
      return 'purple';
    case 'SETTLED':
      return 'green';
    default:
      return 'default';
  }
}

export function sianStatusColor(status: OmSianStatus | null | undefined): string {
  switch (status) {
    case 'ACK_OK':
      return 'green';
    case 'ACK_ERROR':
      return 'red';
    case 'TRANSMITTED_SIAN':
      return 'cyan';
    case 'EXPORTED':
      return 'purple';
    case 'VALIDATED':
      return 'blue';
    default:
      return 'default';
  }
}

/** Colour of the countdown badge of the six day SIAN deadline. */
export function deadlineColor(level: OmSianMovement['alert_level']): string {
  switch (level) {
    case 'overdue':
      return 'red';
    case 'due_soon':
      return 'orange';
    case 'ok':
      return 'green';
    default:
      return 'default';
  }
}

/** NG-ZORRO progress status and stroke colour of a tank fill level. */
export function fillStatus(percent: number): 'success' | 'normal' | 'exception' {
  if (percent >= 95) {
    return 'exception';
  }
  return percent >= 80 ? 'normal' : 'success';
}

export function fillColor(percent: number): string {
  if (percent >= 95) {
    return '#f5222d';
  }
  return percent >= 80 ? '#fa8c16' : '#52c41a';
}

/** Whether a movement can be picked for the transmission (not already acknowledged or sent). */
export function isTransmittable(movement: OmSianMovement): boolean {
  return (
    movement.status === 'DRAFT' ||
    movement.status === 'VALIDATED' ||
    movement.status === 'EXPORTED' ||
    movement.status === 'ACK_ERROR'
  );
}

/** Groups the bookings of a schedule by day (yyyy-mm-dd of the slot) in time order. */
export function groupByDay<T extends { scheduled_at: string | null }>(
  items: T[],
): { day: string; items: T[] }[] {
  const days = new Map<string, T[]>();
  for (const item of items) {
    const day = (item.scheduled_at ?? '').slice(0, 10);
    days.set(day, [...(days.get(day) ?? []), item]);
  }
  return [...days.entries()]
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([day, list]) => ({ day, items: list }));
}

/** Local date as yyyy-mm-dd. */
export function isoDate(date: Date): string {
  const month = `${date.getMonth() + 1}`.padStart(2, '0');
  const day = `${date.getDate()}`.padStart(2, '0');
  return `${date.getFullYear()}-${month}-${day}`;
}

export function addDays(date: Date, days: number): Date {
  const copy = new Date(date);
  copy.setDate(copy.getDate() + days);
  return copy;
}

/** Cubic metres per hectare of a spreading. */
export function spreadingPerHectare(cubicMetres: number, hectares: number): number {
  return hectares > 0 ? round(cubicMetres / hectares, 3) : 0;
}

/** Translation key families derived from values (checked by the i18n spec). */
export const OM_CATEGORY_KEYS = ['EVO', 'VERGINE', 'LAMPANTE', 'DOP', 'IGP', 'BIO'] as const;

/** Quality grade of an oil category: DOP, IGP and organic oils are extra virgin. */
export function categoryGrade(category: OmOilCategory): number {
  switch (category) {
    case 'VERGINE':
      return 2;
    case 'LAMPANTE':
      return 1;
    default:
      return 3;
  }
}

/**
 * What pouring oil of one category into a tank holding another gives (mirrors the API rules): protected designations and organic oil are never
 * blended with a different category, a blend of the plain categories takes the lowest one (downgrade).
 */
export function blendOutcome(
  from: OmOilCategory | null,
  to: OmOilCategory | null,
): 'ok' | 'downgrade' | 'blocked' {
  if (from === null || to === null || from === to) {
    return 'ok';
  }
  const segregated = (category: OmOilCategory) =>
    category === 'DOP' || category === 'IGP' || category === 'BIO';
  if (segregated(from) || segregated(to)) {
    return 'blocked';
  }
  return 'downgrade';
}

/** Litres of a bottling: format (e.g. "0.75L") x count. */
export function bottlingLiters(format: string, count: number): number {
  return round(Number.parseFloat(format) * Math.max(0, count), 3);
}

/** Groups tanks by zone label (tanks without a zone first), in grid order. */
export function groupByZone<
  T extends { zone_label: string | null; grid_row: number; grid_col: number },
>(tanks: T[]): { zone: string; tanks: T[] }[] {
  const zones = new Map<string, T[]>();
  for (const tank of tanks) {
    const zone = tank.zone_label ?? '';
    zones.set(zone, [...(zones.get(zone) ?? []), tank]);
  }
  return [...zones.entries()]
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([zone, list]) => ({
      zone,
      tanks: [...list].sort((a, b) => a.grid_row - b.grid_row || a.grid_col - b.grid_col),
    }));
}
