import { Component, computed, effect, input, output, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { NzInputModule } from 'ng-zorro-antd/input';
import { NzModalModule } from 'ng-zorro-antd/modal';
import { ModalActionsDirective } from '../../ui/action-icon/modal-actions.directive';
import { TranslatePipe } from '../../pipes/translate.pipe';

/** Limits of the reason, the same as the API (`period.reopen.reasonLength`). */
export const REOPEN_REASON_MIN_LENGTH = 3;
export const REOPEN_REASON_MAX_LENGTH = 500;

/**
 * Asks for the reason before a closed accounting period is reopened: the API refuses a reopening without one and writes it
 * to the audit ledger. The confirm button stays disabled until the trimmed reason has an accepted length. The caller owns
 * `visible`, so that the dialog stays open, with the text, when the API refuses the reopening.
 */
@Component({
  selector: 'app-reopen-period-dialog',
  imports: [FormsModule, ModalActionsDirective, NzInputModule, NzModalModule, TranslatePipe],
  template: `
    <nz-modal
      appModalActions
      [nzVisible]="visible()"
      [nzTitle]="title()"
      [nzOkDisabled]="!valid()"
      [nzOkLoading]="busy()"
      [nzCancelDisabled]="busy()"
      [nzClosable]="!busy()"
      (nzOnOk)="confirm()"
      (nzOnCancel)="cancelled.emit()"
    >
      <ng-container *nzModalContent>
        <label for="reopen-period-reason">{{ 'period.reopen.reasonRequired' | translate }}</label>
        <textarea
          nz-input
          id="reopen-period-reason"
          rows="3"
          required
          [attr.maxlength]="maxLength"
          [attr.aria-required]="true"
          aria-describedby="reopen-period-reason-hint"
          [ngModel]="reason()"
          (ngModelChange)="reason.set($event)"
        ></textarea>
        <small id="reopen-period-reason-hint">{{ 'period.reopen.reasonLength' | translate }}</small>
      </ng-container>
    </nz-modal>
  `,
})
export class ReopenPeriodDialogComponent {
  readonly visible = input(false);
  /** Already translated: each screen names the period in its own words. */
  readonly title = input.required<string>();
  readonly busy = input(false);
  /** The trimmed reason. */
  readonly confirmed = output<string>();
  readonly cancelled = output<void>();

  protected readonly maxLength = REOPEN_REASON_MAX_LENGTH;
  protected readonly reason = signal('');
  protected readonly valid = computed(() => {
    const length = this.reason().trim().length;
    return length >= REOPEN_REASON_MIN_LENGTH && length <= REOPEN_REASON_MAX_LENGTH;
  });

  constructor() {
    effect(() => {
      if (this.visible()) {
        this.reason.set('');
      }
    });
  }

  protected confirm(): void {
    if (this.valid() && !this.busy()) {
      this.confirmed.emit(this.reason().trim());
    }
  }
}
