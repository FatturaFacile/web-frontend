import { Component, computed, effect, input, model, output, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { NzInputModule } from 'ng-zorro-antd/input';
import { NzModalModule } from 'ng-zorro-antd/modal';
import { TranslatePipe } from '@shared';

/** Asks for the reason of a rejection; the confirm button stays disabled until a reason is written (Mod 080). */
@Component({
  selector: 'app-reject-reason-modal',
  imports: [FormsModule, NzInputModule, NzModalModule, TranslatePipe],
  template: `
    <nz-modal
      [nzVisible]="visible()"
      [nzTitle]="'PROJECT_TIMESHEETS.REJECT_TITLE' | translate"
      [nzOkText]="'PROJECT_TIMESHEETS.REJECT' | translate"
      [nzCancelText]="'PROJECT_TIMESHEETS.CANCEL' | translate"
      [nzOkDanger]="true"
      [nzOkDisabled]="!valid()"
      [nzOkLoading]="busy()"
      (nzOnOk)="confirm()"
      (nzOnCancel)="visible.set(false)"
    >
      <ng-container *nzModalContent>
        @if (subject()) {
          <p>{{ subject() }}</p>
        }
        <label for="reject-reason">{{ 'PROJECT_TIMESHEETS.REJECT_REASON' | translate }}</label>
        <textarea
          nz-input
          id="reject-reason"
          rows="4"
          maxlength="1000"
          required
          [attr.aria-required]="true"
          [ngModel]="reason()"
          (ngModelChange)="reason.set($event)"
        ></textarea>
        <small>{{ 'PROJECT_TIMESHEETS.REJECT_REASON_REQUIRED' | translate }}</small>
      </ng-container>
    </nz-modal>
  `,
})
export class RejectReasonModalComponent {
  readonly visible = model(false);
  readonly subject = input<string | null>(null);
  readonly busy = input(false);
  readonly confirmed = output<string>();

  readonly reason = signal('');
  readonly valid = computed(() => this.reason().trim().length > 0);

  constructor() {
    effect(() => {
      if (this.visible()) {
        this.reason.set('');
      }
    });
  }

  confirm(): void {
    if (this.valid()) {
      this.confirmed.emit(this.reason().trim());
    }
  }
}
