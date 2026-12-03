import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';
import { TranslatePipe } from '@shared';
import { NzTagModule } from 'ng-zorro-antd/tag';
import { isOverdue, overdueDays, urgencyColor } from './hcm-dashboard.utils';

/** Days-remaining tag of an expiring item: the colour follows the urgency, the text always says the figure. */
@Component({
  selector: 'app-hcm-days-tag',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [NzTagModule, TranslatePipe],
  template: `
    <nz-tag [nzColor]="color()" data-testid="days-tag">
      @if (overdue()) {
        {{ 'HCM_DASH.OVERDUE_DAYS' | translate: { days: late() } }}
      } @else {
        {{ 'HCM_DASH.DAYS_LEFT' | translate: { days: days() ?? 0 } }}
      }
    </nz-tag>
  `,
})
export class HcmDaysTagComponent {
  readonly days = input.required<number | null>();

  protected readonly color = computed(() => urgencyColor(this.days()));
  protected readonly overdue = computed(() => isOverdue(this.days()));
  protected readonly late = computed(() => overdueDays(this.days()));
}
