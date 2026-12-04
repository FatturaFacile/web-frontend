import { describe, expect, it } from 'vitest';
import { AsnDto, ChangeProposalDto, ProposalLineDto, ReceivingInfoDto } from './order-collaboration.dto';
import { mapAsn, mapProposal, mapReceiving } from './order-collaboration.mapper';

const proposalDto: ChangeProposalDto = {
  id: 'p-1',
  status: 'PENDING',
  purchase_order_id: 'po-1',
  purchase_order: { id: 'po-1', order_number: 'PO-2027-0012', status: 'sent', currency: 'EUR' },
  supplier_id: 's-1',
  supplier_name: 'ACME Srl',
  header_note: 'Raw material price update',
  submitted_at: '2027-06-10T08:00:00+00:00',
  original_total_net: '750.00',
  proposed_total_net: '830.00',
  total_variance_percent: '10.6667',
  decided_by: null,
  decided_at: null,
  decision_reason: null,
  confirmation_id: null,
  lines: [
    {
      id: 'l-1',
      purchase_order_line_id: 'pol-1',
      line_number: 1,
      description: 'Component 1',
      uom: 'PCS',
      original: { quantity: '100.0000', unit_price: '2.5000', delivery_date: '2027-07-01' },
      proposed: { quantity: '120.0000', unit_price: '2.7500', delivery_date: null },
      variance: { quantity_percent: '20.0000', price_percent: '10.0000', delivery_days: null },
      note: 'why',
    },
  ],
};

