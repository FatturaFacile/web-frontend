import { Component, computed, DestroyRef, effect, inject, input, model, output, signal } from '@angular/core';
import { takeUntilDestroyed, toObservable, toSignal } from '@angular/core/rxjs-interop';
import {
  FormControl,
  FormGroup,
  NonNullableFormBuilder,
  ReactiveFormsModule,
  Validators,
} from '@angular/forms';
import { CurrencyPipe } from '@angular/common';
import { HttpErrorResponse } from '@angular/common/http';
import { NzCheckboxModule } from 'ng-zorro-antd/checkbox';
import { NzButtonModule } from 'ng-zorro-antd/button';
import { NzDatePickerModule } from 'ng-zorro-antd/date-picker';
import { NzFormModule } from 'ng-zorro-antd/form';
import { NzModalModule } from 'ng-zorro-antd/modal';
import { NzIconModule } from 'ng-zorro-antd/icon';
import { NzInputModule } from 'ng-zorro-antd/input';
import { NzInputNumberModule } from 'ng-zorro-antd/input-number';
import { NzMessageService } from 'ng-zorro-antd/message';
import { NzSelectModule } from 'ng-zorro-antd/select';
import {
  catchError,
  debounceTime,
  distinctUntilChanged,
  EMPTY,
  map,
  of,
  startWith,
  switchMap,
  tap,
} from 'rxjs';
import {
  CompetencePeriodPickerComponent,
  DocumentCurrencyRateFieldComponent,
  DocumentLocaleSelectComponent,
  IconActionDirective,
  isValidRate,
  ModalActionsDirective,
  TranslatePipe,
} from '@shared';
import { endsNotBefore, revalidateOnStartChange } from '@shared/utils/date-validators';
import { hasSharedRuleError, validationTipKey } from '@shared/utils/validation-tip';
import { isValidCompetencePair } from '../../../general-ledger/accruals/competence-calculator.util';
import { DynamicCustomFieldsComponent } from '../../../custom-fields/dynamic-custom-fields.component';
import { CfValues } from '../../../custom-fields/custom-fields.util';
import { CrossBorderFieldsComponent } from '../../../customs/cross-border/cross-border-fields.component';
import {
  applyServerErrors,
  CatalogApiService,
  ClientApiService,
  contactDisplayName,
  documentLocaleOf,
  I18nService,
  InvoiceDetailResource,
  InvoiceItemResource,
  CreateInvoicePayload,
  FiscalPreferences,
  fiscalErrorCode,
  FORFETTARIO_NATURA,
  FORFETTARIO_REGIME,
  InvoiceApiService,
  InvoiceType,
  Jurisdiction,
  NATURA_CODES,
  serverErrorMessage,
  SettingsApiService,
  isCrossBorder,
  TaxApiService,
  TaxPreviewRequest,
  TaxPreviewResult,
} from '@core';
import {
  buildFiscalPayload,
  createFiscalControls,
  fiscalDefaults,
  fiscalItem,
  fiscalPreferences,
  isPreviewable,
} from './invoice-fiscal.form';
import { InvoiceFiscalSectionComponent } from './invoice-fiscal-section.component';
import { keepUpperCase, paErrorOf } from '../../../public-administration/pa-codes';
import {
  buildPaInvoicePayload,
  buildPaLinePayload,
  createPaInvoiceControls,
  createPaLineControls,
  paInvoiceDefaults,
  paSectionVisible,
} from '../../../public-administration/pa-invoice.form';
import {
  PaInvoiceSectionComponent,
  PaInvoiceSectionControls,
} from '../../../public-administration/pa-invoice-section.component';
import {
  buildSplitPreviewRequest,
  splitExemptionRequired,
  splitPaymentToSend,
} from '../../../public-administration/pa-split-payment';
import { InvoiceTotalsBreakdownComponent } from './invoice-totals-breakdown.component';

type ItemGroup = FormGroup<{
  description: FormControl<string>;
  quantity: FormControl<number>;
  unit_price: FormControl<number>;
  tax_rate: FormControl<number>;
  discount_percentage: FormControl<number>;
  natura: FormControl<string | null>;
  withholding_applies: FormControl<boolean>;
  fund_applies: FormControl<boolean>;
  competence_start_date: FormControl<string | null>;
  competence_end_date: FormControl<string | null>;
  pa_cig: FormControl<string>;
  pa_cup: FormControl<string>;
}>;

