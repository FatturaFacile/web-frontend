import { ChangeDetectionStrategy, Component, effect, inject, input, output } from '@angular/core';
import { NonNullableFormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { NzAlertModule } from 'ng-zorro-antd/alert';
import { NzInputModule } from 'ng-zorro-antd/input';
import { NzMessageService } from 'ng-zorro-antd/message';
import { NzModalModule } from 'ng-zorro-antd/modal';
import { NzSelectModule } from 'ng-zorro-antd/select';
import { BpEffect, TranslateService } from '@core';
import { MoneyPipe, TranslatePipe } from '@shared';
import { reportOutcome } from './bills-portfolio.notify';
import { blankToNull, todayParam } from './bills-portfolio.util';
import { PortfolioStore } from './portfolio.store';

/**
 * Collection of a receivable effect (at the counter or at the bank account), payment of a payable bill, what the supplier collected of an endorsed
 * effect, and the money received after an unpaid or a protest.
 */
@Component({
  selector: 'app-bp-settle-modal',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    MoneyPipe,
    ReactiveFormsModule,
    TranslatePipe,
    NzAlertModule,
    NzInputModule,
    NzModalModule,
    NzSelectModule,
  ],
  template: `
    <nz-modal
      [nzVisible]="visible()"
      [nzTitle]="
        (effect().direction === 'ATTIVO'
          ? 'portfolio.settle.titleCollect'
          : 'portfolio.settle.titlePay'
        ) | translate
      "
      [nzOkText]="
        (effect().direction === 'ATTIVO' ? 'portfolio.action.collect' : 'portfolio.action.pay')
          | translate
      "
      [nzCancelText]="'portfolio.action.cancel' | translate"
      [nzOkDisabled]="form.invalid"
      [nzOkLoading]="store.saving()"
      (nzOnOk)="submit()"
      (nzOnCancel)="closed.emit()"
    >
      <ng-container *nzModalContent>
        <nz-alert
          nzType="info"
          nzShowIcon
          [nzMessage]="'portfolio.settle.hint.' + effect().status | translate"
        ></nz-alert>
        <form [formGroup]="form" class="grid" (submit)="$event.preventDefault()">
          <p class="summary">
            <strong>{{ effect().protocol_number }}</strong> · {{ effect().effect_number }} ·
            {{ effect().amount | money: effect().currency }}
          </p>
          <label class="field" for="bp-set-bank">
            <span>{{ 'portfolio.field.bank' | translate }}</span>
            <nz-select nzId="bp-set-bank" formControlName="bank_account_id">
              @for (bank of store.banks(); track bank.id) {
                <nz-option
                  [nzValue]="bank.id"
                  [nzLabel]="bank.bank_name + ' · ' + bank.iban"
                ></nz-option>
              }
            </nz-select>
          </label>
          <label class="field" for="bp-set-date">
            <span>{{ 'portfolio.field.settledAt' | translate }}</span>
            <input id="bp-set-date" nz-input type="date" formControlName="settled_at" />
          </label>
          <label class="field wide" for="bp-set-notes">
            <span>{{ 'portfolio.field.notes' | translate }}</span>
            <textarea id="bp-set-notes" nz-input rows="2" formControlName="notes"></textarea>
          </label>
        </form>
      </ng-container>
    </nz-modal>
  `,
  styles: `
    .grid {
      display: grid;
      grid-template-columns: 1fr 1fr;
      gap: 12px;
      margin-top: 12px;
    }
    .summary,
    .wide {
      grid-column: 1 / -1;
    }
    .summary {
      margin: 0;
    }
    .field {
      display: flex;
      flex-direction: column;
      gap: 4px;
    }
  `,
})
export class SettleModalComponent {
  protected readonly store = inject(PortfolioStore);
  private readonly message = inject(NzMessageService);
  private readonly translate = inject(TranslateService);
  private readonly fb = inject(NonNullableFormBuilder);

  readonly effect = input.required<BpEffect>();
  readonly visible = input(false);
  readonly closed = output<void>();

  protected readonly form = this.fb.group({
    bank_account_id: ['', Validators.required],
    settled_at: [todayParam(), Validators.required],
    notes: [''],
  });

  constructor() {
    effect(() => {
      if (this.visible()) {
        this.form.reset({
          bank_account_id: this.effect().bank_account_id ?? '',
          settled_at: todayParam(),
          notes: '',
        });
      }
    });
  }

  protected async submit(): Promise<void> {
    const value = this.form.getRawValue();
    const outcome = await this.store.settle(this.effect().id, {
      bank_account_id: value.bank_account_id,
      settled_at: blankToNull(value.settled_at),
      notes: blankToNull(value.notes),
    });
    if (reportOutcome(this.message, this.translate, outcome, 'portfolio.message.settled')) {
      this.closed.emit();
    }
  }
}
