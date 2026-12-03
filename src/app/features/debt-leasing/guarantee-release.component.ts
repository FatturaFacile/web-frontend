import { Component, effect, inject, input, output, signal, untracked } from '@angular/core';
import { NonNullableFormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { NzButtonModule } from 'ng-zorro-antd/button';
import { NzInputModule } from 'ng-zorro-antd/input';
import { NzMessageService } from 'ng-zorro-antd/message';
import { NzModalModule } from 'ng-zorro-antd/modal';
import { DlGuarantee, TranslateService } from '@core';
import { AppMoneyPipe, DateFormatPipe, TranslatePipe } from '@shared';
import { DlOutcome, todayIso } from './debt-leasing.util';
import { transitionPayloadOf } from './guarantee-form';
import { GuaranteesStore } from './guarantees.store';
import { OutcomeAlertComponent } from './outcome-alert.component';

export type GuaranteeTransition = 'release' | 'call';

/**
 * Release / return workflow of a guarantee (the original deed went back to the bank, the commissions stop) and its escussion
 * (the beneficiary called the guarantee, in full or for part of it).
 */
@Component({
  selector: 'app-dl-guarantee-release',
  imports: [
    AppMoneyPipe,
    DateFormatPipe,
    NzButtonModule,
    NzInputModule,
    NzModalModule,
    OutcomeAlertComponent,
    ReactiveFormsModule,
    TranslatePipe,
  ],
  styleUrl: './debt-leasing.scss',
  template: `
    <nz-modal
      [nzVisible]="guarantee() !== null"
      [nzWidth]="560"
      [nzTitle]="
        (mode() === 'release'
          ? 'debtLeasing.release.titleRelease'
          : 'debtLeasing.release.titleCall'
        ) | translate
      "
      [nzFooter]="footer"
      (nzOnCancel)="closed.emit()"
    >
      <ng-container *nzModalContent>
        @if (guarantee(); as item) {
          <p data-test="release-summary">
            <strong>{{ item.guarantee_number }}</strong> ·
            {{ item.guaranteed_amount | appMoney: item.currency }} ·
            {{ 'debtLeasing.field.expiryDate' | translate }}:
            {{ item.expiry_date | appDate: 'regional' }}
          </p>
          @if (item.renewal_notice_deadline) {
            <p class="muted" data-test="renewal-deadline">
              {{
                'debtLeasing.release.renewalDeadline'
                  | translate: { date: (item.renewal_notice_deadline | appDate: 'regional') }
              }}
            </p>
          }
          <p class="muted">
            {{
              (mode() === 'release'
                ? 'debtLeasing.release.hintRelease'
                : 'debtLeasing.release.hintCall'
              ) | translate
            }}
          </p>
          <app-dl-outcome-alert [outcome]="outcome()" (dismissed)="outcome.set(null)" />
          <form [formGroup]="form" autocomplete="off" (ngSubmit)="confirm()">
            <div class="form-grid">
              <label class="field" for="dl-r-date">
                <span>{{
                  (mode() === 'release'
                    ? 'debtLeasing.release.returnDate'
                    : 'debtLeasing.release.callDate'
                  ) | translate
                }}</span>
                <input nz-input id="dl-r-date" type="date" formControlName="event_date" />
              </label>
              @if (mode() === 'call') {
                <label class="field" for="dl-r-amount">
                  <span>{{ 'debtLeasing.release.calledAmount' | translate }}</span>
                  <input
                    nz-input
                    id="dl-r-amount"
                    inputmode="decimal"
                    formControlName="called_amount"
                  />
                </label>
              }
              <label class="field" for="dl-r-notes">
                <span>{{ 'debtLeasing.field.notes' | translate }}</span>
                <textarea
                  nz-input
                  id="dl-r-notes"
                  rows="3"
                  maxlength="5000"
                  formControlName="notes"
                ></textarea>
              </label>
            </div>
          </form>
        }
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
        data-test="confirm-transition"
        [disabled]="form.invalid"
        [nzLoading]="store.saving()"
        (click)="confirm()"
      >
        {{
          (mode() === 'release'
            ? 'debtLeasing.action.confirmRelease'
            : 'debtLeasing.action.confirmCall'
          ) | translate
        }}
      </button>
    </ng-template>
  `,
})
export class GuaranteeReleaseComponent {
  /** The guarantee to release or call; the modal is open while it is set. */
  readonly guarantee = input<DlGuarantee | null>(null);
  readonly mode = input<GuaranteeTransition>('release');
  readonly closed = output<void>();
  readonly done = output<void>();

  protected readonly store = inject(GuaranteesStore);
  private readonly message = inject(NzMessageService);
  private readonly i18n = inject(TranslateService);

  protected readonly outcome = signal<DlOutcome | null>(null);

  protected readonly form = inject(NonNullableFormBuilder).group({
    event_date: [todayIso(), Validators.required],
    called_amount: [''],
    notes: [''],
  });

  constructor() {
    effect(() => {
      const item = this.guarantee();
      if (item !== null) {
        untracked(() => {
          this.form.reset({
            event_date: todayIso(),
            called_amount: item.guaranteed_amount,
            notes: '',
          });
          this.outcome.set(null);
        });
      }
    });
  }

  protected async confirm(): Promise<void> {
    const item = this.guarantee();
    if (item === null || this.form.invalid) {
      return;
    }
    const payload = transitionPayloadOf(this.mode(), this.form.getRawValue());
    const outcome =
      this.mode() === 'release'
        ? await this.store.release(item.id, payload)
        : await this.store.call(item.id, payload);
    if (outcome.ok) {
      this.message.success(
        this.i18n.instant(
          this.mode() === 'release'
            ? 'debtLeasing.message.guaranteeReleased'
            : 'debtLeasing.message.guaranteeCalled',
        ),
      );
      this.done.emit();
    } else {
      this.outcome.set(outcome);
    }
  }
}
