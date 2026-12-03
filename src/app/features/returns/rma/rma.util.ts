import { RMA_LIFECYCLE, RmaAuthorization, RmaChannel, RmaDisposition, RmaDocumentType, RmaEngineStatus, RmaFiscalCountry, RmaLine } from './rma.models';

export const RMA_MODULE = 'rma_engine';

const STATUS_COLORS: Record<RmaEngineStatus, string> = {
  requested: 'gold',
  approved: 'blue',
  in_transit: 'geekblue',
  received: 'cyan',
  inspected: 'purple',
  settled: 'green',
  rejected: 'red',
};

export function statusColor(status: RmaEngineStatus): string {
  return STATUS_COLORS[status];
}

const CHANNEL_ICONS: Record<RmaChannel, string> = {
  portal: 'fa-solid fa-globe',
  ecommerce: 'fa-solid fa-cart-shopping',
  pos: 'fa-solid fa-cash-register',
  b2b_call: 'fa-solid fa-phone',
};

/** Font Awesome class of the return channel. */
export function channelIcon(channel: RmaChannel): string {
  return CHANNEL_ICONS[channel];
}

export function countryColor(country: RmaFiscalCountry): string {
  return country === 'CH' ? 'red' : 'green';
}

/** Index of a status on the lifecycle tracker; a rejected return stops on the first step. */
export function lifecycleIndex(status: RmaEngineStatus): number {
  return status === 'rejected' ? 0 : RMA_LIFECYCLE.indexOf(status);
}

/** Whole days a return has been open (settled and rejected returns are closed and count 0). */
export function ageInDays(rma: Pick<RmaAuthorization, 'requested_at' | 'status'>, now: Date = new Date()): number {
  if (rma.requested_at === null || rma.status === 'settled' || rma.status === 'rejected') {
    return 0;
  }
  return Math.max(0, Math.floor((now.getTime() - new Date(rma.requested_at).getTime()) / 86_400_000));
}

/** Customer photos (uploaded with the request) and warehouse photos (uploaded at the inspection) of a line. */
export function photosOfKind(line: Pick<RmaLine, 'photo_attachments'>, kind: 'customer' | 'warehouse'): RmaLine['photo_attachments'] {
  return line.photo_attachments.filter((photo) => (photo.kind ?? 'customer') === kind);
}

/** The disposition that needs the supplier of the goods. */
export function needsSupplier(disposition: RmaDisposition | null | undefined): boolean {
  return disposition === 'return_to_supplier';
}

/** Restocking fee, net refund and the rounding of money to cents, exactly as the settlement computes them. */
export function refundPreview(quantity: number, unitPrice: number, feePercent: number): { base: number; fee: number; net: number } {
  const base = Math.round(quantity * unitPrice * 100) / 100;
  const fee = Math.round(base * feePercent) / 100;
  return { base, fee, net: Math.round((base - fee) * 100) / 100 };
}

/** Reads the HTML of a label into a data URL the iframe preview and the download link can use. */
export function labelDataUrl(html: string): string {
  return `data:text/html;charset=utf-8,${encodeURIComponent(html)}`;
}

/** The router link of a generated document so the workbench can jump to it (null when the document has no page of its own). */
export function documentLink(document: { document_type: RmaDocumentType; document_id: string | null; reference: string | null }): { commands: string[]; query?: Record<string, string> } | null {
  switch (document.document_type) {
    case 'credit_note':
      return { commands: ['/sales/invoices'], query: document.reference ? { search: document.reference } : undefined };
    case 'replacement_order':
      return document.document_id ? { commands: ['/sales/workspace/orders', document.document_id] } : null;
    case 'supplier_return':
      return { commands: ['/returns/supplier-returns'] };
    case 'pos_return_receipt':
    case 'gift_card_transaction':
      return { commands: ['/retail'] };
    default:
      return null;
  }
}