/** Whether a 422 carries a validation error on the `exchange_rate` field. */
function hasExchangeRateError(err: unknown): boolean {
  return (
    err instanceof HttpErrorResponse && err.status === 422 && !!(err.error as { errors?: Record<string, unknown> })?.errors?.['exchange_rate']
  );
}
/** Controls locked for a forfettario tenant (the backend rejects them with `forfettario_incompatible`). */
const FORFETTARIO_LOCKED = ['split_payment', 'reverse_charge', 'withholding_enabled'] as const;

/** Local-date `yyyy-MM-dd` (avoids UTC shifts of toISOString). */
function toIsoDate(d: Date): string {
  const p = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
}

@Component({
  selector: 'app-invoice-form-drawer',
  styleUrl: './invoice-form-drawer.component.scss',
  imports: [
    NzModalModule,
    ModalActionsDirective,
    IconActionDirective,
    ReactiveFormsModule,
    CurrencyPipe,
    NzFormModule,
    NzInputModule,
    NzInputNumberModule,
    NzSelectModule,
    NzDatePickerModule,
    NzButtonModule,
    NzIconModule,
    NzCheckboxModule,
    InvoiceFiscalSectionComponent,
    InvoiceTotalsBreakdownComponent,
    PaInvoiceSectionComponent,
    CrossBorderFieldsComponent,
    CompetencePeriodPickerComponent,
    DocumentCurrencyRateFieldComponent,
    DocumentLocaleSelectComponent,
    TranslatePipe,
    DynamicCustomFieldsComponent,
  ],
  templateUrl: './invoice-form-drawer.component.html',
})
export class InvoiceFormDrawerComponent {
  private readonly fb = inject(NonNullableFormBuilder);
  private readonly invoiceApi = inject(InvoiceApiService);
  private readonly clientApi = inject(ClientApiService);
  private readonly catalogApi = inject(CatalogApiService);
  private readonly message = inject(NzMessageService);
  private readonly i18n = inject(I18nService);
  private readonly taxApi = inject(TaxApiService);
  private readonly settingsApi = inject(SettingsApiService);

  readonly open = model(false);
  /** When set, the form is pre-populated from this invoice (client-side duplication). */
  readonly template = input<InvoiceDetailResource | null>(null);
  /** Element of the public administration section to focus when the form opens (the "go to field" of the pre-send check). */
  readonly focusField = input<string | null>(null);
  readonly saved = output<void>();
  readonly saving = signal(false);
  /** Custom fields of the invoice (Mod 010): values and validity; the type, the date and the currency are read by the visibility rules. */
  readonly customFields = signal<CfValues>({});
  readonly customValid = signal(true);
  readonly customContext = computed<CfValues>(() => {
    const v = this.formValue();
    return { invoice_type: v.invoice_type, currency: v.currency };
  });

  readonly typeOptions: { label: string; value: InvoiceType }[] = [
    { label: 'SALES.INVOICES.TYPES.STANDARD', value: 'standard' },
    { label: 'SALES.INVOICES.TYPES.SDI_ELECTRONIC', value: 'sdi_electronic' },
    { label: 'SALES.INVOICES.TYPES.CH_QR_BILL', value: 'ch_qr_bill' },
    { label: 'SALES.INVOICES.TYPES.CREDIT_NOTE', value: 'credit_note' },
    { label: 'SALES.INVOICES.TYPES.PROFORMA', value: 'proforma' },
  ];
  readonly jurisdictionOptions: { label: string; value: Jurisdiction }[] = [
    { label: 'SALES.INVOICES.JURISDICTIONS.IT', value: 'IT' },
    { label: 'SALES.INVOICES.JURISDICTIONS.CH', value: 'CH' },
  ];
  /** Exchange rate of the invoice currency (decimal string) and whether the user typed it instead of taking the resolved one. */
  protected readonly exchangeRate = signal<string | null>(null);
  protected readonly rateManual = signal(false);

