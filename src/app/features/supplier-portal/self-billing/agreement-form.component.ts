import { Component, DestroyRef, effect, inject, input, OnInit, output, signal, untracked } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { AbstractControl, NonNullableFormBuilder, ReactiveFormsModule, ValidationErrors, Validators } from '@angular/forms';
import { ProcurementApiService, ProcurementSupplier } from '@core';
import {
  Agreement,
  AgreementInput,
  DOCUMENT_LANGUAGES,
  DOCUMENT_TYPES,
  DocumentLanguage,
  FISCAL_REGIMES,
  FiscalRegime,
  FREQUENCIES,
  Frequency,
  SbDocumentType,
  SOURCE_TYPES,
  SourceType,
} from '@domain/supplier-portal/self-billing.models';
import { ModalActionsDirective, TranslatePipe } from '@shared';
import { NzInputModule } from 'ng-zorro-antd/input';
import { NzInputNumberModule } from 'ng-zorro-antd/input-number';
import { NzModalModule } from 'ng-zorro-antd/modal';
import { NzSelectModule } from 'ng-zorro-antd/select';
import { NzSwitchModule } from 'ng-zorro-antd/switch';
import { NzTooltipModule } from 'ng-zorro-antd/tooltip';
import { ProblemAlertComponent } from '../shared/problem-alert.component';
import { SelfBillingStore } from './self-billing.store';

const SERIES_PREFIX = /^[A-Za-z0-9]{1,8}$/;

/** The end of the validity cannot precede its start. */
function validityOrder(group: AbstractControl): ValidationErrors | null {
  const from = group.get('effectiveFrom')?.value as string;
  const to = group.get('effectiveTo')?.value as string;
  return from && to && to < from ? { endsBeforeStart: true } : null;
}

