import { DatePipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, inject, input, output, signal } from '@angular/core';
import { AbstractControl, NonNullableFormBuilder, ReactiveFormsModule, ValidationErrors, Validators } from '@angular/forms';
import { I18nService } from '@core';
import { ModalActionsDirective, TranslatePipe } from '@shared';
import { NzButtonModule } from 'ng-zorro-antd/button';
import { NzFormModule } from 'ng-zorro-antd/form';
import { NzInputModule } from 'ng-zorro-antd/input';
import { NzModalModule } from 'ng-zorro-antd/modal';
import { NzStatisticModule } from 'ng-zorro-antd/statistic';
import { NzTableModule } from 'ng-zorro-antd/table';
import { NzTagModule } from 'ng-zorro-antd/tag';
import { TimeBankBalance, TimeBankLedgerLine } from './employee-360.models';
import { minutesParts, timeBankEntryKey } from './employee-360.utils';

/** Signed whole number of minutes other than zero. */
function signedMinutesValidator(control: AbstractControl): ValidationErrors | null {
  const value = Number(control.value);

  return Number.isInteger(value) && value !== 0 ? null : { minutes: true };
}

export interface TimeBankAdjustment {
  minutes: number;
  date: string | null;
  reason: string;
}

/**
 * Time bank (banca ore) of the employee: balance with the credits about to expire, the ledger (client-side paging: the
 * endpoint returns the whole ledger) and, for those who may write, the adjustment and the overtime conversion forms.
 */
@Component({
  selector: 'app-time-bank-panel',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    DatePipe,
    ReactiveFormsModule,
    ModalActionsDirective,
    NzButtonModule,
    NzFormModule,
    NzInputModule,
    NzModalModule,
    NzStatisticModule,
    NzTableModule,
    NzTagModule,
    TranslatePipe,
  ],
  template: `
    <div class="flex justify-between items-center mb-2">
      <h4 class="m-0">{{ 'HCM_MD.TIME_BANK' | translate }}</h4>
      @if (canWrite()) {
        <span>
          <button nz-button nzSize="small" type="button" data-testid="open-adjust" (click)="adjustOpen.set(true)">{{ 'HCM360.TB_ADJUST' | translate }}</button>
          <button nz-button nzSize="small" type="button" class="ml-2" data-testid="open-convert" (click)="convertOpen.set(true)">{{ 'HCM_MD.TIME_BANK_CONVERT' | translate }}</button>
        </span>
      } @else {
        <span class="text-secondary" data-testid="read-only">{{ 'HCM360.TB_READ_ONLY' | translate }}</span>
      }
    </div>

    @if (balance(); as b) {
      <div class="flex flex-wrap gap-6 mb-3" data-testid="balance">
        <nz-statistic [nzTitle]="'HCM_MD.TIME_BANK_BALANCE' | translate" [nzValue]="format(b.balance_minutes)" />
        <nz-statistic [nzTitle]="'HCM360.TB_EXPIRED' | translate" [nzValue]="format(b.expired_minutes)" />
        <nz-statistic [nzTitle]="'HCM_MD.TIME_BANK_CAP' | translate" [nzValue]="b.cap_minutes === null ? ('HCM360.TB_NO_CAP' | translate) : format(b.cap_minutes)" />
      </div>
      @if (b.expiring.length > 0) {
        <div class="mb-3" data-testid="expiring">
          <strong>{{ 'HCM360.TB_EXPIRING' | translate }}:</strong>
          @for (credit of b.expiring; track credit.expires_on + credit.minutes) {
            <nz-tag nzColor="orange" class="ml-2">{{ format(credit.minutes) }} · {{ credit.expires_on | date: 'mediumDate' }}</nz-tag>
          }
        </div>
      }
    }

    <h5 class="mb-2">{{ 'HCM_MD.TIME_BANK_LEDGER' | translate }}</h5>
    <nz-table #table [nzData]="ledger()" [nzPageSize]="10" nzSize="small" [nzNoResult]="'hrmCommon.empty' | translate">
      <thead>
        <tr>
          <th>{{ 'hrmCommon.date' | translate }}</th>
          <th>{{ 'hrmCommon.type' | translate }}</th>
          <th nzAlign="right">{{ 'HCM360.TB_MINUTES' | translate }}</th>
          <th>{{ 'HCM360.TB_EXPIRES_ON' | translate }}</th>
          <th>{{ 'hrmCommon.reason' | translate }}</th>
          <th>{{ 'HCM360.TB_ACTOR' | translate }}</th>
        </tr>
      </thead>
      <tbody>
        @for (line of table.data; track line.id) {
          <tr data-testid="ledger-row">
            <td>{{ line.effective_date | date: 'mediumDate' }}</td>
            <td>{{ entryKey(line) | translate }}</td>
            <td nzAlign="right">
              <nz-tag [nzColor]="line.minutes < 0 ? 'red' : 'green'">{{ format(line.minutes) }}</nz-tag>
              @if (line.capped_minutes > 0) {
                <nz-tag nzColor="gold">{{ 'HCM360.TB_CAPPED' | translate: { minutes: line.capped_minutes } }}</nz-tag>
              }
            </td>
            <td>{{ line.expires_on | date: 'mediumDate' }}</td>
            <td>{{ line.reason }}</td>
            <td>{{ line.actor_name }}</td>
          </tr>
        }
      </tbody>
    </nz-table>

    <nz-modal
      appModalActions
      okAction="save"
      [nzVisible]="adjustOpen()"
      [nzTitle]="'HCM360.TB_ADJUST' | translate"
      [nzOkLoading]="saving()"
      [nzOkDisabled]="adjustForm.invalid"
      (nzOnOk)="submitAdjust()"
      (nzOnCancel)="adjustOpen.set(false)"
    >
      <ng-container *nzModalContent>
        <form nz-form nzLayout="vertical" [formGroup]="adjustForm">
          <nz-form-item>
            <nz-form-label nzRequired nzFor="tb-minutes">{{ 'HCM360.TB_MINUTES' | translate }}</nz-form-label>
            <nz-form-control [nzErrorTip]="'HCM360.TB_MINUTES_INVALID' | translate">
              <input nz-input id="tb-minutes" type="number" step="1" formControlName="minutes" />
            </nz-form-control>
          </nz-form-item>
          <nz-form-item>
            <nz-form-label nzFor="tb-date">{{ 'hrmCommon.date' | translate }}</nz-form-label>
            <nz-form-control>
              <input nz-input id="tb-date" type="date" formControlName="date" />
            </nz-form-control>
          </nz-form-item>
          <nz-form-item>
            <nz-form-label nzRequired nzFor="tb-reason">{{ 'HCM_MD.REASON' | translate }}</nz-form-label>
            <nz-form-control [nzErrorTip]="'hrmCommon.tooShort' | translate: { min: 3 }">
              <textarea nz-input id="tb-reason" rows="2" maxlength="1000" formControlName="reason"></textarea>
            </nz-form-control>
          </nz-form-item>
        </form>
      </ng-container>
    </nz-modal>

    <nz-modal
      appModalActions
      okAction="confirm"
      [nzVisible]="convertOpen()"
      [nzTitle]="'HCM_MD.TIME_BANK_CONVERT' | translate"
      [nzOkLoading]="saving()"
      [nzOkDisabled]="convertForm.invalid"
      (nzOnOk)="submitConvert()"
      (nzOnCancel)="convertOpen.set(false)"
    >
      <ng-container *nzModalContent>
        <form nz-form nzLayout="vertical" [formGroup]="convertForm">
          <nz-form-item>
            <nz-form-label nzRequired nzFor="tb-month">{{ 'HCM360.TB_MONTH' | translate }}</nz-form-label>
            <nz-form-control [nzErrorTip]="'hrmCommon.required' | translate">
              <input nz-input id="tb-month" type="month" formControlName="month" />
            </nz-form-control>
          </nz-form-item>
        </form>
      </ng-container>
    </nz-modal>
  `,
})
export class TimeBankPanelComponent {
  private readonly fb = inject(NonNullableFormBuilder);
  private readonly i18n = inject(I18nService);

