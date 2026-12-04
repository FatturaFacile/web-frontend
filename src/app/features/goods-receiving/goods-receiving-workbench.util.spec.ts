import { describe, expect, it } from 'vitest';
import { poLine, poResult, receipt, receiptLine } from './goods-receiving.testing';
import {
  buildPayload,
  classifyScanInput,
  findDuplicates,
  linesFromLookup,
  linesFromReceipt,
  lineTolerance,
  newTrackingDraft,
  parseSerials,
  serialRows,
  validateTracking,
  validateWorkbench,
  WorkbenchHeader,
  WorkbenchLine,
} from './goods-receiving-workbench.util';

const header = (patch: Partial<WorkbenchHeader> = {}): WorkbenchHeader => ({
  purchaseOrderId: 'po-1',
  warehouseId: 'w1',
  supplierDdtNumber: ' DDT-9 ',
  supplierDdtDate: '2026-12-01',
  physicalArrivalDate: '2026-12-04',
  carrierName: '',
  trackingNumber: '',
  packageCount: 2,
  packageCondition: 'intact',
  packageConditionNotes: '',
  notes: '',
  ...patch,
});

const line = (patch: Partial<WorkbenchLine> = {}): WorkbenchLine => ({
  ...linesFromLookup(poResult())[0],
  receivedQuantity: 10,
  ...patch,
});

describe('classifyScanInput', () => {
  const burst = (count: number, step: number): number[] => Array.from({ length: count }, (_, index) => index * step);

  it('treats a fast burst of keys as a scan', () => {
    expect(classifyScanInput(burst(12, 10), 'PO-20260001')).toBe('barcode');
  });

  it('treats slow typing as a query', () => {
    expect(classifyScanInput(burst(12, 180), 'PO-20260001')).toBe('query');
  });

  it('treats a short text as a query even when it is typed fast', () => {
    expect(classifyScanInput(burst(4, 5), 'PO-1')).toBe('query');
  });

  it('treats a pasted text without key timings as a query', () => {
    expect(classifyScanInput([], 'PO-20260001')).toBe('query');
  });
});

describe('serial numbers', () => {
  it('splits pasted text on lines, commas and semicolons and drops the empty entries', () => {
    expect(parseSerials('A1\r\nA2, A3;;\n  A4  \n')).toEqual(['A1', 'A2', 'A3', 'A4']);
  });

  it('finds the repeated values', () => {
    expect(findDuplicates(['A', 'B', 'A', '', '', 'C', 'B'])).toEqual(['A', 'B']);
  });

  it('builds one row of quantity 1 per serial number with the common data', () => {
    const template = newTrackingDraft({ lotNumber: 'L1', expirationDate: '2027-01-31', storageLocationId: 'bin-1' });
    const rows = serialRows(['S1', 'S2'], template);
    expect(rows.map((row) => row.serialNumber)).toEqual(['S1', 'S2']);
    expect(rows.every((row) => row.quantity === 1 && row.lotNumber === 'L1' && row.storageLocationId === 'bin-1')).toBe(true);
    expect(new Set(rows.map((row) => row.key)).size).toBe(2);
  });
});

describe('linesFromLookup', () => {
  it('opens every order line with nothing received', () => {
    const [first] = linesFromLookup(poResult({ lines: [poLine({ received_quantity: 30, remaining_quantity: 70 })] }));
    expect(first).toMatchObject({
      purchaseOrderLineId: 'pol-1',
      orderedQuantity: 100,
      previouslyReceivedQuantity: 30,
      remainingQuantity: 70,
      receivedQuantity: 0,
      overPct: 5,
      underPct: 10,
      mode: 'block_require_buyer_approval',
    });
  });
});