/** Create or edit (a draft agreement is replaced as a whole) of a self-billing agreement with a supplier. */
@Component({
  selector: 'app-agreement-form',
  imports: [
    ModalActionsDirective,
    NzInputModule,
    NzInputNumberModule,
    NzModalModule,
    NzSelectModule,
    NzSwitchModule,
    NzTooltipModule,
    ProblemAlertComponent,
    ReactiveFormsModule,
    TranslatePipe,
  ],
  template: `
    <nz-modal
      appModalActions
      okAction="save"
      nzWidth="760px"
      [nzVisible]="visible()"
      [nzTitle]="(agreement() ? 'SELF_BILLING.ACTION.EDIT' : 'SELF_BILLING.ACTION.CREATE_AGREEMENT') | translate"
      [nzOkDisabled]="store.saving()"
      (nzOnCancel)="closed.emit()"
      (nzOnOk)="save()"
    >
      <ng-container *nzModalContent>
        <app-sp-problem-alert [problem]="store.error()" prefix="SELF_BILLING.ERROR." [upperCase]="true" />
        <form [formGroup]="form" class="grid" data-testid="agreement-form">
          <div class="wide">
            <label for="sb-supplier">{{ 'SELF_BILLING.FIELD.SUPPLIER' | translate }}</label>
            <nz-select nzId="sb-supplier" nzShowSearch formControlName="supplierId">
              @for (supplier of suppliers(); track supplier.id) {
                <nz-option [nzValue]="supplier.id" [nzLabel]="supplier.company_name" />
              }
            </nz-select>
          </div>
          <div>
            <label for="sb-number">{{ 'SELF_BILLING.FIELD.AGREEMENT_NUMBER' | translate }}</label>
            <input nz-input id="sb-number" formControlName="agreementNumber" maxlength="40" />
          </div>
          <div>
            <label for="sb-regime">{{ 'SELF_BILLING.FIELD.FISCAL_REGIME' | translate }}</label>
            <nz-select nzId="sb-regime" formControlName="fiscalRegime">
              @for (regime of regimes; track regime) {
                <nz-option [nzValue]="regime" [nzLabel]="'SELF_BILLING.REGIME.' + regime | translate" />
              }
            </nz-select>
          </div>
          @if (form.controls.fiscalRegime.value === 'IT') {
            <div>
              <label for="sb-doctype" nz-tooltip [nzTooltipTitle]="'SELF_BILLING.TOOLTIP.DOCUMENT_TYPE' | translate">
                {{ 'SELF_BILLING.FIELD.DOCUMENT_TYPE' | translate }}
              </label>
              <nz-select nzId="sb-doctype" formControlName="documentType" [nzPlaceHolder]="'SELF_BILLING.VALIDATION.DOCUMENT_TYPE_REQUIRED' | translate">
                @for (type of documentTypes; track type) {
                  <nz-option [nzValue]="type" [nzLabel]="'SELF_BILLING.DOCUMENT_TYPE.' + type | translate" />
                }
              </nz-select>
            </div>
            <div>
              <label for="sb-supplier-regime">{{ 'SELF_BILLING.FIELD.SUPPLIER_FISCAL_REGIME' | translate }}</label>
              <input nz-input id="sb-supplier-regime" formControlName="supplierFiscalRegime" maxlength="10" />
            </div>
          }
          <div>
            <label for="sb-source">{{ 'SELF_BILLING.FIELD.SOURCE_TYPE' | translate }}</label>
            <nz-select nzId="sb-source" formControlName="sourceType">
              @for (source of sourceTypes; track source) {
                <nz-option [nzValue]="source" [nzLabel]="'SELF_BILLING.SOURCE_TYPE.' + source | translate" />
              }
            </nz-select>
          </div>
          <div>
            <label for="sb-frequency">{{ 'SELF_BILLING.FIELD.FREQUENCY' | translate }}</label>
            <nz-select nzId="sb-frequency" formControlName="frequency">
              @for (frequency of frequencies; track frequency) {
                <nz-option [nzValue]="frequency" [nzLabel]="'SELF_BILLING.FREQUENCY.' + frequency | translate" />
              }
            </nz-select>
          </div>
          <div>
            <label for="sb-from">{{ 'SELF_BILLING.FIELD.EFFECTIVE_FROM' | translate }}</label>
            <input nz-input id="sb-from" type="date" formControlName="effectiveFrom" />
          </div>
          <div>
            <label for="sb-to">{{ 'SELF_BILLING.FIELD.EFFECTIVE_TO' | translate }}</label>
            <input nz-input id="sb-to" type="date" formControlName="effectiveTo" />
            @if (form.hasError('endsBeforeStart')) {
              <small class="error">{{ 'COMMON.VALIDATION.END_AFTER_START' | translate }}</small>
            }
          </div>
          <div>
            <label for="sb-prefix" nz-tooltip [nzTooltipTitle]="'SELF_BILLING.TOOLTIP.SERIES_PREFIX' | translate">
              {{ 'SELF_BILLING.FIELD.SERIES_PREFIX' | translate }}
            </label>
            <input nz-input id="sb-prefix" formControlName="seriesPrefix" maxlength="8" data-testid="series-prefix" />
            @if (form.controls.seriesPrefix.touched && form.controls.seriesPrefix.invalid) {
              <small class="error">{{ 'SELF_BILLING.VALIDATION.SERIES_PREFIX' | translate }}</small>
            }
          </div>
          <div>
            <label for="sb-start">{{ 'SELF_BILLING.FIELD.SERIES_START_NUMBER' | translate }}</label>
            <nz-input-number nzId="sb-start" formControlName="seriesStartNumber" [nzMin]="1" [nzMax]="999999" />
          </div>
          <div>
            <label for="sb-padding">{{ 'SELF_BILLING.FIELD.SERIES_PADDING' | translate }}</label>
            <nz-input-number nzId="sb-padding" formControlName="seriesPadding" [nzMin]="1" [nzMax]="6" />
          </div>
          <div>
            <label for="sb-yearly" nz-tooltip [nzTooltipTitle]="'SELF_BILLING.TOOLTIP.SERIES_YEARLY_RESET' | translate">
              {{ 'SELF_BILLING.FIELD.SERIES_YEARLY_RESET' | translate }}
            </label>
            <nz-switch nzId="sb-yearly" formControlName="seriesYearlyReset" />
          </div>
          <div>
            <label for="sb-currency">{{ 'SELF_BILLING.FIELD.CURRENCY' | translate }}</label>
            <input nz-input id="sb-currency" formControlName="currency" maxlength="3" />
          </div>
          <div>
            <label for="sb-language">{{ 'SELF_BILLING.FIELD.DOCUMENT_LANGUAGE' | translate }}</label>
            <nz-select nzId="sb-language" formControlName="documentLanguage" nzAllowClear [nzPlaceHolder]="'SELF_BILLING.LANGUAGE_DEFAULT' | translate">
              @for (language of languages; track language) {
                <nz-option [nzValue]="language" [nzLabel]="'SELF_BILLING.LANGUAGE.' + language.toUpperCase() | translate" />
              }
            </nz-select>
          </div>
          <div>
            <label for="sb-vat-rate">{{ 'SELF_BILLING.FIELD.DEFAULT_VAT_RATE' | translate }}</label>
            <nz-input-number nzId="sb-vat-rate" formControlName="defaultVatRate" [nzMin]="0" [nzMax]="100" [nzStep]="0.1" />
            @if (form.controls.defaultVatRate.touched && form.controls.defaultVatRate.hasError('required')) {
              <small class="error">{{ 'SELF_BILLING.VALIDATION.DEFAULT_VAT_RATE_REQUIRED' | translate }}</small>
            }
          </div>
          <div>
            <label for="sb-vat-nature" nz-tooltip [nzTooltipTitle]="'SELF_BILLING.TOOLTIP.DEFAULT_VAT_NATURE' | translate">
              {{ 'SELF_BILLING.FIELD.DEFAULT_VAT_NATURE' | translate }}
            </label>
            <input nz-input id="sb-vat-nature" formControlName="defaultVatNature" maxlength="10" />
          </div>
          <div class="wide">
            <label for="sb-legal">{{ 'SELF_BILLING.FIELD.VAT_LEGAL_REFERENCE' | translate }}</label>
            <input nz-input id="sb-legal" formControlName="vatLegalReference" maxlength="200" />
          </div>
          <div>
            <label for="sb-terms-days">{{ 'SELF_BILLING.FIELD.PAYMENT_TERMS_DAYS' | translate }}</label>
            <nz-input-number nzId="sb-terms-days" formControlName="paymentTermsDays" [nzMin]="0" [nzMax]="365" />
          </div>
          <div>
            <label for="sb-terms-code">{{ 'SELF_BILLING.FIELD.PAYMENT_TERMS_CODE' | translate }}</label>
            <input nz-input id="sb-terms-code" formControlName="paymentTermsCode" maxlength="30" />
          </div>
          <div class="wide">
            <label for="sb-notes">{{ 'SELF_BILLING.FIELD.NOTES' | translate }}</label>
            <textarea nz-input id="sb-notes" rows="2" maxlength="2000" formControlName="notes"></textarea>
          </div>
        </form>
      </ng-container>
    </nz-modal>
  `,
  styles: `
    .grid {
      display: grid;
      grid-template-columns: repeat(2, 1fr);
      gap: 12px 16px;
    }
    .wide {
      grid-column: 1 / -1;
    }
    label {
      display: block;
      margin-bottom: 4px;
      font-weight: 600;
    }
    .error {
      display: block;
      color: var(--ant-color-error, #cf1322);
    }
  `,
})
export class AgreementFormComponent implements OnInit {
  readonly visible = input(false);
  /** The draft to edit; null creates a new agreement. */
  readonly agreement = input<Agreement | null>(null);
  readonly closed = output<void>();
  readonly saved = output<Agreement | null>();

