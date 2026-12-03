import { Component, computed, inject, input } from '@angular/core';
import { NzAlertModule } from 'ng-zorro-antd/alert';
import { NzTagModule } from 'ng-zorro-antd/tag';
import { I18nService } from '@core';
import { TranslatePipe } from '@shared';
import { errorText, ScOutcome } from './surgery-clinic.util';

/** Result of a write: the success text key or the refusal of the API, shown through the dictionary. */
export interface ScFeedback {
  outcome: ScOutcome;
  /** Dictionary key of the text shown on success. */
  successKey: string;
}

/** Banner of the last write of a screen. */
@Component({
  selector: 'app-surgery-feedback',
  imports: [NzAlertModule],
  template: `
    @if (feedback(); as item) {
      <nz-alert
        class="feedback"
        data-test="feedback"
        role="status"
        [nzType]="item.outcome.ok ? 'success' : 'error'"
        nzShowIcon
        [nzMessage]="text()"
      ></nz-alert>
    }
  `,
  styleUrl: './surgery-clinic.scss',
})
export class SurgeryFeedbackComponent {
  private readonly i18n = inject(I18nService);
  readonly feedback = input<ScFeedback | null>(null);

  protected readonly text = computed(() => {
    const item = this.feedback();
    if (!item) {
      return '';
    }

    return item.outcome.ok
      ? this.i18n.translate(item.successKey)
      : errorText(item.outcome, (key, params) => this.i18n.translate(key, params));
  });
}

/** Colour of the tag by the family of the status. */
const COLORS: Record<string, string> = {
  scheduled: 'blue',
  checked_in: 'cyan',
  signed_in: 'geekblue',
  timed_out: 'purple',
  in_surgery: 'red',
  signed_out: 'orange',
  completed: 'green',
  cancelled: 'default',
  sterile: 'green',
  reserved: 'blue',
  in_use: 'red',
  contaminated: 'orange',
  in_sterilization: 'gold',
  draft: 'default',
  invoiced: 'blue',
  transmitted: 'cyan',
  accepted: 'green',
  rejected: 'red',
  accrued: 'default',
  partially_collected: 'gold',
  liquidatable: 'green',
  settled: 'blue',
  open: 'default',
};

/** Tag with the dictionary label of an enumeration value (`SURGERY.V.<ENUM>.<value>`). */
@Component({
  selector: 'app-surgery-status-tag',
  imports: [NzTagModule, TranslatePipe],
  template: `<nz-tag [nzColor]="color()" data-test="status-tag">{{
    'SURGERY.V.' + enumName() + '.' + value() | translate
  }}</nz-tag>`,
})
export class SurgeryStatusTagComponent {
  readonly enumName = input.required<string>();
  readonly value = input.required<string>();

  protected readonly color = computed(() => COLORS[this.value()] ?? 'default');
}
