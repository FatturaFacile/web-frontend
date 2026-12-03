import { CurrencyPipe } from '@angular/common';
import { Component, computed, effect, inject, input } from '@angular/core';
import { AbstractControl, FormControl, ReactiveFormsModule } from '@angular/forms';
import { NzDatePickerModule } from 'ng-zorro-antd/date-picker';
import { NzFormModule } from 'ng-zorro-antd/form';
import { NzInputModule } from 'ng-zorro-antd/input';
import { NzSelectModule } from 'ng-zorro-antd/select';
import { NzSpinModule } from 'ng-zorro-antd/spin';
import { NzTagModule } from 'ng-zorro-antd/tag';
import { I18nService, PaReferenceBlock, SplitPreviewRequest } from '@core';
import { TranslatePipe } from '@shared';
import { keepUpperCase } from './pa-codes';
import { invoiceFormat, splitSummaryRows } from './pa-split-payment';
import { PaDictionaryStore, PaFormStore } from './pa.stores';

/** Controls of the drawer form this section edits (names are the keys of the payload). */
export interface PaInvoiceSectionControls {
  pa_cig: FormControl<string>;
  pa_cup: FormControl<string>;
  pa_cig_exemption_reason: FormControl<string | null>;
  pa_split_payment_exemption: FormControl<string | null>;
  pa_reference_block: FormControl<PaReferenceBlock | null>;
  pa_reference_id: FormControl<string>;
  pa_reference_date: FormControl<Date | null>;
}

/**
 * Public administration section of the invoice form (issue #285): format badge, CIG / CUP, CIG exemption reason,
 * reference block, split payment exemption and the live summary of the amounts. The split payment toggle is the one of
 * the fiscal section; this section explains it and asks for the exemption reason when the user turns it off.
 * Every text is a key of the translation store; the figures come from the API.
 */
