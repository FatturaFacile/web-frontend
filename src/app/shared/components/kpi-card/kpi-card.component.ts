import { Component, computed, input } from '@angular/core';
import { NzCardModule } from 'ng-zorro-antd/card';
import { NzStatisticModule } from 'ng-zorro-antd/statistic';
import { TranslatePipe } from '../../pipes/translate.pipe';

export type KpiTone = 'default' | 'success' | 'warning' | 'danger';

const TONE_COLORS: Record<KpiTone, string | null> = {
  default: null,
  success: 'var(--ff-color-success)',
  warning: 'var(--ff-color-warning)',
  danger: 'var(--ff-color-danger)',
};

/** One headline figure of a tool result: a label, the value and an optional explanation. */
@Component({
  selector: 'app-kpi-card',
  imports: [NzCardModule, NzStatisticModule, TranslatePipe],
  template: `
    <nz-card [nzLoading]="loading()">
      <nz-statistic
        [nzTitle]="labelKey() | translate"
        [nzValue]="value() ?? '—'"
        [nzValueStyle]="valueStyle()"
      />
      @if (hintKey(); as hint) {
        <p class="hint">{{ hint | translate: hintParams() }}</p>
      }
    </nz-card>
  `,
  styles: `
    :host {
      display: block;
    }

    .hint {
      margin: var(--ff-space-2) 0 0;
      color: var(--ff-color-text-secondary);
      font-size: 12px;
    }
  `,
})
export class KpiCardComponent {
  readonly labelKey = input.required<string>();
  /** The figure as it must be read, already formatted for the locale (see the `appMoney` pipe). */
  readonly value = input<string | number | null>(null);
  readonly hintKey = input<string | null>(null);
  readonly hintParams = input<Record<string, string | number>>({});
  readonly tone = input<KpiTone>('default');
  readonly loading = input(false);

  protected readonly valueStyle = computed((): Record<string, string> => {
    const color = TONE_COLORS[this.tone()];
    return color === null ? {} : { color };
  });
}
