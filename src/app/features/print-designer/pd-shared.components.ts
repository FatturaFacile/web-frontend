import { Component, input, output } from '@angular/core';
import { NzAlertModule } from 'ng-zorro-antd/alert';
import { PdViolation } from '@core';
import { TranslatePipe } from '@shared';
import { PdFeedback } from './pd.util';

/** The outcome of an action: the text of the API when it sent one, else the dictionary text of the key. */
@Component({
  selector: 'app-pd-feedback',
  imports: [NzAlertModule, TranslatePipe],
  template: `
    @if (feedback(); as current) {
      <nz-alert
        class="pd-feedback"
        nzShowIcon
        nzCloseable
        [nzType]="current.type"
        [nzMessage]="current.key | translate"
        [nzDescription]="current.text ?? null"
        (nzOnClose)="closed.emit()"
        role="status"
      ></nz-alert>
    }
  `,
  styles: ['.pd-feedback{margin-bottom:12px;display:block}'],
})
export class PdFeedbackComponent {
  readonly feedback = input<PdFeedback | null>(null);
  readonly closed = output<void>();
}

/** The compliance violations of the server, each with its exact millimetre coordinates. */
@Component({
  selector: 'app-pd-violations',
  imports: [NzAlertModule, TranslatePipe],
  template: `
    @for (violation of violations(); track $index) {
      <nz-alert
        class="pd-violation"
        nzShowIcon
        [nzType]="violation.severity === 'error' ? 'error' : 'warning'"
        [nzMessage]="violation.message_key | translate: violation.params"
        [nzDescription]="description(violation)"
        role="alert"
      ></nz-alert>
    }
  `,
  styles: ['.pd-violation{margin-bottom:8px;display:block}'],
})
export class PdViolationsComponent {
  readonly violations = input<readonly PdViolation[]>([]);

  /** Coordinates as the server measured them: `x 10 · y 200 · bottom 215 / limit 192`. */
  description(violation: PdViolation): string {
    const parts: string[] = [];
    if (violation.x !== undefined) parts.push(`x ${violation.x} mm`);
    if (violation.y !== undefined) parts.push(`y ${violation.y} mm`);
    if (violation.width !== undefined) parts.push(`w ${violation.width} mm`);
    if (violation.height !== undefined) parts.push(`h ${violation.height} mm`);
    if (violation.bottom !== undefined) {
      parts.push(
        violation.limit !== undefined
          ? `Y+H ${violation.bottom} / ${violation.limit} mm`
          : `Y+H ${violation.bottom} mm`,
      );
    }
    return parts.join(' · ');
  }
}