describe('linesFromReceipt', () => {
  it('keeps the saved quantities and adds the order lines left empty', () => {
    const order = poResult({ lines: [poLine(), poLine({ purchase_order_line_id: 'pol-2', line_number: 2, sku: 'SKU-2' })] });
    const lines = linesFromReceipt(receipt(), order);
    expect(lines.map((entry) => entry.purchaseOrderLineId)).toEqual(['pol-1', 'pol-2']);
    expect(lines[0].receivedQuantity).toBe(100);
    expect(lines[1].receivedQuantity).toBe(0);
  });

  it('restores the tracking rows of a saved line', () => {
    const saved = receipt({
      lines: [
        receiptLine({
          tracking_requirements: { lot_required: true, serial_required: false, expiry_required: true },
          tracking: [{ lot_number: 'L1', serial_number: null, expiration_date: '2027-01-31', manufacturing_date: null, quantity: 100, storage_location_id: null }],
        }),
      ],
    });
    const [restored] = linesFromReceipt(saved);
    expect(restored.trackingRows).toHaveLength(1);
    expect(restored.trackingRows[0]).toMatchObject({ lotNumber: 'L1', expirationDate: '2027-01-31', quantity: 100 });
  });
});

describe('lineTolerance', () => {
  it('uses the tolerance of the line', () => {
    expect(lineTolerance(line({ receivedQuantity: 110 })).status).toBe('over_tolerance_blocked');
    expect(lineTolerance(line({ receivedQuantity: 104 })).status).toBe('within_tolerance');
  });
});

describe('validateTracking', () => {
  const lot = { lot_required: true, serial_required: false, expiry_required: true };
  const serial = { lot_required: false, serial_required: true, expiry_required: false };

  it('asks nothing of an item without tracking', () => {
    expect(validateTracking(line())).toEqual([]);
  });

  it('asks nothing when nothing is accepted', () => {
    expect(validateTracking(line({ requirements: lot, receivedQuantity: 5, rejectedQuantity: 5 }))).toEqual([]);
  });

  it('wants the lot quantities to add up to the accepted quantity, with lot and expiry on every row', () => {
    const rows = [newTrackingDraft({ lotNumber: 'L1', expirationDate: '2027-01-31', quantity: 4 }), newTrackingDraft({ lotNumber: '', quantity: 4 })];
    const keys = validateTracking(line({ requirements: lot, receivedQuantity: 10, trackingRows: rows })).map((issue) => issue.key);
    expect(keys).toEqual(['GR.VALIDATION.trackingQuantityMismatch', 'GR.VALIDATION.lotRequired', 'GR.VALIDATION.expiryRequired']);
  });

  it('accepts lots that add up', () => {
    const rows = [
      newTrackingDraft({ lotNumber: 'L1', expirationDate: '2027-01-31', quantity: 6 }),
      newTrackingDraft({ lotNumber: 'L2', expirationDate: '2027-02-28', quantity: 4 }),
    ];
    expect(validateTracking(line({ requirements: lot, receivedQuantity: 10, trackingRows: rows }))).toEqual([]);
  });

  it('wants one serial row per accepted unit and flags the duplicates', () => {
    const rows = serialRows(['S1', 'S2', 'S2']);
    const issues = validateTracking(line({ requirements: serial, receivedQuantity: 4, trackingRows: rows }));
    expect(issues.map((issue) => issue.key)).toEqual(['GR.VALIDATION.serialCountMismatch', 'GR.VALIDATION.serialDuplicate']);
    expect(issues[0].params).toMatchObject({ expected: 4, actual: 3 });
    expect(issues[1].params['serials']).toBe('S2');
  });

  it('accepts distinct serial numbers in the right number', () => {
    const rows = serialRows(['S1', 'S2', 'S3']);
    expect(validateTracking(line({ requirements: serial, receivedQuantity: 3, trackingRows: rows }))).toEqual([]);
  });
});