@Component({
  selector: 'app-pa-invoice-section',
  imports: [
    CurrencyPipe,
    NzDatePickerModule,
    NzFormModule,
    NzInputModule,
    NzSelectModule,
    NzSpinModule,
    NzTagModule,
    ReactiveFormsModule,
    TranslatePipe,
  ],
  providers: [PaFormStore],
  styles: [
    '.pa-invoice { margin: var(--space-3, 12px) 0; padding: var(--space-3, 12px); border: 1px solid var(--border-color, rgba(0, 0, 0, 0.08)); border-radius: 6px; }',
    '.pa-invoice legend { padding: 0 var(--space-2, 8px); font-weight: 600; }',
    '.badges { display: flex; gap: var(--space-2, 8px); flex-wrap: wrap; margin-bottom: var(--space-2, 8px); }',
    '.grid { display: grid; grid-template-columns: repeat(auto-fit, minmax(14rem, 1fr)); gap: 0 var(--space-3, 12px); }',
    '.summary { margin-top: var(--space-3, 12px); padding: var(--space-3, 12px); background: var(--surface-muted, #f5f5f5); border-radius: 6px; }',
    '.summary dl { display: grid; grid-template-columns: 1fr auto; gap: 4px var(--space-3, 12px); margin: 0; }',
    '.summary dd { margin: 0; text-align: right; font-variant-numeric: tabular-nums; }',
    '.summary .emphasis { font-weight: 600; }',
    '.muted { color: var(--text-secondary, rgba(0, 0, 0, 0.65)); }',
  ],
  template: `
    <fieldset class="pa-invoice" data-testid="pa-invoice-section">
      <legend>{{ 'PA.UI.invoice.section' | translate }}</legend>

      <div class="badges">
        <nz-tag nzColor="blue" data-testid="pa-format">{{
          'PA.UI.invoice.format_badge' | translate: { format: format() }
        }}</nz-tag>
        @if (nsoOrderId(); as order) {
          <nz-tag nzColor="cyan" data-testid="pa-nso-badge">{{
            'PA.UI.invoice.nso_badge' | translate: { order: order }
          }}</nz-tag>
        }
      </div>

      <div class="grid">
        <nz-form-item>
          <nz-form-label nzFor="pa-field-pa_cig">{{
            'PA.UI.invoice.cig' | translate
          }}</nz-form-label>
          <nz-form-control
            nzHasFeedback
            [nzValidateStatus]="controls().pa_cig"
            [nzErrorTip]="codeError(controls().pa_cig, 'cig')"
          >
            <input
              nz-input
              id="pa-field-pa_cig"
              maxlength="10"
              autocomplete="off"
              data-testid="pa-cig"
              [formControl]="controls().pa_cig"
              [attr.aria-describedby]="'pa-cig-hint'"
            />
            <small id="pa-cig-hint" class="muted">{{ 'PA.UI.invoice.cig_hint' | translate }}</small>
          </nz-form-control>
        </nz-form-item>

        <nz-form-item>
          <nz-form-label nzFor="pa-field-pa_cup">{{
            'PA.UI.invoice.cup' | translate
          }}</nz-form-label>
          <nz-form-control
            nzHasFeedback
            [nzValidateStatus]="controls().pa_cup"
            [nzErrorTip]="codeError(controls().pa_cup, 'cup')"
          >
            <input
              nz-input
              id="pa-field-pa_cup"
              maxlength="15"
              autocomplete="off"
              data-testid="pa-cup"
              [formControl]="controls().pa_cup"
              [attr.aria-describedby]="'pa-cup-hint'"
            />
            <small id="pa-cup-hint" class="muted">{{ 'PA.UI.invoice.cup_hint' | translate }}</small>
          </nz-form-control>
        </nz-form-item>

        <nz-form-item>
          <nz-form-label nzFor="pa-field-pa_cig_exemption_reason">{{
            'PA.UI.invoice.cig_exemption' | translate
          }}</nz-form-label>
          <nz-form-control [nzErrorTip]="serverError(controls().pa_cig_exemption_reason)">
            <nz-select
              nzId="pa-field-pa_cig_exemption_reason"
              nzAllowClear
              data-testid="pa-cig-exemption"
              [formControl]="controls().pa_cig_exemption_reason"
              [nzPlaceHolder]="'PA.UI.invoice.cig_exemption_none' | translate"
            >
              @for (reason of catalogs()?.cig_exemption_reasons ?? []; track reason) {
                <nz-option
                  [nzValue]="reason"
                  [nzLabel]="'PA.CIG_EXEMPTION.' + reason | translate"
                />
              }
            </nz-select>
          </nz-form-control>
        </nz-form-item>

        <nz-form-item>
          <nz-form-label nzFor="pa-field-pa_reference_block">{{
            'PA.UI.invoice.reference_block' | translate
          }}</nz-form-label>
          <nz-form-control [nzErrorTip]="serverError(controls().pa_reference_block)">
            <nz-select
              nzId="pa-field-pa_reference_block"
              nzAllowClear
              data-testid="pa-reference-block"
              [formControl]="controls().pa_reference_block"
            >
              @for (block of catalogs()?.reference_blocks ?? []; track block) {
                <nz-option
                  [nzValue]="block"
                  [nzLabel]="'PA.REFERENCE_BLOCK.' + block | translate"
                />
              }
            </nz-select>
          </nz-form-control>
        </nz-form-item>

        <nz-form-item>
          <nz-form-label nzFor="pa-field-pa_reference_id">{{
            'PA.UI.invoice.reference_id' | translate
          }}</nz-form-label>
          <nz-form-control
            [nzErrorTip]="serverError(controls().pa_reference_id)"
            [nzValidateStatus]="controls().pa_reference_id"
          >
            <input
              nz-input
              id="pa-field-pa_reference_id"
              maxlength="20"
              [formControl]="controls().pa_reference_id"
            />
          </nz-form-control>
        </nz-form-item>

        <nz-form-item>
          <nz-form-label nzFor="pa-field-pa_reference_date">{{
            'PA.UI.invoice.reference_date' | translate
          }}</nz-form-label>
          <nz-form-control [nzErrorTip]="serverError(controls().pa_reference_date)">
            <nz-date-picker
              id="pa-field-pa_reference_date"
              nzFormat="dd.MM.yyyy"
              [formControl]="controls().pa_reference_date"
            />
          </nz-form-control>
        </nz-form-item>
      </div>

      @if (publicAdministration()) {
        @if (splitOverride()) {
          <nz-form-item>
            <nz-form-label
              nzFor="pa-field-pa_split_payment_exemption"
              [nzRequired]="exemptionRequired()"
              >{{ 'PA.UI.invoice.split_exemption' | translate }}</nz-form-label
            >
            <nz-form-control
              [nzValidateStatus]="controls().pa_split_payment_exemption"
              [nzErrorTip]="exemptionError()"
            >
              <nz-select
                nzId="pa-field-pa_split_payment_exemption"
                nzAllowClear
                data-testid="pa-split-exemption"
                [formControl]="controls().pa_split_payment_exemption"
              >
                @for (reason of catalogs()?.split_payment_exemptions ?? []; track reason) {
                  <nz-option
                    [nzValue]="reason"
                    [nzLabel]="'PA.SPLIT.REASON.' + reason | translate"
                  />
                }
              </nz-select>
            </nz-form-control>
          </nz-form-item>
        } @else {
          <p class="muted" data-testid="pa-split-auto">
            {{ 'PA.UI.invoice.split_auto' | translate }}
          </p>
        }
      }

      @if (summary(); as rows) {
        <div class="summary" data-testid="pa-summary" aria-live="polite">
          <h5>{{ 'PA.UI.invoice.summary_title' | translate }}</h5>
          <nz-spin [nzSpinning]="store.splitLoading()">
            <dl>
              @for (row of rows; track row.key) {
                <dt [class.emphasis]="row.emphasis">{{ row.key | translate }}</dt>
                <dd [class.emphasis]="row.emphasis">
                  {{ row.amount | currency: currency() : 'symbol' : '1.2-2' }}
                </dd>
              }
            </dl>
          </nz-spin>
          @if (store.split()?.reason_label; as reason) {
            @if (!store.split()?.applies) {
              <p class="muted">{{ reason }}</p>
            }
          }
        </div>
      }
    </fieldset>
  `,
})
export class PaInvoiceSectionComponent {
  protected readonly store = inject(PaFormStore);
  private readonly dictionary = inject(PaDictionaryStore);
  private readonly i18n = inject(I18nService);

