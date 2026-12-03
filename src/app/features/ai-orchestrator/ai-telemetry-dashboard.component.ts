import { NgTemplateOutlet } from '@angular/common';
import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';
import { NzCardModule } from 'ng-zorro-antd/card';
import { NzEmptyModule } from 'ng-zorro-antd/empty';
import { NzSpinModule } from 'ng-zorro-antd/spin';
import { NzStatisticModule } from 'ng-zorro-antd/statistic';
import { NzTableModule } from 'ng-zorro-antd/table';
import { AiConsumption, AiConsumptionRow } from '@core';
import { TranslatePipe } from '@shared';
import { formatMoney } from './ai-orchestrator.util';

/**
 * Token consumption, cost and privacy telemetry: the KPI cards (tokens in and out, spend against the cap, average latency, PII entities
 * scrubbed, cache hit rate), the breakdown by capability and by provider, and the daily trend of the period.
 */
@Component({
  selector: 'app-ai-telemetry-dashboard',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    NgTemplateOutlet,
    NzCardModule,
    NzEmptyModule,
    NzSpinModule,
    NzStatisticModule,
    NzTableModule,
    TranslatePipe,
  ],
  template: `
    <h3 class="section">{{ 'AI_ORCH.UI.telemetry.title' | translate }}</h3>
    <nz-spin [nzSpinning]="loading()">
      @if (consumption(); as usage) {
        <div class="kpis" data-test="kpis">
          <nz-card>
            <nz-statistic
              data-test="kpi-tokens"
              [nzTitle]="'AI_ORCH.UI.telemetry.totalTokens' | translate"
              [nzValue]="usage.totals.total_tokens"
            ></nz-statistic>
            <div class="sub">
              {{
                'AI_ORCH.UI.telemetry.tokenSplit'
                  | translate
                    : { input: usage.totals.input_tokens, output: usage.totals.output_tokens }
              }}
            </div>
          </nz-card>
          <nz-card>
            <nz-statistic
              data-test="kpi-spend"
              [nzTitle]="'AI_ORCH.UI.telemetry.spend' | translate"
              [nzValue]="money(usage.budget.month_spend, usage.budget.currency)"
            ></nz-statistic>
            <div class="sub">
              {{
                'AI_ORCH.UI.telemetry.spendCap'
                  | translate
                    : {
                        cap:
                          usage.budget.monthly_cap === null
                            ? ('AI_ORCH.UI.budget.noCap' | translate)
                            : money(usage.budget.monthly_cap, usage.budget.currency),
                      }
              }}
            </div>
          </nz-card>
          <nz-card>
            <nz-statistic
              data-test="kpi-latency"
              nzSuffix="ms"
              [nzTitle]="'AI_ORCH.UI.telemetry.latency' | translate"
              [nzValue]="usage.totals.average_latency_ms"
            ></nz-statistic>
          </nz-card>
          <nz-card>
            <nz-statistic
              data-test="kpi-pii"
              [nzTitle]="'AI_ORCH.UI.telemetry.pii' | translate"
              [nzValue]="usage.totals.pii_redacted_count"
            ></nz-statistic>
          </nz-card>
          <nz-card>
            <nz-statistic
              data-test="kpi-cache"
              nzSuffix="%"
              [nzTitle]="'AI_ORCH.UI.telemetry.cacheRate' | translate"
              [nzValue]="usage.totals.cache_hit_rate"
            ></nz-statistic>
          </nz-card>
        </div>

        <div class="tables">
          <nz-card [nzTitle]="'AI_ORCH.UI.telemetry.byCapability' | translate">
            <ng-container
              *ngTemplateOutlet="
                breakdown;
                context: {
                  rows: usage.by_capability,
                  prefix: 'AI_ORCH.V.capability.',
                  test: 'by-capability',
                }
              "
            ></ng-container>
          </nz-card>
          <nz-card [nzTitle]="'AI_ORCH.UI.telemetry.byProvider' | translate">
            <ng-container
              *ngTemplateOutlet="
                breakdown;
                context: {
                  rows: usage.by_provider,
                  prefix: 'AI_ORCH.V.provider.',
                  test: 'by-provider',
                }
              "
            ></ng-container>
          </nz-card>
        </div>

        <nz-card [nzTitle]="'AI_ORCH.UI.telemetry.daily' | translate">
          @if (usage.daily.length === 0) {
            <nz-empty [nzNotFoundContent]="'AI_ORCH.UI.telemetry.empty' | translate"></nz-empty>
          } @else {
            <div class="trend" data-test="daily-trend">
              @for (day of usage.daily; track day.date) {
                <div
                  class="day"
                  [title]="day.date + ' · ' + day.input_tokens + ' + ' + day.output_tokens"
                >
                  <div class="bar" [style.height.%]="barHeight(day)"></div>
                  <small>{{ (day.date ?? '').slice(5) }}</small>
                </div>
              }
            </div>
          }
        </nz-card>

        <ng-template #breakdown let-rows="rows" let-prefix="prefix" let-test="test">
          <nz-table
            nzSize="small"
            [nzData]="rows"
            [nzShowPagination]="false"
            [attr.data-test]="test"
          >
            <thead>
              <tr>
                <th>{{ 'AI_ORCH.UI.telemetry.column.name' | translate }}</th>
                <th>{{ 'AI_ORCH.UI.telemetry.column.invocations' | translate }}</th>
                <th>{{ 'AI_ORCH.UI.telemetry.column.tokens' | translate }}</th>
                <th>{{ 'AI_ORCH.UI.telemetry.column.cost' | translate }}</th>
                <th>{{ 'AI_ORCH.UI.telemetry.column.pii' | translate }}</th>
              </tr>
            </thead>
            <tbody>
              @for (row of rows; track row.key) {
                <tr>
                  <td>{{ prefix + row.key | translate }}</td>
                  <td>{{ row.invocations }}</td>
                  <td>{{ row.input_tokens + row.output_tokens }}</td>
                  <td>{{ money(row.estimated_cost, row.currency, 4) }}</td>
                  <td>{{ row.pii_redacted_count }}</td>
                </tr>
              }
            </tbody>
          </nz-table>
        </ng-template>
      } @else {
        <nz-empty [nzNotFoundContent]="'AI_ORCH.UI.telemetry.empty' | translate"></nz-empty>
      }
    </nz-spin>
  `,
  styles: `
    :host {
      display: block;
    }
    .section {
      margin: 0 0 12px;
    }
    .kpis {
      display: grid;
      gap: 16px;
      grid-template-columns: repeat(auto-fit, minmax(200px, 1fr));
      margin-bottom: 16px;
    }
    .tables {
      display: grid;
      gap: 16px;
      grid-template-columns: repeat(auto-fit, minmax(380px, 1fr));
      margin-bottom: 16px;
    }
    .sub {
      margin-top: 4px;
      opacity: 0.7;
    }
    .trend {
      align-items: flex-end;
      display: flex;
      gap: 6px;
      height: 120px;
    }
    .day {
      align-items: center;
      display: flex;
      flex: 1;
      flex-direction: column;
      height: 100%;
      justify-content: flex-end;
    }
    .bar {
      background: var(--ant-color-primary, #1677ff);
      border-radius: 3px 3px 0 0;
      min-height: 2px;
      width: 100%;
    }
  `,
})
export class AiTelemetryDashboardComponent {
  readonly consumption = input<AiConsumption | null>(null);
  readonly loading = input<boolean>(false);

  protected readonly money = formatMoney;

  private readonly peak = computed(() =>
    Math.max(
      1,
      ...(this.consumption()?.daily ?? []).map((day) => day.input_tokens + day.output_tokens),
    ),
  );

  /** Height of the bar of a day, as a percentage of the busiest day of the period. */
  protected barHeight(day: AiConsumptionRow): number {
    return Math.max(2, Math.round(((day.input_tokens + day.output_tokens) / this.peak()) * 100));
  }
}
