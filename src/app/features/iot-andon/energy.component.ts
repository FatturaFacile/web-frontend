import { ChangeDetectionStrategy, Component, computed, inject, OnInit, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { NzAlertModule } from 'ng-zorro-antd/alert';
import { NzButtonModule } from 'ng-zorro-antd/button';
import { NzDatePickerModule } from 'ng-zorro-antd/date-picker';
import { NzEmptyModule } from 'ng-zorro-antd/empty';
import { NzMessageService } from 'ng-zorro-antd/message';
import { NzSelectModule } from 'ng-zorro-antd/select';
import { NzSpinModule } from 'ng-zorro-antd/spin';
import { NzTableModule } from 'ng-zorro-antd/table';
import { IotExportFormat, TranslateService } from '@core';
import { TranslatePipe } from '@shared';
import { reportOutcome } from './iot-andon.notify';
import { IotStore } from './iot-andon.store';
import { pointsAttribute, rangeFilters, scaleSeries, toNumber } from './iot-andon.util';

const TREND_WIDTH = 640;
const TREND_HEIGHT = 160;

/**
 * Energy and compliance dashboard (Mod 163): energy and allocated cost per work order, the kW load trend, specific energy, the ex-ante / ex-post
 * comparison, and the one-click compliance dossier whose labels follow the country of the company (IT: Industria 4.0 / Transizione 5.0 appraisal log,
 * CH: EnAW and IEC 62443 smart factory report).
 */
@Component({
  selector: 'app-iot-energy',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    FormsModule,
    NzAlertModule,
    NzButtonModule,
    NzDatePickerModule,
    NzEmptyModule,
    NzSelectModule,
    NzSpinModule,
    NzTableModule,
    TranslatePipe,
  ],
  template: `
    <div class="filters">
      <nz-range-picker [ngModel]="range()" (ngModelChange)="range.set($event)" data-test="range"></nz-range-picker>
      <nz-select
        class="select"
        nzAllowClear
        [nzPlaceHolder]="'iot.field.workCenter' | translate"
        [ngModel]="workCenterId()"
        (ngModelChange)="workCenterId.set($event)"
      >
        @for (wc of store.lookups()?.work_centers ?? []; track wc.id) {
          <nz-option [nzValue]="wc.id" [nzLabel]="wc.code + ' · ' + wc.name"></nz-option>
        }
      </nz-select>
      <button nz-button nzType="primary" type="button" data-test="apply" (click)="load()">
        {{ 'iot.action.apply' | translate }}
      </button>
    </div>

    @if (store.error(); as key) {
      <nz-alert nzType="error" nzShowIcon nzCloseable [nzMessage]="key | translate" (nzOnClose)="store.clearError()"></nz-alert>
    }

    <nz-spin [nzSpinning]="store.loading()">
      @if (store.energy(); as energy) {
        <div class="cards">
          <div class="card"><span>{{ 'iot.energy.totalKwh' | translate }}</span><strong data-test="kwh">{{ energy.totals.kwh }}</strong></div>
          <div class="card"><span>{{ 'iot.energy.cost' | translate }}</span><strong>{{ energy.totals.energy_cost }}</strong></div>
          <div class="card"><span>{{ 'iot.metric.kwhPerUnit' | translate }}</span><strong>{{ energy.totals.kwh_per_unit }}</strong></div>
          <div class="card"><span>{{ 'iot.energy.avgKw' | translate }}</span><strong>{{ energy.totals.avg_kw }}</strong></div>
          <div class="card"><span>{{ 'iot.energy.peakKw' | translate }}</span><strong>{{ energy.totals.peak_kw }}</strong></div>
        </div>

        <h3>{{ 'iot.energy.loadTrend' | translate }}</h3>
        @if (energy.load_trend.length === 0) {
          <nz-empty [nzNotFoundContent]="'iot.energy.empty' | translate"></nz-empty>
        } @else {
          <svg class="trend" [attr.viewBox]="'0 0 ' + trendWidth + ' ' + trendHeight" role="img" [attr.aria-label]="'iot.energy.loadTrend' | translate">
            <polyline [attr.points]="trendPoints()" fill="none" stroke="#1677ff" stroke-width="2" data-test="trend-line" />
          </svg>
        }

        <h3>{{ 'iot.energy.baseline' | translate }}</h3>
        <div class="cards" data-test="baseline">
          <div class="card"><span>{{ 'iot.energy.exAnte' | translate }}</span><strong>{{ energy.baseline.ex_ante_kwh_per_unit ?? '–' }}</strong></div>
          <div class="card"><span>{{ 'iot.energy.exPost' | translate }}</span><strong>{{ energy.baseline.ex_post_kwh_per_unit ?? '–' }}</strong></div>
          <div class="card"><span>{{ 'iot.energy.reduction' | translate }}</span><strong>{{ energy.baseline.reduction_pct ?? '–' }}%</strong></div>
        </div>

        <h3>{{ 'iot.energy.perWorkOrder' | translate }}</h3>
        <nz-table [nzData]="energy.work_orders" nzSize="small" [nzFrontPagination]="false">
          <thead>
            <tr>
              <th scope="col">{{ 'iot.field.workOrder' | translate }}</th>
              <th scope="col">kWh</th>
              <th scope="col">{{ 'iot.energy.cost' | translate }}</th>
              <th scope="col">{{ 'iot.metric.goodParts' | translate }}</th>
              <th scope="col">{{ 'iot.metric.kwhPerUnit' | translate }}</th>
            </tr>
          </thead>
          <tbody>
            @for (row of energy.work_orders; track row.work_order_id) {
              <tr>
                <td>{{ row.order_number }}</td>
                <td>{{ row.kwh }}</td>
                <td>{{ row.energy_cost }}</td>
                <td>{{ row.good_parts }}</td>
                <td>{{ row.kwh_per_unit }}</td>
              </tr>
            }
          </tbody>
        </nz-table>
      }

      @if (store.report(); as report) {
        <h3 data-test="compliance-title">{{ 'iot.compliance.title.' + profile() | translate }}</h3>
        <p>{{ 'iot.compliance.hint.' + profile() | translate }}</p>
        <dl class="summary" data-test="summary">
          @for (entry of summaryEntries(); track entry.key) {
            <div>
              <dt>{{ 'iot.compliance.summary.' + entry.key | translate }}</dt>
              <dd>{{ entry.display }}</dd>
            </div>
          }
        </dl>
        <div class="exports">
          @for (format of formats(); track format) {
            <button nz-button type="button" [attr.data-export]="format" [nzLoading]="store.saving()" (click)="download(format)">
              {{ 'iot.compliance.export.' + profile() | translate }} ({{ 'iot.enum.exportFormat.' + format | translate }})
            </button>
          }
        </div>
      }
    </nz-spin>
  `,
  styles: `
    .filters {
      display: flex;
      flex-wrap: wrap;
      gap: 8px;
      margin-bottom: 16px;
    }
    .select {
      min-width: 220px;
    }
    .cards {
      display: flex;
      flex-wrap: wrap;
      gap: 12px;
      margin-bottom: 16px;
    }
    .card {
      display: flex;
      flex-direction: column;
      padding: 12px 16px;
      border: 1px solid #d9d9d9;
      border-radius: 6px;
      min-width: 140px;
    }
    .card strong {
      font-size: 20px;
    }
    .trend {
      width: 100%;
      max-width: 800px;
    }
    .summary {
      display: grid;
      grid-template-columns: repeat(auto-fill, minmax(260px, 1fr));
      gap: 8px 16px;
    }
    .summary dt {
      font-size: 12px;
      opacity: 0.7;
    }
    .summary dd {
      margin: 0;
      font-weight: 600;
    }
    .exports {
      display: flex;
      gap: 8px;
      margin-top: 16px;
    }
  `,
})
export class EnergyComponent implements OnInit {
  protected readonly store = inject(IotStore);
  private readonly message = inject(NzMessageService);
  private readonly translate = inject(TranslateService);

