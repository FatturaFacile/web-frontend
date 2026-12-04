import { Component, input, output } from '@angular/core';
import { NzAlertModule } from 'ng-zorro-antd/alert';
import { TranslatePipe } from '@shared';
import { QI_GENERIC_ERROR_KEY, QiOutcome } from './quality-inspection.util';

/**
 * The refusal of the API as an alert: the translated `QI.ERR.<code>` text, with the first field error of a 422 as its
 * description. Either a failed write (`outcome`) or the error key a store keeps for a failed read (`errorKey`).
 */
@Component({
  selector: 'app-qi-error',
  imports: [NzAlertModule, TranslatePipe],
  styleUrl: './quality-inspection.scss',
  template: `
    @if (outcome(); as failure) {
      <nz-alert
        class="feedback"
        nzType="error"
        nzShowIcon
        nzCloseable
        data-test="error"
        [nzMessage]="failure.errorKey ?? genericKey | translate: failure.params"
        [nzDescription]="failure.detail ?? null"
        (nzOnClose)="dismiss.emit()"
      ></nz-alert>
    } @else if (errorKey(); as key) {
      <nz-alert
        class="feedback"
        nzType="error"
        nzShowIcon
        data-test="error"
        [nzMessage]="key | translate"
      ></nz-alert>
    }
  `,
})
export class QiErrorComponent {
  readonly outcome = input<QiOutcome | null>(null);
  readonly errorKey = input<string | null>(null);
  readonly dismiss = output<void>();

  protected readonly genericKey = QI_GENERIC_ERROR_KEY;
}
