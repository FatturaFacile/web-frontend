import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';
import { NzStatisticModule } from 'ng-zorro-antd/statistic';
import { TpWaterfallStep } from '@core';
import { TranslatePipe } from '@shared';

/** The cost base waterfall: total GL costs, excluded shareholder costs, pass-through costs (0% mark-up), eligible base, mark-up and total recharge. */
@Component({
  selector: 'app-tp-waterfall',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [TranslatePipe, NzStatisticModule],
  template: `
    <div class="waterfall">
      @for (step of rows(); track step.key) {
        <div
          class="step"
          [class.total]="step.key === 'total_recharge_amount'"
          [class.minus]="step.key === 'excluded_shareholder_costs'"
        >
          <nz-statistic
            [nzTitle]="'tp.waterfall.' + step.key | translate"
            [nzValue]="step.amount"
            [nzSuffix]="currency()"
          ></nz-statistic>
          <small>{{ 'tp.waterfall.hint.' + step.key | translate }}</small>
        </div>
      }
    </div>
  `,
  styles: `
    .waterfall {
      display: grid;
      grid-template-columns: repeat(auto-fit, minmax(190px, 1fr));
      gap: 12px;
    }
    .step {
      border: 1px solid #f0f0f0;
      border-radius: 6px;
      padding: 12px;
      display: flex;
      flex-direction: column;
      gap: 4px;
    }
    .step.total {
      border-color: #1677ff;
    }
    .step.minus {
      border-color: #ff7875;
    }
    small {
      color: #8c8c8c;
    }
  `,
})
export class WaterfallComponent {
  readonly steps = input.required<readonly TpWaterfallStep[]>();
  readonly currency = input<string>('');

  protected readonly rows = computed(() => this.steps());
}
