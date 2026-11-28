import { HttpErrorResponse } from '@angular/common/http';
import {
  EwAvailability,
  EwBagItem,
  EwItemStatus,
  EwLotStage,
  EwLotStatus,
  EwOrderLineInput,
  EwProblem,
  EwStageStatus,
} from '@core';

/** Module key of the access map (`MODULE_ACCESS`): finance, warehouse, operations and sales write. */
export const EYEWEAR_MODULE = 'eyewear';

/** What a store write answers: the screens show the translated error. */
export interface EwOutcome {
  ok: boolean;
  /** Translation key of the refusal (`eyewear.error.<code>`), null on success. */
  errorKey: string | null;
  code: string | null;
  /** Values the API reports with the refusal: the placeholders of the text. */
  params: Record<string, string>;
}

export const EW_OK: EwOutcome = { ok: true, errorKey: null, code: null, params: {} };

export function errorKey(code: string | null | undefined): string {
  return `eyewear.error.${code ? code : 'unknown'}`;
}

export function problemOf(error: unknown): EwProblem | null {
  if (!(error instanceof HttpErrorResponse)) {
    return null;
  }
  const body: unknown = error.error;
  return body !== null && typeof body === 'object' ? (body as EwProblem) : null;
}

/** The outcome of a failed call: the `code` of the problem picks the key, its context fills the placeholders. */
export function failureOf(error: unknown): EwOutcome {
  const problem = problemOf(error);
  const params: Record<string, string> = {};
  for (const [key, value] of Object.entries(problem?.context ?? {})) {
    params[key] = value === null || value === undefined ? '' : String(value);
  }
  return { ok: false, errorKey: errorKey(problem?.code), code: problem?.code ?? null, params };
}

/** Runs a write: the outcome carries the translated refusal instead of throwing into the template. */
export async function attempt(work: () => Promise<unknown>): Promise<EwOutcome> {
  try {
    await work();
    return EW_OK;
  } catch (error) {
    return failureOf(error);
  }
}

/** What a screen shows after a write: a success message or the translated refusal. */
export interface EwFeedback {
  type: 'success' | 'error';
  key: string;
  params: Record<string, string>;
}

export function feedbackOf(outcome: EwOutcome, successKey: string): EwFeedback {
  return outcome.ok
    ? { type: 'success', key: successKey, params: {} }
    : { type: 'error', key: outcome.errorKey ?? errorKey(null), params: outcome.params };
}

export function toNumber(value: string | number | null | undefined): number {
  const parsed = typeof value === 'number' ? value : Number.parseFloat(value ?? '');
  return Number.isFinite(parsed) ? parsed : 0;
}

export function round(value: number, decimals: number): number {
  const factor = 10 ** decimals;
  return Math.round((value + Number.EPSILON) * factor) / factor;
}

// --- Calibers ---

export interface CaliberParts {
  lensWidth: number;
  bridge: number;
  templeLength: number;
}

/** The label printed on the temple: lens width, bridge and temple length (52□18-145). */
export function caliberLabel(parts: CaliberParts): string {
  return `${parts.lensWidth}□${parts.bridge}-${parts.templeLength}`;
}

/** Parses 52□18-145 and its keyboard variants (52 18 145, 52x18-145, 52-18-145); null when the text is not a caliber. */
export function parseCaliber(text: string): CaliberParts | null {
  const match = /^\s*(\d{2,3})\s*(?:□|\[\]|x|X|-|\s)\s*(\d{1,2})\s*[-\s]\s*(\d{2,3})\s*$/u.exec(
    text,
  );
  if (match === null) {
    return null;
  }
  const parts = {
    lensWidth: Number.parseInt(match[1], 10),
    bridge: Number.parseInt(match[2], 10),
    templeLength: Number.parseInt(match[3], 10),
  };
  const inRange =
    parts.lensWidth >= 20 &&
    parts.lensWidth <= 80 &&
    parts.bridge >= 8 &&
    parts.bridge <= 30 &&
    parts.templeLength >= 90 &&
    parts.templeLength <= 180;
  return inRange ? parts : null;
}

// --- Lots and stages ---

export function stageStatusColor(status: EwStageStatus): string {
  switch (status) {
    case 'DONE':
      return 'green';
    case 'IN_PROGRESS':
      return 'blue';
    default:
      return 'default';
  }
}

