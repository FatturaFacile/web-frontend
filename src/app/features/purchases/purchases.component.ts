import { DatePipe } from '@angular/common';
import { HttpErrorResponse } from '@angular/common/http';
import { ParsedQrBill } from '@core/models/swiss-qr-bill.model';
import { SupplierQrUploadComponent } from './components/supplier-qr-upload/supplier-qr-upload.component';
import { PurchaseOrderFulfilmentApiService } from '@data-access/procurement/purchase-order-fulfilment-api.service';
import { parseDiscountCascade, PricingPreview } from '@domain/procurement/purchase-order-fulfilment.models';
import { PoConfirmationDrawerComponent } from '../procurement/fulfilment/po-confirmation-drawer.component';
import { PoDispatchModalComponent } from '../procurement/fulfilment/po-dispatch-modal.component';
import { Component, computed, inject, OnInit, signal, TemplateRef, viewChild } from '@angular/core';
import {
  AbstractControl,
  ValidationErrors,
  FormArray,
  FormsModule,
  NonNullableFormBuilder,
  ReactiveFormsModule,
  Validators,
} from '@angular/forms';
import { NzButtonModule } from 'ng-zorro-antd/button';
import { NzCardModule } from 'ng-zorro-antd/card';
import { NzDatePickerModule } from 'ng-zorro-antd/date-picker';
import { NzDividerModule } from 'ng-zorro-antd/divider';
import { NzEmptyModule } from 'ng-zorro-antd/empty';
import { NzFormModule } from 'ng-zorro-antd/form';
import { NzGridModule } from 'ng-zorro-antd/grid';
import { NzIconModule } from 'ng-zorro-antd/icon';
import { NzInputModule } from 'ng-zorro-antd/input';
import { NzInputNumberModule } from 'ng-zorro-antd/input-number';
import { NzMessageService } from 'ng-zorro-antd/message';
import { NzModalModule, NzModalService } from 'ng-zorro-antd/modal';
import { NzSelectModule } from 'ng-zorro-antd/select';
import { NzStatisticModule } from 'ng-zorro-antd/statistic';

import { NzTabsModule } from 'ng-zorro-antd/tabs';
import { NzTableModule } from 'ng-zorro-antd/table';
import { NzTagModule } from 'ng-zorro-antd/tag';
import {
  AuthStore,
  CreatePurchaseOrderPayload,
  ExecuteThreeWayMatchPayload,
  FetchGridModel,
  GoodsReceipt,
  GridValue,
  InspectGoodsReceiptPayload,
  IntegrationSupplyKind,
  ProcessGoodsReceiptPayload,
  ProcurementApiService,
  ProcurementSupplier,
  PurchaseOrder,
  PurchaseOrderFilterParams,
  PurchaseOrderStatus,
  SupplierInvoice,
  SupplierInvoiceLine,
  ThreeWayMatchLog,
  TranslateService,
} from '@core';
import { BaseTableComponent, CompetencePeriodPickerComponent, IconActionDirective, ModalActionsDirective, MoneyPipe, PageHeaderComponent, TableColumnDef, TranslatePipe, GridExportDirective, GridSortPipe, GridFilterListPipe, GridFilterFnPipe } from '@shared';
import { SupplierEligibilityBannerComponent } from '../procurement/supplier-master/supplier-eligibility-banner.component';
import { isValidCompetencePair } from '../general-ledger/accruals/competence-calculator.util';
import { apiErrorText } from '../sales/cycle/shared/sales-api-helpers';
import { notInPast } from '@shared/utils/date-validators';
import { validationTipKey } from '@shared/utils/validation-tip';

/** Approval states of a supplier invoice in which it cannot be paid (the API refuses the payment too). */
const PAYMENT_BLOCKING_APPROVALS: readonly string[] = ['pending', 'in_approval', 'rejected', 'match_blocked'];
/** Match results that leave a variance to approve. */
const OPEN_MATCH_VARIANCES: readonly string[] = [
  'price_variance',
  'quantity_variance',
  'discrepancy',
  'escalated_to_workflow',
];

/** A decision that needs a free-text reason before it is sent (reject an order, approve a match variance). */
interface ReasonRequest {
  kind: 'rejectOrder' | 'approveVariance' | 'rejectInvoice';
  id: string;
  title: string;
}

