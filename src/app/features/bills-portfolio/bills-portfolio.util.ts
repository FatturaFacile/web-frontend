import { HttpErrorResponse } from '@angular/common/http';
import {
  BpDirection,
  BpDossierKind,
  BpEffect,
  BpEffectType,
  BpListStatus,
  BpListType,
  BpProblem,
  BpRecoveryStatus,
  BpStampStatus,
  BpStatus,
  BpTrafficLight,
} from '@core';

/** Module key of the access map (`MODULE_ACCESS`). */
export const BILLS_PORTFOLIO_MODULE = 'bills_portfolio';

// --- Outcomes and errors ---

/** What a store write answers: the screens show the translated error and bind the field errors of a 422. */
export interface BpOutcome {
  ok: boolean;
  /** Translation key of the refusal (`portfolio.error.<code>`), null on success. */
  errorKey: string | null;
  /** The text the API sent (validation message or problem detail), for the cases the key does not cover. */
  detail: string | null;
  errors: Record<string, string[]>;
  context: Record<string, unknown>;
}

export const BP_OK: BpOutcome = { ok: true, errorKey: null, detail: null, errors: {}, context: {} };

export function errorKey(code: string | null | undefined): string {
  return `portfolio.error.${code ? code : 'generic'}`;
}

function readBlobText(blob: Blob): Promise<string> {
  if (typeof blob.text === 'function') {
    return blob.text();
  }
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(reader.error);
    reader.readAsText(blob);
  });
}

/** The problem details of a failed call; a failed download answers a Blob that holds the JSON. */
export async function problemOf(error: unknown): Promise<BpProblem | null> {
  if (!(error instanceof HttpErrorResponse)) {
    return null;
  }
  const body: unknown = error.error;
  if (typeof Blob !== 'undefined' && body instanceof Blob) {
    try {
      return JSON.parse(await readBlobText(body)) as BpProblem;
    } catch {
      return null;
    }
  }
  return body !== null && typeof body === 'object' ? (body as BpProblem) : null;
}

/** The outcome of a failed call: the `code` of the problem picks the key, a 422 brings the field errors. */
export async function failureOf(error: unknown): Promise<BpOutcome> {
  const problem = await problemOf(error);
  const errors = problem?.errors ?? {};
  const first = Object.values(errors).flat()[0];
  return {
    ok: false,
    errorKey: errorKey(problem?.code),
    detail: first ?? problem?.detail ?? null,
    errors,
    context: problem?.context ?? {},
  };
}

// --- Values ---

export function blankToNull(value: string | null | undefined): string | null {
  const trimmed = (value ?? '').trim();
  return trimmed === '' ? null : trimmed;
}

function pad(value: number): string {
  return String(value).padStart(2, '0');
}

/** `YYYY-MM-DD` of a local date. */
export function todayParam(now: Date = new Date()): string {
  return `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`;
}

/** `YYYY-MM-DD` of a date moved by a number of days (local time). */
export function addDays(date: string, days: number): string {
  const [year, month, day] = date.split('-').map(Number);
  return todayParam(new Date(year, month - 1, day + days));
}

/** Adds decimal strings in cents, so that a selection total never shows float noise. */
export function sumAmounts(values: readonly (string | number | null | undefined)[]): string {
  const cents = values.reduce<number>(
    (total, value) => total + Math.round(Number(value ?? 0) * 100),
    0,
  );
  return (cents / 100).toFixed(2);
}

/** `true` when the first amount is greater than the second (compared in cents). */
export function exceeds(left: string | number, right: string | number): boolean {
  return Math.round(Number(left) * 100) > Math.round(Number(right) * 100);
}

export function toNumber(value: string | number | null | undefined): number {
  return Number(value ?? 0);
}

// --- Instruments and statuses ---

export function isCheck(type: BpEffectType): boolean {
  return type === 'ASSEGNO_BANCARIO' || type === 'ASSEGNO_CIRCOLARE';
}

export function isBill(type: BpEffectType): boolean {
  return !isCheck(type);
}

export function directionOf(type: BpEffectType): BpDirection {
  return type === 'CAMBIALE_PASSIVA' ? 'PASSIVO' : 'ATTIVO';
}

const STATUS_COLORS: Record<BpStatus, string> = {
  IN_PORTAFOGLIO: 'blue',
  GIRATO_A_FORNITORE: 'purple',
  PRESENTATO_ALLO_SCONTO: 'cyan',
  PRESENTATO_AL_SBF: 'cyan',
  PRESENTATO_AL_DOPO_INCASSO: 'cyan',
  VERSATO_IN_BANCA: 'geekblue',
  RINNOVATO: 'default',
  INCASSATO: 'green',
  PAGATO: 'green',
  RICHIAMATO: 'orange',
  INSOLUTO: 'red',
  PROTESTATO: 'volcano',
};

