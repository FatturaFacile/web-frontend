import {
  Asn,
  AsnLine,
  AsnUnit,
  ChangeProposal,
  LineValues,
  LineVariance,
  OrderReference,
  PROPOSAL_STATUSES,
  ProposalLine,
  ReceivingInfo,
  ReceivingLine,
} from '@domain/supplier-portal/order-collaboration.models';
import {
  AsnDto,
  AsnLineDto,
  AsnUnitDto,
  ChangeProposalDto,
  LineValuesDto,
  LineVarianceDto,
  OrderReferenceDto,
  ProposalLineDto,
  ReceivingInfoDto,
  ReceivingLineDto,
} from './order-collaboration.dto';
import { oneOf } from './qualification.mapper';
import { num, numOrNull } from './wire.utils';

const EMPTY_VALUES: LineValues = { quantity: null, unitPrice: null, deliveryDate: null };
const EMPTY_VARIANCE: LineVariance = { quantityPercent: null, pricePercent: null, deliveryDays: null };

function mapValues(dto: LineValuesDto | null | undefined): LineValues {
  return dto
    ? { quantity: numOrNull(dto.quantity), unitPrice: numOrNull(dto.unit_price), deliveryDate: dto.delivery_date ?? null }
    : EMPTY_VALUES;
}

function mapVariance(dto: LineVarianceDto | null | undefined): LineVariance {
  return dto
    ? {
        quantityPercent: numOrNull(dto.quantity_percent),
        pricePercent: numOrNull(dto.price_percent),
        deliveryDays: numOrNull(dto.delivery_days),
      }
    : EMPTY_VARIANCE;
}

export function mapProposalLine(dto: ProposalLineDto): ProposalLine {
  return {
    id: dto.id,
    purchaseOrderLineId: dto.purchase_order_line_id,
    lineNumber: dto.line_number,
    description: dto.description ?? '',
    uom: dto.uom ?? null,
    original: mapValues(dto.original),
    proposed: mapValues(dto.proposed),
    variance: mapVariance(dto.variance),
    note: dto.note ?? null,
  };
}

function mapOrderReference(dto: OrderReferenceDto | null | undefined): OrderReference | null {
  return dto
    ? { id: dto.id, orderNumber: dto.order_number, status: dto.status ?? null, currency: dto.currency ?? null }
    : null;
}

export function mapProposal(dto: ChangeProposalDto): ChangeProposal {
  return {
    id: dto.id,
    status: oneOf(PROPOSAL_STATUSES, dto.status, 'PENDING'),
    purchaseOrderId: dto.purchase_order_id,
    purchaseOrder: mapOrderReference(dto.purchase_order),
    supplierId: dto.supplier_id,
    supplierName: dto.supplier_name ?? null,
    headerNote: dto.header_note ?? null,
    submittedAt: dto.submitted_at ?? null,
    originalTotalNet: numOrNull(dto.original_total_net),
    proposedTotalNet: numOrNull(dto.proposed_total_net),
    totalVariancePercent: numOrNull(dto.total_variance_percent),
    decidedBy: dto.decided_by ?? null,
    decidedAt: dto.decided_at ?? null,
    decisionReason: dto.decision_reason ?? null,
    confirmationId: dto.confirmation_id ?? null,
    lines: (dto.lines ?? []).map(mapProposalLine),
  };
}

function mapAsnLine(dto: AsnLineDto): AsnLine {
  return {
    id: dto.id,
    lineNumber: dto.line_number,
    purchaseOrderLineId: dto.purchase_order_line_id,
    itemSku: dto.item_sku ?? null,
    description: dto.description ?? null,
    uom: dto.uom ?? null,
    quantityShipped: num(dto.quantity_shipped),
    quantityReceived: num(dto.quantity_received),
    supplierLotNumber: dto.supplier_lot_number ?? null,
    productionDate: dto.production_date ?? null,
    lotExpiryDate: dto.lot_expiry_date ?? null,
    notes: dto.notes ?? null,
  };
}

