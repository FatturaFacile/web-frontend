import { DatePipe } from '@angular/common';
import { Component, computed, input } from '@angular/core';
import { MspSeatPreview } from '@core';
import { AppMoneyPipe, TranslatePipe } from '@shared';
import { prorataSummary } from '../msp.util';

/** Pro-rata cost of a seat change: the period, the days the new quantity is active, the net, VAT and gross amounts and the next period. */
@Component({
  selector: 'app-msp-prorata-breakdown',
  imports: [AppMoneyPipe, DatePipe, TranslatePipe],
  template: `
    @if (preview(); as p) {
      <dl class="prorata" data-test="prorata-breakdown">
        <div>
          <dt>{{ 'MSP.UI.prorata.period' | translate }}</dt>
          <dd data-test="prorata-period">
            {{ p.period_start | date: 'mediumDate' }} – {{ p.period_end | date: 'mediumDate' }}
          </dd>
        </div>
        <div>
          <dt>{{ 'MSP.UI.prorata.days' | translate }}</dt>
          <dd data-test="prorata-days">
            {{ summary()?.activeDays }}
            <span class="hint">({{ summary()?.ratio }})</span>
          </dd>
        </div>
        <div>
          <dt>{{ 'MSP.UI.prorata.quantity' | translate }}</dt>
          <dd>{{ p.quantity_before }} → {{ p.quantity_after }} ({{ signedDelta() }})</dd>
        </div>
        <div>
          <dt>
            {{ (summary()?.isCredit ? 'MSP.UI.prorata.credit' : 'MSP.UI.prorata.net') | translate }}
          </dt>
          <dd data-test="prorata-net">{{ p.amount | appMoney: p.currency }}</dd>
        </div>
        <div>
          <dt>{{ 'MSP.UI.prorata.vat' | translate: { rate: p.tax_rate } }}</dt>
          <dd data-test="prorata-vat">{{ p.tax_amount | appMoney: p.currency }}</dd>
        </div>
        <div>
          <dt>{{ 'MSP.UI.prorata.gross' | translate }}</dt>
          <dd data-test="prorata-gross">
            <strong>{{ p.gross_amount | appMoney: p.currency }}</strong>
          </dd>
        </div>
        <div>
          <dt>{{ 'MSP.UI.prorata.nextPeriod' | translate }}</dt>
          <dd data-test="prorata-next">{{ p.next_period_amount | appMoney: p.currency }}</dd>
        </div>
      </dl>
    }
  `,
  styles: `
    .prorata {
      display: grid;
      grid-template-columns: repeat(auto-fit, minmax(180px, 1fr));
      gap: 8px 16px;
      margin: 0;
    }
    dt {
      font-size: 12px;
      color: var(--ff-color-text-secondary, var(--ant-color-text-secondary));
    }
    dd {
      margin: 0;
    }
  `,
})
export class MspProrataBreakdownComponent {
  readonly preview = input<MspSeatPreview | null>(null);

  protected readonly summary = computed(() => {
    const preview = this.preview();
    return preview === null ? null : prorataSummary(preview);
  });
  protected readonly signedDelta = computed(() => {
    const delta = this.preview()?.delta_quantity ?? 0;
    return delta > 0 ? `+${delta}` : String(delta);
  });
}
