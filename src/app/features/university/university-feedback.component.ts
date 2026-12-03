import { Component, input, output } from '@angular/core';
import { NzAlertModule } from 'ng-zorro-antd/alert';
import { TranslatePipe } from '@shared';
import { UniFeedback } from './university.util';

/** Shows the result of a write: the translated success message, or the refusal of the API with its translated code. */
@Component({
  selector: 'app-uni-feedback',
  imports: [NzAlertModule, TranslatePipe],
  styleUrl: './university.scss',
  template: `
    @if (feedback(); as f) {
      <nz-alert
        class="feedback"
        data-test="feedback"
        nzShowIcon
        nzCloseable
        [nzType]="f.type"
        [nzMessage]="
          f.text !== null && f.key === 'UNI.UI.error.unknown'
            ? f.text
            : (f.key | translate: f.params)
        "
        (nzOnClose)="dismissed.emit()"
      ></nz-alert>
    }
  `,
})
export class UniFeedbackComponent {
  readonly feedback = input<UniFeedback | null>(null);
  readonly dismissed = output<void>();
}