describe('validateWorkbench', () => {
  it('passes a complete receipt', () => {
    expect(validateWorkbench(header(), [line()])).toEqual([]);
  });

  it('wants an order, a warehouse and something received', () => {
    const keys = validateWorkbench(header({ purchaseOrderId: null, warehouseId: null }), [line({ receivedQuantity: 0 })]).map((issue) => issue.key);
    expect(keys).toEqual(['GR.VALIDATION.orderRequired', 'GR.VALIDATION.warehouseRequired', 'GR.VALIDATION.noLines']);
  });

  it('wants notes when the packaging is not intact', () => {
    const damaged = header({ packageCondition: 'damaged' });
    expect(validateWorkbench(damaged, [line()]).map((issue) => issue.key)).toEqual(['GR.VALIDATION.packageNotesRequired']);
    expect(validateWorkbench({ ...damaged, packageConditionNotes: 'Crushed corner' }, [line()])).toEqual([]);
  });

  it('refuses more rejected than received', () => {
    const issues = validateWorkbench(header(), [line({ receivedQuantity: 5, rejectedQuantity: 6 })]);
    expect(issues.map((issue) => issue.key)).toEqual(['GR.VALIDATION.rejectedExceedsReceived']);
    expect(issues[0].purchaseOrderLineId).toBe('pol-1');
  });

  it('ignores the lines where nothing is received', () => {
    const untouched = line({ purchaseOrderLineId: 'pol-9', receivedQuantity: 0, requirements: { lot_required: true, serial_required: false, expiry_required: false } });
    expect(validateWorkbench(header(), [line(), untouched])).toEqual([]);
  });

  it('flags a serial number that arrives twice on different lines of the same item', () => {
    const serial = { lot_required: false, serial_required: true, expiry_required: false };
    const first = line({ requirements: serial, receivedQuantity: 1, trackingRows: serialRows(['S1']) });
    const second = line({ purchaseOrderLineId: 'pol-2', lineNumber: 2, requirements: serial, receivedQuantity: 1, trackingRows: serialRows(['S1']) });
    const keys = validateWorkbench(header(), [first, second]).map((issue) => issue.key);
    expect(keys).toEqual(['GR.VALIDATION.serialDuplicate']);
  });
});

describe('buildPayload', () => {
  it('sends only the lines with something received and trims the text', () => {
    const untouched = line({ purchaseOrderLineId: 'pol-9', receivedQuantity: 0 });
    const payload = buildPayload(header(), [line({ receivedQuantity: 10, rejectedQuantity: 2, isFinalDelivery: true, destinationLocationId: 'loc-1' }), untouched]);

    expect(payload).toMatchObject({
      purchase_order_id: 'po-1',
      warehouse_id: 'w1',
      supplier_ddt_number: 'DDT-9',
      supplier_ddt_date: '2026-12-01',
      physical_arrival_date: '2026-12-04',
      carrier_name: null,
      tracking_number: null,
      package_count: 2,
      package_condition: 'intact',
      package_condition_notes: null,
      notes: null,
    });
    expect(payload.lines).toEqual([
      {
        purchase_order_line_id: 'pol-1',
        received_quantity: 10,
        rejected_quantity: 2,
        is_final_delivery: true,
        destination_location_id: 'loc-1',
        notes: null,
        tracking: [],
      },
    ]);
  });

  it('sends the lot rows of a lot item and one unit per serial row', () => {
    const lot = line({
      requirements: { lot_required: true, serial_required: false, expiry_required: true },
      receivedQuantity: 10,
      trackingRows: [newTrackingDraft({ lotNumber: 'L1', expirationDate: '2027-01-31', quantity: 10, storageLocationId: 'bin-1' })],
    });
    const serial = line({
      purchaseOrderLineId: 'pol-2',
      requirements: { lot_required: false, serial_required: true, expiry_required: false },
      receivedQuantity: 2,
      trackingRows: serialRows(['S1', 'S2']),
    });
    const payload = buildPayload(header(), [lot, serial]);

    expect(payload.lines[0].tracking).toEqual([
      { lot_number: 'L1', serial_number: null, expiration_date: '2027-01-31', manufacturing_date: null, quantity: 10, storage_location_id: 'bin-1' },
    ]);
    expect(payload.lines[1].tracking.map((row) => [row.serial_number, row.quantity])).toEqual([
      ['S1', 1],
      ['S2', 1],
    ]);
  });
});
