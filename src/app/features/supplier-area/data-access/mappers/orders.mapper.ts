import { ssccForPayload } from '../../domain/sscc';
import {
  Asn,
  AsnInput,
  AsnLine,
  AsnLogisticUnit,
  AsnStatus,
  AttachmentKind,
  ChangeProposal,
  Collaboration,
  ConfirmationState,
  ConfirmOrderInput,
  LOGISTIC_UNIT_TYPES,
  OrderAttachment,
  OrderLine,
  OrderSummary,
  OrderWorkspace,
  ProposalInput,
  ProposalLine,
  ProposalStatus,
  ProposalValues,
} from '../../domain/orders.model';
import {
  AsnDto,
  AsnLineDto,
  AsnPayloadDto,
  AsnUnitDto,
  AttachmentDto,
  OrderLineDto,
  OrderSummaryDto,
  ProposalDto,
  ProposalLineDto,
  ProposalPayloadDto,
  ProposalValuesDto,
  WorkspaceDto,
} from '../dto/supplier-area.dto';
import { decimalString, oneOf, toNumber, toNumberOr } from './mapper.utils';

const CONFIRMATION_STATES: readonly ConfirmationState[] = ['not_confirmed', 'confirmed', 'change_pending'];
const PROPOSAL_STATUSES: readonly ProposalStatus[] = ['PENDING', 'APPROVED', 'REJECTED', 'WITHDRAWN'];
const ASN_STATUSES: readonly AsnStatus[] = ['DRAFT', 'SUBMITTED', 'RECEIVING', 'RECEIVED', 'CANCELLED'];
const ATTACHMENT_KINDS: readonly AttachmentKind[] = ['drawing', 'specification', 'certificate', 'other'];

export function toOrderSummary(dto: OrderSummaryDto): OrderSummary {
  return {
    id: dto.id,
    orderNumber: dto.order_number,
    status: dto.status,
    date: dto.date ?? null,
    expectedDeliveryDate: dto.expected_delivery_date ?? null,
    currency: dto.currency,
    totalNet: toNumber(dto.total_net),
    totalGross: toNumber(dto.total_gross),
  };
}

export function toOrderLine(dto: OrderLineDto): OrderLine {
  const ordered = toNumberOr(dto.quantity_ordered, 0);
  const cancelled = toNumberOr(dto.quantity_cancelled, 0);
  const received = toNumberOr(dto.quantity_received, 0);
  const open = toNumberOr(dto.open_quantity, ordered - cancelled - received);
  const onNotices = toNumberOr(dto.quantity_on_shipping_notices, 0);
  const shippable = toNumberOr(dto.shippable_quantity, open - onNotices);
  return {
    id: dto.id,
    lineNumber: dto.line_number,
    description: dto.description,
    supplierPartNumber: dto.supplier_part_number ?? null,
    uom: dto.uom ?? null,
    quantityOrdered: ordered,
    quantityCancelled: cancelled,
    quantityReceived: received,
    openQuantity: open,
    quantityOnShippingNotices: onNotices,
    shippableQuantity: shippable,
    maxShippableQuantity: toNumberOr(dto.max_shippable_quantity, shippable),
    unitPrice: toNumberOr(dto.unit_price, 0),
    taxRate: toNumber(dto.tax_rate),
    lineNetAmount: toNumber(dto.line_net_amount),
    expectedDeliveryDate: dto.expected_delivery_date ?? null,
    confirmedQuantity: toNumber(dto.confirmed_quantity),
    confirmedDeliveryDate: dto.confirmed_delivery_date ?? null,
    promisedDeliveryDate: dto.promised_delivery_date ?? null,
    isClosed: dto.is_closed === true,
    lotRequired: dto.lot_required === true,
    expiryRequired: dto.expiry_required === true,
  };
}

function toCollaboration(dto: WorkspaceDto['collaboration']): Collaboration {
  return {
    confirmationState: oneOf(dto.confirmation_state, CONFIRMATION_STATES, 'not_confirmed'),
    openProposalId: dto.open_proposal_id ?? null,
    latestProposal: dto.latest_proposal
      ? {
          id: dto.latest_proposal.id,
          status: oneOf(dto.latest_proposal.status?.toUpperCase(), PROPOSAL_STATUSES, 'PENDING'),
          decisionReason: dto.latest_proposal.decision_reason ?? null,
          decidedAt: dto.latest_proposal.decided_at ?? null,
        }
      : null,
    canConfirm: dto.can_confirm === true,
    canProposeChange: dto.can_propose_change === true,
    canCreateAsn: dto.can_create_asn === true,
    attachmentsCount: dto.attachments_count ?? 0,
  };
}