  readonly form = this.fb.group({
    contact_id: this.fb.control('', Validators.required),
    /** Document locale, frozen on creation; null = the company default. */
    locale: new FormControl<string | null>(null),
    invoice_type: this.fb.control<InvoiceType>('standard', Validators.required),
    date: new FormControl<Date | null>(null, Validators.required),
    due_date: new FormControl<Date | null>(null, endsNotBefore('date', { dateOnly: true })),
    payment_term_id: this.fb.control(''),
    currency: this.fb.control('CHF', Validators.required),
    jurisdiction: this.fb.control<Jurisdiction>('CH', Validators.required),
    notes: this.fb.control('', Validators.maxLength(2000)),
    incoterm: new FormControl<string | null>(null),
    incoterm_place: new FormControl<string | null>(null, Validators.maxLength(100)),
    freight_amount: new FormControl<number | null>(null),
    insurance_amount: new FormControl<number | null>(null),
    items: this.fb.array<ItemGroup>([]),
    ...createFiscalControls(this.fb),
    ...createPaInvoiceControls(this.fb),
  });

  /** Controls of the public administration section. */
  protected readonly paControls: PaInvoiceSectionControls = {
    pa_cig: this.form.controls.pa_cig,
    pa_cup: this.form.controls.pa_cup,
    pa_cig_exemption_reason: this.form.controls.pa_cig_exemption_reason,
    pa_split_payment_exemption: this.form.controls.pa_split_payment_exemption,
    pa_reference_block: this.form.controls.pa_reference_block,
    pa_reference_id: this.form.controls.pa_reference_id,
    pa_reference_date: this.form.controls.pa_reference_date,
  };
  /** The user opened the public administration section of a private customer's invoice. */
  protected readonly paOpened = signal(false);

  /** Payment terms of the catalog: the server derives the due date and the installments from the chosen one. */
  protected readonly paymentTerms = toSignal(
    this.catalogApi.getPaymentTerms().pipe(
      map((res) => res.data),
      catchError(() => of([])),
    ),
    { initialValue: [] },
  );
  protected readonly naturaCodes = NATURA_CODES;
  /** Tenant `fiscal` preferences, loaded once when the drawer first opens. */
  private readonly fiscalPrefs = signal<FiscalPreferences | null>(null);
  private prefsRequested = false;
  protected readonly forfettario = computed(
    () => this.fiscalPrefs()?.regime_fiscale === FORFETTARIO_REGIME,
  );
  /** Last successful `POST /tax/preview` (kept when a later preview fails). */
  protected readonly preview = signal<TaxPreviewResult | null>(null);
  protected readonly previewLoading = signal(false);
  protected readonly previewError = signal<string | null>(null);

  protected readonly contactSearch = signal('');
  private readonly fetchedContacts = toSignal(
    toObservable(this.contactSearch).pipe(
      debounceTime(250),
      distinctUntilChanged(),
      startWith(''),
      switchMap((search) =>
        this.clientApi.list({ search, per_page: 20 }).pipe(
          map((res) =>
            res.data.map((c) => ({
              label: contactDisplayName(c),
              value: c.id,
              country: c.country,
              documentLanguage: c.document_language,
              publicAdministration: !!c.is_public_administration,
            })),
          ),
          catchError(() => of([])),
        ),
      ),
    ),
    { initialValue: [] },
  );
  protected readonly contactOptions = computed(() => {
    const fetched = this.fetchedContacts();
    const tpl = this.template();
    const id = tpl?.contact?.id ?? tpl?.contact_id;
    if (!id || fetched.some((o) => o.value === id)) {
      return fetched;
    }
    return [
      {
        label: tpl?.contact ? contactDisplayName(tpl.contact) : id,
        value: id,
        country: tpl?.contact?.country,
        documentLanguage: tpl?.contact?.document_language,
        publicAdministration: !!tpl?.contact?.is_public_administration,
      },
      ...fetched,
    ];
  });
  /** The counterparty is in another country than the jurisdiction of the invoice: customs data is mandatory. */
  protected readonly crossBorder = computed(() => {
    const v = this.formValue();
    const country = this.contactOptions().find((o) => o.value === v.contact_id)?.country;
    return isCrossBorder(v.jurisdiction, country);
  });