  protected readonly range = signal<Date[]>([]);
  protected readonly workCenterId = signal<string | null>(null);

  protected readonly trendWidth = TREND_WIDTH;
  protected readonly trendHeight = TREND_HEIGHT;

  protected readonly profile = computed(
    () => this.store.report()?.profile ?? this.store.dictionary()?.compliance_profile ?? 'CH',
  );
  protected readonly formats = computed<readonly IotExportFormat[]>(
    () => this.store.dictionary()?.export_formats ?? ['json', 'csv', 'pdf'],
  );
  protected readonly trendPoints = computed(() =>
    pointsAttribute(
      scaleSeries(
        (this.store.energy()?.load_trend ?? []).map((p) => toNumber(p.kw)),
        TREND_WIDTH,
        TREND_HEIGHT,
      ),
    ),
  );
  protected readonly summaryEntries = computed(() =>
    Object.entries(this.store.report()?.summary ?? {}).map(([key, value]) => ({
      key,
      display:
        typeof value === 'boolean'
          ? this.translate.instant(value ? 'iot.common.yes' : 'iot.common.no')
          : (value ?? '–'),
    })),
  );

  ngOnInit(): void {
    void this.load();
  }

  protected load(): Promise<void> {
    return this.store.loadEnergy(this.filters());
  }

  protected async download(format: IotExportFormat): Promise<void> {
    const outcome = await this.store.exportReport(format, this.filters());
    reportOutcome(this.message, this.translate, outcome, 'iot.message.exported');
  }

  private filters(): { from?: string; to?: string; work_center_id?: string } {
    return { ...rangeFilters(this.range()), work_center_id: this.workCenterId() ?? undefined };
  }
}
