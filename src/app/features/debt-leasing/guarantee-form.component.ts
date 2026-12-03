import { Component, effect, inject, input, output, signal, untracked } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { NonNullableFormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { NzButtonModule } from 'ng-zorro-antd/button';
import { NzCheckboxModule } from 'ng-zorro-antd/checkbox';
import { NzInputModule } from 'ng-zorro-antd/input';
import { NzMessageService } from 'ng-zorro-antd/message';
import { NzModalModule } from 'ng-zorro-antd/modal';
import { NzSelectModule } from 'ng-zorro-antd/select';
import {
  DL_COMMISSION_FREQUENCIES,
  DL_GUARANTEE_PURPOSES,
  DlGuarantee,
  TranslateService,
} from '@core';
import { TranslatePipe } from '@shared';
import { DlOutcome } from './debt-leasing.util';
import { emptyGuaranteeForm, guaranteeFormOf, guaranteePayloadOf } from './guarantee-form';
import { GuaranteesStore } from './guarantees.store';
import { DebtLeasingLookupsStore } from './lookups.store';
import { OutcomeAlertComponent } from './outcome-alert.component';

/** Create / edit modal of a bank guarantee: issuer, beneficiary, facility, commission terms, expiry and renewal notice. */
@Component({
  selector: 'app-dl-guarantee-form',
  imports: [
    NzButtonModule,
    NzCheckboxModule,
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
        (guarantee() ? 'debtLeasing.guarantee.editTitle' : 'debtLeasing.guarantee.createTitle')
          | translate
      "
      [nzFooter]="footer"
      (nzOnCancel)="closed.emit()"
    >
      <ng-container *nzModalContent>
        <app-dl-outcome-alert [outcome]="outcome()" (dismissed)="outcome.set(null)" />
        <form [formGroup]="form" autocomplete="off" (ngSubmit)="save()">
          <div class="form-grid">
            <label class="field" for="dl-g-number">
              <span>{{ 'debtLeasing.field.guaranteeNumber' | translate }}</span>
              <input nz-input id="dl-g-number" formControlName="guarantee_number" maxlength="80" />
            </label>
            <label class="field" for="dl-g-purpose">
              <span>{{ 'debtLeasing.field.purpose' | translate }}</span>
              <nz-select
                nzId="dl-g-purpose"
                formControlName="guarantee_purpose"
                data-test="purpose"
              >
                @for (purpose of purposes; track purpose) {
                  <nz-option
                    [nzValue]="purpose"
                    [nzLabel]="'debtLeasing.enum.purpose.' + purpose | translate"
                  ></nz-option>
                }
              </nz-select>
            </label>
            <label class="field" for="dl-g-issuer">
              <span>{{ 'debtLeasing.field.issuer' | translate }}</span>
              <nz-select
                nzId="dl-g-issuer"
                nzShowSearch
                formControlName="issuer_bank_or_insurance_id"
              >
                @for (option of lookups.contacts(); track option.id) {
                  <nz-option [nzValue]="option.id" [nzLabel]="option.label"></nz-option>
                }
              </nz-select>
            </label>
            <label class="field" for="dl-g-beneficiary">
              <span>{{ 'debtLeasing.field.beneficiary' | translate }}</span>
              <nz-select
                nzId="dl-g-beneficiary"
                nzShowSearch
                formControlName="beneficiary_partner_id"
              >
                @for (option of lookups.contacts(); track option.id) {
                  <nz-option [nzValue]="option.id" [nzLabel]="option.label"></nz-option>
                }
              </nz-select>
            </label>
            <label class="field" for="dl-g-facility">
              <span>{{ 'debtLeasing.field.facility' | translate }}</span>
              <nz-select
                nzId="dl-g-facility"
                nzAllowClear
                formControlName="credit_facility_line_id"
              >
                @for (facility of store.facilities(); track facility.id) {
                  <nz-option
                    [nzValue]="facility.id"
                    [nzLabel]="facility.code + ' · ' + facility.currency"
                  ></nz-option>
                }
              </nz-select>
            </label>
            <label class="field" for="dl-g-currency">
              <span>{{ 'debtLeasing.field.currency' | translate }}</span>
              <input nz-input id="dl-g-currency" formControlName="currency" maxlength="3" />
            </label>
            <label class="field" for="dl-g-amount">
              <span>{{ 'debtLeasing.field.guaranteedAmount' | translate }}</span>
              <input
                nz-input
                id="dl-g-amount"
                inputmode="decimal"
                formControlName="guaranteed_amount"
              />
            </label>
            <label class="field" for="dl-g-rate">
              <span>{{ 'debtLeasing.field.commissionRate' | translate }}</span>
              <input
                nz-input
                id="dl-g-rate"
                inputmode="decimal"
                formControlName="commission_rate_percent"
              />
            </label>
            <label class="field" for="dl-g-frequency">
              <span>{{ 'debtLeasing.field.commissionFrequency' | translate }}</span>
              <nz-select nzId="dl-g-frequency" formControlName="commission_billing_frequency">
                @for (frequency of frequencies; track frequency) {
                  <nz-option
                    [nzValue]="frequency"
                    [nzLabel]="'debtLeasing.enum.frequency.' + frequency | translate"
                  ></nz-option>
                }
              </nz-select>
            </label>
            <label class="field" for="dl-g-minimum">
              <span>{{ 'debtLeasing.field.minimumCommission' | translate }}</span>
              <input
                nz-input
                id="dl-g-minimum"
                inputmode="decimal"
                formControlName="minimum_commission_amount"
              />
            </label>
            <label class="field" for="dl-g-issue">
              <span>{{ 'debtLeasing.field.issueDate' | translate }}</span>
              <input nz-input id="dl-g-issue" type="date" formControlName="issue_date" />
            </label>
            <label class="field" for="dl-g-expiry">
              <span>{{ 'debtLeasing.field.expiryDate' | translate }}</span>
              <input nz-input id="dl-g-expiry" type="date" formControlName="expiry_date" />
            </label>
            <label class="field" for="dl-g-completion">
              <span>{{ 'debtLeasing.field.completionDate' | translate }}</span>
              <input
                nz-input
                id="dl-g-completion"
                type="date"
                formControlName="project_completion_expected_date"
              />
            </label>
            <div class="field field-check">
              <label
                nz-checkbox
                for="dl-g-renewal"
                nzId="dl-g-renewal"
                formControlName="auto_renewal_flag"
                data-test="auto-renewal"
                >{{ 'debtLeasing.field.autoRenewal' | translate }}</label
              >
            </div>
            @if (renewal()) {
              <label class="field" for="dl-g-notice">
                <span>{{ 'debtLeasing.field.noticeDays' | translate }}</span>
                <input
                  nz-input
                  id="dl-g-notice"
                  inputmode="numeric"
                  formControlName="auto_renewal_notice_days"
                />
              </label>
            }
            <label class="field" for="dl-g-account">
              <span>{{ 'debtLeasing.field.commissionAccount' | translate }}</span>
              <nz-select
                nzId="dl-g-account"
                nzShowSearch
                nzAllowClear
                formControlName="commission_expense_account_id"
              >
                @for (option of lookups.accounts(); track option.id) {
                  <nz-option [nzValue]="option.id" [nzLabel]="option.label"></nz-option>
                }
              </nz-select>
            </label>
            <label class="field" for="dl-g-description">
              <span>{{ 'debtLeasing.field.description' | translate }}</span>
              <input nz-input id="dl-g-description" formControlName="description" maxlength="255" />
            </label>
            <label class="field" for="dl-g-notes">
              <span>{{ 'debtLeasing.field.notes' | translate }}</span>
              <textarea
                nz-input
                id="dl-g-notes"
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
export class GuaranteeFormComponent {
  readonly visible = input(false);
  readonly guarantee = input<DlGuarantee | null>(null);
  readonly closed = output<void>();
  readonly saved = output<void>();

  protected readonly store = inject(GuaranteesStore);
  protected readonly lookups = inject(DebtLeasingLookupsStore);
  private readonly message = inject(NzMessageService);
  private readonly i18n = inject(TranslateService);

  protected readonly purposes = DL_GUARANTEE_PURPOSES;
  protected readonly frequencies = DL_COMMISSION_FREQUENCIES;
  protected readonly outcome = signal<DlOutcome | null>(null);

  protected readonly form = inject(NonNullableFormBuilder).group({
    ...emptyGuaranteeForm(),
    guarantee_number: ['', Validators.required],
    issuer_bank_or_insurance_id: ['', Validators.required],
    beneficiary_partner_id: ['', Validators.required],
    currency: ['EUR', [Validators.required, Validators.minLength(3)]],
    guaranteed_amount: ['', Validators.required],
    issue_date: ['', Validators.required],
    expiry_date: ['', Validators.required],
  });

  protected readonly renewal = signal(false);

  constructor() {
    this.form.controls.auto_renewal_flag.valueChanges
      .pipe(takeUntilDestroyed())
      .subscribe((flag) => this.renewal.set(flag));
    effect(() => {
      if (this.visible()) {
        const guarantee = this.guarantee();
        untracked(() => {
          this.form.reset(guarantee ? guaranteeFormOf(guarantee) : emptyGuaranteeForm());
          this.renewal.set(this.form.controls.auto_renewal_flag.value);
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
    const outcome = await this.store.saveGuarantee(
      guaranteePayloadOf(this.form.getRawValue()),
      this.guarantee()?.id,
    );
    if (outcome.ok) {
      this.message.success(this.i18n.instant('debtLeasing.message.guaranteeSaved'));
      this.saved.emit();
    } else {
      this.outcome.set(outcome);
    }
  }
}
