import { Component, computed, input } from '@angular/core';
import { NzProgressModule } from 'ng-zorro-antd/progress';
import { MspSlaPhase, MspSlaTargetSnapshot } from '@core';
import { TranslatePipe } from '@shared';
import {
  formatCountdown,
  formatMinutes,
  outcomeColor,
  outcomeIcon,
  targetNeedsAttention,
  targetUsedPercent,
} from '../msp.util';
import { MspTagComponent } from './msp-tag.component';

/**
 * One SLA target (first response or resolution): the outcome, the time left or overdue and a bar of the share of the target used.
 * While the clock is paused the countdown is frozen and says so.
 */
@Component({
  selector: 'app-msp-sla-target',
  imports: [MspTagComponent, NzProgressModule, TranslatePipe],
  template: `
    <div class="sla-target" data-test="sla-target" [attr.data-outcome]="target().outcome">
      <div class="sla-target-head">
        <app-msp-tag
          enumName="target_outcome"
          [value]="target().outcome"
          [color]="color()"
          [icon]="icon()"
        ></app-msp-tag>
        @if (target().outcome === 'pending') {
          <span data-test="sla-countdown" [class.overdue]="target().remaining_minutes < 0">
            @if (phase() === 'paused') {
              <i class="fa-solid fa-pause" aria-hidden="true"></i>
            }
            {{
              (target().remaining_minutes < 0 ? 'MSP.UI.sla.overdueBy' : 'MSP.UI.sla.remaining')
                | translate: { time: countdown() }
            }}
          </span>
        }
        <span class="hint">{{ 'MSP.UI.sla.target' | translate: { time: targetText() } }}</span>
      </div>
      <nz-progress
        nzSize="small"
        [nzShowInfo]="false"
        [nzPercent]="used()"
        [nzStrokeColor]="barColor()"
      ></nz-progress>
    </div>
  `,
  styles: `
    .sla-target-head {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      gap: 8px;
    }
    .overdue {
      color: var(--ff-color-danger, var(--ant-color-error));
      font-weight: 600;
    }
  `,
})
export class MspSlaTargetComponent {
  readonly target = input.required<MspSlaTargetSnapshot>();
  readonly phase = input<MspSlaPhase>('running');

  protected readonly color = computed(() => outcomeColor(this.target().outcome));
  protected readonly icon = computed(() => outcomeIcon(this.target().outcome));
  protected readonly countdown = computed(() => formatCountdown(this.target().remaining_minutes));
  protected readonly targetText = computed(() => formatMinutes(this.target().target_minutes));
  protected readonly used = computed(() => targetUsedPercent(this.target()));
  protected readonly barColor = computed(() => {
    const target = this.target();
    if (target.outcome === 'breached' || target.remaining_minutes < 0) {
      return 'var(--ff-color-danger, #ff4d4f)';
    }
    return targetNeedsAttention(target)
      ? 'var(--ff-color-warning, #faad14)'
      : 'var(--ff-color-success, #52c41a)';
  });
}