  private readonly formValue = toSignal(
    this.form.valueChanges.pipe(startWith(this.form.getRawValue())),
    {
      initialValue: this.form.getRawValue(),
    },
  );
  protected readonly currency = computed(() => this.formValue().currency ?? 'CHF');
  /** The customer is a public administration: FatturaPA format FPA12, CIG / CUP and automatic split payment. */
  protected readonly paCustomer = computed(() => {
    const id = this.formValue().contact_id;
    return !!id && !!this.contactOptions().find((o) => o.value === id)?.publicAdministration;
  });
  protected readonly paVisible = computed(() => {
    const v = this.formValue();
    return (
      this.isItalian() &&
      paSectionVisible({
        publicAdministration: this.paCustomer(),
        opened: this.paOpened(),
        value: { pa_cig: v.pa_cig ?? '', pa_cup: v.pa_cup ?? '' },
        lines: (v.items ?? []).map((i) => ({ pa_cig: i.pa_cig ?? '', pa_cup: i.pa_cup ?? '' })),
      })
    );
  });
  /** What the user decided about the split payment (a value set by the form itself is not a decision). */
  protected readonly splitChoice = computed(() => {
    const value = this.formValue().split_payment ?? false;
    return {
      publicAdministration: this.paCustomer(),
      userChose: this.form.controls.split_payment.dirty,
      value,
    };
  });
  protected readonly splitOverride = computed(() => splitExemptionRequired(this.splitChoice()));
  /** Whether the split payment was switched on by the form for a public administration (and may be switched off again). */
  private splitAuto = false;
  /** Request of the amounts summary of the PA section, from the fiscal preview. */
  protected readonly splitRequest = computed(() => {
    const v = this.formValue();
    const totals = this.preview()?.totals;
    if (!this.paCustomer() || !totals) {
      return null;
    }
    return buildSplitPreviewRequest({
      contactId: v.contact_id || null,
      reverseCharge: !!v.reverse_charge,
      withholdingEnabled: !!v.withholding_enabled,
      totals: { gross: totals.gross, vat: totals.vat, withholding: totals.withholding },
      taxRates: (v.items ?? []).map((i) => Number(i.tax_rate ?? 0)),
    });
  });
  /** Italian invoices take every fiscal figure from the backend preview; CH keeps the local totals. */
  protected readonly isItalian = computed(() => this.formValue().jurisdiction === 'IT');
  protected readonly lines = computed(() =>
    (this.formValue().items ?? []).map((i) => {
      const sub =
        (i.quantity ?? 0) * (i.unit_price ?? 0) * (1 - (i.discount_percentage ?? 0) / 100);
      return { sub, tax: sub * ((i.tax_rate ?? 0) / 100) };
    }),
  );
  protected readonly totals = computed(() => {
    const net = this.lines().reduce((s, l) => s + l.sub, 0);
    const vat = this.lines().reduce((s, l) => s + l.tax, 0);
    return { net, vat, gross: net + vat };
  });

  constructor() {
    // The API requires due_date >= date (after_or_equal:date): re-check it when the invoice date changes.
    revalidateOnStartChange(this.form, 'date', 'due_date', inject(DestroyRef));
    effect(() => {
      if (this.open()) {
        this.reset();
        this.loadFiscalPreferences();
      }
    });

    // A new document starts in the language of its contact; the user can still change it while the invoice is a draft.
    this.form.controls.contact_id.valueChanges.pipe(takeUntilDestroyed()).subscribe((id) => {
      const contact = this.contactOptions().find((option) => option.value === id);
      this.form.controls.locale.setValue(documentLocaleOf(contact?.documentLanguage, contact?.country));
      this.applyAutomaticSplitPayment(!!contact?.publicAdministration);
    });

    // Turning the split payment off for a public administration needs the reason of the exemption.
    effect(() => {
      const control = this.form.controls.pa_split_payment_exemption;
      const required = this.splitOverride();
      if (required !== control.hasValidator(Validators.required)) {
        if (required) {
          control.addValidators(Validators.required);
        } else {
          control.removeValidators(Validators.required);
        }
        control.updateValueAndValidity({ emitEvent: false });
      }
    });

    // The "go to field" of the pre-send check opens the section and moves the focus.
    effect(() => {
      const id = this.focusField();
      if (this.open() && id) {
        this.paOpened.set(true);
        setTimeout(() => document.getElementById(id)?.focus(), 150);
      }
    });

    this.form.controls.jurisdiction.valueChanges
      .pipe(takeUntilDestroyed())
      .subscribe(() => this.applyForfettarioLines());

    this.form.valueChanges
      .pipe(
        map(() => this.previewRequest()),
        distinctUntilChanged((a, b) => JSON.stringify(a) === JSON.stringify(b)),
        tap((req) => this.previewLoading.set(!!req)),
        debounceTime(300),
        switchMap((req) =>
          req
            ? this.taxApi.preview(req).pipe(
                map((res) => ({ ok: true as const, data: res.data })),
                catchError((err: unknown) => of({ ok: false as const, err })),
              )
            : EMPTY,
        ),
        takeUntilDestroyed(),
      )
      .subscribe((res) => {
        this.previewLoading.set(false);
        if (res.ok) {
          this.preview.set(res.data);
          this.previewError.set(null);
          this.clearFiscalServerErrors();
        } else {
          applyServerErrors(this.form, res.err);
          this.previewError.set(
            this.fiscalErrorText(res.err, 'SALES.INVOICES.FISCAL.PREVIEW_FAILED'),
          );
        }
      });
  }

