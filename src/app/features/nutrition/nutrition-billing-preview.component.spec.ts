import { HttpErrorResponse } from '@angular/common/http';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideNzIcons } from 'ng-zorro-antd/icon';
import { en_US, provideNzI18n } from 'ng-zorro-antd/i18n';
import { throwError } from 'rxjs';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { icons } from '../../icons-provider';
import {
  I18nService,
  NuBill,
  NuBillingDocument,
  NuItalianBill,
  NuSwissBill,
  NutritionApiService,
} from '@core';
import { NutritionBillingBreakdownComponent } from './nutrition-billing-breakdown.component';
import { NutritionInvoiceBuilderComponent } from './nutrition-invoice-builder.component';
import { NutritionBillingStore } from './nutrition.stores';
import { CATALOGS, carePackage, patientRecord, translateSpy, wrap } from './nutrition.testing';
import { PREVIEW_DEBOUNCE_MS } from './nutrition.util';

const italianBill: NuItalianBill = {
  jurisdiction: 'IT',
  currency: 'EUR',
  service_kind: 'healthcare',
  vat_nature: 'N4',
  net_cents: 8000,
  social_security_cents: 320,
  vat_cents: 0,
  stamp_duty_cents: 200,
  stamp_duty_charged: true,
  total_cents: 8520,
  exempt_base_cents: 8320,
  vat_rate: 0,
  social_security_rate: 4,
  social_security_fund: 'ENPAB',
  legal_reference: 'Art. 10, comma 1, n. 18, D.P.R. 633/72',
  lines: [
    {
      code: 'professional_fee',
      description: 'Follow-up consultation',
      amount_cents: 8000,
      tax_rate: 0,
    },
    {
      code: 'social_security_contribution',
      description: 'social_security_contribution',
      amount_cents: 320,
      tax_rate: 0,
    },
  ],
  sistema_ts: { applicable: true, expense_type: 'SR', opposition: false },
};

const swissBill: NuSwissBill = {
  jurisdiction: 'CH',
  currency: 'CHF',
  service_kind: 'healthcare',
  net_cents: 12000,
  vat_cents: 0,
  total_cents: 12000,
  tax_point_value: 1,
  total_units: 120,
  zsr_number: 'A123456',
  gln: '7601000000000',
  canton: 'TI',
  lines: [
    {
      code: '590.10',
      description: 'Initial consultation',
      units: 12,
      quantity: 10,
      tax_points: 120,
      amount_cents: 12000,
    },
  ],
};