function mapUnit(dto: AsnUnitDto, index: number): AsnUnit {
  return {
    id: dto.id ?? dto.sscc ?? String(index),
    sscc: dto.sscc,
    unitType: dto.unit_type,
    grossWeightKg: numOrNull(dto.gross_weight_kg),
    lines: (dto.lines ?? []).map((line) => ({
      asnLineId: line.asn_line_id ?? null,
      lineNumber: line.line_number ?? 0,
      quantity: num(line.quantity),
    })),
  };
}

export function mapAsn(dto: AsnDto): Asn {
  return {
    id: dto.id,
    asnNumber: dto.asn_number,
    status: dto.status as Asn['status'],
    purchaseOrderId: dto.purchase_order_id,
    purchaseOrderNumber: dto.purchase_order?.order_number ?? null,
    supplierId: dto.supplier_id,
    supplierName: dto.supplier_name ?? null,
    supplierDdtNumber: dto.supplier_ddt_number ?? null,
    supplierDdtDate: dto.supplier_ddt_date ?? null,
    shipDate: dto.ship_date ?? null,
    expectedArrivalDate: dto.expected_arrival_date ?? null,
    carrierName: dto.carrier_name ?? null,
    trackingNumber: dto.tracking_number ?? null,
    packagesCount: dto.packages_count ?? null,
    grossWeightKg: numOrNull(dto.gross_weight_kg),
    notes: dto.notes ?? null,
    submittedAt: dto.submitted_at ?? null,
    receivingStartedAt: dto.receiving_started_at ?? null,
    receivedAt: dto.received_at ?? null,
    cancelledAt: dto.cancelled_at ?? null,
    cancelReason: dto.cancel_reason ?? null,
    lastPurchaseReceiptId: dto.last_purchase_receipt_id ?? null,
    lines: (dto.lines ?? []).map(mapAsnLine),
    units: (dto.logistic_units ?? []).map(mapUnit),
  };
}

function mapReceivingLine(dto: ReceivingLineDto): ReceivingLine {
  return {
    asnLineId: dto.asn_line_id,
    lineNumber: dto.line_number,
    purchaseOrderLineId: dto.purchase_order_line_id,
    stockItemId: dto.stock_item_id ?? null,
    sku: dto.sku ?? null,
    description: dto.description ?? null,
    uom: dto.uom ?? null,
    quantityShipped: num(dto.quantity_shipped),
    quantityReceived: num(dto.quantity_received),
    quantityExpected: num(dto.quantity_expected),
    lotNumber: dto.lot_number ?? null,
    productionDate: dto.production_date ?? null,
    expirationDate: dto.expiration_date ?? null,
  };
}

export function mapReceiving(dto: ReceivingInfoDto): ReceivingInfo {
  return {
    asnId: dto.asn.id,
    asnNumber: dto.asn.asn_number,
    asnStatus: dto.asn.status as ReceivingInfo['asnStatus'],
    supplierDdtNumber: dto.asn.supplier_ddt_number ?? null,
    purchaseOrderId: dto.purchase_order.id,
    purchaseOrderNumber: dto.purchase_order.order_number ?? null,
    receivable: dto.receivable ?? false,
    logisticUnit: dto.logistic_unit ? { sscc: dto.logistic_unit.sscc, unitType: dto.logistic_unit.unit_type } : null,
    units: (dto.logistic_units ?? []).map(mapUnit),
    lines: (dto.lines ?? []).map(mapReceivingLine),
    receipt: {
      purchaseOrderId: dto.receipt.purchase_order_id,
      supplierDeliveryNoteRef: dto.receipt.supplier_delivery_note_ref ?? null,
      lines: (dto.receipt.lines ?? []).map((line) => ({
        purchaseOrderLineId: line.purchase_order_line_id,
        quantityReceived: num(line.quantity_received),
        lotNumber: line.lot_number ?? null,
        expirationDate: line.expiration_date ?? null,
      })),
    },
  };
}