  /** A public administration pays the VAT itself: the split payment is on unless the user turns it off. */
  private applyAutomaticSplitPayment(publicAdministration: boolean): void {
    const control = this.form.controls.split_payment;
    if (this.forfettario() || control.dirty || control.disabled) {
      return;
    }
    if (publicAdministration) {
      control.setValue(true);
      this.splitAuto = true;
    } else if (this.splitAuto) {
      control.setValue(false);
      this.splitAuto = false;
    }
  }

  private loadFiscalPreferences(): void {
    if (this.prefsRequested) {
      return;
    }
    this.prefsRequested = true;
    this.settingsApi.getTenantPreferences().subscribe({
      next: (res) => {
        this.fiscalPrefs.set(fiscalPreferences(res.data?.fiscal));
        if (this.open()) {
          this.applyFiscalDefaults();
        }
      },
      error: () => {
        this.prefsRequested = false;
      },
    });
  }

  /** Prefills the fiscal controls (duplicate source first, then tenant defaults) and the forfettario locks. */
  private applyFiscalDefaults(): void {
    const c = this.form.controls;
    const defaults = fiscalDefaults(this.fiscalPrefs(), this.template());
    const forfettario = this.forfettario();
    this.form.patchValue(
      forfettario
        ? { ...defaults, split_payment: false, reverse_charge: false, withholding_enabled: false }
        : defaults,
    );
    FORFETTARIO_LOCKED.forEach((name) => (forfettario ? c[name].disable() : c[name].enable()));
    this.applyForfettarioLines();
  }

  /** Forfettario IT invoices: lines without a natura get N2.2 and rate 0 (editable, the backend enforces it). */
  private applyForfettarioLines(): void {
    if (!this.forfettario() || this.form.controls.jurisdiction.value !== 'IT') {
      return;
    }
    this.form.controls.items.controls
      .filter((g) => !g.controls.natura.value)
      .forEach((g) => g.patchValue({ natura: FORFETTARIO_NATURA, tax_rate: 0 }));
  }

  /** Body of `POST /tax/preview`, or `null` when no preview applies (CH, closed drawer, unpriceable lines). */
  private previewRequest(): TaxPreviewRequest | null {
    const v = this.form.getRawValue();
    if (!this.open() || v.jurisdiction !== 'IT' || !isPreviewable(v.items)) {
      return null;
    }
    return {
      contact_id: v.contact_id || null,
      date: v.date ? toIsoDate(v.date) : null,
      ...buildFiscalPayload(v, { forfettario: this.forfettario(), hasContact: !!v.contact_id }),
      items: v.items.map(fiscalItem),
    };
  }

  /**
   * A later successful preview means the backend accepts the current fiscal inputs: drop the stale
   * `serverError`s of the invoice-level fiscal controls (a group error would otherwise survive untoggling it).
   */
  private clearFiscalServerErrors(): void {
    const c = this.form.controls;
    [c.split_payment, c.reverse_charge, c.fund, c.withholding, c.enasarco]
      .filter((control) => control.hasError('serverError'))
      .forEach((control) => control.updateValueAndValidity({ emitEvent: false }));
  }

  /** Readable text for a fiscal-rule 422 (`code`), or the fallback key for any other failure. */
  private fiscalErrorText(err: unknown, fallbackKey: string): string {
    const code = fiscalErrorCode(err);
    return this.i18n.translate(
      code ? `SALES.INVOICES.FISCAL.ERRORS.${code.toUpperCase()}` : fallbackKey,
    );
  }

