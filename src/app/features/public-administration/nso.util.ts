import { HttpErrorResponse } from '@angular/common/http';
import {
  NsoMatchStatus,
  NsoOrder,
  NsoOrderLine,
  NsoOrderStatus,
  NsoRespondLine,
  NsoRespondPayload,
  NsoResponseAction,
} from '@core';

/** Answers the supplier may give to an order, by the status of the order. */
const ALLOWED_ACTIONS: Record<NsoOrderStatus, NsoResponseAction[]> = {
  received: ['accept', 'reject', 'change', 'cancel'],
  modified: ['accept', 'reject', 'change', 'cancel'],
  accepted: ['change', 'cancel'],
  rejected: [],
  cancelled: [],
  invoiced: [],
};

/** Actions that need the reason of the answer. */
const NOTE_REQUIRED: NsoResponseAction[] = ['reject', 'cancel'];

export function allowedActions(status: NsoOrderStatus): NsoResponseAction[] {
  return ALLOWED_ACTIONS[status];
}

export function isActionAllowed(status: NsoOrderStatus, action: NsoResponseAction): boolean {
  return ALLOWED_ACTIONS[status].includes(action);
}

export function noteRequired(action: NsoResponseAction): boolean {
  return NOTE_REQUIRED.includes(action);
}

/** An order can be turned into a PA invoice: accepted, with its sales order, and not invoiced yet. */
export function canGenerateInvoice(order: NsoOrder): boolean {
  return order.status === 'accepted' && !!order.sales_order_id && !order.invoice_id;
}

/** An order with a customer or products still to choose can be resolved by the user. */
export function canResolve(order: NsoOrder): boolean {
  return (
    order.match_status !== 'matched' &&
    order.status !== 'cancelled' &&
    order.status !== 'rejected' &&
    order.status !== 'invoiced'
  );
}

/** Lines the automatic match could not decide. */
export function unmatchedLines(order: NsoOrder): NsoOrderLine[] {
  return (order.lines ?? []).filter((line) => !line.product_id);
}

/** Editable confirmed quantity and price of a line (what the supplier answers with a change). */
export interface NsoLineDraft {
  line_id: string;
  quantity: string;
  unit_price: string;
}

export function draftsOf(order: NsoOrder): NsoLineDraft[] {
  return (order.lines ?? []).map((line) => ({
    line_id: line.line_id,
    quantity: line.quantity,
    unit_price: line.unit_price,
  }));
}

/** Lines of a change: the ones whose quantity or price the user altered. */
export function changedLines(order: NsoOrder, drafts: NsoLineDraft[]): NsoRespondLine[] {
  const byId = new Map((order.lines ?? []).map((line) => [line.line_id, line]));
  return drafts.filter((draft) => {
    const line = byId.get(draft.line_id);
    return (
      !!line &&
      (Number(draft.quantity) !== Number(line.quantity) ||
        Number(draft.unit_price) !== Number(line.unit_price))
    );
  });
}

export interface RespondInput {
  action: NsoResponseAction;
  note: string;
  drafts: NsoLineDraft[];
}

/** What is missing in an answer before it can be sent: the reason of a rejection or cancellation, the lines of a change. */
export function respondProblems(order: NsoOrder, input: RespondInput): ('note' | 'lines')[] {
  const problems: ('note' | 'lines')[] = [];
  if (noteRequired(input.action) && input.note.trim() === '') {
    problems.push('note');
  }
  if (input.action === 'change' && changedLines(order, input.drafts).length === 0) {
    problems.push('lines');
  }
  return problems;
}

/** Body of `POST /nso/orders/{id}/respond`. */
export function buildRespondPayload(order: NsoOrder, input: RespondInput): NsoRespondPayload {
  const note = input.note.trim();
  return {
    action: input.action,
    ...(note ? { note } : {}),
    ...(input.action === 'change' ? { lines: changedLines(order, input.drafts) } : {}),
  };
}

/** Body of `POST /nso/orders/{id}/resolve`: the products chosen by the user, by NSO line id. */
export function buildResolveLines(chosen: Record<string, string | null>): Record<string, string> {
  return Object.fromEntries(
    Object.entries(chosen).filter((entry): entry is [string, string] => !!entry[1]),
  );
}

/** NG-ZORRO tag colour of an order status. */
export function statusColor(status: NsoOrderStatus): string {
  switch (status) {
    case 'received':
      return 'blue';
    case 'accepted':
      return 'green';
    case 'modified':
      return 'gold';
    case 'invoiced':
      return 'cyan';
    default:
      return 'red';
  }
}

export function matchColor(status: NsoMatchStatus): string {
  return status === 'matched' ? 'green' : status === 'partial' ? 'gold' : 'red';
}

/** NG-ZORRO tag colour of an IPA verification status. */
export function ipaStatusColor(status: string | null | undefined): string {
  switch (status) {
    case 'verified':
      return 'green';
    case 'unavailable':
      return 'gold';
    case 'inactive':
    case 'not_found':
      return 'red';
    default:
      return 'default';
  }
}

/** Why a call of the NSO refused, as the API told it: the `nso` error first, then any field error, then the message. */
export function refusalText(error: unknown): string | null {
  if (!(error instanceof HttpErrorResponse)) {
    return null;
  }
  const body = error.error as { message?: string; errors?: Record<string, string[]> } | null;
  const first = Object.values(body?.errors ?? {})[0]?.[0] ?? null;
  return body?.errors?.['nso']?.[0] ?? first ?? body?.message ?? null;
}
