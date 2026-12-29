import { provideHttpClient } from '@angular/common/http';
import { provideHttpClientTesting } from '@angular/common/http/testing';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { ActivatedRoute, convertToParamMap, provideRouter, Router } from '@angular/router';
import { of, throwError } from 'rxjs';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ClientApiService } from '@core/api/client-api.service';
import { ToolCalculatorsApiService } from '@core/api/tool-calculators-api.service';
import { ToolDocumentsApiService } from '@core/api/tool-documents-api.service';
import { ToolDraftsApiService } from '@core/api/tool-drafts-api.service';
import type { BillingInput, BillingOverview } from '@core/models/tool-documents.model';
import { PdfPreviewRenderer } from '../../../shared/components/pdf-preview/pdf-preview-renderer.service';
import { toolDraft, toolDraftsApiMock } from '../../../../testing/tool-drafts';
import { TOOL_CALCULATION_DELAY_MS } from '../tool-calculation';
import { BillingComponent, OVERVIEW_DELAY_MS } from './billing.component';

const answer = {
  issues: [] as string[],
  line_amounts: [100],
  vat_rows: [{ rate: 8.1, taxable: 100, tax: 8.1 }],
  net_total: 100,
  tax_total: 8.1,
  total: 108.1,
  due_date: '2027-01-27',
  reference_type: 'QRR',
  reference: '00 00000',
  payload: 'SPC',
  file_name: 'Fattura-2026-001.pdf',
};

const overview: BillingOverview = {
  next_number: '2026-001',
  documents: [
    {
      id: 'd1',
      number: '2025-009',
      customer: 'Anna',
      date: '2025-05-01',
      currency: 'CHF',
      total: 10,
      status: 'issued',
    },
  ],
  open_totals: [{ currency: 'CHF', total: 10 }],
  defaults: null,
};

const sender = {
  name: 'Test SA',
  street: 'Via Nassa',
  house_number: '1',
  postal_code: '6900',
  town: 'Lugano',
  country: 'CH',
  vat_number: 'CHE-1',
  iban: 'CH4431999123000889012',
};

