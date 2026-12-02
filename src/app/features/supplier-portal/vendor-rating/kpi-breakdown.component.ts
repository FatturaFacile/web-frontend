import { Component, input } from '@angular/core';
import { KpiResult } from '@domain/supplier-portal/vendor-rating.models';
import { DecimalFormatPipe, TranslatePipe } from '@shared';
import { NzProgressModule } from 'ng-zorro-antd/progress';
import { NzTagModule } from 'ng-zorro-antd/tag';
import { NzTooltipModule } from 'ng-zorro-antd/tooltip';
import { kpiNameKey, kpiTooltipKey, sampleKey } from '../shared/sp-labels';

/** The KPI breakdown of a rating: the value of each KPI as a bar, its configured and effective weight and the counts behind it. */
@Component({
  selector: 'app-kpi-breakdown',
  imports: [DecimalFormatPipe, NzProgressModule, NzTagModule, NzTooltipModule, TranslatePipe],
  template: `
    <ul class="kpis" data-testid="kpi-breakdown">
      @for (kpi of kpis(); track kpi.key) {
        <li class="kpi" [attr.data-testid]="'kpi-' + kpi.key">
          <div class="head">
            <strong nz-tooltip [nzTooltipTitle]="tooltipKey(kpi.key) | translate">{{ nameKey(kpi.key) | translate }}</strong>
            @if (kpi.dataAvailable) {
              <nz-tag nzColor="green">{{ 'VENDOR_RATING.KPI.DATA_AVAILABLE' | translate }}</nz-tag>
            } @else {
              <nz-tag>{{ 'VENDOR_RATING.KPI.NO_DATA' | translate }}</nz-tag>
            }
          </div>

          @if (kpi.value !== null) {
            <nz-progress [nzPercent]="kpi.value" nzSize="small" [nzFormat]="format" />
          }

          <dl class="weights">
            <dt>{{ 'VENDOR_RATING.KPI.WEIGHT' | translate }}</dt>
            <dd data-testid="weight">{{ kpi.weight | appDecimal: 2 }} %</dd>
            <dt nz-tooltip [nzTooltipTitle]="'VENDOR_RATING.KPI.EFFECTIVE_WEIGHT_TOOLTIP' | translate">
              {{ 'VENDOR_RATING.KPI.EFFECTIVE_WEIGHT' | translate }}
            </dt>
            <dd data-testid="effective-weight">
              @if (kpi.effectiveWeight !== null) {
                {{ kpi.effectiveWeight | appDecimal: 2 }} %
              } @else {
                -
              }
            </dd>
          </dl>

          <dl class="samples">
            @for (entry of sampleEntries(kpi); track entry.name) {
              <dt>{{ sampleName(entry.name) | translate }}</dt>
              <dd>{{ entry.value | appDecimal: digits(entry.value) }}</dd>
            }
          </dl>
        </li>
      }
    </ul>
  `,
  styles: `
    .kpis {
      display: grid;
      grid-template-columns: repeat(auto-fit, minmax(260px, 1fr));
      gap: 16px;
      margin: 0;
      padding: 0;
      list-style: none;
    }
    .kpi {
      padding: 12px;
      border: 1px solid var(--ant-color-border-secondary, #f0f0f0);
      border-radius: 8px;
    }
    .head {
      display: flex;
      justify-content: space-between;
      align-items: center;
      gap: 8px;
    }
    dl {
      display: grid;
      grid-template-columns: 1fr auto;
      gap: 2px 12px;
      margin: 8px 0 0;
    }
    dd {
      margin: 0;
      text-align: end;
    }
    .samples {
      color: var(--ant-color-text-secondary, #595959);
      font-size: 12px;
    }
  `,
})
export class KpiBreakdownComponent {
  readonly kpis = input.required<readonly KpiResult[]>();

  protected readonly nameKey = kpiNameKey;
  protected readonly tooltipKey = kpiTooltipKey;
  protected readonly sampleName = sampleKey;
  protected readonly format = (percent: number): string => percent.toFixed(2);

  protected digits(value: number): number {
    return Number.isInteger(value) ? 0 : 2;
  }

  /** The counts the API reports for the KPI that have a value (a null count is not shown). */
  protected sampleEntries(kpi: KpiResult): { name: string; value: number }[] {
    return Object.entries(kpi.sample)
      .filter((entry): entry is [string, number] => entry[1] !== null)
      .map(([name, value]) => ({ name, value }));
  }
}