/** Local calendar day as YYYY-MM-DD. */
function toIsoDay(date: Date): string {
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${date.getFullYear()}-${month}-${day}`;
}

const MAX_CASCADE_STEPS = 6;

/** Valid cascade text: up to 6 percentages between 0 and 100. */
function cascadeValidator(control: AbstractControl): ValidationErrors | null {
  const steps = parseDiscountCascade(control.value as string | null);
  return steps !== null && steps.length <= MAX_CASCADE_STEPS ? null : { cascade: true };
}

function receiptLineGroup(fb: NonNullableFormBuilder, lineId: string) {
  return fb.group({
    purchase_order_line_id: fb.control(lineId),
    quantity_received: fb.control<number | null>(null, [Validators.min(0)]),
    lot_number: fb.control('', [Validators.maxLength(100)]),
  });
}

function inspectLineGroup(fb: NonNullableFormBuilder, lineId: string, quantity: number) {
  return fb.group({
    purchase_receipt_line_id: fb.control(lineId),
    quantity_released: fb.control(quantity, [Validators.required, Validators.min(0)]),
    notes: fb.control(''),
  });
}

@Component({
  selector: 'app-purchases',
  styleUrl: './purchases.component.scss',
  imports: [
    SupplierEligibilityBannerComponent,
    SupplierQrUploadComponent,
    PoConfirmationDrawerComponent,
    PoDispatchModalComponent,
    CompetencePeriodPickerComponent,
    BaseTableComponent,
    GridExportDirective,
    GridSortPipe, GridFilterListPipe, GridFilterFnPipe,
    FormsModule,
    ReactiveFormsModule,
    DatePipe,
    MoneyPipe,
    NzCardModule,
    NzTableModule,
    NzTagModule,
    NzButtonModule,
    NzGridModule,
    NzStatisticModule,
    NzInputModule,
    NzInputNumberModule,
    NzSelectModule,
    NzDatePickerModule,
    NzFormModule,
    NzModalModule,
    ModalActionsDirective,
    IconActionDirective,
    NzIconModule,
    NzEmptyModule,
    NzTabsModule,
    NzDividerModule,
    PageHeaderComponent,
    TranslatePipe,
  ],
  templateUrl: './purchases.component.html',
})
export class PurchasesComponent implements OnInit {
  protected readonly authStore = inject(AuthStore);
  private readonly procurementApi = inject(ProcurementApiService);
  private readonly fulfilmentApi = inject(PurchaseOrderFulfilmentApiService);
  private readonly message = inject(NzMessageService);
  private readonly modal = inject(NzModalService);
  private readonly translate = inject(TranslateService);
  private readonly fb = inject(NonNullableFormBuilder);

  /** The error text of a control of the order, receipt or match forms. */
  tip(control: AbstractControl): string {
    const key = validationTipKey(control);
    return key ? this.translate.instant(key) : '';
  }

  readonly activeTabIndex = signal<number>(0);

  /** Statuses offered by the order filter, in lifecycle order. */
  protected readonly orderStatuses: readonly PurchaseOrderStatus[] = [
    'draft',
    'pending_approval',
    'approved',
    'sent',
    'confirmed',
    'partially_received',
    'received',
    'closed',
    'rejected',
    'cancelled',
  ];

  // --- Purchase Orders State ---
  readonly saving = signal(false);
  protected readonly orderGrid = new FetchGridModel<PurchaseOrder, PurchaseOrderFilterParams>((query) =>
    this.procurementApi.getPurchaseOrders(query),
  );
  readonly selectedStatus = computed(() => this.orderGrid.filterParams().status);
  readonly selectedSupplier = computed(() => this.orderGrid.filterParams().supplier_id);
  readonly createModalVisible = signal(false);
  readonly suppliers = signal<ProcurementSupplier[]>([]);
  readonly supplierNames = computed(
    () => new Map(this.suppliers().map((supplier) => [supplier.id, supplier.company_name])),
  );

  // --- Goods Receipts State ---
  protected readonly receiptGrid = new FetchGridModel<GoodsReceipt>((query) => this.procurementApi.getGoodsReceipts(query));
  readonly goodsReceiptModalVisible = signal(false);
  readonly selectedOrderForReceipt = signal<PurchaseOrder | null>(null);
  readonly inspectModalVisible = signal(false);
  readonly selectedReceipt = signal<GoodsReceipt | null>(null);

  // --- Three-Way Match State ---
  protected readonly matchGrid = new FetchGridModel<ThreeWayMatchLog>((query) => this.procurementApi.getThreeWayMatches(query));
  readonly executeMatchModalVisible = signal(false);

  // --- Supplier Invoices State ---
  protected readonly invoiceGrid = new FetchGridModel<SupplierInvoice>((query) => this.procurementApi.getSupplierInvoices(query));
  readonly importSdiModalVisible = signal(false);
  /** Invoice waiting for the goods/services answer of the integration self-invoice dialog. */
  readonly integrationInvoice = signal<SupplierInvoice | null>(null);
  readonly integrationSupplyKind = signal<IntegrationSupplyKind>('goods');
  readonly integrationBusy = signal(false);
  readonly qrBillModalVisible = signal(false);
  readonly qrBillDraft = signal<ParsedQrBill | null>(null);
  readonly selectedXmlFile = signal<File | null>(null);
  readonly competenceInvoice = signal<SupplierInvoice | null>(null);
  readonly competenceLines = signal<SupplierInvoiceLine[]>([]);
  readonly competenceLoading = signal(false);
  readonly competenceSavingLineId = signal<string | null>(null);

  // --- Reason dialog (reject an order, approve a match variance) ---
  readonly reasonRequest = signal<ReasonRequest | null>(null);
  readonly reasonText = signal('');

  // KPIs: counts over the whole dataset (the status value lists of the grids), not just the loaded page
  readonly pendingApprovalCount = signal(0);
  readonly openMatchVarianceCount = signal(0);
  readonly blockedInvoiceCount = signal(0);

  // Forms
  readonly orderForm = this.fb.group({
    supplier_id: this.fb.control('', [Validators.required]),
    currency: this.fb.control<'CHF' | 'EUR'>('EUR'),
    // The order date is today and the API requires expected_delivery_date >= order_date.
    expected_delivery_date: this.fb.control<Date | null>(null, [Validators.required, notInPast]),
    item_description: this.fb.control('', [Validators.required, Validators.maxLength(255)]),
    quantity: this.fb.control(1, [Validators.required, Validators.min(0.0001)]),
    unit_price: this.fb.control(0, [Validators.required, Validators.min(0)]),
    tax_rate: this.fb.control(22, [Validators.required, Validators.min(0), Validators.max(100)]),
    // Mod 046: dual unit of measure and cascading discounts ("10 5" = 10% then 5%).
    uom: this.fb.control('', [Validators.maxLength(20)]),
    base_uom: this.fb.control('', [Validators.maxLength(20)]),
    uom_conversion_factor: this.fb.control<number | null>(null, [Validators.min(0.000001)]),
    discount_cascade: this.fb.control('', [cascadeValidator]),
  });

  /** Pricing preview of the line typed in the order form (cascade, base quantity, company currency). */
  readonly pricingPreview = signal<PricingPreview | null>(null);
  readonly pricingPreviewBusy = signal(false);

  // Mod 046: dispatch modal and supplier confirmation drawer
  readonly dispatchOrder = signal<PurchaseOrder | null>(null);
  readonly dispatchVisible = signal(false);
  readonly confirmationOrder = signal<PurchaseOrder | null>(null);
  readonly confirmationVisible = signal(false);

  readonly receiptForm = this.fb.group({
    supplier_delivery_note_ref: this.fb.control('', [Validators.required, Validators.maxLength(100)]),
    received_date: this.fb.control(toIsoDay(new Date()), [Validators.required]),
    inspection_required: this.fb.control(false),
    notes: this.fb.control('', [Validators.maxLength(2000)]),
    lines: this.fb.array<ReturnType<typeof receiptLineGroup>>([]),
  });

  readonly inspectForm = this.fb.group({
    lines: this.fb.array<ReturnType<typeof inspectLineGroup>>([]),
  });

  readonly matchForm = this.fb.group({
    purchase_order_id: this.fb.control('', [Validators.required]),
    purchase_receipt_id: this.fb.control('', [Validators.required]),
    passive_invoice_id: this.fb.control('', [Validators.required]),
    invoice_total_amount: this.fb.control(0, [Validators.required, Validators.min(0.01)]),
  });

  get receiptLines(): FormArray {
    return this.receiptForm.controls.lines;
  }

  get inspectLines(): FormArray {
    return this.inspectForm.controls.lines;
  }

  private readonly orderNumberTpl = viewChild<TemplateRef<unknown>>('orderNumberTpl');
  private readonly orderTypeTpl = viewChild<TemplateRef<unknown>>('orderTypeTpl');
  private readonly orderAmountTpl = viewChild<TemplateRef<unknown>>('orderAmountTpl');
  private readonly orderDeliveryTpl = viewChild<TemplateRef<unknown>>('orderDeliveryTpl');
  private readonly orderStatusTpl = viewChild<TemplateRef<unknown>>('orderStatusTpl');
  private readonly receiptNumberTpl = viewChild<TemplateRef<unknown>>('receiptNumberTpl');
  private readonly receiptRefTpl = viewChild<TemplateRef<unknown>>('receiptRefTpl');
  private readonly receiptDateTpl = viewChild<TemplateRef<unknown>>('receiptDateTpl');
  private readonly receiptInspectionTpl = viewChild<TemplateRef<unknown>>('receiptInspectionTpl');
  private readonly receiptLinesTpl = viewChild<TemplateRef<unknown>>('receiptLinesTpl');
  private readonly matchIdTpl = viewChild<TemplateRef<unknown>>('matchIdTpl');
  private readonly matchStatusTpl = viewChild<TemplateRef<unknown>>('matchStatusTpl');
  private readonly matchPoTotalTpl = viewChild<TemplateRef<unknown>>('matchPoTotalTpl');
  private readonly matchInvoiceTotalTpl = viewChild<TemplateRef<unknown>>('matchInvoiceTotalTpl');
  private readonly matchVarianceTpl = viewChild<TemplateRef<unknown>>('matchVarianceTpl');
  private readonly invoiceNumberTpl = viewChild<TemplateRef<unknown>>('invoiceNumberTpl');
  private readonly invoiceDateTpl = viewChild<TemplateRef<unknown>>('invoiceDateTpl');
  private readonly invoiceDueTpl = viewChild<TemplateRef<unknown>>('invoiceDueTpl');
  private readonly invoiceTotalTpl = viewChild<TemplateRef<unknown>>('invoiceTotalTpl');
  private readonly invoicePaymentTpl = viewChild<TemplateRef<unknown>>('invoicePaymentTpl');
  private readonly invoiceApprovalTpl = viewChild<TemplateRef<unknown>>('invoiceApprovalTpl');

  protected readonly orderColumns = computed<TableColumnDef<PurchaseOrder>[]>(() => {
    this.translate.currentLanguage();
    const typeLabel = (value: string) => this.translate.instant('PURCHASES.ORDER_TYPE.' + (value || 'standard'));
    return [
      { key: 'po_number', header: this.translate.instant('PURCHASES.COL_PROTOCOL'), customCellTemplate: this.orderNumberTpl() },
      { key: 'supplier', serverKey: 'supplier.company_name', valueGetter: (row) => this.supplierName(row), header: this.translate.instant('PURCHASES.COL_VENDOR') },
      { key: 'order_type', valueGetter: (row) => typeLabel(row.order_type ?? ''), valueLabel: typeLabel, header: this.translate.instant('PURCHASES.COL_ORDER_TYPE'), customCellTemplate: this.orderTypeTpl() },
      { key: 'total_amount', header: this.translate.instant('COMMON.AMOUNT'), align: 'right', customCellTemplate: this.orderAmountTpl() },
      { key: 'expected_delivery_date', header: this.translate.instant('PURCHASES.COL_EXPECTED_DELIVERY'), customCellTemplate: this.orderDeliveryTpl() },
      { key: 'status', valueGetter: (row) => this.statusLabel(row.status), valueLabel: (value) => this.statusLabel(value as PurchaseOrderStatus), header: this.translate.instant('PURCHASES.COL_APPROVAL'), customCellTemplate: this.orderStatusTpl() },
    ];
  });

  protected readonly receiptColumns = computed<TableColumnDef<GoodsReceipt>[]>(() => {
    this.translate.currentLanguage();
    return [
      { key: 'receipt_number', header: this.translate.instant('PURCHASES.LBL_N_BOLLA_RICEZIONE'), customCellTemplate: this.receiptNumberTpl() },
      { key: 'supplier_delivery_note_ref', header: this.translate.instant('PURCHASES.LBL_RIF_DDT_FORNITORE'), customCellTemplate: this.receiptRefTpl() },
      { key: 'received_date', header: this.translate.instant('PURCHASES.LBL_DATA_ARRIVO'), customCellTemplate: this.receiptDateTpl() },
      { key: 'inspection_status', header: this.translate.instant('PURCHASES.LBL_STATO_ISPEZIONE'), customCellTemplate: this.receiptInspectionTpl() },
      { key: 'lines', serverKey: 'lines_count', valueGetter: (row) => row.lines?.length ?? 0, header: this.translate.instant('PURCHASES.LBL_RIGHE'), customCellTemplate: this.receiptLinesTpl() },
    ];
  });

  protected readonly matchColumns = computed<TableColumnDef<ThreeWayMatchLog>[]>(() => {
    this.translate.currentLanguage();
    const statusLabel = (value: string) => this.translate.instant('PURCHASES.MATCH.' + value);
    return [
      { key: 'id', header: this.translate.instant('PURCHASES.LBL_ID_MATCH'), customCellTemplate: this.matchIdTpl() },
      { key: 'po_number', serverKey: 'purchaseOrder.po_number', valueGetter: (row) => row.po_number || row.purchase_order_id, header: this.translate.instant('PURCHASES.LBL_PO_ORDINE') },
      { key: 'match_status', valueGetter: (row) => statusLabel(row.match_status), valueLabel: statusLabel, header: this.translate.instant('PURCHASES.LBL_STATO_CONCILIAZIONE'), customCellTemplate: this.matchStatusTpl() },
      { key: 'po_total_amount', header: this.translate.instant('PURCHASES.COL_PO_TOTAL'), align: 'right', customCellTemplate: this.matchPoTotalTpl() },
      { key: 'invoice_total_amount', header: this.translate.instant('PURCHASES.COL_INVOICE_TOTAL'), align: 'right', customCellTemplate: this.matchInvoiceTotalTpl() },
      { key: 'variance_amount', header: this.translate.instant('PURCHASES.COL_VARIANCE'), align: 'right', customCellTemplate: this.matchVarianceTpl() },
    ];
  });

  protected readonly invoiceColumns = computed<TableColumnDef<SupplierInvoice>[]>(() => {
    this.translate.currentLanguage();
    const paymentLabel = (value: string) => this.translate.instant('PURCHASES.PAYMENT.' + (value || 'unpaid'));
    const approval = (value: string) => this.approvalLabel(value);
    return [
      { key: 'invoice_number', header: this.translate.instant('PURCHASES.LBL_N_FATTURA_FORNITORE'), customCellTemplate: this.invoiceNumberTpl() },
      { key: 'supplier', serverKey: 'supplier.name', valueGetter: (row) => this.invoiceSupplierName(row), header: this.translate.instant('PURCHASES.LBL_FORNITORE') },
      { key: 'date', header: this.translate.instant('PURCHASES.LBL_DATA_EMISSIONE'), customCellTemplate: this.invoiceDateTpl() },
      { key: 'due_date', header: this.translate.instant('PURCHASES.LBL_SCADENZA'), customCellTemplate: this.invoiceDueTpl() },
      { key: 'total_amount', header: this.translate.instant('PURCHASES.LBL_TOTALE_LORDO'), align: 'right', customCellTemplate: this.invoiceTotalTpl() },
      { key: 'payment_status', valueGetter: (row) => paymentLabel(row.payment_status ?? ''), valueLabel: paymentLabel, header: this.translate.instant('PURCHASES.COL_PAYMENT'), customCellTemplate: this.invoicePaymentTpl() },
      { key: 'approval_status', valueGetter: (row) => approval(row.approval_status ?? ''), valueLabel: approval, header: this.translate.instant('PURCHASES.COL_APPROVAL'), customCellTemplate: this.invoiceApprovalTpl() },
    ];
  });

  ngOnInit(): void {
    this.loadSuppliers();
    this.refreshKpis();
  }

  /** Sums the rows of the given statuses in a status value list of a grid. */
  private static countOf(values: GridValue[], statuses: readonly string[]): number {
    return values
      .filter((entry) => entry.value !== null && statuses.includes(entry.value))
      .reduce((sum, entry) => sum + entry.count, 0);
  }

  /** Refreshes the three KPI counters from the status value lists of the order, match and invoice grids. */
  private refreshKpis(): void {
    this.orderGrid.loadValues('status').subscribe((values) => {
      this.pendingApprovalCount.set(PurchasesComponent.countOf(values, ['pending_approval']));
    });
    this.matchGrid.loadValues('match_status').subscribe((values) => {
      this.openMatchVarianceCount.set(PurchasesComponent.countOf(values, OPEN_MATCH_VARIANCES));
    });
    this.invoiceGrid.loadValues('approval_status').subscribe((values) => {
      this.blockedInvoiceCount.set(PurchasesComponent.countOf(values, ['match_blocked']));
    });
  }

  // --- Purchase Orders Methods ---

  loadSuppliers(): void {
    this.procurementApi.getSuppliers({ per_page: 100 }).subscribe({
      next: (res) => this.suppliers.set(res.data || []),
      error: () => this.suppliers.set([]),
    });
  }

  loadOrders(): void {
    this.orderGrid.reload();
    this.refreshKpis();
  }

  onSupplierChange(supplierId: string | undefined): void {
    this.orderGrid.setFilter({ supplier_id: supplierId });
    this.refreshKpis();
  }

  onStatusChange(status: PurchaseOrderStatus | undefined): void {
    this.orderGrid.setFilter({ status });
    this.refreshKpis();
  }

  supplierName(order: PurchaseOrder): string {
    return order.supplier?.company_name || this.supplierNames().get(order.supplier_id) || order.supplier_id;
  }

  /** Runs an order action and refreshes the list; 403/409/422 show the reason given by the API. */
  private runOrderAction(request$: ReturnType<ProcurementApiService['sendPurchaseOrder']>, successKey: string, order: PurchaseOrder): void {
    request$.subscribe({
      next: () => {
        this.message.success(this.translate.instant(successKey, { number: order.po_number }));
        this.loadOrders();
      },
      error: (err) => this.message.error(apiErrorText(err) || this.translate.instant('common.errors.generic')),
    });
  }

  submitApproval(order: PurchaseOrder): void {
    this.runOrderAction(this.procurementApi.submitApproval(order.id), 'purchases.messages.submitted', order);
  }

  /** A multi-level approval leaves the order pending until its last level approves. */
  approve(order: PurchaseOrder): void {
    this.procurementApi.approvePurchaseOrder(order.id).subscribe({
      next: (res) => {
        const key =
          res.data?.status === 'pending_approval'
            ? 'purchases.messages.approval_recorded'
            : 'procurement.messages.purchase_order_approved';
        this.message.success(this.translate.instant(key, { number: order.po_number }));
        this.loadOrders();
      },
      error: (err) => this.message.error(apiErrorText(err) || this.translate.instant('common.errors.generic')),
    });
  }

  reject(order: PurchaseOrder): void {
    this.askReason({ kind: 'rejectOrder', id: order.id, title: order.po_number });
  }

  sendToSupplier(order: PurchaseOrder): void {
    this.runOrderAction(this.procurementApi.sendPurchaseOrder(order.id), 'purchases.messages.sent', order);
  }

  closeOrder(order: PurchaseOrder): void {
    this.runOrderAction(this.procurementApi.closePurchaseOrder(order.id), 'purchases.messages.closed', order);
  }

  reopenOrder(order: PurchaseOrder): void {
    this.runOrderAction(this.procurementApi.reopenPurchaseOrder(order.id), 'purchases.messages.reopened', order);
  }

  cancelOrder(order: PurchaseOrder): void {
    this.modal.confirm({
      nzTitle: this.translate.instant('PURCHASES.DLG_ANNULLARE_L_ORDINE', { po_number: order.po_number }),
      nzOkText: this.translate.instant('PURCHASES.DLG_ANNULLA_ORDINE'),
      nzOkDanger: true,
      nzCancelText: this.translate.instant('PURCHASES.DLG_CHIUDI'),
      nzOnOk: () => {
        this.runOrderAction(this.procurementApi.cancelPurchaseOrder(order.id), 'purchases.messages.cancelled', order);
      },
    });
  }

  /** Whether goods can still be received against the order. */
  canReceive(order: PurchaseOrder): boolean {
    return order.status === 'sent' || order.status === 'confirmed' || order.status === 'partially_received';
  }

  /** Mod 046: transmit the order (PDF, email, EDI, Peppol) once approved. */
  canDispatch(order: PurchaseOrder): boolean {
    return ['approved', 'sent', 'confirmed'].includes(order.status);
  }

  /** Mod 046: the supplier confirmation can be recorded after dispatch. */
  canConfirm(order: PurchaseOrder): boolean {
    return order.status === 'sent' || order.status === 'confirmed';
  }

  openDispatch(order: PurchaseOrder): void {
    this.dispatchOrder.set(order);
    this.dispatchVisible.set(true);
  }

  /** Loads the full order (the list rows carry no lines) and opens the confirmation drawer. */
  openConfirmation(order: PurchaseOrder): void {
    this.procurementApi.getPurchaseOrder(order.id).subscribe({
      next: (res) => {
        this.confirmationOrder.set(res.data);
        this.confirmationVisible.set(true);
      },
      error: (err) => this.message.error(apiErrorText(err) || this.translate.instant('common.errors.generic')),
    });
  }

  /** Asks the API for the net amounts of the line typed in the form (cascade, base quantity, tax). */
  previewPricing(): void {
    const v = this.orderForm.getRawValue();
    const steps = parseDiscountCascade(v.discount_cascade);
    if (steps === null) {
      return;
    }
    this.pricingPreviewBusy.set(true);
    this.fulfilmentApi
      .pricingPreview({
        quantity: v.quantity,
        unit_price: v.unit_price,
        discount_cascade: steps,
        uom_conversion_factor: v.uom_conversion_factor,
        tax_rate: v.tax_rate,
      })
      .subscribe({
        next: (preview) => {
          this.pricingPreview.set(preview);
          this.pricingPreviewBusy.set(false);
        },
        error: (err) => {
          this.pricingPreviewBusy.set(false);
          this.message.error(apiErrorText(err) || this.translate.instant('common.errors.generic'));
        },
      });
  }

  canCancel(order: PurchaseOrder): boolean {
    return ['draft', 'pending_approval', 'approved', 'sent'].includes(order.status);
  }

  openCreateModal(): void {
    this.orderForm.reset({
      supplier_id: '',
      currency: this.authStore.activeCurrency() === 'CHF' ? 'CHF' : 'EUR',
      expected_delivery_date: null,
      item_description: '',
      quantity: 1,
      unit_price: 0,
      tax_rate: this.authStore.activeJurisdiction() === 'CH' ? 8.1 : 22,
      uom: '',
      base_uom: '',
      uom_conversion_factor: null,
      discount_cascade: '',
    });
    this.pricingPreview.set(null);
    this.createModalVisible.set(true);
  }

  submitCreateOrder(): void {
    if (this.orderForm.invalid) {
      this.orderForm.markAllAsTouched();
      return;
    }

    this.saving.set(true);
    const formVal = this.orderForm.getRawValue();
    const payload: CreatePurchaseOrderPayload = {
      supplier_id: formVal.supplier_id,
      currency: formVal.currency,
      order_date: toIsoDay(new Date()),
      expected_delivery_date: toIsoDay(formVal.expected_delivery_date ?? new Date()),
      lines: [
        {
          description: formVal.item_description,
          quantity_ordered: formVal.quantity,
          unit_price: formVal.unit_price,
          tax_rate: formVal.tax_rate,
          uom: formVal.uom.trim() || null,
          base_uom: formVal.base_uom.trim() || null,
          uom_conversion_factor: formVal.uom_conversion_factor,
          discount_cascade: parseDiscountCascade(formVal.discount_cascade) ?? [],
        },
      ],
    };

    this.procurementApi.createPurchaseOrder(payload).subscribe({
      next: () => {
        this.saving.set(false);
        this.createModalVisible.set(false);
        this.message.success(this.translate.instant('purchases.messages.created'));
        this.loadOrders();
      },
      error: (err) => {
        this.saving.set(false);
        this.message.error(apiErrorText(err) || this.translate.instant('common.errors.generic'));
      },
    });
  }

  // --- Goods Receipts Methods ---

  loadGoodsReceipts(): void {
    this.receiptGrid.reload();
  }

  /** Loads the order with its lines, then opens the receipt form with one row per line. */
  openGoodsReceiptModal(order: PurchaseOrder): void {
    this.procurementApi.getPurchaseOrder(order.id).subscribe({
      next: (res) => {
        const detail = res.data;
        this.selectedOrderForReceipt.set(detail);
        this.receiptForm.reset({
          supplier_delivery_note_ref: '',
          received_date: toIsoDay(new Date()),
          inspection_required: false,
          notes: '',
        });
        this.receiptLines.clear();
        for (const line of (detail.lines ?? []).filter((l) => !l.is_closed)) {
          this.receiptLines.push(receiptLineGroup(this.fb, line.id));
        }
        this.goodsReceiptModalVisible.set(true);
      },
      error: (err) => this.message.error(apiErrorText(err) || this.translate.instant('common.errors.generic')),
    });
  }

  /** Lines of the order being received, in the same order as the form rows. */
  readonly receiptOrderLines = computed(() => (this.selectedOrderForReceipt()?.lines ?? []).filter((l) => !l.is_closed));

  submitGoodsReceipt(): void {
    const order = this.selectedOrderForReceipt();
    if (this.receiptForm.invalid || !order) {
      this.receiptForm.markAllAsTouched();
      return;
    }

    const formVal = this.receiptForm.getRawValue();
    const lines = formVal.lines
      .filter((line) => (line.quantity_received ?? 0) > 0)
      .map((line) => ({
        purchase_order_line_id: line.purchase_order_line_id,
        quantity_received: line.quantity_received as number,
        lot_number: line.lot_number || undefined,
      }));
    if (lines.length === 0) {
      this.message.warning(this.translate.instant('PURCHASES.RECEIPT_NO_QUANTITY'));
      return;
    }

    const payload: ProcessGoodsReceiptPayload = {
      supplier_delivery_note_ref: formVal.supplier_delivery_note_ref,
      received_date: formVal.received_date,
      inspection_required: formVal.inspection_required,
      notes: formVal.notes || undefined,
      lines,
    };

    this.saving.set(true);
    this.procurementApi.processGoodsReceipt(order.id, payload).subscribe({
      next: (res) => {
        this.saving.set(false);
        this.goodsReceiptModalVisible.set(false);
        this.message.success(this.translate.instant('PURCHASES.MSG_BOLLA_DI_RICEZIONE_REGISTRATA_CON_SUCCESSO', { value: res.data.receipt_number || this.translate.instant('PURCHASES.MSG_CREATA') }));
        this.loadOrders();
        this.loadGoodsReceipts();
      },
      error: (err) => {
        this.saving.set(false);
        this.message.error(apiErrorText(err) || this.translate.instant('PURCHASES.MSG_ERRORE_DURANTE_LA_REGISTRAZIONE_DELLA_RICEZIONE'));
      },
    });
  }

  /** Inspection is recorded per line: the quantity released to stock. */
  openInspectModal(receipt: GoodsReceipt): void {
    this.procurementApi.getGoodsReceipt(receipt.id).subscribe({
      next: (res) => {
        const detail = res.data;
        this.selectedReceipt.set(detail);
        this.inspectLines.clear();
        for (const line of detail.lines ?? []) {
          this.inspectLines.push(inspectLineGroup(this.fb, line.id, Number(line.quantity_accepted)));
        }
        this.inspectModalVisible.set(true);
      },
      error: (err) => this.message.error(apiErrorText(err) || this.translate.instant('common.errors.generic')),
    });
  }

  submitInspection(): void {
    const receipt = this.selectedReceipt();
    if (!receipt || this.inspectForm.invalid) {
      return;
    }

    const payload: InspectGoodsReceiptPayload = {
      results: this.inspectForm.getRawValue().lines.map((line) => ({
        purchase_receipt_line_id: line.purchase_receipt_line_id,
        quantity_released: line.quantity_released,
        notes: line.notes || undefined,
      })),
    };
    this.procurementApi.inspectGoodsReceipt(receipt.id, payload).subscribe({
      next: () => {
        this.inspectModalVisible.set(false);
        this.message.success(this.translate.instant('PURCHASES.MSG_ISPEZIONE_AGGIORNATA_CON_SUCCESSO'));
        this.loadGoodsReceipts();
      },
      error: (err) => this.message.error(apiErrorText(err) || this.translate.instant('PURCHASES.MSG_ERRORE_DURANTE_L_AGGIORNAMENTO_DELL_ISPEZIONE')),
    });
  }

  // --- Three-Way Match Methods ---

  loadThreeWayMatches(): void {
    this.matchGrid.reload();
    this.refreshKpis();
  }

  openExecuteMatchModal(): void {
    this.matchForm.reset({
      purchase_order_id: '',
      purchase_receipt_id: '',
      passive_invoice_id: '',
      invoice_total_amount: 0,
    });
    this.executeMatchModalVisible.set(true);
  }

  submitExecuteMatch(): void {
    if (this.matchForm.invalid) {
      this.matchForm.markAllAsTouched();
      return;
    }

    const payload: ExecuteThreeWayMatchPayload = this.matchForm.getRawValue();
    this.procurementApi.executeThreeWayMatch(payload).subscribe({
      next: (res) => {
        this.executeMatchModalVisible.set(false);
        this.message.success(this.translate.instant('PURCHASES.MSG_3_WAY_MATCH_COMPLETATO_STATO', { match_status: res.data.match_status }));
        this.loadThreeWayMatches();
        this.loadSupplierInvoices();
      },
      error: (err) => this.message.error(apiErrorText(err) || this.translate.instant('PURCHASES.MSG_ERRORE_DURANTE_L_ESECUZIONE_DEL_3')),
    });
  }

  hasOpenVariance(match: ThreeWayMatchLog): boolean {
    return OPEN_MATCH_VARIANCES.includes(match.match_status);
  }

  approveVariance(match: ThreeWayMatchLog): void {
    this.askReason({ kind: 'approveVariance', id: match.id, title: match.id });
  }

  // --- Reason dialog ---

  reasonTitleKey(): string {
    switch (this.reasonRequest()?.kind) {
      case 'rejectOrder':
        return 'PURCHASES.REJECT_ORDER_TITLE';
      case 'rejectInvoice':
        return 'RES.A.reject';
      default:
        return 'PURCHASES.APPROVE_VARIANCE_TITLE';
    }
  }

  private askReason(request: ReasonRequest): void {
    this.reasonText.set('');
    this.reasonRequest.set(request);
  }

  confirmReason(): void {
    const request = this.reasonRequest();
    const reason = this.reasonText().trim();
    if (!request || !reason) {
      return;
    }

    this.saving.set(true);
    const done = (successKey: string, reload: () => void) => ({
      next: () => {
        this.saving.set(false);
        this.reasonRequest.set(null);
        this.message.success(this.translate.instant(successKey, { number: request.title }));
        reload();
      },
      error: (err: unknown) => {
        this.saving.set(false);
        this.message.error(apiErrorText(err) || this.translate.instant('common.errors.generic'));
      },
    });

    if (request.kind === 'rejectOrder') {
      this.procurementApi
        .rejectPurchaseOrder(request.id, reason)
        .subscribe(done('purchases.messages.rejected', () => this.loadOrders()));
    } else if (request.kind === 'rejectInvoice') {
      this.procurementApi
        .rejectSupplierInvoice(request.id, reason)
        .subscribe(done('procurement.messages.supplier_invoice_rejected', () => this.loadSupplierInvoices()));
    } else {
      this.procurementApi.approveThreeWayMatchVariance(request.id, { reason }).subscribe(
        done('purchases.messages.varianceApproved', () => {
          this.loadThreeWayMatches();
          this.loadSupplierInvoices();
        }),
      );
    }
  }

  // --- Supplier Invoices (AP) Methods ---

  loadSupplierInvoices(): void {
    this.invoiceGrid.reload();
    this.refreshKpis();
  }

  invoiceSupplierName(invoice: SupplierInvoice): string {
    return (
      invoice.supplier_name ||
      (invoice.supplier_id && this.supplierNames().get(invoice.supplier_id)) ||
      invoice.supplier_id ||
      '-'
    );
  }

  isPaymentBlocked(invoice: SupplierInvoice): boolean {
    return PAYMENT_BLOCKING_APPROVALS.includes(invoice.approval_status ?? '');
  }

  canSubmitInvoiceApproval(invoice: SupplierInvoice): boolean {
    return invoice.payment_status !== 'paid' && ['pending', 'rejected', ''].includes(invoice.approval_status ?? '');
  }

  /** An approval is running: the approver of the pending level can decide (the API refuses anyone else). */
  canDecideInvoiceApproval(invoice: SupplierInvoice): boolean {
    return invoice.approval_status === 'in_approval';
  }

  approveInvoice(invoice: SupplierInvoice): void {
    this.procurementApi.approveSupplierInvoice(invoice.id).subscribe({
      next: () => {
        this.message.success(this.translate.instant('procurement.messages.supplier_invoice_approved'));
        this.loadSupplierInvoices();
      },
      error: (err) => this.message.error(apiErrorText(err) || this.translate.instant('common.errors.generic')),
    });
  }

  rejectInvoice(invoice: SupplierInvoice): void {
    this.askReason({ kind: 'rejectInvoice', id: invoice.id, title: invoice.invoice_number });
  }

  submitInvoiceApproval(invoice: SupplierInvoice): void {
    this.procurementApi.submitSupplierInvoiceApproval(invoice.id).subscribe({
      next: () => {
        this.message.success(this.translate.instant('PURCHASES.INVOICE_SUBMITTED', { number: invoice.invoice_number }));
        this.loadSupplierInvoices();
      },
      error: (err) => this.message.error(apiErrorText(err) || this.translate.instant('common.errors.generic')),
    });
  }

  /** Foreign or reverse-charge supplier invoices need an integration self-invoice (TD17/TD18/TD19). */
  canGenerateIntegration(invoice: SupplierInvoice): boolean {
    const isIntegrationDoc = ['TD16', 'TD17', 'TD18', 'TD19'].includes(invoice.document_type ?? '');
    const foreign = !!invoice.supplier_country && invoice.supplier_country.toUpperCase() !== 'IT';
    return !isIntegrationDoc && (!!invoice.reverse_charge || !!invoice.is_foreign || foreign);
  }

  /** One click: generate the integration invoice; the API may ask first whether goods or services were supplied. */
  generateIntegration(invoice: SupplierInvoice, supplyKind?: IntegrationSupplyKind): void {
    this.integrationBusy.set(true);
    this.procurementApi.generateIntegrationInvoice(invoice.id, supplyKind ? { supply_kind: supplyKind } : {}).subscribe({
      next: () => {
        this.integrationBusy.set(false);
        this.integrationInvoice.set(null);
        this.message.success(this.translate.instant('PURCHASES.INTEGRATION_SUCCESS', { number: invoice.invoice_number }));
        this.loadSupplierInvoices();
      },
      error: (err) => {
        this.integrationBusy.set(false);
        if (!supplyKind && err instanceof HttpErrorResponse && err.status === 422 && err.error?.errors?.supply_kind) {
          this.integrationSupplyKind.set('goods');
          this.integrationInvoice.set(invoice);
          return;
        }
        this.integrationInvoice.set(null);
        this.message.error(apiErrorText(err) || this.translate.instant('PURCHASES.INTEGRATION_FAILURE'));
      },
    });
  }

  confirmIntegrationSupplyKind(): void {
    const invoice = this.integrationInvoice();
    if (invoice) {
      this.generateIntegration(invoice, this.integrationSupplyKind());
    }
  }

  markInvoicePaid(invoice: SupplierInvoice): void {
    this.modal.confirm({
      nzTitle: this.translate.instant('PURCHASES.DLG_SEGNARE_LA_FATTURA_FORNITORE_COME_PAGATA', { invoice_number: invoice.invoice_number }),
      nzOkText: this.translate.instant('PURCHASES.DLG_CONFERMA_PAGAMENTO'),
      nzCancelText: this.translate.instant('PURCHASES.DLG_ANNULLA'),
      nzOnOk: () => {
        this.procurementApi.markSupplierInvoicePaid(invoice.id).subscribe({
          next: () => {
            this.message.success(this.translate.instant('PURCHASES.MSG_FATTURA_CONTRASSEGNATA_COME_PAGATA', { invoice_number: invoice.invoice_number }));
            this.loadSupplierInvoices();
          },
          error: (err) => this.message.error(apiErrorText(err) || this.translate.instant('common.errors.generic')),
        });
      },
    });
  }

  openCompetenceModal(invoice: SupplierInvoice): void {
    this.competenceInvoice.set(invoice);
    this.competenceLines.set([]);
    this.competenceLoading.set(true);
    this.procurementApi.getSupplierInvoiceLines(invoice.id).subscribe({
      next: (res) => {
        this.competenceLines.set(res.data ?? []);
        this.competenceLoading.set(false);
      },
      error: (err) => {
        this.competenceLoading.set(false);
        this.message.error(apiErrorText(err) || this.translate.instant('common.errors.generic'));
      },
    });
  }

  onSupplierLineCompetenceChange(
    lineId: string,
    range: { start: string | null; end: string | null },
  ): void {
    this.competenceLines.update((lines) =>
      lines.map((line) =>
        line.id === lineId
          ? { ...line, competence_start_date: range.start, competence_end_date: range.end }
          : line,
      ),
    );
  }

  saveSupplierLineCompetence(line: SupplierInvoiceLine): void {
    const invoice = this.competenceInvoice();
    if (!invoice) {
      return;
    }
    const pair = isValidCompetencePair(line.competence_start_date, line.competence_end_date);
    if (pair === 'incomplete') {
      this.message.error(this.translate.instant('GL.COMPETENCE_PAIR_REQUIRED'));
      return;
    }
    if (pair === 'inverted') {
      this.message.error(this.translate.instant('GL.COMPETENCE_END_BEFORE_START'));
      return;
    }
    this.competenceSavingLineId.set(line.id);
    this.procurementApi
      .updateSupplierInvoiceLineCompetence(invoice.id, line.id, {
        competence_start_date: line.competence_start_date || null,
        competence_end_date: line.competence_end_date || null,
      })
      .subscribe({
        next: (res) => {
          this.competenceSavingLineId.set(null);
          if (res.data) {
            this.competenceLines.update((lines) =>
              lines.map((item) => (item.id === line.id ? res.data! : item)),
            );
          }
          this.message.success(this.translate.instant('PURCHASES.COMPETENCE_SAVED'));
        },
        error: (err) => {
          this.competenceSavingLineId.set(null);
          this.message.error(apiErrorText(err) || this.translate.instant('common.errors.generic'));
        },
      });
  }

  openQrBillModal(): void {
    this.qrBillDraft.set(null);
    this.qrBillModalVisible.set(true);
  }

  /** Records the supplier invoice draft decoded from the uploaded QR-bill (no manual re-typing of the payment data). */
  submitQrBillDraft(): void {
    const draft = this.qrBillDraft();
    if (!draft) {
      return;
    }

    this.saving.set(true);
    this.procurementApi.scanPassiveInvoiceQrBill({ qr_payload: draft.payload }).subscribe({
      next: () => {
        this.saving.set(false);
        this.qrBillModalVisible.set(false);
        this.message.success(this.translate.instant('qrBill.upload.success'));
        this.loadSupplierInvoices();
      },
      error: (err) => {
        this.saving.set(false);
        this.message.error(apiErrorText(err) || this.translate.instant('qrBill.upload.failure'));
      },
    });
  }

  openImportSdiModal(): void {
    this.selectedXmlFile.set(null);
    this.importSdiModalVisible.set(true);
  }

  onXmlFileSelected(event: Event): void {
    const input = event.target as HTMLInputElement;
    this.selectedXmlFile.set(input.files?.item(0) ?? null);
  }

  submitImportSdi(): void {
    const file = this.selectedXmlFile();
    if (!file) {
      return;
    }

    this.saving.set(true);
    this.procurementApi.receivePassiveInvoiceXml(file).subscribe({
      next: (res) => {
        this.saving.set(false);
        this.importSdiModalVisible.set(false);
        const duplicates = (res.data || []).filter((entry) => entry.duplicate).length;
        this.message.success(
          this.translate.instant('PURCHASES.IMPORT_DONE', { count: (res.data || []).length - duplicates, duplicates }),
        );
        this.loadSupplierInvoices();
      },
      error: (err) => {
        this.saving.set(false);
        this.message.error(apiErrorText(err) || this.translate.instant('PURCHASES.MSG_ERRORE_DURANTE_L_IMPORTAZIONE_DEL_FILE'));
      },
    });
  }

  // Tag & Status helpers
  statusColor(status: PurchaseOrderStatus): string {
    switch (status) {
      case 'approved':
      case 'received':
        return 'success';
      case 'confirmed':
        return 'cyan';
      case 'pending_approval':
        return 'warning';
      case 'sent':
      case 'partially_received':
        return 'blue';
      case 'rejected':
      case 'cancelled':
        return 'error';
      default:
        return 'default';
    }
  }

  statusLabel(status: PurchaseOrderStatus): string {
    return this.translate.instant('purchases.statuses.' + status);
  }

  inspectionColor(status: string | null): string {
    switch (status) {
      case 'passed':
        return 'success';
      case 'failed':
        return 'error';
      case 'conditional':
        return 'warning';
      default:
        return 'default';
    }
  }

  matchStatusColor(status: string): string {
    if (status === 'matched') {
      return 'success';
    }
    if (status === 'rejected') {
      return 'error';
    }
    return OPEN_MATCH_VARIANCES.includes(status) ? 'warning' : 'default';
  }

  approvalColor(status: string | null | undefined): string {
    switch (status) {
      case 'approved':
        return 'success';
      case 'pending':
      case 'in_approval':
        return 'processing';
      case 'rejected':
      case 'match_blocked':
        return 'error';
      default:
        return 'default';
    }
  }

  approvalLabel(status: string | null | undefined): string {
    return this.translate.instant('PURCHASES.APPROVAL.' + (status || 'not_required'));
  }
}