describe('NutritionBillingBreakdownComponent', () => {
  function render(bill: NuBill): HTMLElement {
    TestBed.configureTestingModule({
      imports: [NutritionBillingBreakdownComponent],
      providers: [{ provide: I18nService, useValue: translateSpy() }],
    });
    const fixture = TestBed.createComponent(NutritionBillingBreakdownComponent);
    fixture.componentRef.setInput('bill', bill);
    fixture.detectChanges();
    return fixture.nativeElement as HTMLElement;
  }

  const cell = (root: HTMLElement, row: string) =>
    root.querySelector(`[data-test="${row}"]`)?.textContent?.replace(/\s+/g, ' ').trim() ?? '';

  it('shows the Italian breakdown: net fee, ENPAB contribution, VAT exemption nature N4, stamp duty and the total', () => {
    const root = render(italianBill);

    expect(root.querySelector('[data-test="breakdown-it"]')).not.toBeNull();
    expect(cell(root, 'row-net')).toContain('€80.00');
    expect(cell(root, 'row-contribution')).toContain('NUTRITION.BILL.contribution');
    expect(cell(root, 'row-contribution')).toContain('€3.20');
    expect(cell(root, 'row-vat')).toContain('NUTRITION.BILL.vatExempt');
    expect(cell(root, 'row-vat')).toContain('€0.00');
    expect(cell(root, 'row-stamp')).toContain('€2.00');
    expect(cell(root, 'row-total')).toContain('€85.20');
    expect(cell(root, 'legal-reference')).toContain('D.P.R. 633/72');
  });

  it('names the contribution line through the dictionary instead of its code', () => {
    const root = render(italianBill);

    expect(root.textContent).toContain('NUTRITION.BILL.contributionLine');
    expect(root.textContent).not.toContain('social_security_contribution');
  });

  it('tells that the Sistema TS expense is sent, opposed or not applicable', () => {
    expect(cell(render(italianBill), 'sistema-ts')).toContain('NUTRITION.BILL.sistemaTsApplies');
    TestBed.resetTestingModule();
    expect(
      cell(
        render({
          ...italianBill,
          sistema_ts: { applicable: true, expense_type: 'SR', opposition: true },
        }),
        'sistema-ts',
      ),
    ).toContain('NUTRITION.BILL.sistemaTsOpposed');
    TestBed.resetTestingModule();
    expect(
      cell(
        render({
          ...italianBill,
          sistema_ts: { applicable: false, expense_type: 'AA', opposition: false },
        }),
        'sistema-ts',
      ),
    ).toContain('NUTRITION.BILL.sistemaTsNone');
  });

  it('shows standard VAT instead of the exemption for wellness services', () => {
    const root = render({
      ...italianBill,
      service_kind: 'wellness',
      vat_nature: null,
      vat_rate: 22,
      vat_cents: 1830,
      stamp_duty_cents: 0,
      total_cents: 10150,
    });

    expect(cell(root, 'row-vat')).toContain('NUTRITION.BILL.vat');
    expect(cell(root, 'row-vat')).not.toContain('vatExempt');
    expect(cell(root, 'row-vat')).toContain('€18.30');
  });

  it('shows the Swiss tariff 590 services with tax points, the point value and the VAT exemption', () => {
    const root = render(swissBill);

    expect(root.querySelector('[data-test="breakdown-ch"]')).not.toBeNull();
    expect(root.textContent).toContain('590.10');
    expect(root.textContent).toContain('Initial consultation');
    expect(root.textContent).toContain('120');
    expect(cell(root, 'row-point-value')).toContain('1.00');
    expect(cell(root, 'row-vat')).toContain('NUTRITION.BILL.vatExemptCh');
    expect(cell(root, 'row-total')).toContain('CHF');
    expect(cell(root, 'row-total')).toContain('120.00');
  });
});

