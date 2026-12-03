import { Component, effect, inject, input, output, signal, untracked } from '@angular/core';
import { NonNullableFormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { NzButtonModule } from 'ng-zorro-antd/button';
import { NzInputModule } from 'ng-zorro-antd/input';
import { NzMessageService } from 'ng-zorro-antd/message';
import { NzModalModule } from 'ng-zorro-antd/modal';
import { NzSelectModule } from 'ng-zorro-antd/select';
import { DL_INSTALLMENT_FREQUENCIES, DL_LEASING_METHODS, DlLeasing, TranslateService } from '@core';
import { TranslatePipe } from '@shared';
import { DlOutcome } from './debt-leasing.util';
import { emptyLeasingForm, leasingFormOf, leasingPayloadOf } from './leasing-form';
import { LeasingStore } from './leasing.store';
import { DebtLeasingLookupsStore } from './lookups.store';
import { OutcomeAlertComponent } from './outcome-alert.component';

/** Create / edit modal of a leasing contract; the implicit rate (TIR) is computed by the API and shown from the saved contract. */
@Component({
  selector: 'app-dl-leasing-form',
  imports: [
    NzButtonModule,
    NzInputModule,
    NzModalModule,
    NzSelectModule,
    OutcomeAlertComponent,
    ReactiveFormsModule,
    TranslatePipe,
  ],
  styleUrl: './debt-leasing.scss',
  template: `
    <nz-modal
      [nzVisible]="visible()"
      [nzWidth]="780"
      [nzTitle]="
        (lease() ? 'debtLeasing.leasing.editTitle' : 'debtLeasing.leasing.createTitle') | translate
      "
      [nzFooter]="footer"
      (nzOnCancel)="closed.emit()"
    >
      <ng-container *nzModalContent>
        <app-dl-outcome-alert [outcome]="outcome()" (dismissed)="outcome.set(null)" />
        @if (lease(); as saved) {
          <p data-test="tir">
            {{ 'debtLeasing.leasing.implicitRate' | translate }}:
            <strong>{{
              saved.implicit_interest_rate_tir ? saved.implicit_interest_rate_tir + ' %' : '—'
            }}</strong>
          </p>
        }
        <form [formGroup]="form" autocomplete="off" (ngSubmit)="save()">
          <div class="form-grid">
            <label class="field" for="dl-ls-number">
              <span>{{ 'debtLeasing.field.contractNumber' | translate }}</span>
              <input nz-input id="dl-ls-number" formControlName="contract_number" maxlength="80" />
            </label>
            <label class="field" for="dl-ls-lessor">
              <span>{{ 'debtLeasing.field.lessor' | translate }}</span>
              <nz-select nzId="dl-ls-lessor" nzShowSearch formControlName="lessor_company_id">
                @for (option of lookups.contacts(); track option.id) {
                  <nz-option [nzValue]="option.id" [nzLabel]="option.label"></nz-option>
                }
              </nz-select>
            </label>
            <label class="field" for="dl-ls-method">
              <span>{{ 'debtLeasing.field.accountingMethod' | translate }}</span>
              <nz-select
                nzId="dl-ls-method"
                formControlName="accounting_method"
                data-test="accounting-method"
              >
                @for (method of methods; track method) {
                  <nz-option
                    [nzValue]="method"
                    [nzLabel]="'debtLeasing.enum.leasingMethod.' + method | translate"
                  ></nz-option>
                }
              </nz-select>
            </label>
            <label class="field" for="dl-ls-currency">
              <span>{{ 'debtLeasing.field.currency' | translate }}</span>
              <input nz-input id="dl-ls-currency" formControlName="currency" maxlength="3" />
            </label>
            <label class="field" for="dl-ls-asset">
              <span>{{ 'debtLeasing.field.assetValue' | translate }}</span>
              <input nz-input id="dl-ls-asset" inputmode="decimal" formControlName="asset_value" />
            </label>
            <label class="field" for="dl-ls-maxi">
              <span>{{ 'debtLeasing.field.maxicanone' | translate }}</span>
              <input
                nz-input
                id="dl-ls-maxi"
                inputmode="decimal"
                formControlName="initial_down_payment_maxicanone"
              />
            </label>
            <label class="field" for="dl-ls-count">
              <span>{{ 'debtLeasing.field.installmentsCount' | translate }}</span>
              <input
                nz-input
                id="dl-ls-count"
                inputmode="numeric"
                formControlName="monthly_installments_count"
              />
            </label>
            <label class="field" for="dl-ls-amount">
              <span>{{ 'debtLeasing.field.installmentAmount' | translate }}</span>
              <input
                nz-input
                id="dl-ls-amount"
                inputmode="decimal"
                formControlName="periodic_installment_amount"
              />
            </label>
            <label class="field" for="dl-ls-buyout">
              <span>{{ 'debtLeasing.field.buyout' | translate }}</span>
              <input
                nz-input
                id="dl-ls-buyout"
                inputmode="decimal"
                formControlName="final_redemption_buyout_amount"
              />
            </label>
            <label class="field" for="dl-ls-frequency">
              <span>{{ 'debtLeasing.field.frequency' | translate }}</span>
              <nz-select nzId="dl-ls-frequency" formControlName="installment_frequency">
                @for (frequency of frequencies; track frequency) {
                  <nz-option
                    [nzValue]="frequency"
                    [nzLabel]="'debtLeasing.enum.frequency.' + frequency | translate"
                  ></nz-option>
                }
              </nz-select>
            </label>
            <label class="field" for="dl-ls-start">
              <span>{{ 'debtLeasing.field.startDate' | translate }}</span>
              <input nz-input id="dl-ls-start" type="date" formControlName="start_date" />
            </label>
            <label class="field" for="dl-ls-life">
              <span>{{ 'debtLeasing.field.usefulLifeMonths' | translate }}</span>
              <input
                nz-input
                id="dl-ls-life"
                inputmode="numeric"
                formControlName="useful_life_months"
              />
            </label>
            <label class="field" for="dl-ls-liability">
              <span>{{ 'debtLeasing.field.liabilityAccount' | translate }}</span>
              <nz-select
                nzId="dl-ls-liability"
                nzShowSearch
                nzAllowClear
                formControlName="lease_liability_account_id"
              >
                @for (option of lookups.accounts(); track option.id) {
                  <nz-option [nzValue]="option.id" [nzLabel]="option.label"></nz-option>
                }
              </nz-select>
            </label>
            <label class="field" for="dl-ls-interest">
              <span>{{ 'debtLeasing.field.interestAccount' | translate }}</span>
              <nz-select
                nzId="dl-ls-interest"
                nzShowSearch
                nzAllowClear
                formControlName="interest_expense_account_id"
              >
                @for (option of lookups.accounts(); track option.id) {
                  <nz-option [nzValue]="option.id" [nzLabel]="option.label"></nz-option>
                }
              </nz-select>
            </label>
            <label class="field" for="dl-ls-cost">
              <span>{{ 'debtLeasing.field.leaseCostAccount' | translate }}</span>
              <nz-select
                nzId="dl-ls-cost"
                nzShowSearch
                nzAllowClear
                formControlName="lease_cost_account_id"
              >
                @for (option of lookups.accounts(); track option.id) {
                  <nz-option [nzValue]="option.id" [nzLabel]="option.label"></nz-option>
                }
              </nz-select>
            </label>
            <label class="field" for="dl-ls-prepaid">
              <span>{{ 'debtLeasing.field.prepaidAccount' | translate }}</span>
              <nz-select
                nzId="dl-ls-prepaid"
                nzShowSearch
                nzAllowClear
                formControlName="prepaid_account_id"
              >
                @for (option of lookups.accounts(); track option.id) {
                  <nz-option [nzValue]="option.id" [nzLabel]="option.label"></nz-option>
                }
              </nz-select>
            </label>
            <label class="field" for="dl-ls-asset-account">
              <span>{{ 'debtLeasing.field.assetAccount' | translate }}</span>
              <nz-select
                nzId="dl-ls-asset-account"
                nzShowSearch
                nzAllowClear
                formControlName="asset_acquisition_account_id"
              >
                @for (option of lookups.accounts(); track option.id) {
                  <nz-option [nzValue]="option.id" [nzLabel]="option.label"></nz-option>
                }
              </nz-select>
            </label>
            <label class="field" for="dl-ls-payment">
              <span>{{ 'debtLeasing.field.paymentBankAccount' | translate }}</span>
              <nz-select
                nzId="dl-ls-payment"
                nzShowSearch
                nzAllowClear
                formControlName="payment_bank_account_id"
              >
                @for (option of lookups.bankAccounts(); track option.id) {
                  <nz-option [nzValue]="option.id" [nzLabel]="option.label"></nz-option>
                }
              </nz-select>
            </label>
            <label class="field" for="dl-ls-description">
              <span>{{ 'debtLeasing.field.description' | translate }}</span>
              <input
                nz-input
                id="dl-ls-description"
                formControlName="description"
                maxlength="255"
              />
            </label>
            <label class="field" for="dl-ls-notes">
              <span>{{ 'debtLeasing.field.notes' | translate }}</span>
              <textarea
                nz-input
                id="dl-ls-notes"
                rows="2"
                maxlength="5000"
                formControlName="notes"
              ></textarea>
            </label>
          </div>
        </form>
      </ng-container>
    </nz-modal>

    <ng-template #footer>
      <button nz-button type="button" data-test="cancel" (click)="closed.emit()">
        {{ 'debtLeasing.action.cancel' | translate }}
      </button>
      <button
        nz-button
        nzType="primary"
        type="button"
        data-test="save"
        [disabled]="form.invalid"
        [nzLoading]="store.saving()"
        (click)="save()"
      >
        {{ 'debtLeasing.action.save' | translate }}
      </button>
    </ng-template>
  `,
})
export class LeasingFormComponent {
  readonly visible = input(false);
  readonly lease = input<DlLeasing | null>(null);
  readonly closed = output<void>();
  readonly saved = output<void>();

  protected readonly store = inject(LeasingStore);
  protected readonly lookups = inject(DebtLeasingLookupsStore);
  private readonly message = inject(NzMessageService);
  private readonly i18n = inject(TranslateService);

  protected readonly methods = DL_LEASING_METHODS;
  protected readonly frequencies = DL_INSTALLMENT_FREQUENCIES;
  protected readonly outcome = signal<DlOutcome | null>(null);

  protected readonly form = inject(NonNullableFormBuilder).group({
    ...emptyLeasingForm(),
    contract_number: ['', Validators.required],
    lessor_company_id: ['', Validators.required],
    currency: ['EUR', [Validators.required, Validators.minLength(3)]],
    asset_value: ['', Validators.required],
    monthly_installments_count: ['48', Validators.required],
    periodic_installment_amount: ['', Validators.required],
    start_date: ['', Validators.required],
  });

  constructor() {
    effect(() => {
      if (this.visible()) {
        const lease = this.lease();
        untracked(() => {
          this.form.reset(lease ? leasingFormOf(lease) : emptyLeasingForm());
          this.outcome.set(null);
          void this.lookups.loadAll();
        });
      }
    });
  }

  protected async save(): Promise<void> {
    if (this.form.invalid) {
      return;
    }
    const outcome = await this.store.save(
      leasingPayloadOf(this.form.getRawValue()),
      this.lease()?.id,
    );
    if (outcome.ok) {
      this.message.success(this.i18n.instant('debtLeasing.message.leaseSaved'));
      this.saved.emit();
    } else {
      this.outcome.set(outcome);
    }
  }
}