  private reset(): void {
    const tpl = this.template();
    const currency = tpl?.currency ?? 'CHF';
    this.form.reset({
      contact_id: tpl?.contact?.id ?? tpl?.contact_id ?? '',
      locale: tpl?.locale ?? null,
      invoice_type: tpl?.invoice_type ?? 'standard',
      payment_term_id: tpl?.payment_term_id ?? '',
      currency,
      jurisdiction: tpl?.jurisdiction ?? (currency === 'EUR' ? 'IT' : 'CH'),
      notes: tpl?.notes ?? '',
      incoterm: tpl?.incoterm ?? null,
      incoterm_place: tpl?.incoterm_place ?? null,
      freight_amount: tpl?.freight_amount === null || tpl?.freight_amount === undefined ? null : Number(tpl.freight_amount),
      insurance_amount: tpl?.insurance_amount === null || tpl?.insurance_amount === undefined ? null : Number(tpl.insurance_amount),
      date: new Date(),
      due_date: null,
      ...paInvoiceDefaults(tpl),
    });
    this.splitAuto = false;
    this.paOpened.set(false);
    this.form.controls.items.clear();
    if (tpl?.items?.length) {
      tpl.items.forEach((i) => this.addItem(i));
    } else {
      this.addItem();
    }
    this.preview.set(null);
    this.previewError.set(null);
    this.exchangeRate.set(null);
    this.rateManual.set(false);
    this.applyFiscalDefaults();
  }

  addItem(item?: InvoiceItemResource): void {
    const forfettario = this.forfettario() && this.form.controls.jurisdiction.value === 'IT';
    this.form.controls.items.push(
      this.fb.group({
        description: this.fb.control(item?.description ?? '', [Validators.required, Validators.maxLength(1000)]),
        quantity: this.fb.control(item?.quantity ?? 1, [Validators.required, Validators.min(0.01)]),
        unit_price: this.fb.control(item?.unit_price ?? 0, [
          Validators.required,
          Validators.min(0),
        ]),
        tax_rate: this.fb.control(item?.tax_rate ?? (forfettario ? 0 : 8.1), [Validators.required, Validators.min(0), Validators.max(100)]),
        discount_percentage: this.fb.control(item?.discount_percentage ?? 0, [Validators.min(0), Validators.max(100)]),
        natura: new FormControl<string | null>(
          item?.natura ?? (forfettario ? FORFETTARIO_NATURA : null),
        ),
        withholding_applies: this.fb.control(item?.withholding_applies ?? true),
        fund_applies: this.fb.control(item?.fund_applies ?? true),
        competence_start_date: new FormControl<string | null>(item?.competence_start_date ?? null),
        competence_end_date: new FormControl<string | null>(item?.competence_end_date ?? null),
        ...createPaLineControls(this.fb, item),
      }),
    );
    const line = this.form.controls.items.at(this.form.controls.items.length - 1);
    keepUpperCase(line.controls.pa_cig);
    keepUpperCase(line.controls.pa_cup);
  }
  removeItem(index: number): void {
    this.form.controls.items.removeAt(index);
  }

  protected onItemCompetenceChange(
    index: number,
    range: { start: string | null; end: string | null },
  ): void {
    this.form.controls.items.at(index)?.patchValue({
      competence_start_date: range.start,
      competence_end_date: range.end,
    });
  }

  protected invoiceDateIso(): string | null {
    const d = this.formValue().date;
    return d instanceof Date ? toIsoDate(d) : null;
  }

  protected itemNetAmount(index: number): number {
    return this.lines()[index]?.sub ?? 0;
  }

  errorTip(path: string): string {
    const control = this.form.get(path);
    if (control?.hasError('required')) {
      return this.i18n.translate('COMMON.VALIDATION.REQUIRED');
    }
    const paError = paErrorOf(control);
    if (paError === 'paCig' || paError === 'paCup') {
      return this.i18n.translate(paError === 'paCig' ? 'PA.ERR.cig_invalid' : 'PA.ERR.cup_invalid', {
        code: String(control?.value ?? ''),
      });
    }
    if (hasSharedRuleError(control)) {
      return this.i18n.translate(validationTipKey(control));
    }
    if (control?.hasError('min') || control?.hasError('max') || control?.hasError('maxlength')) {
      return this.i18n.translate('COMMON.VALIDATION.INVALID_VALUE');
    }
    return serverErrorMessage(this.form, path) ?? '';
  }