export function lotStatusColor(status: EwLotStatus): string {
  switch (status) {
    case 'COMPLETED':
      return 'green';
    case 'IN_PRODUCTION':
      return 'blue';
    case 'CANCELLED':
      return 'red';
    default:
      return 'default';
  }
}

/** Share of the stages of a lot that are done, in percent. */
export function lotProgress(stages: readonly EwLotStage[]): number {
  if (stages.length === 0) {
    return 0;
  }
  return Math.round(
    (stages.filter((stage) => stage.status === 'DONE').length * 100) / stages.length,
  );
}

/** The scrap of a finished stage against the expected one: `alert` above the variance limit, `warn` above the expectation. */
export function scrapLevel(stage: EwLotStage): 'none' | 'ok' | 'warn' | 'alert' {
  if (stage.status !== 'DONE') {
    return 'none';
  }
  if (stage.scrap_alert) {
    return 'alert';
  }
  return toNumber(stage.scrap_percent) > toNumber(stage.expected_scrap_percent) ? 'warn' : 'ok';
}

export function scrapColor(level: ReturnType<typeof scrapLevel>): string {
  switch (level) {
    case 'alert':
      return 'red';
    case 'warn':
      return 'orange';
    case 'ok':
      return 'green';
    default:
      return 'default';
  }
}

/** The stage a lot is waiting on, the one to complete next. */
export function activeStage(stages: readonly EwLotStage[]): EwLotStage | null {
  return stages.find((stage) => stage.status === 'IN_PROGRESS') ?? null;
}

/** Good + scrap of a stage form: the API refuses quantities that do not add up to the pieces in. */
export function scrapOf(quantityIn: number, quantityOut: number): number {
  return Math.max(0, quantityIn - quantityOut);
}

// --- Sample bags ---

export function itemStatusColor(status: EwItemStatus): string {
  switch (status) {
    case 'IN_CONSIGNMENT':
      return 'blue';
    case 'RETURNED_GOOD':
      return 'green';
    case 'RETURNED_OUTLET_SECOND_CHOICE':
      return 'gold';
    case 'SOLD_TO_OPTICIAN':
      return 'cyan';
    case 'GIFTED':
      return 'purple';
    default:
      return 'red';
  }
}

export interface TrayGroup {
  tray: number;
  items: EwBagItem[];
}

/** The pieces of a bag grouped by tray, in tray order. */
export function groupByTray(items: readonly EwBagItem[]): TrayGroup[] {
  const trays = new Map<number, EwBagItem[]>();
  for (const item of items) {
    trays.set(item.tray_number, [...(trays.get(item.tray_number) ?? []), item]);
  }
  return [...trays.entries()]
    .sort((a, b) => a[0] - b[0])
    .map(([tray, rows]) => ({ tray, items: rows }));
}

export function countByStatus(items: readonly EwBagItem[]): Record<string, number> {
  const counts: Record<string, number> = {};
  for (const item of items) {
    counts[item.status] = (counts[item.status] ?? 0) + 1;
  }
  return counts;
}

// --- Trade fair ---

export function availabilityColor(availability: EwAvailability): string {
  switch (availability) {
    case 'READY_TO_SHIP':
      return 'green';
    case 'IN_PRODUCTION':
      return 'orange';
    default:
      return 'red';
  }
}

/** Adds a quantity to the lines of an order: the same variant or barcode raises the line instead of adding one. */
export function addLine(
  lines: readonly EwOrderLineInput[],
  added: EwOrderLineInput,
): EwOrderLineInput[] {
  const same = (line: EwOrderLineInput): boolean =>
    (added.variant_id !== undefined && line.variant_id === added.variant_id) ||
    (added.barcode !== undefined && line.barcode === added.barcode);
  if (lines.some(same)) {
    return lines.map((line) =>
      same(line) ? { ...line, quantity: line.quantity + added.quantity } : line,
    );
  }
  return [...lines, added];
}

/** Progress of a POP rule as a percentage for the bar, capped at 100. */
export function progressPercent(progress: number): number {
  return Math.min(100, Math.max(0, Math.round(progress * 100)));
}

/** Short text of what is missing to earn the rule: the units, the amount or the models still needed. */
export function popMissing(rule: {
  missing_quantity: number;
  missing_amount: number;
  missing_models: number;
}): { quantity: number; amount: number; models: number } {
  return {
    quantity: rule.missing_quantity,
    amount: rule.missing_amount,
    models: rule.missing_models,
  };
}