export function toWorkspace(dto: WorkspaceDto): OrderWorkspace {
  return {
    id: dto.id,
    orderNumber: dto.order_number,
    status: dto.status,
    date: dto.date ?? null,
    expectedDeliveryDate: dto.expected_delivery_date ?? null,
    promisedDeliveryDate: dto.promised_delivery_date ?? null,
    currency: dto.currency,
    totalNet: toNumber(dto.total_net),
    totalTax: toNumber(dto.total_tax),
    totalGross: toNumber(dto.total_gross),
    paymentTermsCode: dto.payment_terms_code ?? null,
    incoterms: dto.incoterms ?? null,
    lines: (dto.lines ?? []).map(toOrderLine),
    confirmation: dto.confirmation
      ? {
          confirmationNumber: dto.confirmation.confirmation_number ?? null,
          confirmedAt: dto.confirmation.confirmed_at ?? null,
          hasVariance: dto.confirmation.has_variance === true,
        }
      : null,
    collaboration: toCollaboration(dto.collaboration),
  };
}

export function toConfirmBody(input: ConfirmOrderInput): Record<string, string> {
  const body: Record<string, string> = {};
  if (input.confirmationNumber && input.confirmationNumber.trim() !== '') {
    body['confirmation_number'] = input.confirmationNumber.trim();
  }
  if (input.notes && input.notes.trim() !== '') {
    body['notes'] = input.notes.trim();
  }
  return body;
}

function toProposalValues(dto: ProposalValuesDto | undefined): ProposalValues {
  return {
    quantity: toNumber(dto?.quantity),
    unitPrice: toNumber(dto?.unit_price),
    deliveryDate: dto?.delivery_date ?? null,
  };
}

function toProposalLine(dto: ProposalLineDto): ProposalLine {
  return {
    id: dto.id,
    purchaseOrderLineId: dto.purchase_order_line_id,
    lineNumber: dto.line_number,
    description: dto.description ?? '',
    uom: dto.uom ?? null,
    original: toProposalValues(dto.original),
    proposed: toProposalValues(dto.proposed),
    variance: {
      quantityPercent: toNumber(dto.variance?.quantity_percent),
      pricePercent: toNumber(dto.variance?.price_percent),
      deliveryDays: dto.variance?.delivery_days ?? null,
    },
    note: dto.note ?? null,
  };
}

export function toProposal(dto: ProposalDto): ChangeProposal {
  return {
    id: dto.id,
    status: oneOf(dto.status?.toUpperCase(), PROPOSAL_STATUSES, 'PENDING'),
    purchaseOrderId: dto.purchase_order_id,
    order: dto.purchase_order
      ? {
          id: dto.purchase_order.id,
          orderNumber: dto.purchase_order.order_number,
          status: dto.purchase_order.status,
          currency: dto.purchase_order.currency,
        }
      : null,
    headerNote: dto.header_note ?? null,
    submittedAt: dto.submitted_at ?? null,
    originalTotalNet: toNumber(dto.original_total_net),
    proposedTotalNet: toNumber(dto.proposed_total_net),
    totalVariancePercent: toNumber(dto.total_variance_percent),
    decidedAt: dto.decided_at ?? null,
    decisionReason: dto.decision_reason ?? null,
    withdrawnAt: dto.withdrawn_at ?? null,
    canWithdraw: dto.can_withdraw === true,
    lines: (dto.lines ?? []).map(toProposalLine),
  };
}

/** Body of a change proposal: only the values that change are sent (the API reads an absent value as "unchanged"). */
export function toProposalPayload(input: ProposalInput): ProposalPayloadDto {
  return {
    ...(input.headerNote ? { header_note: input.headerNote } : {}),
    lines: input.lines.map((line) => ({
      purchase_order_line_id: line.purchaseOrderLineId,
      ...(line.quantity !== null ? { quantity: decimalString(line.quantity) } : {}),
      ...(line.unitPrice !== null ? { unit_price: decimalString(line.unitPrice) } : {}),
      ...(line.deliveryDate ? { delivery_date: line.deliveryDate } : {}),
      ...(line.note ? { note: line.note } : {}),
    })),
  };
}

export function toAttachment(dto: AttachmentDto): OrderAttachment {
  return {
    id: dto.id,
    purchaseOrderId: dto.purchase_order_id,
    purchaseOrderLineId: dto.purchase_order_line_id ?? null,
    kind: oneOf(dto.kind?.toLowerCase(), ATTACHMENT_KINDS, 'other'),
    title: dto.title ?? null,
    fileName: dto.file_name,
    mimeType: dto.mime_type ?? null,
    size: toNumber(dto.size),
    sharedAt: dto.shared_at ?? null,
  };
}