  protected readonly store = inject(SelfBillingStore);
  private readonly procurement = inject(ProcurementApiService);
  private readonly fb = inject(NonNullableFormBuilder);
  private readonly destroyRef = inject(DestroyRef);

  protected readonly regimes = FISCAL_REGIMES;
  protected readonly documentTypes = DOCUMENT_TYPES;
  protected readonly sourceTypes = SOURCE_TYPES;
  protected readonly frequencies = FREQUENCIES;
  protected readonly languages = DOCUMENT_LANGUAGES;
  readonly suppliers = signal<ProcurementSupplier[]>([]);

  readonly form = this.fb.group(
    {
      supplierId: ['', Validators.required],
      agreementNumber: [''],
      fiscalRegime: this.fb.control<FiscalRegime>('IT', Validators.required),
      documentType: this.fb.control<SbDocumentType | null>('TD01'),
      sourceType: this.fb.control<SourceType>('RECEIPTS', Validators.required),
      frequency: this.fb.control<Frequency>('MONTHLY', Validators.required),
      effectiveFrom: ['', Validators.required],
      effectiveTo: [''],
      seriesPrefix: ['', [Validators.required, Validators.pattern(SERIES_PREFIX)]],
      seriesStartNumber: this.fb.control<number | null>(null),
      seriesYearlyReset: [true],
      seriesPadding: [4, [Validators.required, Validators.min(1), Validators.max(6)]],
      currency: ['EUR', [Validators.required, Validators.minLength(3), Validators.maxLength(3)]],
      documentLanguage: this.fb.control<DocumentLanguage | null>(null),
      supplierFiscalRegime: [''],
      defaultVatRate: this.fb.control<number | null>(null),
      defaultVatNature: [''],
      vatLegalReference: [''],
      paymentTermsDays: [30, [Validators.required, Validators.min(0), Validators.max(365)]],
      paymentTermsCode: [''],
      notes: [''],
    },
    { validators: validityOrder },
  );

