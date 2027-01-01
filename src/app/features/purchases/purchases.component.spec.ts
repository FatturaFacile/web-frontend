import { ComponentFixture, TestBed } from '@angular/core/testing';
import { HttpErrorResponse, provideHttpClient } from '@angular/common/http';
import { provideHttpClientTesting } from '@angular/common/http/testing';
import { provideRouter } from '@angular/router';
import { of, throwError } from 'rxjs';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { NzMessageService } from 'ng-zorro-antd/message';
import { NzModalRef } from 'ng-zorro-antd/modal';
import { provideNzIcons } from 'ng-zorro-antd/icon';
import { en_US, provideNzI18n } from 'ng-zorro-antd/i18n';
import { provideNzDateFnsAdapter } from 'ng-zorro-antd/core/time';
import { icons } from '../../icons-provider';
import {
  AuthStore,
  GoodsReceipt,
  ProcurementApiService,
  PurchaseOrder,
  PurchaseOrderStatus,
  SupplierInvoice,
  SupplierInvoiceLine,
  ThreeWayMatchLog,
  TranslateService,
} from '@core';
import { ParsedQrBill } from '@core/models/swiss-qr-bill.model';
import { PurchaseOrderFulfilmentApiService } from '@data-access/procurement/purchase-order-fulfilment-api.service';
import { PricingPreview } from '@domain/procurement/purchase-order-fulfilment.models';
import { PurchasesComponent } from './purchases.component';

