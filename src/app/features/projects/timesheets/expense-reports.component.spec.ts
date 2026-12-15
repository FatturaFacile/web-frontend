import { signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { DomSanitizer } from '@angular/platform-browser';
import { provideRouter } from '@angular/router';
import { NzMessageService } from 'ng-zorro-antd/message';
import { of, throwError } from 'rxjs';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { I18nService, PermissionsService } from '@core';
import {
  draftTotals,
  ExpenseReportsComponent,
  fromReport,
  ItemDraft,
  itemAmount,
  itemInReportCurrency,
  ReportDraft,
  toPayload,
} from './expense-reports.component';
import { TimesheetsApiService } from './timesheets-api.service';
import { ExpenseItem, ExpenseReport, TimesheetOptions } from './timesheets.models';

interface MockTimesheetsApi {
  expenseReports: ReturnType<typeof vi.fn>;
  options: ReturnType<typeof vi.fn>;
  expenseReport: ReturnType<typeof vi.fn>;
  createExpenseReport: ReturnType<typeof vi.fn>;
  updateExpenseReport: ReturnType<typeof vi.fn>;
  submitExpenseReport: ReturnType<typeof vi.fn>;
  deleteExpenseReport: ReturnType<typeof vi.fn>;
  uploadReceipt: ReturnType<typeof vi.fn>;
  receipt: ReturnType<typeof vi.fn>;
  approveExpenseReport: ReturnType<typeof vi.fn>;
  markExpenseReportPaid: ReturnType<typeof vi.fn>;
  rejectExpenseReport: ReturnType<typeof vi.fn>;
}

interface MockMessageService {
  success: ReturnType<typeof vi.fn>;
  error: ReturnType<typeof vi.fn>;
}

function makeItemDraft(change: Partial<ItemDraft> = {}): ItemDraft {
  return {
    id: null,
    expense_date: '2026-12-01',
    project_id: 'p1',
    wbs_node_id: null,
    category_code: 'MEALS',
    description: 'Lunch with the client',
    amount: 50,
    currency: 'CHF',
    exchange_rate: 1,
    vat_rate: 8.1,
    is_billable: true,
    is_reimbursable: true,
    mileage_km: null,
    mileage_rate: null,
    has_receipt: false,
    ...change,
  };
}

function makeReportDraft(
  items: ItemDraft[],
  currency: 'CHF' | 'EUR' = 'CHF',
  overrides: Partial<ReportDraft> = {},
): ReportDraft {
  return {
    id: null,
    title: ' Client visit ',
    period_start: '2026-12-01',
    period_end: '2026-12-02',
    currency,
    status: 'Draft',
    rejection_reason: null,
    items,
    ...overrides,
  };
}

function makeApiItem(overrides: Partial<ExpenseItem> = {}): ExpenseItem {
  return {
    id: 'i1',
    expense_date: '2026-12-01',
    project_id: 'p1',
    wbs_node_id: 'w1',
    category_code: 'MEALS',
    description: 'Lunch',
    amount: '50.00',
    currency: 'CHF',
    exchange_rate: '1.0000',
    vat_rate: '8.10',
    vat_amount: '3.75',
    is_billable: true,
    is_reimbursable: true,
    mileage_km: null,
    mileage_rate: null,
    receipt_path: null,
    receipt_url: null,
    billing_status: 'Unbilled',
    ...overrides,
  };
}

function makeApiReport(overrides: Partial<ExpenseReport> = {}): ExpenseReport {
  return {
    id: 'r1',
    employee_id: 'u1',
    employee_name: 'Ada Lovelace',
    title: 'Zurich Trip',
    period_start: '2026-12-01',
    period_end: '2026-12-02',
    currency: 'CHF',
    total_amount: '50.00',
    billable_amount: '50.00',
    reimbursable_amount: '50.00',
    status: 'Draft',
    rejection_reason: null,
    items: [makeApiItem()],
    ...overrides,
  };
}

const OPTIONS: TimesheetOptions = {
  projects: [
    {
      id: 'p1',
      project_number: 'P-100',
      name: 'Website',
      client_name: 'Acme',
      is_billable_default: true,
      wbs_nodes: [{ id: 'w1', code: 'W1', name: 'Design' }],
      tickets: [],
    },
  ],
  activity_types: [{ code: 'DEV', label_key: 'PROJECT_TIMESHEETS.DEV' }],
  currencies: ['CHF', 'EUR'],
  expense_categories: [
    { code: 'TRAVEL', label_key: 'PROJECT_TIMESHEETS.CAT_TRAVEL', is_mileage: false },
    { code: 'MILEAGE', label_key: 'PROJECT_TIMESHEETS.CAT_MILEAGE', is_mileage: true },
  ],
  default_mileage_rate: '0.70',
};

describe('expense report drafts', () => {
  it('computes itemAmount for mileage, standard amount, and null amount', () => {
    expect(
      itemAmount(
        makeItemDraft({ category_code: 'MILEAGE', mileage_km: 120, mileage_rate: 0.7, amount: 1 }),
      ),
    ).toBe(84);
    expect(itemAmount(makeItemDraft({ category_code: 'MEALS', amount: 42.5 }))).toBe(42.5);
    expect(itemAmount(makeItemDraft({ category_code: 'MEALS', amount: null }))).toBe(0);
  });

  it('converts itemInReportCurrency with same currency, custom rate, and zero rate fallback', () => {
    expect(itemInReportCurrency(makeItemDraft({ amount: 50, currency: 'CHF' }), 'CHF')).toBe(50);
    expect(
      itemInReportCurrency(
        makeItemDraft({ amount: 20, currency: 'EUR', exchange_rate: 1.123 }),
        'CHF',
      ),
    ).toBe(22.46);
    expect(
      itemInReportCurrency(makeItemDraft({ amount: 20, currency: 'EUR', exchange_rate: 0 }), 'CHF'),
    ).toBe(20);
  });

  it('totals billable and reimbursable amounts in the currency of the report', () => {
    const totals = draftTotals(
      makeReportDraft(
        [
          makeItemDraft({ amount: 100 }),
          makeItemDraft({ amount: 40, is_billable: false }),
          makeItemDraft({
            amount: 20,
            currency: 'EUR',
            exchange_rate: 1.1,
            is_reimbursable: false,
          }),
        ],
        'CHF',
      ),
    );

    expect(totals.total).toBe(162);
    expect(totals.billable).toBe(122);
    expect(totals.reimbursable).toBe(140);
    expect(totals.vat).toBeGreaterThan(0);
  });

  it('sends km and rate for mileage, amount for standard items, and falls back null project_id', () => {
    const payload = toPayload(
      makeReportDraft([
        makeItemDraft({
          category_code: 'MILEAGE',
          mileage_km: 10,
          mileage_rate: 0.7,
          amount: null,
          project_id: null,
        }),
        makeItemDraft({ id: 'i2', amount: 12.5, description: '  Coffee  ' }),
      ]),
    );

    expect(payload.title).toBe('Client visit');
    expect(payload.items[0]).toMatchObject({
      project_id: '',
      amount: null,
      mileage_km: 10,
      mileage_rate: 0.7,
    });
    expect(payload.items[0]).not.toHaveProperty('id');
    expect(payload.items[1]).toMatchObject({
      id: 'i2',
      description: 'Coffee',
      amount: 12.5,
      mileage_km: null,
      mileage_rate: null,
    });
  });

  it('turns a report from the API into a draft including fallback rates and receipt flags', () => {
    const report = makeApiReport({
      currency: 'EUR',
      status: 'Rejected',
      rejection_reason: 'receipt missing',
      items: [
        makeApiItem({
          id: 'i1',
          category_code: 'MILEAGE',
          description: 'Drive',
          amount: '10.00',
          currency: 'EUR',
          exchange_rate: '0',
          vat_rate: '',
          mileage_km: '20.0',
          mileage_rate: '0.5',
          receipt_path: 'a/b.pdf',
        }),
        makeApiItem({
          id: 'i2',
          mileage_km: null,
          mileage_rate: null,
          receipt_path: null,
        }),
      ],
    });
    const result = fromReport(report);

    expect(result.status).toBe('Rejected');
    expect(result.rejection_reason).toBe('receipt missing');
    expect(result.items[0]).toMatchObject({
      id: 'i1',
      exchange_rate: 1,
      vat_rate: 0,
      mileage_km: 20,
      mileage_rate: 0.5,
      has_receipt: true,
    });
    expect(result.items[1]).toMatchObject({
      id: 'i2',
      mileage_km: null,
      mileage_rate: null,
      has_receipt: false,
    });
  });
});

describe('ExpenseReportsComponent', () => {
  let fixture: ComponentFixture<ExpenseReportsComponent> | null = null;
  let api: MockTimesheetsApi;
  let message: MockMessageService;

  function createMockApi(): MockTimesheetsApi {
    return {
      expenseReports: vi.fn(() => of({ data: [makeApiReport()] })),
      options: vi.fn(() => of({ data: OPTIONS })),
      expenseReport: vi.fn(() => of({ data: makeApiReport() })),
      createExpenseReport: vi.fn(() => of({ data: makeApiReport() })),
      updateExpenseReport: vi.fn(() => of({ data: makeApiReport() })),
      submitExpenseReport: vi.fn(() => of({ data: makeApiReport({ status: 'Submitted' }) })),
      deleteExpenseReport: vi.fn(() => of({})),
      uploadReceipt: vi.fn(() => of({ data: makeApiItem({ receipt_path: 'r/i1.pdf' }) })),
      receipt: vi.fn(() => of(new Blob(['pdf'], { type: 'application/pdf' }))),
      approveExpenseReport: vi.fn(() => of({ data: makeApiReport({ status: 'Approved' }) })),
      markExpenseReportPaid: vi.fn(() => of({ data: makeApiReport({ status: 'Paid' }) })),
      rejectExpenseReport: vi.fn(() => of({ data: makeApiReport({ status: 'Rejected' }) })),
    };
  }

  async function settle(): Promise<void> {
    await fixture?.whenStable();
    fixture?.detectChanges();
  }

  async function setup(
    canWrite = true,
    apiOverrides: Partial<MockTimesheetsApi> = {},
  ): Promise<{
    component: ExpenseReportsComponent;
    element: HTMLElement;
    sanitizer: DomSanitizer;
  }> {
    TestBed.resetTestingModule();
    api = { ...createMockApi(), ...apiOverrides };
    message = {
      success: vi.fn(),
      error: vi.fn(),
    };

    await TestBed.configureTestingModule({
      imports: [ExpenseReportsComponent],
      providers: [
        provideRouter([]),
        { provide: TimesheetsApiService, useValue: api },
        { provide: NzMessageService, useValue: message },
        {
          provide: I18nService,
          useValue: {
            currentLanguage: signal('en'),
            translate: (key: string) => key,
            instant: (key: string) => key,
          },
        },
        {
          provide: PermissionsService,
          useValue: {
            canWrite: vi.fn(() => canWrite),
          },
        },
      ],
    }).compileComponents();

    fixture = TestBed.createComponent(ExpenseReportsComponent);
    fixture.detectChanges();
    await settle();

    return {
      component: fixture.componentInstance,
      element: fixture.nativeElement as HTMLElement,
      sanitizer: TestBed.inject(DomSanitizer),
    };
  }

  afterEach(() => {
    vi.restoreAllMocks();
    fixture?.destroy();
    fixture = null;
    TestBed.resetTestingModule();
  });

  it('loads reports and options on init and renders list rows', async () => {
    const { component, element } = await setup();

    expect(api.expenseReports).toHaveBeenCalledWith({ status: null, mine: true });
    expect(api.options).toHaveBeenCalled();
    expect(component.reports()).toHaveLength(1);
    expect(component.currencies()).toEqual(['CHF', 'EUR']);
    expect(component.categories()).toHaveLength(2);
    expect(component.projects()).toHaveLength(1);
    expect(component.loading()).toBe(false);
    expect(component.error()).toBe(false);
    expect(element.querySelector('[data-testid="ex-row-r1"]')).not.toBeNull();
    expect(element.querySelector('[data-testid="ex-new"]')).not.toBeNull();
  });

  it('hides write actions when user lacks write permission', async () => {
    const { component, element } = await setup(false);

    expect(component.canWrite).toBe(false);
    expect(element.querySelector('[data-testid="ex-new"]')).toBeNull();
  });

  it('sets error flag when loading reports or options fails', async () => {
    const { component } = await setup(true, {
      expenseReports: vi.fn(() => throwError(() => new Error('Network'))),
      options: vi.fn(() => throwError(() => new Error('Options failed'))),
    });

    expect(component.error()).toBe(true);
    expect(component.loading()).toBe(false);
    expect(component.currencies()).toEqual(['CHF', 'EUR']);
    expect(component.categories()).toEqual([]);
    expect(component.projects()).toEqual([]);
  });

  it('reloads reports when scope or status filter changes', async () => {
    const { component } = await setup();

    await component.onScope(false);
    expect(component.mine()).toBe(false);
    expect(api.expenseReports).toHaveBeenLastCalledWith({ status: null, mine: false });

    await component.onStatus('Submitted');
    expect(component.status()).toBe('Submitted');
    expect(api.expenseReports).toHaveBeenLastCalledWith({ status: 'Submitted', mine: false });
  });

  it('evaluates canEdit, editable, and totals across states', async () => {
    const { component } = await setup();

    expect(component.canEdit('Draft')).toBe(true);
    expect(component.canEdit('Rejected')).toBe(true);
    expect(component.canEdit('Submitted')).toBe(false);
    expect(component.canEdit('Approved')).toBe(false);
    expect(component.canEdit('Paid')).toBe(false);

    expect(component.editable()).toBe(false);
    expect(component.totals()).toEqual({ total: 0, billable: 0, reimbursable: 0, vat: 0 });

    component.openNew();
    expect(component.editable()).toBe(true);
    expect(component.draft()?.items[0]?.mileage_rate).toBe(0.7);

    component.mine.set(false);
    expect(component.editable()).toBe(true);

    component.patch({ id: 'r1', status: 'Draft' });
    expect(component.editable()).toBe(false);

    component.mine.set(true);
    expect(component.editable()).toBe(true);

    component.patch({ status: 'Submitted' });
    expect(component.editable()).toBe(false);
  });

  it('handles openNew fallback when options have zero default_mileage_rate', async () => {
    const { component } = await setup(true, {
      options: vi.fn(() => of({ data: { ...OPTIONS, default_mileage_rate: '0' } })),
    });

    component.openNew();
    expect(component.draft()?.items[0]?.mileage_rate).toBeNull();
  });

  it('opens an existing report and handles open errors', async () => {
    const { component } = await setup();

    await component.open('r1');
    expect(api.expenseReport).toHaveBeenCalledWith('r1');
    expect(component.draft()?.id).toBe('r1');

    api.expenseReport.mockReturnValueOnce(throwError(() => new Error('Not found')));
    await component.open('missing');
    expect(message.error).toHaveBeenCalledWith('PROJECT_TIMESHEETS.ERROR_GENERIC');
  });

  it('patches, adds, removes items, and computes wbsOf, amountOf, and vatOf', async () => {
    const { component } = await setup();

    // No-op calls while draft is null
    component.patch({ title: 'Ignored' });
    component.patchItem(0, { description: 'Ignored' });
    component.addItem();
    component.removeItem(0);
    expect(component.draft()).toBeNull();

    component.openNew();
    component.patch({ title: 'Business Trip' });
    expect(component.draft()?.title).toBe('Business Trip');

    component.patchItem(0, { project_id: 'p1', description: 'Train', amount: 100, vat_rate: 8.1 });
    expect(component.wbsOf('p1')).toEqual([{ id: 'w1', code: 'W1', name: 'Design' }]);
    expect(component.wbsOf('unknown')).toEqual([]);
    expect(component.wbsOf(null)).toEqual([]);
    expect(component.amountOf(component.draft()!.items[0])).toBe(100);
    expect(component.vatOf(component.draft()!.items[0])).toBeGreaterThan(0);

    component.addItem();
    expect(component.draft()?.items).toHaveLength(2);
    expect(component.draft()?.items[1]?.project_id).toBe('p1');

    component.removeItem(1);
    component.removeItem(0);
    expect(component.draft()?.items).toHaveLength(0);

    // Adding when items array is empty uses todayIso and null project_id
    component.addItem();
    expect(component.draft()?.items).toHaveLength(1);
    expect(component.draft()?.items[0]?.project_id).toBeNull();
  });

  it('validates drafts and returns expected error keys', async () => {
    const { component } = await setup();

    expect(
      component.validationErrors(
        makeReportDraft([makeItemDraft({ project_id: 'p1', description: 'Train', amount: 25 })]),
      ),
    ).toEqual([]);

    const errors = component.validationErrors(
      makeReportDraft([], 'CHF', {
        title: '   ',
        period_start: '2026-12-10',
        period_end: '2026-12-01',
      }),
    );
    expect(errors).toEqual([
      'PROJECT_TIMESHEETS.EXP_ERR_TITLE',
      'PROJECT_TIMESHEETS.EXP_ERR_PERIOD',
      'PROJECT_TIMESHEETS.EXP_ERR_NO_ITEMS',
    ]);

    expect(
      component.validationErrors(
        makeReportDraft([makeItemDraft({ project_id: null, description: ' ', amount: 0 })]),
      ),
    ).toEqual(['PROJECT_TIMESHEETS.EXP_ERR_ITEM']);
  });

  it('saves a new draft, updates and submits an existing draft, and handles validation/API errors', async () => {
    const { component } = await setup();

    // No-op when draft is null
    await component.save(false);
    expect(api.createExpenseReport).not.toHaveBeenCalled();

    // Validation failure
    component.openNew();
    await component.save(false);
    expect(message.error).toHaveBeenCalledWith('PROJECT_TIMESHEETS.EXP_ERR_TITLE');
    expect(api.createExpenseReport).not.toHaveBeenCalled();

    // Create & save without submitting
    component.patch({ title: 'Trip' });
    component.patchItem(0, { project_id: 'p1', description: 'Hotel', amount: 120 });
    await component.save(false);
    expect(api.createExpenseReport).toHaveBeenCalled();
    expect(api.submitExpenseReport).not.toHaveBeenCalled();
    expect(message.success).toHaveBeenCalledWith('PROJECT_TIMESHEETS.SAVED');
    expect(component.draft()?.id).toBe('r1');
    expect(component.saving()).toBe(false);

    // Update & submit
    await component.save(true);
    expect(api.updateExpenseReport).toHaveBeenCalledWith('r1', expect.any(Object));
    expect(api.submitExpenseReport).toHaveBeenCalledWith('r1');
    expect(message.success).toHaveBeenCalledWith('PROJECT_TIMESHEETS.EXP_SUBMITTED');
    expect(component.draft()).toBeNull();
    expect(component.saving()).toBe(false);

    // API error during save
    component.openNew();
    component.patch({ title: 'Trip' });
    component.patchItem(0, { project_id: 'p1', description: 'Hotel', amount: 120 });
    api.createExpenseReport.mockReturnValueOnce(throwError(() => new Error('Save failed')));
    await component.save(false);
    expect(message.error).toHaveBeenCalledWith('PROJECT_TIMESHEETS.ERROR_GENERIC');
    expect(component.saving()).toBe(false);
  });

  it('deletes a draft report and handles missing id or delete error', async () => {
    const { component } = await setup();

    // No-op when draft is null or id is null
    await component.remove();
    component.openNew();
    await component.remove();
    expect(api.deleteExpenseReport).not.toHaveBeenCalled();

    await component.open('r1');
    await component.remove();
    expect(api.deleteExpenseReport).toHaveBeenCalledWith('r1');
    expect(component.draft()).toBeNull();

    await component.open('r1');
    api.deleteExpenseReport.mockReturnValueOnce(throwError(() => new Error('Delete failed')));
    await component.remove();
    expect(message.error).toHaveBeenCalledWith('PROJECT_TIMESHEETS.ERROR_GENERIC');
  });

  it('validates and uploads receipts and handles upload errors', async () => {
    const { component } = await setup();
    await component.open('r1');
    const draftItem = component.draft()!.items[0];

    // Missing file
    const emptyInput = { files: [] as unknown as FileList, value: '' } as HTMLInputElement;
    await component.onFile(draftItem, { target: emptyInput } as unknown as Event);
    expect(api.uploadReceipt).not.toHaveBeenCalled();

    // Invalid file type
    const badFile = new File(['hello'], 'note.txt', { type: 'text/plain' });
    const badInput = {
      files: [badFile] as unknown as FileList,
      value: 'note.txt',
    } as HTMLInputElement;
    await component.onFile(draftItem, { target: badInput } as unknown as Event);
    expect(message.error).toHaveBeenCalledWith('PROJECT_TIMESHEETS.EXP_ERR_RECEIPT');
    expect(badInput.value).toBe('');

    // Oversized file
    const hugeFile = new File(['x'], 'big.pdf', { type: 'application/pdf' });
    Object.defineProperty(hugeFile, 'size', { value: 11 * 1024 * 1024 });
    const hugeInput = {
      files: [hugeFile] as unknown as FileList,
      value: 'big.pdf',
    } as HTMLInputElement;
    await component.onFile(draftItem, { target: hugeInput } as unknown as Event);
    expect(message.error).toHaveBeenCalledWith('PROJECT_TIMESHEETS.EXP_ERR_RECEIPT');
    expect(hugeInput.value).toBe('');

    // Valid upload
    const validFile = new File(['%PDF'], 'receipt.pdf', { type: 'application/pdf' });
    const validInput = {
      files: [validFile] as unknown as FileList,
      value: 'receipt.pdf',
    } as HTMLInputElement;
    await component.onFile(draftItem, { target: validInput } as unknown as Event);
    expect(api.uploadReceipt).toHaveBeenCalledWith('r1', 'i1', validFile);
    expect(message.success).toHaveBeenCalledWith('PROJECT_TIMESHEETS.EXP_RECEIPT_UPLOADED');

    // Upload error
    api.uploadReceipt.mockReturnValueOnce(throwError(() => new Error('Upload failed')));
    await component.onFile(draftItem, { target: validInput } as unknown as Event);
    expect(message.error).toHaveBeenCalledWith('PROJECT_TIMESHEETS.ERROR_GENERIC');
  });

  it('previews PDF and image receipts, sanitizes URL, and revokes object URLs on close/destroy', async () => {
    const createUrlSpy = vi
      .spyOn(URL, 'createObjectURL')
      .mockReturnValueOnce('blob:pdf-1')
      .mockReturnValueOnce('blob:img-2');
    const revokeUrlSpy = vi.spyOn(URL, 'revokeObjectURL').mockImplementation(() => undefined);

    const { component, sanitizer } = await setup();
    const bypassSpy = vi.spyOn(sanitizer, 'bypassSecurityTrustResourceUrl');

    // Early return when draft or item id is missing
    await component.preview(makeItemDraft({ id: null }));
    expect(api.receipt).not.toHaveBeenCalled();

    await component.open('r1');
    const draftItem = component.draft()!.items[0];

    // PDF preview
    await component.preview(draftItem);
    expect(createUrlSpy).toHaveBeenCalledTimes(1);
    expect(component.previewIsPdf()).toBe(true);
    expect(component.previewUrl()).toBe('blob:pdf-1');
    component.previewSafeUrl();
    expect(bypassSpy).toHaveBeenCalledWith('blob:pdf-1');

    // Image preview revokes previous URL
    api.receipt.mockReturnValueOnce(of(new Blob(['png'], { type: 'image/png' })));
    await component.preview(draftItem);
    expect(revokeUrlSpy).toHaveBeenCalledWith('blob:pdf-1');
    expect(component.previewIsPdf()).toBe(false);
    expect(component.previewUrl()).toBe('blob:img-2');

    // closeEditor revokes active preview
    component.closeEditor();
    expect(revokeUrlSpy).toHaveBeenCalledWith('blob:img-2');
    expect(component.previewUrl()).toBeNull();
    expect(component.draft()).toBeNull();

    // Preview error
    await component.open('r1');
    api.receipt.mockReturnValueOnce(throwError(() => new Error('Receipt missing')));
    await component.preview(draftItem);
    expect(message.error).toHaveBeenCalledWith('PROJECT_TIMESHEETS.ERROR_GENERIC');

    // ngOnDestroy calls closePreview cleanly even when previewUrl is null
    component.ngOnDestroy();
    expect(component.previewUrl()).toBeNull();
  });

  it('approves, marks paid, and rejects reports with error handling', async () => {
    const { component } = await setup();
    const submittedReport = makeApiReport({ id: 'r2', status: 'Submitted', title: 'Flight' });
    const approvedReport = makeApiReport({ id: 'r3', status: 'Approved', title: 'Hotel' });

    await component.approve(submittedReport);
    expect(api.approveExpenseReport).toHaveBeenCalledWith('r2');
    expect(message.success).toHaveBeenCalledWith('PROJECT_TIMESHEETS.EXP_APPROVED');

    await component.markPaid(approvedReport);
    expect(api.markExpenseReportPaid).toHaveBeenCalledWith('r3');
    expect(message.success).toHaveBeenCalledWith('PROJECT_TIMESHEETS.EXP_PAID');

    // Reject with no target report is a no-op
    await component.reject('Missing receipt');
    expect(api.rejectExpenseReport).not.toHaveBeenCalled();

    component.askReject(submittedReport);
    expect(component.rejecting()).toEqual(submittedReport);
    expect(component.rejectOpen()).toBe(true);

    await component.reject('No receipt');
    expect(api.rejectExpenseReport).toHaveBeenCalledWith('r2', 'No receipt');
    expect(message.success).toHaveBeenCalledWith('PROJECT_TIMESHEETS.EXP_REJECTED');
    expect(component.rejectOpen()).toBe(false);

    // Error path in act()
    api.approveExpenseReport.mockReturnValueOnce(throwError(() => new Error('Forbidden')));
    await component.approve(submittedReport);
    expect(message.error).toHaveBeenCalledWith('PROJECT_TIMESHEETS.ERROR_GENERIC');
    expect(component.saving()).toBe(false);
  });

  it('renders drawer editor branches including rejected banner, read-only alert, mileage, fx, and receipt preview', async () => {
    const rejectedReport = makeApiReport({
      id: 'r-rej',
      status: 'Rejected',
      rejection_reason: 'Need itemized receipt',
      currency: 'CHF',
      items: [
        makeApiItem({
          id: 'i-mil',
          category_code: 'MILEAGE',
          mileage_km: '30',
          mileage_rate: '0.7',
          currency: 'EUR',
          exchange_rate: '0.95',
          receipt_path: 'receipts/i-mil.pdf',
        }),
      ],
    });
    const { component } = await setup(true, {
      expenseReport: vi.fn(() => of({ data: rejectedReport })),
      expenseReports: vi.fn(() =>
        of({
          data: [
            makeApiReport({ id: 'r-sub', status: 'Submitted' }),
            makeApiReport({ id: 'r-app', status: 'Approved' }),
          ],
        }),
      ),
    });

    await component.onScope(false);
    await settle();
    expect(document.querySelector('[data-testid="ex-approve"]')).not.toBeNull();
    expect(document.querySelector('[data-testid="ex-reject"]')).not.toBeNull();
    expect(document.querySelector('[data-testid="ex-paid"]')).not.toBeNull();

    await component.open('r-rej');
    await settle();
    expect(component.draft()?.status).toBe('Rejected');
    expect(document.querySelector('[data-testid="ex-mileage-amount"]')?.textContent?.trim()).toBe(
      '21.00',
    );
    expect(document.querySelector('[data-testid="ex-preview"]')).not.toBeNull();
  });
});