describe('BillingComponent', () => {
  let fixture: ComponentFixture<BillingComponent>;
  let component: BillingComponent;
  let api: Record<
    'sender' | 'overview' | 'billing' | 'billingPdf' | 'createInvoice',
    ReturnType<typeof vi.fn>
  >;
  let drafts: ReturnType<typeof toolDraftsApiMock>;
  let downloads: string[];

  const rest = async () => {
    for (let step = 0; step < 3; step++) {
      fixture.detectChanges();
      TestBed.tick();
      await vi.advanceTimersByTimeAsync(Math.max(TOOL_CALCULATION_DELAY_MS, OVERVIEW_DELAY_MS));
    }
    fixture.detectChanges();
  };

  const element = (testId: string) =>
    (fixture.nativeElement as HTMLElement).querySelector<HTMLElement>(`[data-testid="${testId}"]`);

  const fill = async () => {
    component['patchCustomer']({ ...component['state']().customer, name: 'Anna' });
    component['patchLine'](0, { description: 'Consulting', unitPrice: '100' });
    await rest();
  };

  const create = async (tool: string, query: Record<string, string> = {}) => {
    TestBed.overrideProvider(ActivatedRoute, {
      useValue: { snapshot: { data: { tool }, queryParamMap: convertToParamMap(query) } },
    });
    await TestBed.configureTestingModule({
      imports: [BillingComponent],
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        provideRouter([]),
        { provide: ToolDocumentsApiService, useValue: api },
        { provide: ToolDraftsApiService, useValue: drafts },
        {
          provide: ClientApiService,
          useValue: { list: () => of({ data: [] }), addresses: () => of({ data: [] }) },
        },
        {
          provide: ToolCalculatorsApiService,
          useValue: {
            vatRates: () => of({ data: { countries: [{ country: 'CH', rates: [8.1, 2.6, 0] }] } }),
          },
        },
      ],
    }).compileComponents();
    fixture = TestBed.createComponent(BillingComponent);
    component = fixture.componentInstance;
    await rest();
  };

  beforeEach(() => {
    vi.useFakeTimers();
    api = {
      sender: vi.fn(() => of({ data: sender })),
      overview: vi.fn(() => of({ data: overview })),
      billing: vi.fn(() => of({ data: answer })),
      billingPdf: vi.fn(() => of(new Blob(['%PDF']))),
      createInvoice: vi.fn(() => of({ data: toolDraft('invoice') })),
    };
    drafts = toolDraftsApiMock();
    downloads = [];
    URL.createObjectURL = vi.fn(() => 'blob:billing');
    URL.revokeObjectURL = vi.fn();
    vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(function (
      this: HTMLAnchorElement,
    ) {
      downloads.push(this.download);
    });
    TestBed.overrideProvider(PdfPreviewRenderer, {
      useValue: {
        open: () => Promise.resolve(1),
        render: () => Promise.resolve(),
        close: () => undefined,
      },
    });
  });

  afterEach(() => {
    vi.useRealTimers();
    vi.restoreAllMocks();
  });

  it('starts with the next number, the company as sender and the standard VAT rate', async () => {
    await create('qr-invoice');

    expect(component['state']().number).toBe('2026-001');
    expect(component['state']().sender.name).toBe('Test SA');
    expect(component['state']().iban).toBe(sender.iban);
    expect(component['state']().lines[0].vatRate).toBe(8.1);
    expect(api.billing).not.toHaveBeenCalled();
    expect(element('billing-open-total')).not.toBeNull();
  });

  it('takes the sender and settings of the last document', async () => {
    api.overview.mockReturnValue(
      of({
        data: {
          ...overview,
          defaults: { sender: { name: 'Earlier SA' }, currency: 'EUR', vatEnabled: true },
        },
      }),
    );

    await create('qr-invoice');

    expect(component['state']().sender.name).toBe('Earlier SA');
    expect(component['state']().currency).toBe('EUR');
    expect(component['state']().vatEnabled).toBe(true);
    expect(api.sender).not.toHaveBeenCalled();
  });

  it('checks, previews and downloads an invoice, which then counts as issued', async () => {
    await create('qr-invoice');
    await fill();

    const input = api.billing.mock.lastCall?.[1] as BillingInput;
    expect(input.lines[0].unit_price).toBe(100);
    expect(api.billingPdf).toHaveBeenCalled();
    expect(component['state']().total).toBe(108.1);

    component['exportPdf']();
    await rest();

    expect(downloads).toEqual(['Fattura-2026-001.pdf']);
    expect(component['state']().status).toBe('issued');
  });

  it('lists what is missing and reports a failed download', async () => {
    api.billing.mockReturnValue(
      of({ data: { ...answer, issues: ['sender_incomplete', 'unknown'] } }),
    );
    await create('qr-invoice');
    await fill();

    expect(component['ready']()).toBe(false);
    expect(component['issueKeys']()).toEqual(['TOOLS.DOCUMENT.ISSUE_SENDER_INCOMPLETE']);
    component['exportPdf']();
    expect(downloads).toEqual([]);

    api.billing.mockReturnValue(of({ data: answer }));
    api.billingPdf.mockReturnValue(throwError(() => new Error('offline')));
    component['patch']({ notes: 'again' });
    await rest();
    component['exportPdf']();
    await rest();

    expect(component['exportFailed']()).toBe(true);
  });

  it('marks a document as closed and reopens it', async () => {
    await create('qr-invoice');
    await fill();

    component['closeDocument']();
    expect(component['state']().status).toBe('paid');
    expect(component['state']().closedOn).not.toBe('');

    component['reopenDocument']();
    expect(component['state']().status).toBe('issued');
    expect(component['state']().closedOn).toBe('');
  });

  it('adds and removes lines and flags unreadable numbers', async () => {
    await create('quote');

    component['addLine']();
    component['patchLine'](1, { unitPrice: 'abc' });
    await rest();

    expect(component['state']().lines).toHaveLength(2);
    expect(component['unreadable']('abc')).toBe(true);
    component['removeLine'](1);
    expect(component['state']().lines).toHaveLength(1);
  });

  it('starts the next document of the same sender', async () => {
    await create('quote');
    await fill();

    await component['startNew']();

    expect(component['state']().customer.name).toBe('');
    expect(component['state']().sender.name).toBe('Test SA');
    expect(component['state']().number).toBe('2026-001');
  });

  it('saves a quote and opens the invoice made of it', async () => {
    await create('quote');
    const navigate = vi.spyOn(TestBed.inject(Router), 'navigate').mockResolvedValue(true);
    await fill();

    await component['createInvoice']();
    await rest();

    expect(drafts.create).toHaveBeenCalledWith(
      'quote',
      expect.objectContaining({ title: '2026-001 - Anna' }),
    );
    expect(api.createInvoice).toHaveBeenCalledWith('new', expect.any(String));
    expect(navigate).toHaveBeenCalledWith(['/tools/qr-invoice'], {
      queryParams: { draft: 'invoice' },
    });
  });

  it('reports an invoice that could not be made', async () => {
    api.createInvoice.mockReturnValue(throwError(() => new Error('refused')));
    await create('quote');
    await fill();

    await component['createInvoice']();
    await rest();

    expect(component['createFailed']()).toBe(true);

    drafts.create.mockReturnValue(throwError(() => new Error('offline')));
    await component['startNew']();
    await fill();
    await component['createInvoice']();

    expect(component['createFailed']()).toBe(true);
  });

  it('opens the draft named in the address and saved documents of the list', async () => {
    drafts.get.mockReturnValue(of({ data: toolDraft('d9', { number: '2026-042' }) }));

    await create('qr-invoice', { draft: 'd9' });

    expect(drafts.get).toHaveBeenCalledWith('qr-invoice', 'd9');
    expect(component['state']().number).toBe('2026-042');
    expect(api.sender).not.toHaveBeenCalled();

    component['openDocument'](overview.documents[0]);
    await rest();

    expect(drafts.get).toHaveBeenCalledWith('qr-invoice', 'd1');
  });
});
