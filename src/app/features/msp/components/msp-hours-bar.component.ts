import { Component, computed, input } from '@angular/core';
import { NzProgressModule } from 'ng-zorro-antd/progress';
import { MspContract } from '@core';
import { TranslatePipe } from '@shared';
import { clampPercent, consumptionColor, consumptionStatus, formatHours } from '../msp.util';

/** Visual consumption of a Monte Ore contract: the bar turns amber below the threshold and red when the pack is exhausted. */
@Component({
  selector: 'app-msp-hours-bar',
  imports: [NzProgressModule, TranslatePipe],
  template: `
    <div class="hours-bar" data-test="hours-bar" [attr.data-status]="status()">
      <nz-progress
        [nzPercent]="percent()"
        [nzStrokeColor]="color()"
        [nzShowInfo]="false"
        nzSize="small"
      ></nz-progress>
      <div class="hours-bar-legend">
        <span data-test="hours-balance">{{
          'MSP.UI.hours.balance' | translate: { balance: balance(), total: total() }
        }}</span>
        @if (contract().is_low_balance) {
          <span class="hours-low" data-test="hours-low">
            <i class="fa-solid fa-triangle-exclamation" aria-hidden="true"></i>
            {{ 'MSP.UI.hours.lowBalance' | translate }}
          </span>
        }
      </div>
    </div>
  `,
  styles: `
    .hours-bar-legend {
      display: flex;
      flex-wrap: wrap;
      justify-content: space-between;
      gap: 8px;
      font-size: 12px;
    }
    .hours-low {
      color: var(--ff-color-warning, var(--ant-color-warning));
      font-weight: 600;
    }
    [data-status='exception'] .hours-low {
      color: var(--ff-color-danger, var(--ant-color-error));
    }
  `,
})
export class MspHoursBarComponent {
  readonly contract = input.required<MspContract>();

  protected readonly percent = computed(() => clampPercent(this.contract().consumed_percent));
  protected readonly status = computed(() => consumptionStatus(this.contract()));
  protected readonly color = computed(() => consumptionColor(this.contract()));
  protected readonly balance = computed(() => formatHours(this.contract().balance_hours));
  protected readonly total = computed(() => formatHours(this.contract().total_hours));
}
