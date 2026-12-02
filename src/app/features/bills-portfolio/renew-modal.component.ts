import {
  ChangeDetectionStrategy,
  Component,
  effect,
  inject,
  input,
  output,
  signal,
} from '@angular/core';
import { NonNullableFormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { NzAlertModule } from 'ng-zorro-antd/alert';
import { NzInputModule } from 'ng-zorro-antd/input';
import { NzInputNumberModule } from 'ng-zorro-antd/input-number';
import { NzMessageService } from 'ng-zorro-antd/message';
import { NzModalModule } from 'ng-zorro-antd/modal';
import { NzSelectModule } from 'ng-zorro-antd/select';
import { NzTagModule } from 'ng-zorro-antd/tag';
import { BpEffect, BpRenewalFigures, BpRenewPayload, TranslateService } from '@core';
import { MoneyPipe, TranslatePipe } from '@shared';
import { reportOutcome } from './bills-portfolio.notify';
import { addDays, blankToNull, stampColor, todayParam, toNumber } from './bills-portfolio.util';
import { PortfolioStore } from './portfolio.store';

/**
 * Renewal wizard (Rinnovo effetto): total or partial renewal. The deferral interest runs on the residual for the days between the maturities; a payment on
 * account reduces it. The figures and the new bill (with its stamp duty) are recalculated by the API as the form changes, and the interest is booked as
 * income exempt from VAT (Art. 10 DPR 633/72).
 */
@Component({
  selector: 'app-bp-renew-modal',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    MoneyPipe,
    ReactiveFormsModule,
    TranslatePipe,
    NzAlertModule,
    NzInputModule,
    NzInputNumberModule,
    NzModalModule,
    NzSelectModule,
    NzTagModule,
  ],
  template: `
    <nz-modal
      [nzVisible]="visible()"
      [nzTitle]="'portfolio.renew.title' | translate"
      [nzOkText]="'portfolio.action.renew' | translate"
      [nzCancelText]="'portfolio.action.cancel' | translate"
      [nzOkDisabled]="form.invalid || figures() === null || needsBank()"
      [nzOkLoading]="store.saving()"
      [nzWidth]="760"
      (nzOnOk)="submit()"
      (nzOnCancel)="closed.emit()"
    >
      <ng-container *nzModalContent>
        <nz-alert
          nzType="info"
          nzShowIcon
          [nzMessage]="'portfolio.renew.hint' | translate"
        ></nz-alert>
        @if (errorKey(); as key) {
          <nz-alert nzType="error" nzShowIcon [nzMessage]="key | translate"></nz-alert>
        }
        <form [formGroup]="form" class="grid" (submit)="$event.preventDefault()">
          <p class="summary">
            <strong>{{ effect().protocol_number }}</strong> · {{ effect().effect_number }} ·
            {{ effect().amount | money: effect().currency }} ·
            {{ effect().due_date }}
          </p>
          <label class="field" for="bp-ren-due">
            <span>{{ 'portfolio.field.newDueDate' | translate }}</span>
            <input id="bp-ren-due" nz-input type="date" formControlName="new_due_date" />
          </label>
          <label class="field" for="bp-ren-number">
            <span>{{ 'portfolio.field.newEffectNumber' | translate }}</span>
            <input id="bp-ren-number" nz-input formControlName="new_effect_number" />
          </label>
          <label class="field" for="bp-ren-rate">
            <span>{{ 'portfolio.field.interestRate' | translate }}</span>
            <nz-input-number
              nzId="bp-ren-rate"
              formControlName="interest_rate_percentage"
              [nzMin]="0"
              [nzMax]="100"
              [nzStep]="0.1"
              [nzPrecision]="2"
            ></nz-input-number>
          </label>
          <label class="field" for="bp-ren-days">
            <span>{{ 'portfolio.field.deferralDays' | translate }}</span>
            <nz-input-number
              nzId="bp-ren-days"
              formControlName="deferral_days"
              [nzMin]="0"
              [nzMax]="1825"
              [nzStep]="1"
            ></nz-input-number>
          </label>
          <label class="field" for="bp-ren-payment">
            <span>{{ 'portfolio.field.partialPayment' | translate }}</span>
            <nz-input-number
              nzId="bp-ren-payment"
              formControlName="partial_payment_amount"
              [nzMin]="0"
              [nzStep]="0.01"
              [nzPrecision]="2"
            ></nz-input-number>
          </label>
          <label class="field" for="bp-ren-bank">
            <span>{{ 'portfolio.field.bank' | translate }}</span>
            <nz-select nzId="bp-ren-bank" nzAllowClear formControlName="bank_account_id">
              @for (bank of store.banks(); track bank.id) {
                <nz-option
                  [nzValue]="bank.id"
                  [nzLabel]="bank.bank_name + ' · ' + bank.iban"
                ></nz-option>
              }
            </nz-select>
          </label>
          <label class="field" for="bp-ren-stamp">
            <span>{{ 'portfolio.field.stampDeclared' | translate }}</span>
            <nz-input-number
              nzId="bp-ren-stamp"
              formControlName="stamp_duty_declared"
              [nzMin]="0"
              [nzStep]="0.01"
              [nzPrecision]="2"
            ></nz-input-number>
          </label>
        </form>

        @if (figures(); as f) {
          <div class="figures" data-test="renewal-figures">
            <div>
              {{ 'portfolio.renew.balance' | translate }}:
              <strong>{{ f.balance_amount | money: effect().currency }}</strong>
            </div>
            @if (toNumber(f.charges_amount) > 0) {
              <div>
                {{ 'portfolio.renew.charges' | translate }}:
                {{ f.charges_amount | money: effect().currency }}
              </div>
            }
            <div>
              {{ 'portfolio.renew.payment' | translate }}:
              {{ f.partial_payment_amount | money: effect().currency }}
            </div>
            <div>
              {{ 'portfolio.renew.residual' | translate }}:
              {{ f.residual_amount | money: effect().currency }}
            </div>
            <div>{{ 'portfolio.renew.days' | translate }}: {{ f.deferral_days }}</div>
            <div>
              {{ 'portfolio.renew.interest' | translate }}:
              {{ f.interest_amount | money: effect().currency }}
            </div>
            <div class="new">
              {{ 'portfolio.renew.newBill' | translate }}:
              <strong>{{ f.new_amount | money: effect().currency }}</strong> · {{ f.new_due_date }}
            </div>
            @if (f.stamp.status !== 'NON_DOVUTO') {
              <div>
                {{ 'portfolio.field.stampExpected' | translate }}:
                {{ f.stamp.expected | money: effect().currency }}
                <nz-tag [nzColor]="stampColor(f.stamp.status)">{{
                  'portfolio.stamp.' + f.stamp.status | translate
                }}</nz-tag>
              </div>
            }
          </div>
        }
      </ng-container>
    </nz-modal>
  `,
  styles: `
    .grid {
      display: grid;
      grid-template-columns: 1fr 1fr;
      gap: 12px;
      margin: 12px 0;
    }
    .summary {
      grid-column: 1 / -1;
      margin: 0;
    }
    .field {
      display: flex;
      flex-direction: column;
      gap: 4px;
    }
    .figures {
      display: grid;
      gap: 4px;
      padding: 12px;
      border: 1px solid #d9d9d9;
      border-radius: 6px;
    }
    .new {
      margin-top: 4px;
      font-size: 1.1em;
    }
  `,
})
export class RenewModalComponent {
  protected readonly store = inject(PortfolioStore);
  private readonly message = inject(NzMessageService);
  private readonly translate = inject(TranslateService);
  private readonly fb = inject(NonNullableFormBuilder);

