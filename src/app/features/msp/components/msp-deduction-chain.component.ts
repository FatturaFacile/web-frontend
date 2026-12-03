import { Component, computed, input } from '@angular/core';
import { MspDeductionPreview } from '@core';
import { TranslatePipe } from '@shared';
import { deductionChain, multiplierBreakdown } from '../msp.util';

/**
 * The deduction a time entry would make, step by step: raw minutes, rounded minutes (increment and grace), the multiplier
 * (time band and priority) and the net hours taken from the pack with the balance that remains.
 */
@Component({
  selector: 'app-msp-deduction-chain',
  imports: [TranslatePipe],
  template: `
    @if (preview(); as p) {
      @if (!p.covered) {
        <p class="hint" data-test="not-covered">{{ 'MSP.UI.simulator.notCovered' | translate }}</p>
      } @else {
        <ol class="chain" data-test="deduction-chain">
          @for (step of steps(); track step.key) {
            <li [class.chain-result]="step.key === 'deducted'" [attr.data-step]="step.key">
              <span>{{ 'MSP.UI.simulator.step.' + step.key | translate }}</span>
              <strong>{{ step.value }}</strong>
            </li>
          }
        </ol>
        <p class="hint" data-test="deduction-detail">
          {{
            'MSP.UI.simulator.detail'
              | translate
                : {
                    band: ('MSP.V.time_band.' + p.time_band | translate),
                    priority: p.priority,
                    breakdown: breakdown(),
                    grace: p.grace_applied ? ('MSP.UI.simulator.graceApplied' | translate) : '',
                  }
          }}
        </p>
      }
    }
  `,
  styleUrl: '../msp.scss',
})
export class MspDeductionChainComponent {
  readonly preview = input<MspDeductionPreview | null>(null);

  protected readonly steps = computed(() => {
    const preview = this.preview();
    return preview === null ? [] : deductionChain(preview);
  });
  protected readonly breakdown = computed(() => {
    const preview = this.preview();
    return preview === null ? '' : multiplierBreakdown(preview);
  });
}