describe('PurchasesComponent', () => {
  let fixture: ComponentFixture<PurchasesComponent>;
  let component: PurchasesComponent;
  let procurementApiMock: Partial<ProcurementApiService>;
  let fulfilmentApiMock: Partial<PurchaseOrderFulfilmentApiService>;
  let messageMock: Partial<NzMessageService>;
  let authStoreMock: {
    activeJurisdiction: ReturnType<typeof vi.fn>;
    activeCurrency: ReturnType<typeof vi.fn>;
  };

  const mockOrder: PurchaseOrder = {
    id: 'po-1',
    po_number: 'PO-2026-0001',
    supplier_id: 'sup-1',
    status: 'sent',
    order_type: 'standard',
    order_date: '2026-11-09',
    expected_delivery_date: '2026-11-30',
    currency: 'EUR',
    exchange_rate: '1.000000',
    net_amount: '1000.00',
    tax_amount: '220.00',
    total_amount: '1220.00',
    is_budget_encumbered: false,
    budget_committed_amount: '0.00',
    is_locked: false,
    supplier: { id: 'sup-1', supplier_code: 'SUP-1', company_name: 'Acme Supplies' },
    lines: [
      {
        id: 'line-1',
        line_number: 1,
        description: 'Material X',
        quantity_ordered: '10.0000',
        quantity_received: '0.0000',
        quantity_returned: '0.0000',
        quantity_invoiced: '0.0000',
        uom: 'PZ',
        unit_price: '100.0000',
        tax_rate: '22.00',
        line_net_amount: '1000.00',
        line_tax_amount: '220.00',
        line_total_amount: '1220.00',
        is_closed: false,
      },
    ],
  };

  const mockReceipt: GoodsReceipt = {
    id: 'grn-1',
    receipt_number: 'GRN-2026-0001',
    purchase_order_id: 'po-1',
    supplier_delivery_note_ref: 'DDT-991',
    received_date: '2026-11-09',
    inspection_status: 'pending',
    inspection_required: true,
    lines: [
      {
        id: 'grn-line-1',
        purchase_order_line_id: 'line-1',
        quantity_received: '10.0000',
        quantity_accepted: '10.0000',
        quantity_rejected: '0.0000',
        quantity_released: '0.0000',
        quantity_returned: '0.0000',
        inspection_status: 'pending',
      },
    ],
  };

  const mockMatch: ThreeWayMatchLog = {
    id: 'twm-1',
    purchase_order_id: 'po-1',
    purchase_receipt_id: 'grn-1',
    passive_invoice_id: 'si-1',
    match_status: 'price_variance',
    po_total_amount: 1220,
    grn_total_amount: 1220,
    invoice_total_amount: 1270,
    variance_amount: 50,
    variance_percentage: 4.1,
    evaluated_at: '2026-11-09T10:00:00Z',
  };

  const mockInvoice: SupplierInvoice = {
    id: 'si-1',
    invoice_number: 'FAT-2026-88',
    supplier_id: 'sup-1',
    date: '2026-11-09',
    due_date: '2026-12-09',
    currency: 'EUR',
    total_amount: '1281.00',
    payment_status: 'unpaid',
    approval_status: 'not_required',
  };

  const mockInvoiceLine: SupplierInvoiceLine = {
    id: 'sil-1',
    passive_invoice_id: 'si-1',
    line_number: 1,
    description: 'Cloud Hosting',
    quantity: '1.0000',
    unit_price: '1000.0000',
    line_total: '1000.00',
    tax_rate: '22.00',
    cost_account_id: null,
    competence_start_date: '2026-01-01',
    competence_end_date: '2026-12-31',
  };

  const mockPricingPreview: PricingPreview = {
    discount_cascade: [10, 5],
    effective_discount_percent: '14.50',
    net_unit_price: '85.50',
    line_net_amount: '855.00',
    line_tax_amount: '188.10',
    line_total_amount: '1043.10',
    quantity_base: '10.0000',
    net_price_per_base_unit: '85.5000',
    line_net_amount_company_currency: '855.00',
  };

  const futureDate = (): Date => {
    const d = new Date();
    d.setDate(d.getDate() + 14);
    return d;
  };

  beforeEach(() => {
    procurementApiMock = {
      getSuppliers: vi
        .fn()
        .mockReturnValue(of({ data: [{ id: 'sup-1', supplier_code: 'SUP-1', company_name: 'Acme Supplies' }] })),
      getPurchaseOrders: vi.fn().mockReturnValue(of({ data: [mockOrder], meta: { total: 1 } })),
      getPurchaseOrder: vi.fn().mockReturnValue(of({ data: mockOrder })),
      createPurchaseOrder: vi.fn().mockReturnValue(of({ data: mockOrder })),
      submitApproval: vi.fn().mockReturnValue(of({ data: { ...mockOrder, status: 'pending_approval' } })),
      approvePurchaseOrder: vi.fn().mockReturnValue(of({ data: { ...mockOrder, status: 'approved' } })),
      rejectPurchaseOrder: vi.fn().mockReturnValue(of({ data: { ...mockOrder, status: 'rejected' } })),
      sendPurchaseOrder: vi.fn().mockReturnValue(of({ data: { ...mockOrder, status: 'sent' } })),
      cancelPurchaseOrder: vi.fn().mockReturnValue(of({ data: { ...mockOrder, status: 'cancelled' } })),
      closePurchaseOrder: vi.fn().mockReturnValue(of({ data: { ...mockOrder, status: 'closed' } })),
      reopenPurchaseOrder: vi.fn().mockReturnValue(of({ data: { ...mockOrder, status: 'received' } })),
      getGoodsReceipts: vi.fn().mockReturnValue(of({ data: [mockReceipt], meta: { total: 1 } })),
      getGoodsReceipt: vi.fn().mockReturnValue(of({ data: mockReceipt })),
      processGoodsReceipt: vi.fn().mockReturnValue(of({ data: mockReceipt })),
      inspectGoodsReceipt: vi.fn().mockReturnValue(of({ data: mockReceipt })),
      getThreeWayMatches: vi.fn().mockReturnValue(of({ data: [mockMatch], meta: { total: 1 } })),
      executeThreeWayMatch: vi.fn().mockReturnValue(of({ data: mockMatch })),
      approveThreeWayMatchVariance: vi.fn().mockReturnValue(of({ data: { ...mockMatch, match_status: 'matched' } })),
      getSupplierInvoices: vi.fn().mockReturnValue(of({ data: [mockInvoice], meta: { total: 1 } })),
      markSupplierInvoicePaid: vi.fn().mockReturnValue(of({ data: { ...mockInvoice, payment_status: 'paid' } })),
      submitSupplierInvoiceApproval: vi.fn().mockReturnValue(of({ data: { invoice_id: 'si-1', approval_status: 'pending' } })),
      approveSupplierInvoice: vi.fn().mockReturnValue(of({ data: { invoice_id: 'si-1', approval_status: 'approved' } })),
      rejectSupplierInvoice: vi.fn().mockReturnValue(of({ data: { invoice_id: 'si-1', approval_status: 'rejected' } })),
      generateIntegrationInvoice: vi.fn().mockReturnValue(of({ data: { id: 'td17-1' } })),
      getSupplierInvoiceLines: vi.fn().mockReturnValue(of({ data: [mockInvoiceLine] })),
      updateSupplierInvoiceLineCompetence: vi.fn().mockReturnValue(of({ data: mockInvoiceLine })),
      scanPassiveInvoiceQrBill: vi.fn().mockReturnValue(of({ data: mockInvoice })),
      receivePassiveInvoiceXml: vi
        .fn()
        .mockReturnValue(of({ data: [{ duplicate: false, invoice: mockInvoice }, { duplicate: true, invoice: mockInvoice }] })),
    };

    fulfilmentApiMock = {
      pricingPreview: vi.fn().mockReturnValue(of(mockPricingPreview)),
    };

    messageMock = {
      success: vi.fn(),
      error: vi.fn(),
      info: vi.fn(),
      warning: vi.fn(),
    };

    authStoreMock = {
      activeJurisdiction: vi.fn().mockReturnValue('IT'),
      activeCurrency: vi.fn().mockReturnValue('EUR'),
    };

    TestBed.configureTestingModule({
      imports: [PurchasesComponent],
      providers: [
        provideRouter([]),
        provideHttpClient(),
        provideHttpClientTesting(),
        provideNzIcons(icons),
        provideNzI18n(en_US),
        provideNzDateFnsAdapter(),
        { provide: ProcurementApiService, useValue: procurementApiMock },
        { provide: PurchaseOrderFulfilmentApiService, useValue: fulfilmentApiMock },
        { provide: NzMessageService, useValue: messageMock },
        { provide: AuthStore, useValue: authStoreMock },
      ],
    });

    fixture = TestBed.createComponent(PurchasesComponent);
    component = fixture.componentInstance;
    vi.spyOn(
      (component as unknown as { modal: { confirm: (opts: { nzOnOk?: () => void }) => NzModalRef } }).modal,
      'confirm',
    ).mockImplementation((config) => {
      config.nzOnOk?.();
      return {} as NzModalRef;
    });
    fixture.detectChanges();
  });

  /** The grids load through a debounced stream: lets the pending requests settle. */
  const settle = (ms = 20) => new Promise((resolve) => setTimeout(resolve, ms));

  it('creates the component and loads initial procurement data', async () => {
    await settle();
    expect(component).toBeTruthy();
    expect(procurementApiMock.getSuppliers).toHaveBeenCalled();
    expect(procurementApiMock.getPurchaseOrders).toHaveBeenCalled();
    expect(procurementApiMock.getGoodsReceipts).toHaveBeenCalled();
    expect(procurementApiMock.getThreeWayMatches).toHaveBeenCalled();
    expect(procurementApiMock.getSupplierInvoices).toHaveBeenCalled();
    expect(component['orderGrid'].items()).toHaveLength(1);
    expect(component['receiptGrid'].items()).toHaveLength(1);
    expect(component.supplierName(mockOrder)).toBe('Acme Supplies');
  });

  it('handles supplier load errors and empty responses gracefully', () => {
    (procurementApiMock.getSuppliers as ReturnType<typeof vi.fn>).mockReturnValueOnce(
      of({ data: undefined as unknown as [] }),
    );
    component.loadSuppliers();
    expect(component.suppliers()).toEqual([]);

    component.suppliers.set([{ id: 'sup-1', supplier_code: 'SUP-1', company_name: 'Acme Supplies' }]);
    (procurementApiMock.getSuppliers as ReturnType<typeof vi.fn>).mockReturnValueOnce(
      throwError(() => new Error('Network error')),
    );
    component.loadSuppliers();
    expect(component.suppliers()).toEqual([]);
  });

  it('resolves supplier names from order, map, or fallback id', () => {
    expect(component.supplierName(mockOrder)).toBe('Acme Supplies');
    expect(component.supplierName({ ...mockOrder, supplier: undefined, supplier_id: 'sup-1' })).toBe('Acme Supplies');
    expect(component.supplierName({ ...mockOrder, supplier: undefined, supplier_id: 'sup-unknown' })).toBe('sup-unknown');
  });

  it('points the calculated columns at the columns the API knows and invokes column getters', () => {
    const orderCols = component['orderColumns']();
    const orderSupplier = orderCols.find((column) => column.key === 'supplier');
    expect(orderSupplier?.valueGetter?.(mockOrder)).toBe('Acme Supplies');

    const orderType = orderCols.find((column) => column.key === 'order_type');
    expect(orderType?.valueGetter?.(mockOrder)).toBeTruthy();
    expect(orderType?.valueGetter?.({ ...mockOrder, order_type: undefined } as never)).toBeTruthy();
    expect(orderType?.valueLabel?.('')).toBeTruthy();

    const status = orderCols.find((column) => column.key === 'status');
    expect(status?.valueGetter?.(mockOrder)).toBe(component.statusLabel('sent'));
    expect(status?.valueLabel?.('sent')).toBe(component.statusLabel('sent'));

    const receiptCols = component['receiptColumns']();
    const receiptLines = receiptCols.find((column) => column.key === 'lines');
    expect(receiptLines?.serverKey).toBe('lines_count');
    expect(receiptLines?.valueGetter?.(mockReceipt)).toBe(1);
    expect(receiptLines?.valueGetter?.({ ...mockReceipt, lines: undefined })).toBe(0);

    const matchCols = component['matchColumns']();
    const matchPo = matchCols.find((column) => column.key === 'po_number');
    expect(matchPo?.serverKey).toBe('purchaseOrder.po_number');
    expect(matchPo?.valueGetter?.({ ...mockMatch, po_number: 'PO-99' })).toBe('PO-99');
    expect(matchPo?.valueGetter?.({ ...mockMatch, po_number: undefined })).toBe('po-1');

    const matchStatus = matchCols.find((column) => column.key === 'match_status');
    expect(matchStatus?.valueGetter?.(mockMatch)).toBeTruthy();
    expect(matchStatus?.valueLabel?.('matched')).toBeTruthy();

    const invoiceCols = component['invoiceColumns']();
    const supplier = invoiceCols.find((column) => column.key === 'supplier');
    expect(supplier?.serverKey).toBe('supplier.name');
    expect(supplier?.valueGetter?.(mockInvoice)).toBe('Acme Supplies');

    const payment = invoiceCols.find((column) => column.key === 'payment_status');
    expect(payment?.valueGetter?.(mockInvoice)).toBeTruthy();
    expect(payment?.valueGetter?.({ ...mockInvoice, payment_status: undefined as unknown as 'unpaid' })).toBeTruthy();
    expect(payment?.valueLabel?.('')).toBeTruthy();

    const approval = invoiceCols.find((column) => column.key === 'approval_status');
    expect(approval?.valueGetter?.(mockInvoice)).toBe(component.approvalLabel('not_required'));
    expect(approval?.valueGetter?.({ ...mockInvoice, approval_status: undefined })).toBe(component.approvalLabel(undefined));
    expect(approval?.valueLabel?.('approved')).toBe(component.approvalLabel('approved'));
  });

  it('computes KPI counters from grid status value lists', () => {
    vi.spyOn(component['orderGrid'], 'loadValues').mockReturnValue(
      of([
        { value: 'pending_approval', count: 4 },
        { value: 'sent', count: 2 },
        { value: null, count: 1 },
      ]),
    );
    vi.spyOn(component['matchGrid'], 'loadValues').mockReturnValue(
      of([
        { value: 'price_variance', count: 3 },
        { value: 'discrepancy', count: 2 },
        { value: 'matched', count: 5 },
      ]),
    );
    vi.spyOn(component['invoiceGrid'], 'loadValues').mockReturnValue(
      of([
        { value: 'match_blocked', count: 7 },
        { value: 'approved', count: 10 },
      ]),
    );

    component.loadOrders();

    expect(component.pendingApprovalCount()).toBe(4);
    expect(component.openMatchVarianceCount()).toBe(5);
    expect(component.blockedInvoiceCount()).toBe(7);
  });

  it('filters orders by the current statuses and supplier', async () => {
    component.onStatusChange('partially_received');
    component.onSupplierChange('sup-1');
    expect(component.selectedStatus()).toBe('partially_received');
    expect(component.selectedSupplier()).toBe('sup-1');
    await settle(400);
    expect(procurementApiMock.getPurchaseOrders).toHaveBeenLastCalledWith(
      expect.objectContaining({ status: 'partially_received', supplier_id: 'sup-1' }),
    );
    expect(component['orderStatuses']).toContain('sent');
    expect(component['orderStatuses']).not.toContain('ordered' as never);
  });

  it('offers the actions that match the order status (receive, dispatch, confirm, cancel)', () => {
    expect(component.canReceive({ ...mockOrder, status: 'sent' })).toBe(true);
    expect(component.canReceive({ ...mockOrder, status: 'confirmed' })).toBe(true);
    expect(component.canReceive({ ...mockOrder, status: 'partially_received' })).toBe(true);
    expect(component.canReceive({ ...mockOrder, status: 'approved' })).toBe(false);
    expect(component.canReceive({ ...mockOrder, status: 'received' })).toBe(false);

    expect(component.canDispatch({ ...mockOrder, status: 'approved' })).toBe(true);
    expect(component.canDispatch({ ...mockOrder, status: 'sent' })).toBe(true);
    expect(component.canDispatch({ ...mockOrder, status: 'confirmed' })).toBe(true);
    expect(component.canDispatch({ ...mockOrder, status: 'draft' })).toBe(false);

    expect(component.canConfirm({ ...mockOrder, status: 'sent' })).toBe(true);
    expect(component.canConfirm({ ...mockOrder, status: 'confirmed' })).toBe(true);
    expect(component.canConfirm({ ...mockOrder, status: 'approved' })).toBe(false);

    expect(component.canCancel({ ...mockOrder, status: 'draft' })).toBe(true);
    expect(component.canCancel({ ...mockOrder, status: 'received' })).toBe(false);
  });

  it('submits, approves, rejects, sends, cancels, closes and reopens an order', () => {
    component.submitApproval(mockOrder);
    expect(procurementApiMock.submitApproval).toHaveBeenCalledWith('po-1');
    expect(messageMock.success).toHaveBeenCalled();

    component.approve(mockOrder);
    expect(procurementApiMock.approvePurchaseOrder).toHaveBeenCalledWith('po-1');

    component.reject(mockOrder);
    component.confirmReason();
    expect(procurementApiMock.rejectPurchaseOrder).not.toHaveBeenCalled();

    component.reasonText.set('Price above budget');
    component.confirmReason();
    expect(procurementApiMock.rejectPurchaseOrder).toHaveBeenCalledWith('po-1', 'Price above budget');
    expect(component.reasonRequest()).toBeNull();

    component.sendToSupplier(mockOrder);
    expect(procurementApiMock.sendPurchaseOrder).toHaveBeenCalledWith('po-1');

    component.cancelOrder(mockOrder);
    expect(procurementApiMock.cancelPurchaseOrder).toHaveBeenCalledWith('po-1');

    component.closeOrder({ ...mockOrder, status: 'received' });
    expect(procurementApiMock.closePurchaseOrder).toHaveBeenCalledWith('po-1');

    component.reopenOrder({ ...mockOrder, status: 'closed' });
    expect(procurementApiMock.reopenPurchaseOrder).toHaveBeenCalledWith('po-1');
  });

  it('shows API error or generic fallback when order actions fail', () => {
    (procurementApiMock.submitApproval as ReturnType<typeof vi.fn>).mockReturnValueOnce(
      throwError(() => new HttpErrorResponse({ status: 422, error: { message: 'Cannot submit' } })),
    );
    component.submitApproval(mockOrder);
    expect(messageMock.error).toHaveBeenCalledWith('Cannot submit');

    (procurementApiMock.approvePurchaseOrder as ReturnType<typeof vi.fn>).mockReturnValueOnce(
      throwError(() => new Error('')),
    );
    component.approve(mockOrder);
    expect(messageMock.error).toHaveBeenCalled();
  });

  it('opens dispatch modal and confirmation drawer (with success and error)', () => {
    component.openDispatch(mockOrder);
    expect(component.dispatchOrder()).toBe(mockOrder);
    expect(component.dispatchVisible()).toBe(true);

    component.openConfirmation(mockOrder);
    expect(procurementApiMock.getPurchaseOrder).toHaveBeenCalledWith('po-1');
    expect(component.confirmationOrder()).toBe(mockOrder);
    expect(component.confirmationVisible()).toBe(true);

    (procurementApiMock.getPurchaseOrder as ReturnType<typeof vi.fn>).mockReturnValueOnce(
      throwError(() => new HttpErrorResponse({ status: 500, error: { message: 'Load failed' } })),
    );
    component.openConfirmation(mockOrder);
    expect(messageMock.error).toHaveBeenCalledWith('Load failed');

    (procurementApiMock.getPurchaseOrder as ReturnType<typeof vi.fn>).mockReturnValueOnce(
      throwError(() => new Error('')),
    );
    component.openConfirmation(mockOrder);
    expect(messageMock.error).toHaveBeenCalled();
  });

  it('previews pricing for valid discount cascades and handles invalid/error cases', () => {
    component.openCreateModal();
    component.orderForm.patchValue({
      quantity: 10,
      unit_price: 100,
      tax_rate: 22,
      uom_conversion_factor: 2,
      discount_cascade: 'invalid-cascade',
    });
    component.previewPricing();
    expect(fulfilmentApiMock.pricingPreview).not.toHaveBeenCalled();

    component.orderForm.patchValue({ discount_cascade: '10 5' });
    component.previewPricing();
    expect(fulfilmentApiMock.pricingPreview).toHaveBeenCalledWith({
      quantity: 10,
      unit_price: 100,
      discount_cascade: [10, 5],
      uom_conversion_factor: 2,
      tax_rate: 22,
    });
    expect(component.pricingPreview()).toEqual(mockPricingPreview);
    expect(component.pricingPreviewBusy()).toBe(false);

    (fulfilmentApiMock.pricingPreview as ReturnType<typeof vi.fn>).mockReturnValueOnce(
      throwError(() => new HttpErrorResponse({ status: 400, error: { message: 'Bad pricing' } })),
    );
    component.previewPricing();
    expect(component.pricingPreviewBusy()).toBe(false);
    expect(messageMock.error).toHaveBeenCalledWith('Bad pricing');

    (fulfilmentApiMock.pricingPreview as ReturnType<typeof vi.fn>).mockReturnValueOnce(
      throwError(() => new Error('')),
    );
    component.previewPricing();
    expect(messageMock.error).toHaveBeenCalled();
  });

  it('defaults currency and tax rate for CH/CHF in create modal and validates cascade', () => {
    authStoreMock.activeCurrency.mockReturnValue('CHF');
    authStoreMock.activeJurisdiction.mockReturnValue('CH');

    component.openCreateModal();
    expect(component.orderForm.controls.currency.value).toBe('CHF');
    expect(component.orderForm.controls.tax_rate.value).toBe(8.1);

    component.orderForm.controls.discount_cascade.setValue('10 20 30 40 50 60 70');
    expect(component.orderForm.controls.discount_cascade.hasError('cascade')).toBe(true);

    component.orderForm.controls.discount_cascade.setValue('10 5');
    expect(component.orderForm.controls.discount_cascade.valid).toBe(true);
  });

  it('creates a purchase order with trimmed UOM and cascade, and handles API errors', () => {
    const deliveryDate = futureDate();
    const expectedIso = `${deliveryDate.getFullYear()}-${String(deliveryDate.getMonth() + 1).padStart(2, '0')}-${String(deliveryDate.getDate()).padStart(2, '0')}`;

    component.openCreateModal();
    component.orderForm.patchValue({
      supplier_id: 'sup-1',
      currency: 'EUR',
      expected_delivery_date: deliveryDate,
      item_description: 'Widget A',
      quantity: 5,
      unit_price: 20,
      tax_rate: 22,
      uom: ' BOX ',
      base_uom: ' PZ ',
      uom_conversion_factor: 12,
      discount_cascade: '10 5',
    });

    component.submitCreateOrder();
    expect(procurementApiMock.createPurchaseOrder).toHaveBeenCalledWith(
      expect.objectContaining({
        supplier_id: 'sup-1',
        expected_delivery_date: expectedIso,
        lines: [
          {
            description: 'Widget A',
            quantity_ordered: 5,
            unit_price: 20,
            tax_rate: 22,
            uom: 'BOX',
            base_uom: 'PZ',
            uom_conversion_factor: 12,
            discount_cascade: [10, 5],
          },
        ],
      }),
    );
    expect(component.createModalVisible()).toBe(false);

    component.openCreateModal();
    component.orderForm.patchValue({
      supplier_id: 'sup-1',
      expected_delivery_date: deliveryDate,
      item_description: 'Widget B',
    });
    (procurementApiMock.createPurchaseOrder as ReturnType<typeof vi.fn>).mockReturnValueOnce(
      throwError(() => new HttpErrorResponse({ status: 422, error: { message: 'Order failed' } })),
    );
    component.submitCreateOrder();
    expect(component.saving()).toBe(false);
    expect(messageMock.error).toHaveBeenCalledWith('Order failed');

    (procurementApiMock.createPurchaseOrder as ReturnType<typeof vi.fn>).mockReturnValueOnce(
      throwError(() => new Error('')),
    );
    component.submitCreateOrder();
    expect(messageMock.error).toHaveBeenCalled();
  });

  it('does not create a purchase order from an empty form', () => {
    component.openCreateModal();
    component.orderForm.reset({ currency: 'EUR', quantity: 1, unit_price: 0, tax_rate: 22 });

    component.submitCreateOrder();

    expect(procurementApiMock.createPurchaseOrder).not.toHaveBeenCalled();
    expect(component.tip(component.orderForm.controls.supplier_id)).not.toBe('');
    expect(component.tip(component.orderForm.controls.currency)).toBe('');
  });

  it('registers a goods receipt line by line, handles missing lines, and reports errors', () => {
    expect(component.receiptOrderLines()).toEqual([]);

    component.openGoodsReceiptModal(mockOrder);
    expect(procurementApiMock.getPurchaseOrder).toHaveBeenCalledWith('po-1');
    expect(component.goodsReceiptModalVisible()).toBe(true);
    expect(component.receiptLines.length).toBe(1);
    expect(component.receiptOrderLines()).toHaveLength(1);

    // Invalid form returns early
    component.submitGoodsReceipt();
    expect(procurementApiMock.processGoodsReceipt).not.toHaveBeenCalled();

    // Valid form with 0 quantity warns
    component.receiptForm.patchValue({ supplier_delivery_note_ref: 'DDT-1234', notes: 'Fragile' });
    component.submitGoodsReceipt();
    expect(procurementApiMock.processGoodsReceipt).not.toHaveBeenCalled();
    expect(messageMock.warning).toHaveBeenCalled();

    // Valid form with quantity
    component.receiptLines.at(0).patchValue({ quantity_received: 10, lot_number: 'L1' });
    component.submitGoodsReceipt();
    expect(procurementApiMock.processGoodsReceipt).toHaveBeenCalledWith(
      'po-1',
      expect.objectContaining({
        supplier_delivery_note_ref: 'DDT-1234',
        notes: 'Fragile',
        lines: [{ purchase_order_line_id: 'line-1', quantity_received: 10, lot_number: 'L1' }],
      }),
    );
    expect(component.goodsReceiptModalVisible()).toBe(false);

    // Empty receipt_number fallback & error path
    (procurementApiMock.processGoodsReceipt as ReturnType<typeof vi.fn>).mockReturnValueOnce(
      of({ data: { ...mockReceipt, receipt_number: '' } }),
    );
    component.submitGoodsReceipt();
    expect(messageMock.success).toHaveBeenCalled();

    (procurementApiMock.processGoodsReceipt as ReturnType<typeof vi.fn>).mockReturnValueOnce(
      throwError(() => new HttpErrorResponse({ status: 422, error: { message: 'GRN error' } })),
    );
    component.submitGoodsReceipt();
    expect(component.saving()).toBe(false);
    expect(messageMock.error).toHaveBeenCalledWith('GRN error');

    (procurementApiMock.processGoodsReceipt as ReturnType<typeof vi.fn>).mockReturnValueOnce(
      throwError(() => new Error('')),
    );
    component.submitGoodsReceipt();
    expect(messageMock.error).toHaveBeenCalled();

    // openGoodsReceiptModal error and undefined lines
    (procurementApiMock.getPurchaseOrder as ReturnType<typeof vi.fn>).mockReturnValueOnce(
      of({ data: { ...mockOrder, lines: undefined } }),
    );
    component.openGoodsReceiptModal(mockOrder);
    expect(component.receiptOrderLines()).toEqual([]);

    (procurementApiMock.getPurchaseOrder as ReturnType<typeof vi.fn>).mockReturnValueOnce(
      throwError(() => new Error('')),
    );
    component.openGoodsReceiptModal(mockOrder);
    expect(messageMock.error).toHaveBeenCalled();
  });

  it('records the released quantity of each receipt line and handles inspection edge cases', () => {
    component.submitInspection();
    expect(procurementApiMock.inspectGoodsReceipt).not.toHaveBeenCalled();

    component.openInspectModal(mockReceipt);
    expect(component.inspectModalVisible()).toBe(true);
    expect(component.inspectLines.at(0).value.quantity_released).toBe(10);

    component.inspectLines.at(0).patchValue({ quantity_released: 8, notes: 'Two units damaged' });
    component.submitInspection();
    expect(procurementApiMock.inspectGoodsReceipt).toHaveBeenCalledWith('grn-1', {
      results: [{ purchase_receipt_line_id: 'grn-line-1', quantity_released: 8, notes: 'Two units damaged' }],
    });
    expect(component.inspectModalVisible()).toBe(false);

    // Empty notes -> undefined
    component.inspectLines.at(0).patchValue({ quantity_released: 10, notes: '' });
    component.submitInspection();
    expect(procurementApiMock.inspectGoodsReceipt).toHaveBeenLastCalledWith('grn-1', {
      results: [{ purchase_receipt_line_id: 'grn-line-1', quantity_released: 10, notes: undefined }],
    });

    // Error on inspectGoodsReceipt
    (procurementApiMock.inspectGoodsReceipt as ReturnType<typeof vi.fn>).mockReturnValueOnce(
      throwError(() => new HttpErrorResponse({ status: 422, error: { message: 'Inspect failed' } })),
    );
    component.submitInspection();
    expect(messageMock.error).toHaveBeenCalledWith('Inspect failed');

    (procurementApiMock.inspectGoodsReceipt as ReturnType<typeof vi.fn>).mockReturnValueOnce(
      throwError(() => new Error('')),
    );
    component.submitInspection();
    expect(messageMock.error).toHaveBeenCalled();

    // openInspectModal with undefined lines and error
    (procurementApiMock.getGoodsReceipt as ReturnType<typeof vi.fn>).mockReturnValueOnce(
      of({ data: { ...mockReceipt, lines: undefined } }),
    );
    component.openInspectModal(mockReceipt);
    expect(component.inspectLines.length).toBe(0);

    (procurementApiMock.getGoodsReceipt as ReturnType<typeof vi.fn>).mockReturnValueOnce(
      throwError(() => new Error('')),
    );
    component.openInspectModal(mockReceipt);
    expect(messageMock.error).toHaveBeenCalled();
  });

  it('executes 3-way match, validates form, approves variance, and handles errors', () => {
    component.openExecuteMatchModal();
    expect(component.executeMatchModalVisible()).toBe(true);

    // Invalid form returns early
    component.submitExecuteMatch();
    expect(procurementApiMock.executeThreeWayMatch).not.toHaveBeenCalled();

    component.matchForm.patchValue({
      purchase_order_id: 'po-1',
      purchase_receipt_id: 'grn-1',
      passive_invoice_id: 'si-1',
      invoice_total_amount: 1220,
    });

    component.submitExecuteMatch();
    expect(procurementApiMock.executeThreeWayMatch).toHaveBeenCalled();
    expect(component.executeMatchModalVisible()).toBe(false);

    (procurementApiMock.executeThreeWayMatch as ReturnType<typeof vi.fn>).mockReturnValueOnce(
      throwError(() => new HttpErrorResponse({ status: 422, error: { message: 'Match error' } })),
    );
    component.submitExecuteMatch();
    expect(messageMock.error).toHaveBeenCalledWith('Match error');

    (procurementApiMock.executeThreeWayMatch as ReturnType<typeof vi.fn>).mockReturnValueOnce(
      throwError(() => new Error('')),
    );
    component.submitExecuteMatch();
    expect(messageMock.error).toHaveBeenCalled();

    expect(component.hasOpenVariance(mockMatch)).toBe(true);
    expect(component.hasOpenVariance({ ...mockMatch, match_status: 'matched' })).toBe(false);

    component.approveVariance(mockMatch);
    component.reasonText.set('Within agreed tolerance');
    component.confirmReason();
    expect(procurementApiMock.approveThreeWayMatchVariance).toHaveBeenCalledWith('twm-1', {
      reason: 'Within agreed tolerance',
    });

    // Reason dialog error path
    component.approveVariance(mockMatch);
    component.reasonText.set('Retry reason');
    (procurementApiMock.approveThreeWayMatchVariance as ReturnType<typeof vi.fn>).mockReturnValueOnce(
      throwError(() => new HttpErrorResponse({ status: 500, error: { message: 'Variance failed' } })),
    );
    component.confirmReason();
    expect(component.saving()).toBe(false);
    expect(messageMock.error).toHaveBeenCalledWith('Variance failed');

    (procurementApiMock.approveThreeWayMatchVariance as ReturnType<typeof vi.fn>).mockReturnValueOnce(
      throwError(() => new Error('')),
    );
    component.confirmReason();
    expect(messageMock.error).toHaveBeenCalled();
  });

  it('resolves invoice supplier names and payment/approval permissions', () => {
    expect(component.invoiceSupplierName({ ...mockInvoice, supplier_name: 'Explicit Name' })).toBe('Explicit Name');
    expect(component.invoiceSupplierName(mockInvoice)).toBe('Acme Supplies');
    expect(component.invoiceSupplierName({ ...mockInvoice, supplier_id: 'sup-unknown' })).toBe('sup-unknown');
    expect(component.invoiceSupplierName({ ...mockInvoice, supplier_id: '' })).toBe('-');

    const blocked: SupplierInvoice = { ...mockInvoice, approval_status: 'match_blocked' };
    expect(component.isPaymentBlocked(blocked)).toBe(true);
    expect(component.canSubmitInvoiceApproval(blocked)).toBe(false);
    expect(component.isPaymentBlocked(mockInvoice)).toBe(false);
    expect(component.canSubmitInvoiceApproval(mockInvoice)).toBe(false);
    expect(component.canSubmitInvoiceApproval({ ...mockInvoice, approval_status: 'pending' })).toBe(true);
    expect(component.canSubmitInvoiceApproval({ ...mockInvoice, approval_status: 'rejected' })).toBe(true);
    expect(component.canSubmitInvoiceApproval({ ...mockInvoice, payment_status: 'paid' })).toBe(false);
    expect(component.canSubmitInvoiceApproval({ ...mockInvoice, approval_status: undefined })).toBe(true);

    component.submitInvoiceApproval(mockInvoice);
    expect(procurementApiMock.submitSupplierInvoiceApproval).toHaveBeenCalledWith('si-1');

    (procurementApiMock.submitSupplierInvoiceApproval as ReturnType<typeof vi.fn>).mockReturnValueOnce(
      throwError(() => new Error('')),
    );
    component.submitInvoiceApproval(mockInvoice);
    expect(messageMock.error).toHaveBeenCalled();
  });

  it('tells a partial approval apart from the one that approves the order', () => {
    const approve = procurementApiMock.approvePurchaseOrder as ReturnType<typeof vi.fn>;
    const translate = vi.spyOn(TestBed.inject(TranslateService), 'instant');

    approve.mockReturnValueOnce(of({ data: { ...mockOrder, status: 'pending_approval' } }));
    component.approve(mockOrder);
    expect(translate).toHaveBeenCalledWith('purchases.messages.approval_recorded', { number: mockOrder.po_number });

    component.approve(mockOrder);
    expect(translate).toHaveBeenCalledWith('procurement.messages.purchase_order_approved', {
      number: mockOrder.po_number,
    });
  });

  describe('supplier invoice approval decisions', () => {
    it('offers approve and reject only while the approval is running', () => {
      expect(component.canDecideInvoiceApproval(mockInvoice)).toBe(false);
      expect(component.canDecideInvoiceApproval({ ...mockInvoice, approval_status: 'in_approval' })).toBe(true);
    });

    it('approves an invoice and reports a refusal of the API', () => {
      component.approveInvoice(mockInvoice);
      expect(procurementApiMock.approveSupplierInvoice).toHaveBeenCalledWith('si-1');
      expect(messageMock.success).toHaveBeenCalled();

      (procurementApiMock.approveSupplierInvoice as ReturnType<typeof vi.fn>).mockReturnValueOnce(
        throwError(() => new Error('')),
      );
      component.approveInvoice(mockInvoice);
      expect(messageMock.error).toHaveBeenCalled();
    });

    it('rejects an invoice with the reason of the dialog', () => {
      component.rejectInvoice(mockInvoice);
      expect(component.reasonTitleKey()).toBe('RES.A.reject');

      component.reasonText.set(' wrong amount ');
      component.confirmReason();

      expect(procurementApiMock.rejectSupplierInvoice).toHaveBeenCalledWith('si-1', 'wrong amount');
      expect(component.reasonRequest()).toBeNull();
    });
  });

  describe('integration self-invoice (TD17/TD18/TD19)', () => {
    const foreignInvoice: SupplierInvoice = { ...mockInvoice, reverse_charge: true };

    it('offers the action only on foreign or reverse-charge invoices', () => {
      expect(component.canGenerateIntegration(mockInvoice)).toBe(false);
      expect(component.canGenerateIntegration(foreignInvoice)).toBe(true);
      expect(component.canGenerateIntegration({ ...mockInvoice, supplier_country: 'DE' })).toBe(true);
      expect(component.canGenerateIntegration({ ...mockInvoice, supplier_country: 'IT' })).toBe(false);
      expect(component.canGenerateIntegration({ ...mockInvoice, is_foreign: true })).toBe(true);
      expect(component.canGenerateIntegration({ ...foreignInvoice, document_type: 'TD17' })).toBe(false);
    });

    it('generates the integration invoice in one click and reports success', () => {
      component.generateIntegration(foreignInvoice);
      expect(procurementApiMock.generateIntegrationInvoice).toHaveBeenCalledWith('si-1', {});
      expect(messageMock.success).toHaveBeenCalled();
      expect(component.integrationInvoice()).toBeNull();
    });

    it('asks goods vs services on a supply_kind 422 and retries with the answer', () => {
      const unprocessable = new HttpErrorResponse({
        status: 422,
        error: { message: 'invalid', errors: { supply_kind: ['required'] } },
      });
      (procurementApiMock.generateIntegrationInvoice as ReturnType<typeof vi.fn>)
        .mockReturnValueOnce(throwError(() => unprocessable))
        .mockReturnValueOnce(of({ data: { id: 'td17-1' } }));

      component.confirmIntegrationSupplyKind(); // no-op when null
      expect(procurementApiMock.generateIntegrationInvoice).not.toHaveBeenCalled();

      component.generateIntegration(foreignInvoice);
      expect(component.integrationInvoice()).toBe(foreignInvoice);
      expect(messageMock.error).not.toHaveBeenCalled();

      component.integrationSupplyKind.set('services');
      component.confirmIntegrationSupplyKind();
      expect(procurementApiMock.generateIntegrationInvoice).toHaveBeenLastCalledWith('si-1', { supply_kind: 'services' });
      expect(messageMock.success).toHaveBeenCalled();
      expect(component.integrationInvoice()).toBeNull();
    });

    it('shows a failure message on other errors', () => {
      (procurementApiMock.generateIntegrationInvoice as ReturnType<typeof vi.fn>).mockReturnValueOnce(
        throwError(() => new HttpErrorResponse({ status: 500, error: { message: 'boom' } })),
      );
      component.generateIntegration(foreignInvoice);
      expect(messageMock.error).toHaveBeenCalledWith('boom');
      expect(component.integrationInvoice()).toBeNull();

      (procurementApiMock.generateIntegrationInvoice as ReturnType<typeof vi.fn>).mockReturnValueOnce(
        throwError(() => new Error('')),
      );
      component.generateIntegration(foreignInvoice);
      expect(messageMock.error).toHaveBeenCalled();
    });
  });

  it('manages supplier invoice competence periods and validates date pairs', () => {
    // Save when no competenceInvoice is selected
    component.saveSupplierLineCompetence(mockInvoiceLine);
    expect(procurementApiMock.updateSupplierInvoiceLineCompetence).not.toHaveBeenCalled();

    component.openCompetenceModal(mockInvoice);
    expect(procurementApiMock.getSupplierInvoiceLines).toHaveBeenCalledWith('si-1');
    expect(component.competenceLines()).toHaveLength(1);
    expect(component.competenceLoading()).toBe(false);

    // Update competence dates
    component.onSupplierLineCompetenceChange('sil-1', { start: '2026-02-01', end: '2026-06-30' });
    component.onSupplierLineCompetenceChange('other-id', { start: '2026-01-01', end: '2026-01-31' });
    expect(component.competenceLines()[0].competence_start_date).toBe('2026-02-01');
    expect(component.competenceLines()[0].competence_end_date).toBe('2026-06-30');

    // Incomplete pair
    component.saveSupplierLineCompetence({ ...mockInvoiceLine, competence_start_date: '2026-01-01', competence_end_date: null });
    expect(messageMock.error).toHaveBeenCalled();
    expect(procurementApiMock.updateSupplierInvoiceLineCompetence).not.toHaveBeenCalled();

    // Inverted pair
    component.saveSupplierLineCompetence({ ...mockInvoiceLine, competence_start_date: '2026-12-31', competence_end_date: '2026-01-01' });
    expect(procurementApiMock.updateSupplierInvoiceLineCompetence).not.toHaveBeenCalled();

    // Valid pair with updated data
    component.saveSupplierLineCompetence(component.competenceLines()[0]);
    expect(procurementApiMock.updateSupplierInvoiceLineCompetence).toHaveBeenCalledWith('si-1', 'sil-1', {
      competence_start_date: '2026-02-01',
      competence_end_date: '2026-06-30',
    });
    expect(component.competenceSavingLineId()).toBeNull();
    expect(messageMock.success).toHaveBeenCalled();

    // Valid empty pair with null res.data
    (procurementApiMock.updateSupplierInvoiceLineCompetence as ReturnType<typeof vi.fn>).mockReturnValueOnce(
      of({ data: null }),
    );
    component.saveSupplierLineCompetence({ ...mockInvoiceLine, competence_start_date: null, competence_end_date: null });
    expect(component.competenceSavingLineId()).toBeNull();

    // Error on save
    (procurementApiMock.updateSupplierInvoiceLineCompetence as ReturnType<typeof vi.fn>).mockReturnValueOnce(
      throwError(() => new Error('')),
    );
    component.saveSupplierLineCompetence(mockInvoiceLine);
    expect(component.competenceSavingLineId()).toBeNull();
    expect(messageMock.error).toHaveBeenCalled();

    // Error & empty data on openCompetenceModal
    (procurementApiMock.getSupplierInvoiceLines as ReturnType<typeof vi.fn>).mockReturnValueOnce(
      of({ data: undefined as unknown as SupplierInvoiceLine[] }),
    );
    component.openCompetenceModal(mockInvoice);
    expect(component.competenceLines()).toEqual([]);

    (procurementApiMock.getSupplierInvoiceLines as ReturnType<typeof vi.fn>).mockReturnValueOnce(
      throwError(() => new Error('')),
    );
    component.openCompetenceModal(mockInvoice);
    expect(component.competenceLoading()).toBe(false);
    expect(messageMock.error).toHaveBeenCalled();
  });

  it('handles QR-bill modal and draft submission', () => {
    component.openQrBillModal();
    expect(component.qrBillModalVisible()).toBe(true);
    expect(component.qrBillDraft()).toBeNull();

    component.submitQrBillDraft();
    expect(procurementApiMock.scanPassiveInvoiceQrBill).not.toHaveBeenCalled();

    const draft = { payload: 'SPC\n0200\n1\nCH...' } as ParsedQrBill;
    component.qrBillDraft.set(draft);
    component.submitQrBillDraft();
    expect(procurementApiMock.scanPassiveInvoiceQrBill).toHaveBeenCalledWith({ qr_payload: draft.payload });
    expect(component.qrBillModalVisible()).toBe(false);
    expect(component.saving()).toBe(false);
    expect(messageMock.success).toHaveBeenCalled();

    (procurementApiMock.scanPassiveInvoiceQrBill as ReturnType<typeof vi.fn>).mockReturnValueOnce(
      throwError(() => new HttpErrorResponse({ status: 422, error: { message: 'Invalid QR' } })),
    );
    component.submitQrBillDraft();
    expect(component.saving()).toBe(false);
    expect(messageMock.error).toHaveBeenCalledWith('Invalid QR');

    (procurementApiMock.scanPassiveInvoiceQrBill as ReturnType<typeof vi.fn>).mockReturnValueOnce(
      throwError(() => new Error('')),
    );
    component.submitQrBillDraft();
    expect(messageMock.error).toHaveBeenCalled();
  });

  it('marks supplier invoice as paid, selects XML file, and handles SDI import success and error', () => {
    component.markInvoicePaid(mockInvoice);
    expect(procurementApiMock.markSupplierInvoicePaid).toHaveBeenCalledWith('si-1');

    (procurementApiMock.markSupplierInvoicePaid as ReturnType<typeof vi.fn>).mockReturnValueOnce(
      throwError(() => new Error('')),
    );
    component.markInvoicePaid(mockInvoice);
    expect(messageMock.error).toHaveBeenCalled();

    component.openImportSdiModal();
    expect(component.importSdiModalVisible()).toBe(true);

    // No file selected returns early
    component.submitImportSdi();
    expect(procurementApiMock.receivePassiveInvoiceXml).not.toHaveBeenCalled();

    const file = new File(['<FatturaElettronica></FatturaElettronica>'], 'IT123.xml', { type: 'text/xml' });
    const mockInput = { files: { item: (idx: number) => (idx === 0 ? file : null) } } as unknown as HTMLInputElement;
    component.onXmlFileSelected({ target: mockInput } as unknown as Event);
    expect(component.selectedXmlFile()).toBe(file);

    component.submitImportSdi();
    expect(procurementApiMock.receivePassiveInvoiceXml).toHaveBeenCalledWith(file);
    expect(component.importSdiModalVisible()).toBe(false);

    // Empty files list sets null
    const emptyInput = { files: null } as unknown as HTMLInputElement;
    component.onXmlFileSelected({ target: emptyInput } as unknown as Event);
    expect(component.selectedXmlFile()).toBeNull();

    // Undefined res.data fallback & error path
    component.selectedXmlFile.set(file);
    (procurementApiMock.receivePassiveInvoiceXml as ReturnType<typeof vi.fn>).mockReturnValueOnce(
      of({ data: undefined as unknown as [] }),
    );
    component.submitImportSdi();
    expect(messageMock.success).toHaveBeenCalled();

    (procurementApiMock.receivePassiveInvoiceXml as ReturnType<typeof vi.fn>).mockReturnValueOnce(
      throwError(() => new HttpErrorResponse({ status: 422, error: { message: 'XML parse error' } })),
    );
    component.submitImportSdi();
    expect(component.saving()).toBe(false);
    expect(messageMock.error).toHaveBeenCalledWith('XML parse error');

    (procurementApiMock.receivePassiveInvoiceXml as ReturnType<typeof vi.fn>).mockReturnValueOnce(
      throwError(() => new Error('')),
    );
    component.submitImportSdi();
    expect(messageMock.error).toHaveBeenCalled();
  });

  it('returns correct tag colors and labels for all status helpers', () => {
    const orderCases: [PurchaseOrderStatus, string][] = [
      ['approved', 'success'],
      ['received', 'success'],
      ['confirmed', 'cyan'],
      ['pending_approval', 'warning'],
      ['sent', 'blue'],
      ['partially_received', 'blue'],
      ['rejected', 'error'],
      ['cancelled', 'error'],
      ['draft', 'default'],
      ['closed', 'default'],
    ];
    for (const [status, color] of orderCases) {
      expect(component.statusColor(status)).toBe(color);
    }

    expect(component.inspectionColor('passed')).toBe('success');
    expect(component.inspectionColor('failed')).toBe('error');
    expect(component.inspectionColor('conditional')).toBe('warning');
    expect(component.inspectionColor('pending')).toBe('default');
    expect(component.inspectionColor(null)).toBe('default');

    expect(component.matchStatusColor('matched')).toBe('success');
    expect(component.matchStatusColor('rejected')).toBe('error');
    expect(component.matchStatusColor('price_variance')).toBe('warning');
    expect(component.matchStatusColor('pending')).toBe('default');

    expect(component.approvalColor('approved')).toBe('success');
    expect(component.approvalColor('pending')).toBe('processing');
    expect(component.approvalColor('in_approval')).toBe('processing');
    expect(component.approvalColor('rejected')).toBe('error');
    expect(component.approvalColor('match_blocked')).toBe('error');
    expect(component.approvalColor('not_required')).toBe('default');
    expect(component.approvalColor(undefined)).toBe('default');
    expect(component.approvalColor(null)).toBe('default');

    expect(component.approvalLabel('approved')).toContain('approved');
    expect(component.approvalLabel(null)).toContain('not_required');
  });
});
