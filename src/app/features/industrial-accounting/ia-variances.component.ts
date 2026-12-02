import { DecimalPipe } from '@angular/common';
import { Component, computed, inject, OnInit } from '@angular/core';
import { NzAlertModule } from 'ng-zorro-antd/alert';
import { NzCardModule } from 'ng-zorro-antd/card';
import { NzGridModule } from 'ng-zorro-antd/grid';
import { NzStatisticModule } from 'ng-zorro-antd/statistic';
import { NzTableModule } from 'ng-zorro-antd/table';
import { NzTagModule } from 'ng-zorro-antd/tag';
import { TranslateService } from '@core';
import { PageHeaderComponent, TranslatePipe } from '@shared';
import { IaChartComponent } from './ia-chart.component';
import { IaPeriodBarComponent } from './ia-period-bar.component';
import { IndustrialAccountingStore } from './industrial-accounting.store';
import { varianceChart, varianceClass } from './industrial-accounting.util';

/** Standard versus actual dashboard: price / spending, efficiency and volume absorption variances per production center (positive = unfavorable). */
@Component({
  selector: 'app-ia-variances',
  imports: [
    DecimalPipe,
    IaChartComponent,
    IaPeriodBarComponent,
    PageHeaderComponent,
    TranslatePipe,
    NzAlertModule,
    NzCardModule,
    NzGridModule,
    NzStatisticModule,
    NzTableModule,
    NzTagModule,
  ],
  template: `
    <app-page-header
      [title]="'ica.var.title' | translate"
      [subtitle]="'ica.var.subtitle' | translate"
    />
    <app-ia-period-bar (changed)="reload()" />

    @if (store.variances(); as v) {
      <div nz-row [nzGutter]="16" class="ia-kpis" data-testid="ia-kpis">
        @for (kpi of kpis(); track kpi.key) {
          <div nz-col [nzSpan]="6">
            <nz-card>
              <nz-statistic
                [nzTitle]="'ica.var.' + kpi.key | translate"
                [nzValue]="kpi.display"
                [nzValueStyle]="{ color: kpi.color }"
              />
              <nz-tag [nzColor]="kpi.favorable ? 'green' : 'red'">
                {{ (kpi.favorable ? 'ica.var.favorable' : 'ica.var.unfavorable') | translate }}
              </nz-tag>
            </nz-card>
          </div>
        }
      </div>

      <app-ia-chart [option]="chart()" [label]="'ica.var.title' | translate" />

      <nz-table
        [nzData]="v.centers"
        [nzShowPagination]="false"
        nzSize="small"
        data-testid="ia-var-table"
      >
        <thead>
          <tr>
            <th>{{ 'ica.cc.field.code' | translate }}</th>
            <th class="num">{{ 'ica.var.actualHours' | translate }}</th>
            <th class="num">{{ 'ica.var.standardHours' | translate }}</th>
            <th class="num">{{ 'ica.var.actualRate' | translate }}</th>
            <th class="num">{{ 'ica.var.standardRate' | translate }}</th>
            <th class="num">{{ 'ica.var.price' | translate }}</th>
            <th class="num">{{ 'ica.var.efficiency' | translate }}</th>
            <th class="num">{{ 'ica.var.volume' | translate }}</th>
            <th class="num">{{ 'ica.var.total' | translate }}</th>
          </tr>
        </thead>
        <tbody>
          @for (c of v.centers; track c.cost_center_id) {
            <tr data-testid="ia-var-row">
              <td>{{ c.code }} · {{ c.name }}</td>
              <td class="num">{{ c.actual_hours | number: '1.0-2' }}</td>
              <td class="num">{{ c.standard_hours_allowed | number: '1.0-2' }}</td>
              <td class="num">{{ c.actual_hourly_rate | number: '1.2-4' }}</td>
              <td class="num">{{ c.standard_hourly_rate | number: '1.2-4' }}</td>
              <td class="num" [class]="cls(c.price_variance)">
                {{ c.price_variance | number: '1.2-2' }}
              </td>
              <td class="num" [class]="cls(c.efficiency_variance)">
                {{ c.efficiency_variance | number: '1.2-2' }}
              </td>
              <td class="num" [class]="cls(c.volume_absorption_variance)">
                {{ c.volume_absorption_variance | number: '1.2-2' }}
              </td>
              <td class="num" [class]="cls(c.total_variance)">
                {{ c.total_variance | number: '1.2-2' }}
              </td>
            </tr>
          }
        </tbody>
      </nz-table>
    } @else {
      <nz-alert
        nzType="info"
        nzShowIcon
        [nzMessage]="'ica.var.empty' | translate"
        data-testid="ia-empty"
      />
    }
  `,
  styles: [
    '.num{text-align:right}.favorable{color:#389e0d}.unfavorable{color:#cf1322}.ia-kpis{margin-bottom:16px}',
  ],
})
export class IaVariancesComponent implements OnInit {
  protected readonly store = inject(IndustrialAccountingStore);
  private readonly i18n = inject(TranslateService);

  protected readonly kpis = computed(() => {
    const totals = this.store.variances()?.totals;

    if (totals === undefined) {
      return [];
    }

    return (['price', 'efficiency', 'volume', 'total'] as const).map((key) => ({
      key,
      display: totals[key].toFixed(2),
      favorable: totals[key] <= 0,
      color: totals[key] <= 0 ? '#389e0d' : '#cf1322',
    }));
  });

  protected readonly chart = computed(() =>
    varianceChart(this.store.variances()?.centers ?? [], {
      price: this.i18n.translate('ica.var.price'),
      efficiency: this.i18n.translate('ica.var.efficiency'),
      volume: this.i18n.translate('ica.var.volume'),
    }),
  );

  ngOnInit(): Promise<void> {
    return this.reload();
  }

  protected reload(): Promise<void> {
    return this.store.loadVariances();
  }

  protected cls(value: number): string {
    return varianceClass(value);
  }
}