describe('order collaboration mapper', () => {
  it('maps a proposal with the original and the proposed value of every line', () => {
    const proposal = mapProposal(proposalDto);

    expect(proposal).toMatchObject({ status: 'PENDING', supplierName: 'ACME Srl', originalTotalNet: 750, proposedTotalNet: 830, totalVariancePercent: 10.6667 });
    expect(proposal.purchaseOrder).toEqual({ id: 'po-1', orderNumber: 'PO-2027-0012', status: 'sent', currency: 'EUR' });
    expect(proposal.lines[0].original).toEqual({ quantity: 100, unitPrice: 2.5, deliveryDate: '2027-07-01' });
    expect(proposal.lines[0].proposed).toEqual({ quantity: 120, unitPrice: 2.75, deliveryDate: null });
    expect(proposal.lines[0].variance).toEqual({ quantityPercent: 20, pricePercent: 10, deliveryDays: null });
  });

  it('keeps a value the supplier did not change as null, and tolerates a missing order reference', () => {
    const proposal = mapProposal({ ...proposalDto, purchase_order: undefined, lines: [{ ...(proposalDto.lines as ProposalLineDto[])[0], proposed: null, variance: null }] });

    expect(proposal.purchaseOrder).toBeNull();
    expect(proposal.lines[0].proposed).toEqual({ quantity: null, unitPrice: null, deliveryDate: null });
    expect(proposal.lines[0].variance.pricePercent).toBeNull();
  });

  it('reads an unknown status as pending rather than failing', () => {
    expect(mapProposal({ ...proposalDto, status: 'SOMETHING' }).status).toBe('PENDING');
  });

  it('maps a notice with its lots and logistic units', () => {
    const dto: AsnDto = {
      id: 'a-1',
      asn_number: 'ASN-2027-0001',
      status: 'SUBMITTED',
      purchase_order_id: 'po-1',
      purchase_order: { id: 'po-1', order_number: 'PO-1' },
      supplier_id: 's-1',
      supplier_name: 'ACME',
      supplier_ddt_number: 'DDT-15',
      supplier_ddt_date: '2027-06-10',
      ship_date: '2027-06-11',
      expected_arrival_date: '2027-06-14',
      carrier_name: 'Veloci',
      tracking_number: 'TRK',
      packages_count: 2,
      gross_weight_kg: '120.500',
      notes: null,
      submitted_at: null,
      receiving_started_at: null,
      received_at: null,
      cancelled_at: null,
      cancel_reason: null,
      last_purchase_receipt_id: null,
      lines: [
        { id: 'al-1', line_number: 1, purchase_order_line_id: 'pol-1', item_sku: 'AB-100', description: 'Part', uom: 'PCS', quantity_shipped: '60.0000', quantity_received: '0.0000', supplier_lot_number: 'LOT-77', production_date: '2027-06-01', lot_expiry_date: '2028-06-01', notes: null },
      ],
      logistic_units: [{ id: 'u-1', sscc: '306141410000000014', unit_type: 'pallet', gross_weight_kg: '100.000', lines: [{ asn_line_id: 'al-1', line_number: 1, quantity: '40.0000' }] }],
    };

    const asn = mapAsn(dto);

    expect(asn).toMatchObject({ asnNumber: 'ASN-2027-0001', purchaseOrderNumber: 'PO-1', grossWeightKg: 120.5, packagesCount: 2 });
    expect(asn.lines[0]).toMatchObject({ quantityShipped: 60, quantityReceived: 0, supplierLotNumber: 'LOT-77', lotExpiryDate: '2028-06-01' });
    expect(asn.units[0]).toMatchObject({ sscc: '306141410000000014', unitType: 'pallet', grossWeightKg: 100 });
    expect(asn.units[0].lines).toEqual([{ asnLineId: 'al-1', lineNumber: 1, quantity: 40 }]);
  });

  it('maps a notice without lines or units to empty lists', () => {
    const asn = mapAsn({ id: 'a-2', asn_number: 'ASN-2', status: 'CANCELLED', purchase_order_id: 'po-1', supplier_id: 's-1', supplier_ddt_number: null, supplier_ddt_date: null, ship_date: null, expected_arrival_date: null, carrier_name: null, tracking_number: null, packages_count: null, gross_weight_kg: null, notes: null, submitted_at: null, receiving_started_at: null, received_at: null, cancelled_at: null, cancel_reason: 'duplicate', last_purchase_receipt_id: null });

    expect(asn.lines).toEqual([]);
    expect(asn.units).toEqual([]);
    expect(asn.grossWeightKg).toBeNull();
    expect(asn.cancelReason).toBe('duplicate');
  });

  it('maps the receiving data of a pallet with the receipt ready for the goods receipt', () => {
    const dto: ReceivingInfoDto = {
      asn: { id: 'a-1', asn_number: 'ASN-1', status: 'SUBMITTED', supplier_ddt_number: 'DDT-15' },
      purchase_order: { id: 'po-1', order_number: 'PO-1', status: 'sent' },
      supplier_id: 's-1',
      receivable: true,
      logistic_unit: { sscc: '306141410000000014', unit_type: 'pallet' },
      logistic_units: null,
      lines: [{ asn_line_id: 'al-1', line_number: 1, purchase_order_line_id: 'pol-1', stock_item_id: 'it-1', sku: 'AB-100', description: 'Part', uom: 'PCS', quantity_shipped: '60', quantity_received: null, quantity_expected: '40', lot_number: 'LOT-77', production_date: null, expiration_date: '2028-06-01' }],
      receipt: { purchase_order_id: 'po-1', supplier_delivery_note_ref: 'DDT-15', lines: [{ purchase_order_line_id: 'pol-1', quantity_received: '40', lot_number: 'LOT-77', expiration_date: '2028-06-01' }] },
    };

    const info = mapReceiving(dto);

    expect(info).toMatchObject({ asnId: 'a-1', receivable: true, purchaseOrderNumber: 'PO-1', logisticUnit: { sscc: '306141410000000014' } });
    expect(info.lines[0]).toMatchObject({ quantityExpected: 40, quantityReceived: 0, lotNumber: 'LOT-77' });
    expect(info.receipt).toMatchObject({ supplierDeliveryNoteRef: 'DDT-15', lines: [{ purchaseOrderLineId: 'pol-1', quantityReceived: 40 }] });
    expect(info.units).toEqual([]);
  });
});
