import { Component, computed, input } from '@angular/core';
import { NzAlertModule } from 'ng-zorro-antd/alert';
import { TranslatePipe } from '@shared';
import { errorKey, MspFeedback, MspOutcome } from '../msp.util';

/** The refusal of a load (`error`) and the result of the last write (`feedback`), always as translated text. */
@Component({
  selector: 'app-msp-notice',
  imports: [NzAlertModule, TranslatePipe],
  template: `
    @if (error(); as failure) {
      <nz-alert
        class="msp-notice"
        data-test="load-error"
        nzType="error"
        nzShowIcon
        [nzMessage]="errorKeyOf() | translate: {}"
        [nzDescription]="failure.code === null ? failure.message : null"
      ></nz-alert>
    }
    @if (feedback(); as f) {
      <nz-alert
        class="msp-notice"
        data-test="feedback"
        [nzType]="f.type"
        nzShowIcon
        [nzMessage]="f.text ?? (f.key | translate: f.params)"
      ></nz-alert>
    }
  `,
  styles: '.msp-notice{display:block;margin-bottom:16px}',
})
export class MspNoticeComponent {
  readonly error = input<MspOutcome | null>(null);
  readonly feedback = input<MspFeedback | null>(null);

  protected readonly errorKeyOf = computed(() => errorKey(this.error()?.code ?? null));
}
