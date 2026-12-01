/** Purchase order as the supplier sees it in the list. Status is the lower case one of procurement (`sent`, `confirmed`, ...). */
export interface OrderSummary {
  id: string;
  orderNumber: string;
  status: string;
  date: string | null;
  expectedDeliveryDate: string | null;
  currency: string;
  totalNet: number | null;
  totalGross: number | null;
}

export interface OrderLine {
  id: string;
  lineNumber: number;
  description: string;
  supplierPartNumber: string | null;
  uom: string | null;
  quantityOrdered: number;
  quantityCancelled: number;
  quantityReceived: number;
  openQuantity: number;
  quantityOnShippingNotices: number;
  shippableQuantity: number;
  maxShippableQuantity: number;
  unitPrice: number;
  taxRate: number | null;
  lineNetAmount: number | null;
  expectedDeliveryDate: string | null;
  confirmedQuantity: number | null;
  confirmedDeliveryDate: string | null;
  promisedDeliveryDate: string | null;
  isClosed: boolean;
  lotRequired: boolean;
  expiryRequired: boolean;
}

export type ConfirmationState = 'not_confirmed' | 'confirmed' | 'change_pending';

export type ProposalStatus = 'PENDING' | 'APPROVED' | 'REJECTED' | 'WITHDRAWN';

export interface Collaboration {
  confirmationState: ConfirmationState;
  openProposalId: string | null;
  latestProposal: {
    id: string;
    status: ProposalStatus;
    decisionReason: string | null;
    decidedAt: string | null;
  } | null;
  canConfirm: boolean;
  canProposeChange: boolean;
  canCreateAsn: boolean;
  attachmentsCount: number;
}

export interface OrderConfirmation {
  confirmationNumber: string | null;
  confirmedAt: string | null;
  hasVariance: boolean;
}

export interface OrderWorkspace {
  id: string;
  orderNumber: string;
  status: string;
  date: string | null;
  expectedDeliveryDate: string | null;
  promisedDeliveryDate: string | null;
  currency: string;
  totalNet: number | null;
  totalTax: number | null;
  totalGross: number | null;
  paymentTermsCode: string | null;
  incoterms: string | null;
  lines: OrderLine[];
  confirmation: OrderConfirmation | null;
  collaboration: Collaboration;
}

export interface ProposalValues {
  quantity: number | null;
  unitPrice: number | null;
  deliveryDate: string | null;
}

export interface ProposalLine {
  id: string;
  purchaseOrderLineId: string;
  lineNumber: number;
  description: string;
  uom: string | null;
  original: ProposalValues;
  /** Null where the supplier left the value as it is. */
  proposed: ProposalValues;
  variance: {
    quantityPercent: number | null;
    pricePercent: number | null;
    deliveryDays: number | null;
  };
  note: string | null;
}

export interface ChangeProposal {
  id: string;
  status: ProposalStatus;
  purchaseOrderId: string;
  order: { id: string; orderNumber: string; status: string; currency: string } | null;
  headerNote: string | null;
  submittedAt: string | null;
  originalTotalNet: number | null;
  proposedTotalNet: number | null;
  totalVariancePercent: number | null;
  decidedAt: string | null;
  decisionReason: string | null;
  withdrawnAt: string | null;
  canWithdraw: boolean;
  lines: ProposalLine[];
}

export interface ProposalLineInput {
  purchaseOrderLineId: string;
  quantity: number | null;
  unitPrice: number | null;
  deliveryDate: string | null;
  note: string | null;
}

export interface ProposalInput {
  headerNote: string | null;
  lines: ProposalLineInput[];
}

export type AttachmentKind = 'drawing' | 'specification' | 'certificate' | 'other';

export interface OrderAttachment {
  id: string;
  purchaseOrderId: string;
  /** Null: the file belongs to the whole order. */
  purchaseOrderLineId: string | null;
  kind: AttachmentKind;
  title: string | null;
  fileName: string;
  mimeType: string | null;
  size: number | null;
  sharedAt: string | null;
}

export interface ConfirmOrderInput {
  confirmationNumber: string | null;
  notes: string | null;
}

export type AsnStatus = 'DRAFT' | 'SUBMITTED' | 'RECEIVING' | 'RECEIVED' | 'CANCELLED';

export type LogisticUnitType = 'pallet' | 'box';

export const LOGISTIC_UNIT_TYPES: readonly LogisticUnitType[] = ['pallet', 'box'];

export interface AsnLine {
  id: string | null;
  lineNumber: number;
  purchaseOrderLineId: string;
  itemSku: string | null;
  description: string | null;
  uom: string | null;
  quantityShipped: number;
  quantityReceived: number | null;
  supplierLotNumber: string | null;
  productionDate: string | null;
  lotExpiryDate: string | null;
  notes: string | null;
}

export interface AsnUnitLine {
  asnLineId: string | null;
  /** 1-based position of the line in the notice. */
  lineNumber: number;
  quantity: number;
}

export interface AsnLogisticUnit {
  id: string | null;
  sscc: string;
  unitType: LogisticUnitType;
  grossWeightKg: number | null;
  lines: AsnUnitLine[];
}

export interface Asn {
  id: string;
  asnNumber: string;
  status: AsnStatus;
  purchaseOrderId: string;
  order: { id: string; orderNumber: string } | null;
  supplierDdtNumber: string;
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
  canEdit: boolean;
  canSubmit: boolean;
  canCancel: boolean;
  lines: AsnLine[];
  logisticUnits: AsnLogisticUnit[];
  createdAt: string | null;
}

export interface AsnLineInput {
  purchaseOrderLineId: string;
  quantityShipped: number;
  supplierLotNumber: string | null;
  productionDate: string | null;
  lotExpiryDate: string | null;
  notes: string | null;
}

export interface AsnUnitInput {
  sscc: string;
  unitType: LogisticUnitType;
  grossWeightKg: number | null;
  lines: { lineNumber: number; quantity: number }[];
}

export interface AsnInput {
  /** Create only: the order of the notice cannot be changed afterwards. */
  purchaseOrderId: string | null;
  supplierDdtNumber: string;
  supplierDdtDate: string | null;
  shipDate: string;
  expectedArrivalDate: string | null;
  carrierName: string | null;
  trackingNumber: string | null;
  packagesCount: number | null;
  grossWeightKg: number | null;
  notes: string | null;
  lines: AsnLineInput[];
  logisticUnits: AsnUnitInput[];
}

/** A page of a server paginated list. */
export interface Page<T> {
  items: T[];
  page: number;
  perPage: number;
  total: number;
}

export interface ListQuery {
  page?: number;
  perPage?: number;
  status?: string | null;
  purchaseOrderId?: string | null;
}