  readonly effect = input.required<BpEffect>();
  readonly visible = input(false);
  readonly closed = output<void>();

  protected readonly figures = signal<BpRenewalFigures | null>(null);
  protected readonly errorKey = signal<string | null>(null);
  protected readonly stampColor = stampColor;
  protected readonly toNumber = toNumber;

  protected readonly form = this.fb.group({
    new_due_date: [addDays(todayParam(), 30), Validators.required],
    new_effect_number: [''],
    interest_rate_percentage: [0],
    deferral_days: [null as number | null],
    partial_payment_amount: [0],
    bank_account_id: [null as string | null],
    stamp_duty_declared: [null as number | null],
  });

  constructor() {
    effect(() => {
      if (this.visible()) {
        this.form.reset({
          new_due_date: addDays(
            this.effect().due_date > todayParam() ? this.effect().due_date : todayParam(),
            30,
          ),
          new_effect_number: '',
          interest_rate_percentage: 0,
          deferral_days: null,
          partial_payment_amount: 0,
          bank_account_id: null,
          stamp_duty_declared: null,
        });
        void this.recalculate();
      }
    });
    this.form.valueChanges.subscribe(() => void this.recalculate());
  }

  /** A payment on account needs the bank account it was paid to. */
  protected needsBank(): boolean {
    const value = this.form.getRawValue();
    return toNumber(value.partial_payment_amount) > 0 && !value.bank_account_id;
  }

  private payload(): BpRenewPayload {
    const value = this.form.getRawValue();
    return {
      new_due_date: value.new_due_date,
      new_effect_number: blankToNull(value.new_effect_number),
      interest_rate_percentage: value.interest_rate_percentage ?? 0,
      deferral_days: value.deferral_days,
      partial_payment_amount: value.partial_payment_amount ?? 0,
      bank_account_id: value.bank_account_id,
      stamp_duty_declared: value.stamp_duty_declared,
    };
  }

  private async recalculate(): Promise<void> {
    if (!this.visible() || this.form.invalid) {
      return;
    }
    const { outcome, figures } = await this.store.previewRenewal(this.effect().id, this.payload());
    this.figures.set(figures);
    this.errorKey.set(outcome.ok ? null : outcome.errorKey);
  }

  protected async submit(): Promise<void> {
    const { outcome } = await this.store.renew(this.effect().id, this.payload());
    if (reportOutcome(this.message, this.translate, outcome, 'portfolio.message.renewed')) {
      this.closed.emit();
    }
  }
}
