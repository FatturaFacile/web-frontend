import { Component, input } from '@angular/core';
import { NzAlertModule } from 'ng-zorro-antd/alert';
import { TranslatePipe } from '@shared';
import { WtsFeedback } from './workshop-tire-shop.util';

/** The result of a write: a translated success message, or the text the API translated for the refusal. */
@Component({
  selector: 'app-wts-feedback',
  imports: [NzAlertModule, TranslatePipe],
  template: `
    @if (feedback(); as notice) {
      <nz-alert
        class="feedback"
        data-test="feedback"
        nzShowIcon
        [nzType]="notice.type"
        [nzMessage]="notice.key ? (notice.key | translate) : (notice.text ?? '')"
      ></nz-alert>
    }
  `,
})
export class WtsFeedbackComponent {
  readonly feedback = input<WtsFeedback | null>(null);
}
