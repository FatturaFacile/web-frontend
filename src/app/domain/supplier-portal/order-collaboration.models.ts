/** Order collaboration seen by the buyer: change proposals of the suppliers and their advance shipping notices. */

export const PROPOSAL_STATUSES = ['PENDING', 'APPROVED', 'REJECTED', 'WITHDRAWN'] as const;
export type ProposalStatus = (typeof PROPOSAL_STATUSES)[number];

/** Notices the buyer can see; drafts are never listed. */
export const ASN_STATUSES = ['SUBMITTED', 'RECEIVING', 'RECEIVED', 'CANCELLED'] as const;
export type AsnStatus = (typeof ASN_STATUSES)[number] | 'DRAFT';

export interface OrderReference {
  id: string;
  orderNumber: string;
  status: string | null;
  currency: string | null;
}

/** Values of an order line: what it is now (`original`) or what the supplier proposes (null = unchanged). */
export interface LineValues {
  quantity: number | null;
  unitPrice: number | null;
  deliveryDate: string | null;
}

export interface LineVariance {
  quantityPercent: number | null;
  pricePercent: number | null;
  /** Positive = later than today's date. */
  deliveryDays: number | null;
}

export interface ProposalLine {
  id: string;
  purchaseOrderLineId: string;
  lineNumber: number;
  description: string;
  uom: string | null;
  original: LineValues;
  proposed: LineValues;
  variance: LineVariance;
  note: string | null;
}

export interface ChangeProposal {
  id: string;
  status: ProposalStatus;
  purchaseOrderId: string;
  purchaseOrder: OrderReference | null;
  supplierId: string;
  supplierName: string | null;
  headerNote: string | null;
  submittedAt: string | null;
  originalTotalNet: number | null;
  proposedTotalNet: number | null;
  totalVariancePercent: number | null;
  decidedBy: string | null;
  decidedAt: string | null;
  decisionReason: string | null;
  confirmationId: string | null;
  lines: ProposalLine[];
}

export interface ProposalQuery {
  status?: ProposalStatus | null;
  supplierId?: string | null;
  purchaseOrderId?: string | null;
  page?: number;
  perPage?: number;
}

export interface AsnLine {
  id: string;
  lineNumber: number;
  purchaseOrderLineId: string;
  itemSku: string | null;
  description: string | null;
  uom: string | null;
  quantityShipped: number;
  quantityReceived: number;
  supplierLotNumber: string | null;
  productionDate: string | null;
  lotExpiryDate: string | null;
  notes: string | null;
}

export interface AsnUnitLine {
  asnLineId: string | null;
  lineNumber: number;
  quantity: number;
}

/** A pallet or box of the notice, identified by its SSCC. */
export interface AsnUnit {
  id: string;
  sscc: string;
  unitType: 'pallet' | 'box' | string;
  grossWeightKg: number | null;
  lines: AsnUnitLine[];
}

export interface Asn {
  id: string;
  asnNumber: string;
  status: AsnStatus;
  purchaseOrderId: string;
  purchaseOrderNumber: string | null;
  supplierId: string;
  supplierName: string | null;
  supplierDdtNumber: string | null;
  supplierDdtDate: string | null;
  shipDate: string | null;
  expectedArrivalDate: string | null;
  carrierName: string | null;
  trackingNumber: string | null;
  packagesCount: number | null;
  grossWeightKg: number | null;
  notes: string | null;
  submittedAt: string | null;
  receivingStartedAt: string | null;
  receivedAt: string | null;
  cancelledAt: string | null;
  cancelReason: string | null;
  lastPurchaseReceiptId: string | null;
  lines: AsnLine[];
  units: AsnUnit[];
}

export interface AsnQuery {
  status?: AsnStatus | null;
  supplierId?: string | null;
  purchaseOrderId?: string | null;
  ddt?: string | null;
  sscc?: string | null;
  page?: number;
  perPage?: number;
}

export interface ReceivingLine {
  asnLineId: string;
  lineNumber: number;
  purchaseOrderLineId: string;
  stockItemId: string | null;
  sku: string | null;
  description: string | null;
  uom: string | null;
  quantityShipped: number;
  quantityReceived: number;
  quantityExpected: number;
  lotNumber: string | null;
  productionDate: string | null;
  expirationDate: string | null;
}

/** What the warehouse needs to receive the goods of a notice (or of one pallet of it). */
export interface ReceivingInfo {
  asnId: string;
  asnNumber: string;
  asnStatus: AsnStatus;
  supplierDdtNumber: string | null;
  purchaseOrderId: string;
  purchaseOrderNumber: string | null;
  receivable: boolean;
  logisticUnit: { sscc: string; unitType: string } | null;
  units: AsnUnit[];
  lines: ReceivingLine[];
  receipt: {
    purchaseOrderId: string;
    supplierDeliveryNoteRef: string | null;
    lines: { purchaseOrderLineId: string; quantityReceived: number; lotNumber: string | null; expirationDate: string | null }[];
  };
}

/** True while the buyer can still decide a proposal. */
export function isDecidable(proposal: ChangeProposal): boolean {
  return proposal.status === 'PENDING';
}

/** True when the warehouse can start receiving the notice. */
export function canStartReceiving(asn: Asn): boolean {
  return asn.status === 'SUBMITTED';
}
