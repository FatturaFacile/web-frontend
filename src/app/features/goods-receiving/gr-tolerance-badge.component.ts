import { Component, computed, input } from '@angular/core';
import { GrToleranceStatus } from '@domain/goods-receiving/goods-receiving.models';
import { toleranceSeverity } from '@domain/goods-receiving/goods-receiving-tolerance';
import { TranslatePipe } from '@shared';
import { NzTagModule } from 'ng-zorro-antd/tag';
import { SEVERITY_COLORS, toleranceKey } from './goods-receiving.labels';

/** Tolerance status of a receipt line: green within, amber warning, red blocked, blue approved override. */
@Component({
  selector: 'app-gr-tolerance-badge',
  imports: [NzTagModule, TranslatePipe],
  template: `
    <nz-tag [nzColor]="color()" [attr.data-severity]="severity()" data-testid="tolerance-badge">
      {{ key() | translate }}
      @if (variancePct() !== null) {
        <span class="pct">{{ pctText() }}</span>
      }
    </nz-tag>
  `,
  styles: `
    .pct {
      margin-inline-start: 4px;
      font-variant-numeric: tabular-nums;
    }
  `,
})
export class GrToleranceBadgeComponent {
  readonly status = input.required<GrToleranceStatus>();
  /** Signed variance in percent of the ordered quantity; no figure is shown without it. */
  readonly variancePct = input<number | null>(null);

  protected readonly severity = computed(() => toleranceSeverity(this.status()));
  protected readonly color = computed(() => SEVERITY_COLORS[this.severity()]);
  protected readonly key = computed(() => toleranceKey(this.status()));
  protected readonly pctText = computed(() => {
    const value = this.variancePct() ?? 0;
    const rounded = Math.round(value * 100) / 100;
    return `${rounded > 0 ? '+' : ''}${rounded}%`;
  });
}