  readonly balance = input<TimeBankBalance | null>(null);
  readonly ledger = input<TimeBankLedgerLine[]>([]);
  /** Owner and admin only: the API answers 403 to anybody else. */
  readonly canWrite = input(false);
  readonly saving = input(false);
  readonly adjust = output<TimeBankAdjustment>();
  readonly convert = output<string>();

  protected readonly adjustOpen = signal(false);
  protected readonly convertOpen = signal(false);

  protected readonly adjustForm = this.fb.group({
    minutes: [null as number | null, [Validators.required, signedMinutesValidator]],
    date: [''],
    reason: ['', [Validators.required, Validators.minLength(3), Validators.maxLength(1000)]],
  });
  protected readonly convertForm = this.fb.group({
    month: ['', [Validators.required, Validators.pattern(/^\d{4}-(0[1-9]|1[0-2])$/)]],
  });

  /** "+2 h 15 min" from signed minutes. */
  protected format(minutes: number): string {
    return this.i18n.translate('HCM360.DURATION_HM', minutesParts(minutes));
  }

  protected entryKey(line: TimeBankLedgerLine): string {
    return timeBankEntryKey(line.entry_type);
  }

  /** Closes both forms; the parent calls it once the call went through. */
  close(): void {
    this.adjustOpen.set(false);
    this.convertOpen.set(false);
    this.adjustForm.reset();
    this.convertForm.reset();
  }

  protected submitAdjust(): void {
    if (this.adjustForm.invalid) {
      this.adjustForm.markAllAsTouched();

      return;
    }

    const value = this.adjustForm.getRawValue();

    this.adjust.emit({ minutes: Number(value.minutes), date: value.date || null, reason: value.reason.trim() });
  }

  protected submitConvert(): void {
    if (this.convertForm.invalid) {
      this.convertForm.markAllAsTouched();

      return;
    }

    this.convert.emit(this.convertForm.getRawValue().month);
  }
}
