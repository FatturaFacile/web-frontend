import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';
import { CurrencyPipe } from '@angular/common';
import { CutJob } from '@core';
import { TranslatePipe } from '@shared';
import { kpisOf, percent } from './cutting.util';

/**
 * KPI strip of a solved job: virgin bars / sheets used, remnants reused, material yield, reusable remnant and scrap percentages, and the estimated
 * material cost next to the cost of cutting every piece from its own stock (the before / after comparison).
 */
@Component({
  selector: 'app-cutting-kpi-strip',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [CurrencyPipe, TranslatePipe],
  styleUrl: './cutting.scss',
  template: `
    @if (kpis(); as k) {
      <section
        class="kpi-strip"
        data-test="kpi-strip"
        [attr.aria-label]="'CUTTING.UI.kpi.title' | translate"
      >
        <div class="kpi" data-test="kpi-virgin">
          <div class="label">{{ 'CUTTING.UI.kpi.stock_used' | translate }}</div>
          <div class="value">{{ k.virginUsed }}</div>
        </div>
        <div class="kpi" data-test="kpi-remnants">
          <div class="label">{{ 'CUTTING.UI.kpi.remnants_reused' | translate }}</div>
          <div class="value">{{ k.remnantsReused }}</div>
        </div>
        <div class="kpi good" data-test="kpi-yield">
          <div class="label">{{ 'CUTTING.UI.kpi.yield' | translate }}</div>
          <div class="value">{{ pct(k.yieldPercent) }}</div>
        </div>
        <div class="kpi good" data-test="kpi-reusable">
          <div class="label">{{ 'CUTTING.UI.kpi.reusable' | translate }}</div>
          <div class="value">{{ pct(k.reusablePercent) }}</div>
        </div>
        <div class="kpi bad" data-test="kpi-scrap">
          <div class="label">{{ 'CUTTING.UI.kpi.scrap' | translate }}</div>
          <div class="value">{{ pct(k.scrapPercent) }}</div>
        </div>
        <div class="kpi" data-test="kpi-cost">
          <div class="label">{{ 'CUTTING.UI.kpi.cost' | translate }}</div>
          <div class="value">{{ k.costAfter | currency: 'EUR' : 'symbol' : '1.2-2' }}</div>
          <div class="sub" data-test="kpi-cost-before">
            {{ 'CUTTING.UI.kpi.before' | translate }}:
            {{ k.costBefore | currency: 'EUR' : 'symbol' : '1.2-2' }}
            @if (k.saving > 0) {
              · {{ 'CUTTING.UI.kpi.saving' | translate }} {{ pct(k.savingPercent) }}
            }
          </div>
        </div>
        @if (k.unplaced > 0) {
          <div class="kpi bad" data-test="kpi-unplaced">
            <div class="label">{{ 'CUTTING.UI.kpi.unplaced' | translate }}</div>
            <div class="value">{{ k.unplaced }}</div>
          </div>
        }
      </section>
    }
  `,
})
export class CuttingKpiStripComponent {
  readonly job = input<CutJob | null>(null);

  protected readonly kpis = computed(() => {
    const job = this.job();
    return job && job.status !== 'Draft' ? kpisOf(job) : null;
  });
  protected readonly pct = percent;
}