function toAsnLine(dto: AsnLineDto): AsnLine {
  return {
    id: dto.id ?? null,
    lineNumber: dto.line_number,
    purchaseOrderLineId: dto.purchase_order_line_id,
    itemSku: dto.item_sku ?? null,
    description: dto.description ?? null,
    uom: dto.uom ?? null,
    quantityShipped: toNumberOr(dto.quantity_shipped, 0),
    quantityReceived: toNumber(dto.quantity_received),
    supplierLotNumber: dto.supplier_lot_number ?? null,
    productionDate: dto.production_date ?? null,
    lotExpiryDate: dto.lot_expiry_date ?? null,
    notes: dto.notes ?? null,
  };
}

function toAsnUnit(dto: AsnUnitDto): AsnLogisticUnit {
  return {
    id: dto.id ?? null,
    sscc: dto.sscc,
    unitType: oneOf(dto.unit_type?.toLowerCase(), LOGISTIC_UNIT_TYPES, 'pallet'),
    grossWeightKg: toNumber(dto.gross_weight_kg),
    lines: (dto.lines ?? []).map((line) => ({
      asnLineId: line.asn_line_id ?? null,
      lineNumber: line.line_number,
      quantity: toNumberOr(line.quantity, 0),
    })),
  };
}

export function toAsn(dto: AsnDto): Asn {
  return {
    id: dto.id,
    asnNumber: dto.asn_number,
    status: oneOf(dto.status?.toUpperCase(), ASN_STATUSES, 'DRAFT'),
    purchaseOrderId: dto.purchase_order_id,
    order: dto.purchase_order
      ? { id: dto.purchase_order.id, orderNumber: dto.purchase_order.order_number }
      : null,
    supplierDdtNumber: dto.supplier_ddt_number,
    supplierDdtDate: dto.supplier_ddt_date ?? null,
    shipDate: dto.ship_date ?? null,
    expectedArrivalDate: dto.expected_arrival_date ?? null,
    carrierName: dto.carrier_name ?? null,
    trackingNumber: dto.tracking_number ?? null,
    packagesCount: dto.packages_count ?? null,
    grossWeightKg: toNumber(dto.gross_weight_kg),
    notes: dto.notes ?? null,
    submittedAt: dto.submitted_at ?? null,
    receivingStartedAt: dto.receiving_started_at ?? null,
    receivedAt: dto.received_at ?? null,
    cancelledAt: dto.cancelled_at ?? null,
    cancelReason: dto.cancel_reason ?? null,
    canEdit: dto.can_edit === true,
    canSubmit: dto.can_submit === true,
    canCancel: dto.can_cancel === true,
    lines: (dto.lines ?? []).map(toAsnLine),
    logisticUnits: (dto.logistic_units ?? []).map(toAsnUnit),
    createdAt: dto.created_at ?? null,
  };
}

/** Body of a shipping notice. Dates and decimals as the API takes them; SSCC codes as 18 digits. */
export function toAsnPayload(input: AsnInput): AsnPayloadDto {
  const text = (value: string | null): string | undefined =>
    value !== null && value.trim() !== '' ? value.trim() : undefined;
  return {
    ...(input.purchaseOrderId ? { purchase_order_id: input.purchaseOrderId } : {}),
    supplier_ddt_number: input.supplierDdtNumber.trim(),
    ...(input.supplierDdtDate ? { supplier_ddt_date: input.supplierDdtDate } : {}),
    ship_date: input.shipDate,
    ...(input.expectedArrivalDate ? { expected_arrival_date: input.expectedArrivalDate } : {}),
    ...(text(input.carrierName) ? { carrier_name: text(input.carrierName) } : {}),
    ...(text(input.trackingNumber) ? { tracking_number: text(input.trackingNumber) } : {}),
    ...(input.packagesCount !== null ? { packages_count: input.packagesCount } : {}),
    ...(input.grossWeightKg !== null ? { gross_weight_kg: decimalString(input.grossWeightKg) } : {}),
    ...(text(input.notes) ? { notes: text(input.notes) } : {}),
    lines: input.lines.map((line) => ({
      purchase_order_line_id: line.purchaseOrderLineId,
      quantity_shipped: decimalString(line.quantityShipped),
      ...(text(line.supplierLotNumber) ? { supplier_lot_number: text(line.supplierLotNumber) } : {}),
      ...(line.productionDate ? { production_date: line.productionDate } : {}),
      ...(line.lotExpiryDate ? { lot_expiry_date: line.lotExpiryDate } : {}),
      ...(text(line.notes) ? { notes: text(line.notes) } : {}),
    })),
    logistic_units: input.logisticUnits.map((unit) => ({
      sscc: ssccForPayload(unit.sscc),
      unit_type: unit.unitType,
      ...(unit.grossWeightKg !== null ? { gross_weight_kg: decimalString(unit.grossWeightKg) } : {}),
      lines: unit.lines.map((line) => ({
        line_number: line.lineNumber,
        quantity: decimalString(line.quantity),
      })),
    })),
  };
}