export function statusColor(status: BpStatus): string {
  return STATUS_COLORS[status];
}

export function stampColor(status: BpStampStatus): string {
  return status === 'REGOLARE' ? 'green' : status === 'INSUFFICIENTE' ? 'red' : 'default';
}

export function listStatusColor(status: BpListStatus): string {
  return { BOZZA: 'default', PRESENTATA: 'blue', ACCREDITATA: 'cyan', CHIUSA: 'green' }[status];
}

export function recoveryColor(status: BpRecoveryStatus): string {
  return { APERTO: 'red', RIADDEBITATO: 'orange', IN_RECUPERO_LEGALE: 'volcano', CHIUSO: 'green' }[
    status
  ];
}

export function kindColor(kind: BpDossierKind): string {
  return { RICHIAMO: 'orange', INSOLUTO: 'red', PROTESTATO: 'volcano' }[kind];
}

export function trafficColor(light: BpTrafficLight): string {
  return { GREEN: 'green', AMBER: 'orange', RED: 'red' }[light];
}

export function progressColor(light: BpTrafficLight): string {
  return { GREEN: '#52c41a', AMBER: '#faad14', RED: '#f5222d' }[light];
}

/** Whether the effect can move to the status (the API sends the statuses its state machine allows). */
export function canMoveTo(effect: BpEffect, status: BpStatus): boolean {
  return effect.allowed_transitions.includes(status);
}

/** The bank presentation list types an effect can join, from the transitions it allows. */
export function listTypesFor(effect: BpEffect): BpListType[] {
  const types: BpListType[] = [];
  if (canMoveTo(effect, 'PRESENTATO_ALLO_SCONTO')) {
    types.push('DISTINTA_SCONTO');
  }
  if (canMoveTo(effect, 'PRESENTATO_AL_SBF')) {
    types.push('DISTINTA_SBF');
  }
  if (canMoveTo(effect, 'PRESENTATO_AL_DOPO_INCASSO')) {
    types.push('DISTINTA_DOPO_INCASSO');
  }
  if (canMoveTo(effect, 'VERSATO_IN_BANCA')) {
    types.push('DISTINTA_VERSAMENTO_ASSEGNI');
  }
  return types;
}

/** Operations the contextual menu of an effect offers, by its allowed moves. */
export type EffectAction =
  'endorse' | 'renew' | 'settle' | 'return' | 'print' | 'scans' | 'details';

export function actionsFor(effect: BpEffect): EffectAction[] {
  const actions: EffectAction[] = ['details', 'scans'];
  if (isBill(effect.effect_type)) {
    actions.push('print');
  }
  if (canMoveTo(effect, 'GIRATO_A_FORNITORE')) {
    actions.push('endorse');
  }
  if (canMoveTo(effect, 'RINNOVATO')) {
    actions.push('renew');
  }
  if (
    !effect.current_list_id &&
    (canMoveTo(effect, 'INCASSATO') || canMoveTo(effect, 'PAGATO')) &&
    ['IN_PORTAFOGLIO', 'GIRATO_A_FORNITORE', 'INSOLUTO', 'PROTESTATO'].includes(effect.status)
  ) {
    actions.push('settle');
  }
  if (
    canMoveTo(effect, 'RICHIAMATO') ||
    canMoveTo(effect, 'INSOLUTO') ||
    canMoveTo(effect, 'PROTESTATO')
  ) {
    actions.push('return');
  }
  return actions;
}

/** The kinds of case an effect can open, from the moves its state machine allows. */
export function kindsFor(effect: BpEffect): BpDossierKind[] {
  const kinds: BpDossierKind[] = [];
  if (canMoveTo(effect, 'RICHIAMATO')) {
    kinds.push('RICHIAMO');
  }
  if (canMoveTo(effect, 'INSOLUTO')) {
    kinds.push('INSOLUTO');
  }
  if (canMoveTo(effect, 'PROTESTATO')) {
    kinds.push('PROTESTATO');
  }
  return kinds;
}

// --- Downloads ---

export function saveBlob(blob: Blob, fileName: string): void {
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = fileName;
  document.body.appendChild(link);
  link.click();
  link.remove();
  URL.revokeObjectURL(url);
}

/** Opens a blob (a scan or a printed form) in a new tab of the browser. */
export function openBlob(blob: Blob): void {
  const url = URL.createObjectURL(blob);
  window.open(url, '_blank', 'noopener');
  setTimeout(() => URL.revokeObjectURL(url), 60_000);
}
