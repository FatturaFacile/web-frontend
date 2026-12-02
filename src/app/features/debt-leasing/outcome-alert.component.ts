import { Component, computed, input, output } from '@angular/core';
import { NzAlertModule } from 'ng-zorro-antd/alert';
import { TranslatePipe } from '@shared';
import { DlOutcome, errorKey, violationKey } from './debt-leasing.util';

/** The refusal of a write: the translated error, the legal violations of a loan and the first field error of a 422. */
@Component({
  selector: 'app-dl-outcome-alert',
  imports: [NzAlertModule, TranslatePipe],
  template: `
    @if (failure(); as outcome) {
      <nz-alert
        class="feedback"
        nzType="error"
        nzShowIcon
        nzCloseable
        data-test="outcome-alert"
        [nzMessage]="messageKey() | translate: outcome.params"
        [nzDescription]="outcome.violations.length > 0 ? list : (outcome.detail ?? null)"
        (nzOnClose)="dismissed.emit()"
      ></nz-alert>
    }
    <ng-template #list>
      <ul class="violations" data-test="violations">
        @for (code of failure()?.violations ?? []; track code) {
          <li>{{ violationText(code) | translate }}</li>
        }
      </ul>
    </ng-template>
  `,
  styles: [
    ':host{display:block}.feedback{margin-bottom:12px}.violations{margin:8px 0 0;padding-left:18px}',
  ],
})
export class OutcomeAlertComponent {
  readonly outcome = input<DlOutcome | null>(null);
  readonly dismissed = output<void>();

  protected readonly failure = computed(() => {
    const outcome = this.outcome();
    return outcome !== null && !outcome.ok ? outcome : null;
  });

  protected readonly messageKey = computed(() => this.failure()?.errorKey ?? errorKey('generic'));

  protected violationText(code: string): string {
    return violationKey(code);
  }
}