describe('NutritionInvoiceBuilderComponent preview', () => {
  let fixture: ComponentFixture<NutritionInvoiceBuilderComponent>;
  let api: Record<string, ReturnType<typeof vi.fn>>;

  const root = () => fixture.nativeElement as HTMLElement;
  const component = () =>
    fixture.componentInstance as unknown as {
      addLine(): void;
      lines: { at(index: number): { setValue(value: unknown): void } | undefined };
      form: { patchValue(value: unknown): void };
      addService(code: string): void;
    };

  async function render(
    customerId: string | null = 'c-1',
    profile: 'IT' | 'CH' = 'IT',
  ): Promise<void> {
    api['getBillingProfile'].mockReturnValue(
      wrap({ id: 'bp', jurisdiction: profile, zsr_number: 'A123456', gln: '7601000000000' }),
    );
    TestBed.configureTestingModule({
      imports: [NutritionInvoiceBuilderComponent],
      providers: [
        provideNzIcons(icons),
        provideNzI18n(en_US),
        NutritionBillingStore,
        { provide: NutritionApiService, useValue: api },
        { provide: I18nService, useValue: translateSpy() },
      ],
    });
    fixture = TestBed.createComponent(NutritionInvoiceBuilderComponent);
    fixture.componentRef.setInput('record', patientRecord({ customer_id: customerId }));
    fixture.componentRef.setInput('packages', [carePackage()]);
    fixture.componentRef.setInput('packageId', 'p-1');
    fixture.detectChanges();
    await vi.advanceTimersByTimeAsync(0);
    fixture.detectChanges();
  }

  beforeEach(() => {
    vi.useFakeTimers();
    api = {
      getDictionary: vi.fn().mockReturnValue(wrap({ locale: 'en', texts: {}, catalogs: CATALOGS })),
      getBillingProfile: vi.fn(),
      previewBilling: vi.fn().mockReturnValue(wrap(italianBill)),
      createInvoice: vi.fn().mockReturnValue(wrap({ id: 'b-1' } as NuBillingDocument)),
      listDocuments: vi.fn().mockReturnValue(wrap([])),
      listPackages: vi.fn().mockReturnValue(wrap([])),
    };
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it('previews the package price of the quick action without any line and shows the breakdown', async () => {
    await render();
    await vi.advanceTimersByTimeAsync(PREVIEW_DEBOUNCE_MS + 10);
    fixture.detectChanges();

    expect(api['previewBilling']).toHaveBeenCalledWith('r-1', {
      care_package_id: 'p-1',
      service_kind: 'healthcare',
      payment_traceable: true,
    });
    expect(root().querySelector('[data-test="breakdown-it"]')).not.toBeNull();
    expect(root().querySelector<HTMLButtonElement>('[data-test="create-invoice"]')?.disabled).toBe(
      false,
    );
  });

  it('asks for the preview again with the fee lines typed by the practitioner', async () => {
    await render();
    await vi.advanceTimersByTimeAsync(PREVIEW_DEBOUNCE_MS + 10);
    api['previewBilling'].mockClear();

    component().addLine();
    component().lines.at(0)?.setValue({ description: 'Follow-up consultation', amount: 80 });
    fixture.detectChanges();
    await vi.advanceTimersByTimeAsync(PREVIEW_DEBOUNCE_MS + 10);

    expect(api['previewBilling']).toHaveBeenCalledTimes(1);
    expect(api['previewBilling']).toHaveBeenCalledWith('r-1', {
      care_package_id: 'p-1',
      service_kind: 'healthcare',
      payment_traceable: true,
      lines: [{ description: 'Follow-up consultation', amount: 80 }],
    });
  });

  it('creates the invoice from the preview and announces the document', async () => {
    await render();
    await vi.advanceTimersByTimeAsync(PREVIEW_DEBOUNCE_MS + 10);
    fixture.detectChanges();
    const created: NuBillingDocument[] = [];
    fixture.componentInstance.created.subscribe((document) => created.push(document));

    root().querySelector<HTMLButtonElement>('[data-test="create-invoice"]')?.click();
    await vi.advanceTimersByTimeAsync(0);

    expect(api['createInvoice']).toHaveBeenCalledWith(
      'r-1',
      expect.objectContaining({ care_package_id: 'p-1' }),
    );
    expect(created.map((document) => document.id)).toEqual(['b-1']);
  });

  it('warns that a patient without a linked contact cannot be invoiced and blocks the button', async () => {
    await render(null);
    await vi.advanceTimersByTimeAsync(PREVIEW_DEBOUNCE_MS + 10);
    fixture.detectChanges();

    expect(root().querySelector('[data-test="customer-required"]')).not.toBeNull();
    expect(root().querySelector<HTMLButtonElement>('[data-test="create-invoice"]')?.disabled).toBe(
      true,
    );
  });

  it('shows the refusal of the preview (the dictionary text of the code, here the message of the API)', async () => {
    api['previewBilling'].mockReturnValue(
      throwError(
        () =>
          new HttpErrorResponse({
            status: 422,
            error: { code: 'no_billable_lines', detail: 'Nothing to bill' },
          }),
      ),
    );
    await render();
    await vi.advanceTimersByTimeAsync(PREVIEW_DEBOUNCE_MS + 10);
    fixture.detectChanges();

    expect(root().querySelector('[data-test="breakdown-it"]')).toBeNull();
    expect(root().querySelector('[data-test="preview-error"]')?.textContent).toContain(
      'Nothing to bill',
    );
    expect(root().querySelector<HTMLButtonElement>('[data-test="create-invoice"]')?.disabled).toBe(
      true,
    );
  });

  it('lets a Swiss practice pick tariff 590 services and previews them', async () => {
    api['previewBilling'].mockReturnValue(wrap(swissBill));
    await render('c-1', 'CH');
    fixture.detectChanges();

    component().addService('590.10');
    fixture.detectChanges();
    await vi.advanceTimersByTimeAsync(PREVIEW_DEBOUNCE_MS + 10);
    fixture.detectChanges();

    expect(api['previewBilling']).toHaveBeenCalledWith('r-1', {
      care_package_id: 'p-1',
      services: [{ code: '590.10', units: 12, quantity: 1 }],
    });
    expect(root().querySelector('[data-test="breakdown-ch"]')).not.toBeNull();
    expect(root().querySelector('[data-test="add-line"]')).toBeNull();
  });
});
