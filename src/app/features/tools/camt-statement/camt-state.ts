import { CamtMovement, CamtStatement } from '@core/models/tool-camt.model';
import { parseDecimal } from '../../../shared/utils/parse-decimal';

export type CamtDirection = 'all' | 'in' | 'out';

export interface CamtTotals {
  currency: string;
  moneyIn: number;
  moneyOut: number;
}

/** The movements of one direction whose texts, references or amount contain the search. */
export function filterMovements(
  movements: readonly CamtMovement[],
  direction: CamtDirection,
  search: string,
  locale: string,
): CamtMovement[] {
  const term = search.trim().toLowerCase();
  // "1.234,50", "1'234.50" and "1,234.50" are the same amount.
  const amount = parseDecimal(term, locale);
  return movements.filter(
    (movement) =>
      (direction === 'all' || (direction === 'in' ? movement.amount > 0 : movement.amount < 0)) &&
      (term === '' || matches(movement, term, amount)),
  );
}

function matches(movement: CamtMovement, term: string, amount: number | null): boolean {
  const absolute = Math.abs(movement.amount);
  if ((amount !== null && Math.abs(amount) === absolute) || absolute.toFixed(2).includes(term)) {
    return true;
  }
  return [
    movement.counterparty,
    movement.counterparty_iban,
    movement.description,
    movement.reference,
    movement.bank_reference,
  ].some((text) => text?.toLowerCase().includes(term));
}

/**
 * The sums of the booked movements, one line per currency: pending and informational movements are not money yet,
 * and amounts of different currencies are never added up. Summed in cents to stay exact.
 */
export function camtTotals(movements: readonly CamtMovement[]): CamtTotals[] {
  const cents = new Map<string, { moneyIn: number; moneyOut: number }>();
  for (const movement of movements) {
    if (movement.status !== 'booked') {
      continue;
    }
    const total = cents.get(movement.currency) ?? { moneyIn: 0, moneyOut: 0 };
    const value = Math.round(movement.amount * 100);
    total.moneyIn += Math.max(value, 0);
    total.moneyOut += Math.max(-value, 0);
    cents.set(movement.currency, total);
  }
  return [...cents]
    .sort(([left], [right]) => left.localeCompare(right))
    .map(([currency, total]) => ({
      currency,
      moneyIn: total.moneyIn / 100,
      moneyOut: total.moneyOut / 100,
    }));
}

/** A QR reference grouped as 2 5 5 5 5 5, a creditor reference (RF) in fours, anything else as it is. */
export function formatReference(reference: string): string {
  if (/^\d{27}$/.test(reference)) {
    return `${reference.slice(0, 2)} ${groups(reference.slice(2), 5)}`;
  }
  return /^RF\d{2}[A-Z0-9]+$/i.test(reference) ? groups(reference, 4) : reference;
}

export function groups(value: string, size: number): string {
  return value.match(new RegExp(`.{1,${size}}`, 'g'))?.join(' ') ?? '';
}

/** The name the API gives the CSV: the file of a single statement, else "camt". */
export function csvFileName(statements: readonly CamtStatement[]): string {
  const stem =
    statements.length === 1
      ? statements[0].file_name
          .split('/')
          .pop()!
          .replace(/\.[^.]*$/, '')
      : '';
  const safe = stem.replace(/[^\p{L}\p{Nd}._-]/gu, '-').replace(/^[-.]+|[-.]+$/g, '');
  return `${safe.slice(0, 100) || 'camt'}.csv`;
}