  /** PA fields of the form; the exemption reason only counts while the user has turned the split payment off. */
  private paPayloadValue(v: ReturnType<typeof this.form.getRawValue>) {
    return {
      pa_cig: v.pa_cig,
      pa_cup: v.pa_cup,
      pa_cig_exemption_reason: v.pa_cig_exemption_reason,
      pa_split_payment_exemption: this.splitOverride() ? v.pa_split_payment_exemption : null,
      pa_reference_block: v.pa_reference_block,
      pa_reference_id: v.pa_reference_id,
      pa_reference_date: v.pa_reference_date,
    };
  }

  submit(): void {
    this.form.markAllAsTouched();
    this.form.controls.items.controls.forEach((g) => g.markAllAsTouched());
    const v = this.form.getRawValue();
    if (this.form.invalid || !v.date) {
      return;
    }
    const typedRate = this.rateManual() ? this.exchangeRate() : null;
    if (typedRate !== null && !isValidRate(typedRate)) {
      // The rate field shows the format error: an invalid rate is never sent.
      return;
    }
    for (const item of v.items) {
      const pair = isValidCompetencePair(item.competence_start_date, item.competence_end_date);
      if (pair === 'incomplete') {
        this.message.error(this.i18n.translate('GL.COMPETENCE_PAIR_REQUIRED'));
        return;
      }
      if (pair === 'inverted') {
        this.message.error(this.i18n.translate('GL.COMPETENCE_END_BEFORE_START'));
        return;
      }
    }
    if (!this.customValid()) {
      return;
    }
    const payload: CreateInvoicePayload = {
      contact_id: v.contact_id,
      ...(Object.keys(this.customFields()).length > 0 ? { custom_fields: this.customFields() } : {}),
      ...(v.locale ? { locale: v.locale } : {}),
      invoice_type: v.invoice_type,
      date: toIsoDate(v.date),
      due_date: v.due_date ? toIsoDate(v.due_date) : null,
      currency: v.currency,
      // A rate the user typed is sent as an override (decimal string); otherwise the server resolves it for the invoice date.
      ...(typedRate !== null ? { exchange_rate: typedRate } : {}),
      payment_term_id: v.payment_term_id || null,
      jurisdiction: v.jurisdiction,
      notes: v.notes.trim() || null,
      incoterm: v.incoterm || null,
      incoterm_place: v.incoterm_place?.trim() || null,
      freight_amount: v.freight_amount,
      insurance_amount: v.insurance_amount,
      items: v.items.map(
        ({
          description,
          quantity,
          unit_price,
          tax_rate,
          discount_percentage,
          competence_start_date,
          competence_end_date,
        }) => ({
          description,
          quantity,
          unit_price,
          tax_rate,
          discount_percentage,
          ...(competence_start_date && competence_end_date
            ? { competence_start_date, competence_end_date }
            : {}),
        }),
      ),
    };
    if (v.jurisdiction === 'IT') {
      Object.assign(
        payload,
        buildFiscalPayload(v, { forfettario: this.forfettario(), hasContact: !!v.contact_id }),
      );
      payload.items = v.items.map((item) => ({ ...fiscalItem(item), ...buildPaLinePayload(item) }));
      Object.assign(payload, buildPaInvoicePayload(this.paPayloadValue(v)));
      // The API switches the split payment on for a public administration only when the field is missing.
      const split = splitPaymentToSend(this.splitChoice());
      if (split === undefined) {
        delete payload.split_payment;
      } else {
        payload.split_payment = split;
      }
    }
    this.saving.set(true);
    this.invoiceApi.create(payload).subscribe({
      next: () => {
        this.saving.set(false);
        this.message.success(this.i18n.translate('SALES.INVOICES.MESSAGES.CREATED'));
        this.open.set(false);
        this.saved.emit();
      },
      error: (err: unknown) => {
        this.saving.set(false);
        // Laravel keys the invoice date as `date`, matching the control name.
        const unmapped = applyServerErrors(this.form, err);
        if (hasExchangeRateError(err)) {
          // No rate of the currency for the invoice date: say so instead of the bare server text.
          this.message.error(
            this.i18n.translate('SALES.INVOICES.ERRORS.NO_EXCHANGE_RATE', {
              currency: v.currency,
              date: toIsoDate(v.date as Date),
            }),
          );
          return;
        }
        if (fiscalErrorCode(err)) {
          this.message.error(this.fiscalErrorText(err, 'ERRORS.GENERIC'));
        }
        unmapped.forEach((m) => this.message.error(m));
      },
    });
  }
}