  constructor() {
    effect(() => {
      const visible = this.visible();
      const agreement = this.agreement();
      if (visible) {
        untracked(() => this.open(agreement));
      }
    });
    // The document type is mandatory for Italy only and the default VAT rate for the SAL source.
    this.form.controls.fiscalRegime.valueChanges.pipe(takeUntilDestroyed()).subscribe(() => this.syncValidators());
    this.form.controls.sourceType.valueChanges.pipe(takeUntilDestroyed()).subscribe(() => this.syncValidators());
  }

  ngOnInit(): void {
    this.procurement
      .getSuppliers({ per_page: 100 })
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({ next: (response) => this.suppliers.set(response.data) });
  }

  save(): void {
    this.form.markAllAsTouched();
    if (this.form.invalid) {
      return;
    }
    const value = this.form.getRawValue();
    const input: AgreementInput = {
      supplierId: value.supplierId,
      agreementNumber: value.agreementNumber || null,
      fiscalRegime: value.fiscalRegime,
      documentType: value.fiscalRegime === 'IT' ? value.documentType : null,
      sourceType: value.sourceType,
      frequency: value.frequency,
      effectiveFrom: value.effectiveFrom,
      effectiveTo: value.effectiveTo || null,
      seriesPrefix: value.seriesPrefix,
      seriesStartNumber: value.seriesStartNumber,
      seriesYearlyReset: value.seriesYearlyReset,
      seriesPadding: value.seriesPadding,
      currency: value.currency,
      documentLanguage: value.documentLanguage,
      supplierFiscalRegime: value.supplierFiscalRegime || null,
      defaultVatRate: value.defaultVatRate,
      defaultVatNature: value.defaultVatNature || null,
      vatLegalReference: value.vatLegalReference || null,
      paymentTermsDays: value.paymentTermsDays,
      paymentTermsCode: value.paymentTermsCode || null,
      notes: value.notes || null,
    };
    this.store
      .saveAgreement(this.agreement()?.id ?? null, input)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe((ok) => {
        if (ok) {
          this.saved.emit(this.store.agreement());
        }
      });
  }

  private open(agreement: Agreement | null): void {
    this.store.clearError();
    this.form.reset({
      supplierId: agreement?.supplierId ?? '',
      agreementNumber: agreement?.agreementNumber ?? '',
      fiscalRegime: agreement?.fiscalRegime ?? 'IT',
      documentType: agreement?.documentType ?? (agreement && agreement.fiscalRegime === 'CH' ? null : 'TD01'),
      sourceType: agreement?.sourceType ?? 'RECEIPTS',
      frequency: agreement?.frequency ?? 'MONTHLY',
      effectiveFrom: agreement?.effectiveFrom ?? '',
      effectiveTo: agreement?.effectiveTo ?? '',
      seriesPrefix: agreement?.series.prefix ?? '',
      seriesStartNumber: null,
      seriesYearlyReset: agreement?.series.yearlyReset ?? true,
      seriesPadding: agreement?.series.padding ?? 4,
      currency: agreement?.currency ?? 'EUR',
      documentLanguage: agreement?.documentLanguage ?? null,
      supplierFiscalRegime: agreement?.supplierFiscalRegime ?? '',
      defaultVatRate: agreement?.defaultVatRate ?? null,
      defaultVatNature: agreement?.defaultVatNature ?? '',
      vatLegalReference: agreement?.vatLegalReference ?? '',
      paymentTermsDays: agreement?.paymentTermsDays ?? 30,
      paymentTermsCode: agreement?.paymentTermsCode ?? '',
      notes: agreement?.notes ?? '',
    });
    this.syncValidators();
  }

  private syncValidators(): void {
    const { documentType, defaultVatRate, fiscalRegime, sourceType } = this.form.controls;
    documentType.setValidators(fiscalRegime.value === 'IT' ? [Validators.required] : []);
    defaultVatRate.setValidators(sourceType.value === 'SAL' ? [Validators.required, Validators.min(0), Validators.max(100)] : [Validators.min(0), Validators.max(100)]);
    documentType.updateValueAndValidity({ emitEvent: false });
    defaultVatRate.updateValueAndValidity({ emitEvent: false });
  }
}