  readonly controls = input.required<PaInvoiceSectionControls>();
  /** The customer of the invoice is a public administration. */
  readonly publicAdministration = input(false);
  /** The user turned the split payment off: the exemption reason is asked. */
  readonly splitOverride = input(false);
  readonly exemptionRequired = input(false);
  /** Request of the amounts summary, built by the form from the fiscal preview; null while there is nothing to show. */
  readonly splitRequest = input<SplitPreviewRequest | null>(null);
  readonly currency = input('EUR');
  /** NSO order the invoice comes from, when it has one. */
  readonly nsoOrderId = input<string | null>(null);

  protected readonly catalogs = this.dictionary.catalogs;
  protected readonly format = computed(() => invoiceFormat(this.publicAdministration()));
  protected readonly summary = computed(() => {
    const result = this.store.split();
    return result && this.splitRequest() ? splitSummaryRows(result) : null;
  });

  constructor() {
    void this.dictionary.load();

    effect((onCleanup) => {
      const { pa_cig, pa_cup } = this.controls();
      const stops = [keepUpperCase(pa_cig), keepUpperCase(pa_cup)];
      onCleanup(() => stops.forEach((stop) => stop()));
    });

    this.store.previewSplit(this.splitRequest);
  }

  protected codeError(control: AbstractControl, kind: 'cig' | 'cup'): string {
    if (control.hasError(kind === 'cig' ? 'paCig' : 'paCup')) {
      return this.i18n.translate(kind === 'cig' ? 'PA.ERR.cig_invalid' : 'PA.ERR.cup_invalid', {
        code: String(control.value ?? ''),
      });
    }
    return this.serverError(control);
  }

  protected exemptionError(): string {
    const control = this.controls().pa_split_payment_exemption;
    if (control.hasError('required')) {
      return this.i18n.translate('PA.ERR.split_payment_required');
    }
    return this.serverError(control);
  }

  protected serverError(control: AbstractControl): string {
    const error: unknown = control.errors?.['serverError'];
    return typeof error === 'string' ? error : '';
  }
}
