import { DecimalPipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, computed, inject, OnInit, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { NzAlertModule } from 'ng-zorro-antd/alert';
import { NzButtonModule } from 'ng-zorro-antd/button';
import { NzCardModule } from 'ng-zorro-antd/card';
import { NzEmptyModule } from 'ng-zorro-antd/empty';
import { NzMessageService } from 'ng-zorro-antd/message';
import { NzPopconfirmModule } from 'ng-zorro-antd/popconfirm';
import { NzProgressModule } from 'ng-zorro-antd/progress';
import { NzSegmentedModule } from 'ng-zorro-antd/segmented';
import { NzSelectModule } from 'ng-zorro-antd/select';
import { NzStatisticModule } from 'ng-zorro-antd/statistic';
import { NzTableModule } from 'ng-zorro-antd/table';
import { NzTabsModule } from 'ng-zorro-antd/tabs';
import { NzTagModule } from 'ng-zorro-antd/tag';
import { NzTooltipModule } from 'ng-zorro-antd/tooltip';
import {
  ESG_STANDARDS,
  EsgApiService,
  EsgFootprint,
  EsgLegalEntity,
  EsgReportingPeriod,
  EsgScope2Basis,
  EsgStandard,
  EsgSyncResult,
  TranslateService,
} from '@core';
import { PageHeaderComponent, TranslatePipe } from '@shared';
import { apiErrorText } from '../sustainability.util';
import { CarbonLedgerComponent } from './carbon-ledger.component';
import { EmissionFactorExplorerComponent } from './emission-factor-explorer.component';
import {
  deltaText,
  ESG_STANDARD_KEYS,
  ESG_STATUS_KEYS,
  isEditablePeriod,
  isIncrease,
  scope2Tonnes,
  sharePercent,
  statusColor,
  toNumber,
  totalTonnes,
} from './esg-cockpit.util';
import { EsgReportExportModalComponent } from './esg-report-export-modal.component';
import { SocialGovernanceTabComponent } from './social-governance-tab.component';
import { UtilityBillImportModalComponent } from './utility-bill-import-modal.component';

interface ScopeBar {
  scope: 1 | 2 | 3;
  tonnes: number;
  percent: number;
}

/**
 * ESG and carbon cockpit: control bar (legal entity, period, regulatory standard, status, actions), executive KPI cards, the
 * Scope 1/2/3 breakdown with Scope 2 on a location-based or market-based basis, the GHG category table and the tabs of the
 * emission ledger, the social and governance metrics, the factor library and the report archive.
 */
@Component({
  selector: 'app-esg-cockpit',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    DecimalPipe,
    FormsModule,
    PageHeaderComponent,
    TranslatePipe,
    NzAlertModule,
    NzButtonModule,
    NzCardModule,
    NzEmptyModule,
    NzPopconfirmModule,
    NzProgressModule,
    NzSegmentedModule,
    NzSelectModule,
    NzStatisticModule,
    NzTableModule,
    NzTabsModule,
    NzTagModule,
    NzTooltipModule,
    CarbonLedgerComponent,
    EmissionFactorExplorerComponent,
    EsgReportExportModalComponent,
    SocialGovernanceTabComponent,
    UtilityBillImportModalComponent,
  ],
  template: `
    <app-page-header [title]="'ESG_COCKPIT.TITLE' | translate" [subtitle]="'ESG_COCKPIT.SUBTITLE' | translate"></app-page-header>

    <div class="toolbar">
      <nz-select class="entity-select" data-testid="entity-select" nzAllowClear [nzPlaceHolder]="'ESG_COCKPIT.ALL_ENTITIES' | translate" [ngModel]="legalEntityId()" (ngModelChange)="selectEntity($event)">
        @for (entity of entities(); track entity.id) {
          <nz-option [nzValue]="entity.id" [nzLabel]="entity.trade_name || entity.legal_name"></nz-option>
        }
      </nz-select>
      <nz-select class="period-select" data-testid="period-select" [nzPlaceHolder]="'ESG_COCKPIT.SELECT_PERIOD' | translate" [ngModel]="periodId()" (ngModelChange)="selectPeriod($event)">
        @for (period of periods(); track period.id) {
          <nz-option [nzValue]="period.id" [nzLabel]="period.name"></nz-option>
        }
      </nz-select>
      <nz-select class="standard-select" data-testid="standard-select" [ngModel]="standard()" (ngModelChange)="standard.set($event)">
        @for (item of standards; track item) {
          <nz-option [nzValue]="item" [nzLabel]="standardKeys[item] | translate"></nz-option>
        }
      </nz-select>
      @if (period(); as current) {
        <nz-tag data-testid="status-badge" [nzColor]="color(current.status)">{{ statusKeys[current.status] | translate }}</nz-tag>
        <span class="muted">{{ current.starts_on }} - {{ current.ends_on }}</span>
      }
      <span class="spacer"></span>
      @if (editable()) {
        <button nz-button data-testid="auto-calculate" [nzLoading]="calculating()" (click)="autoCalculate()">{{ 'ESG_COCKPIT.AUTO_CALCULATE' | translate }}</button>
        <button nz-button data-testid="import-bill" (click)="billVisible.set(true)">{{ 'ESG_COCKPIT.IMPORT_BILL' | translate }}</button>
      }
      <button nz-button nzType="primary" data-testid="export" [disabled]="periodId() === null" (click)="exportVisible.set(true)">{{ 'ESG_COCKPIT.EXPORT' | translate }}</button>
      @if (period()?.status === 'open') {
        <button nz-button nz-popconfirm [nzPopconfirmTitle]="'ESG_COCKPIT.VERIFY_CONFIRM' | translate" (nzOnConfirm)="verify()">{{ 'ESG_COCKPIT.VERIFY_PERIOD' | translate }}</button>
      }
      @if (period()?.status === 'verified') {
        <button nz-button nz-popconfirm [nzPopconfirmTitle]="'ESG_COCKPIT.PUBLISH_CONFIRM' | translate" (nzOnConfirm)="publish()">{{ 'ESG_COCKPIT.PUBLISH_PERIOD' | translate }}</button>
      }
    </div>

    @if (summary(); as result) {
      <nz-alert class="gap" nzType="success" nzShowIcon nzCloseable (nzOnClose)="summary.set(null)" [nzMessage]="'ESG_COCKPIT.CALC_DONE' | translate: { created: result.created, updated: result.updated, removed: result.removed }" [nzDescription]="skippedText()"></nz-alert>
    }

    @if (footprint(); as report) {
      <div class="cards">
        <nz-card data-testid="kpi-total">
          <nz-statistic [nzValue]="(total() | number: '1.0-3') ?? ''" [nzTitle]="'ESG_COCKPIT.KPI_TOTAL' | translate"></nz-statistic>
          @if (report.previous; as previous) {
            <span class="muted" [class.up]="increase(previous.delta.total)" [class.down]="!increase(previous.delta.total)">{{ delta(previous.delta.total) }} {{ 'ESG_COCKPIT.VS' | translate }} {{ previous.period_name }}</span>
          }
        </nz-card>
        @for (bar of bars(); track bar.scope) {
          @if (bar.scope !== 2) {
            <nz-card [attr.data-testid]="'kpi-scope-' + bar.scope">
              <nz-statistic [nzValue]="(bar.tonnes | number: '1.0-3') ?? ''" [nzTitle]="'ESG_COCKPIT.KPI_SCOPE_' + bar.scope | translate"></nz-statistic>
              <span class="muted">{{ bar.percent }} %</span>
            </nz-card>
          } @else {
            <nz-card data-testid="kpi-scope-2">
              <nz-statistic [nzValue]="(bar.tonnes | number: '1.0-3') ?? ''" [nzTitle]="'ESG_COCKPIT.KPI_SCOPE_2' | translate"></nz-statistic>
              <nz-segmented data-testid="scope2-toggle" nzSize="small" [nzOptions]="basisOptions()" [ngModel]="basis()" (nzValueChange)="setBasis($event)"></nz-segmented>
              <span class="muted">{{ bar.percent }} %</span>
            </nz-card>
          }
        }
        <nz-card data-testid="kpi-revenue">
          <nz-statistic [nzValue]="intensityValue(report.intensity.tco2e_per_revenue, 6)" [nzTitle]="('ESG_COCKPIT.KPI_INTENSITY_REVENUE' | translate) + ' (tCO2e / ' + report.intensity.currency + ')'"></nz-statistic>
          <span class="muted">{{ intensityValue(report.intensity.tco2e_per_million_revenue, 3) }} {{ 'ESG_COCKPIT.PER_MILLION' | translate }} {{ report.intensity.currency }}</span>
        </nz-card>
        <nz-card data-testid="kpi-fte">
          <nz-statistic [nzValue]="intensityValue(report.intensity.tco2e_per_fte, 3)" [nzTitle]="'ESG_COCKPIT.KPI_INTENSITY_FTE' | translate"></nz-statistic>
        </nz-card>
      </div>

      @if (basis() === 'market' || report.scope2.delta_kg !== '0.0000') {
        <nz-alert class="gap" nzType="info" nzShowIcon [nzMessage]="'ESG_COCKPIT.SCOPE2_DUAL' | translate: { location: ((report.totals.scope_2_location_tco2e | number: '1.0-3') ?? ''), market: ((report.totals.scope_2_market_tco2e | number: '1.0-3') ?? '') }"></nz-alert>
      }

      <nz-card class="gap" [nzTitle]="'ESG_COCKPIT.BREAKDOWN' | translate">
        <div class="stack" data-testid="scope-stack">
          @for (bar of bars(); track bar.scope) {
            <button type="button" class="segment" [style.flex-grow]="bar.tonnes || 0.001" [class]="'segment s' + bar.scope + (scopeFilter() === bar.scope ? ' active' : '')" nz-tooltip [nzTooltipTitle]="('ESG_COCKPIT.KPI_SCOPE_' + bar.scope | translate) + ': ' + bar.percent + ' %'" (click)="toggleScope(bar.scope)">
              {{ bar.percent }} %
            </button>
          }
        </div>
        <nz-table #table nzSize="small" [nzData]="categoryRows()" [nzShowPagination]="false">
          <thead>
            <tr>
              <th>{{ 'ESG_COCKPIT.COL_SCOPE' | translate }}</th>
              <th>{{ 'ESG_COCKPIT.COL_CATEGORY' | translate }}</th>
              <th class="num">tCO2e</th>
              <th style="width: 220px">{{ 'ESG_COCKPIT.COL_SHARE' | translate }}</th>
              <th class="num">{{ 'ESG_COCKPIT.COL_RECORDS' | translate }}</th>
            </tr>
          </thead>
          <tbody>
            @for (row of table.data; track row.category) {
              <tr>
                <td>{{ 'esgApi.scope.' + row.scope_code | translate }}</td>
                <td>{{ 'esgApi.ghg.' + row.ghg_category | translate }}</td>
                <td class="num">{{ row.tco2e | number: '1.0-3' }}</td>
                <td><nz-progress [nzPercent]="number(row.share_percent)" nzSize="small"></nz-progress></td>
                <td class="num">{{ row.records }}</td>
              </tr>
            }
          </tbody>
        </nz-table>
        @if (categoryRows().length === 0) {
          <nz-empty [nzNotFoundContent]="'ESG_COCKPIT.NO_DATA' | translate"></nz-empty>
        }
      </nz-card>
    } @else if (!loading()) {
      <nz-empty [nzNotFoundContent]="'ESG_COCKPIT.NO_PERIOD' | translate"></nz-empty>
    }

    @if (periodId(); as id) {
      <nz-tabs [nzSelectedIndex]="tab()" (nzSelectedIndexChange)="tab.set($event)">
        <nz-tab [nzTitle]="'ESG_COCKPIT.TAB_LEDGER' | translate">
          <ng-template nz-tab>
            <app-carbon-ledger [periodId]="id" [periodStart]="period()?.starts_on ?? ''" [periodEnd]="period()?.ends_on ?? ''" [editable]="editable()" [refreshKey]="refreshKey()" (changed)="loadFootprint()" />
          </ng-template>
        </nz-tab>
        <nz-tab [nzTitle]="'ESG_COCKPIT.TAB_SOCIAL' | translate">
          <ng-template nz-tab>
            <app-social-governance-tab [periodId]="id" [editable]="editable()" />
          </ng-template>
        </nz-tab>
        <nz-tab [nzTitle]="'ESG_COCKPIT.TAB_FACTORS' | translate">
          <ng-template nz-tab>
            <app-emission-factor-explorer [editable]="editable()" />
          </ng-template>
        </nz-tab>
      </nz-tabs>
    }

    <app-esg-report-export-modal [visible]="exportVisible()" [periodId]="periodId()" [defaultStandard]="standard()" (closed)="exportVisible.set(false)" />
    <app-utility-bill-import-modal [visible]="billVisible()" [periodId]="periodId()" [periodStart]="period()?.starts_on ?? ''" [periodEnd]="period()?.ends_on ?? ''" (closed)="billVisible.set(false)" (imported)="onBillImported()" />
  `,
  styles: `
    .toolbar {
      display: flex;
      align-items: center;
      flex-wrap: wrap;
      gap: 8px;
      margin-bottom: 16px;
    }

    .entity-select,
    .period-select {
      min-width: 200px;
    }

    .standard-select {
      min-width: 220px;
    }

    .spacer {
      flex: 1;
    }

    .cards {
      display: grid;
      grid-template-columns: repeat(auto-fit, minmax(220px, 1fr));
      gap: 16px;
      margin-bottom: 16px;
    }

    .gap {
      margin-bottom: 16px;
    }

    .muted {
      color: var(--text-secondary);
      font-size: 13px;
    }

    .up {
      color: var(--ff-color-danger);
    }

    .down {
      color: var(--ff-color-success);
    }

    .num {
      text-align: right;
      white-space: nowrap;
    }

    .stack {
      display: flex;
      gap: 2px;
      height: 40px;
      margin-bottom: 16px;
    }

    .segment {
      flex-basis: 0;
      min-width: 48px;
      border: 0;
      color: #fff;
      cursor: pointer;
      opacity: 0.85;
    }

    .segment.active {
      opacity: 1;
      outline: 2px solid var(--ff-color-primary, #1f6f50);
    }

    .s1 {
      background: #c0392b;
    }

    .s2 {
      background: #e6a23c;
    }

    .s3 {
      background: #2f7bbf;
    }
  `,
})
export class EsgCockpitComponent implements OnInit {
  private readonly api = inject(EsgApiService);
  private readonly message = inject(NzMessageService);
  private readonly translate = inject(TranslateService);

  readonly standards = ESG_STANDARDS;
  readonly standardKeys = ESG_STANDARD_KEYS;
  readonly statusKeys = ESG_STATUS_KEYS;

  readonly entities = signal<EsgLegalEntity[]>([]);
  readonly periods = signal<EsgReportingPeriod[]>([]);
  readonly legalEntityId = signal<string | null>(null);
  readonly periodId = signal<string | null>(null);
  readonly standard = signal<EsgStandard>('EFRAG_VSME');
  readonly basis = signal<EsgScope2Basis>('location');
  readonly footprint = signal<EsgFootprint | null>(null);
  readonly summary = signal<EsgSyncResult | null>(null);
  readonly scopeFilter = signal<1 | 2 | 3 | null>(null);
  readonly loading = signal(false);
  readonly calculating = signal(false);
  readonly exportVisible = signal(false);
  readonly billVisible = signal(false);
  readonly tab = signal(0);
  readonly refreshKey = signal(0);

  readonly period = computed(() => this.periods().find((item) => item.id === this.periodId()) ?? null);
  readonly editable = computed(() => isEditablePeriod(this.period()?.status));

  readonly basisOptions = signal<{ value: EsgScope2Basis; label: string }[]>([]);

  readonly total = computed(() => {
    const report = this.footprint();
    return report === null ? 0 : totalTonnes(report, this.basis());
  });

  readonly bars = computed<ScopeBar[]>(() => {
    const report = this.footprint();
    if (report === null) {
      return [];
    }

    const total = this.total();
    const values: [1 | 2 | 3, number][] = [
      [1, toNumber(report.totals.scope_1_tco2e)],
      [2, scope2Tonnes(report, this.basis())],
      [3, toNumber(report.totals.scope_3_tco2e)],
    ];

    return values.map(([scope, tonnes]) => ({ scope, tonnes, percent: sharePercent(tonnes, total) }));
  });

  readonly categoryRows = computed(() => {
    const filter = this.scopeFilter();
    return (this.footprint()?.categories ?? []).filter((row) => filter === null || row.scope === filter);
  });

  readonly skippedText = computed(() => {
    const skipped = this.summary()?.skipped ?? [];
    return skipped.length === 0 ? '' : this.translate.instant('ESG_COCKPIT.CALC_SKIPPED', { count: skipped.length });
  });

  ngOnInit(): void {
    this.refreshBasisOptions();
    this.api.getLegalEntities().subscribe({ next: (response) => this.entities.set(response.data), error: () => this.entities.set([]) });
    this.loadPeriods();
  }

  color(status: EsgReportingPeriod['status']): string {
    return statusColor(status);
  }

  increase = isIncrease;
  delta = deltaText;

  number(value: string): number {
    return toNumber(value);
  }

  intensityValue(value: string | null, decimals: number): string {
    return value === null ? '-' : Number(value).toFixed(decimals);
  }

  setBasis(value: string | number): void {
    this.basis.set(value === 'market' ? 'market' : 'location');
  }

  toggleScope(scope: 1 | 2 | 3): void {
    this.scopeFilter.update((current) => (current === scope ? null : scope));
  }

  selectEntity(id: string | null): void {
    this.legalEntityId.set(id);
    this.periodId.set(null);
    this.loadPeriods();
  }

  selectPeriod(id: string | null): void {
    this.periodId.set(id);
    const period = this.period();
    if (period?.standard) {
      this.standard.set(period.standard);
    }
    this.footprint.set(null);
    this.summary.set(null);
    this.loadFootprint();
  }

  loadPeriods(selectId?: string): void {
    this.loading.set(true);
    this.api.getPeriods(this.legalEntityId()).subscribe({
      next: (response) => {
        this.periods.set(response.data);
        this.periodId.set(selectId ?? this.periodId() ?? response.data[0]?.id ?? null);
        const period = this.period();
        if (period?.standard) {
          this.standard.set(period.standard);
        }
        this.loadFootprint();
      },
      error: () => {
        this.loading.set(false);
        this.message.error(this.translate.instant('ESG_COCKPIT.ACTION_ERROR'));
      },
    });
  }

  loadFootprint(): void {
    const id = this.periodId();
    if (id === null) {
      this.footprint.set(null);
      this.loading.set(false);
      return;
    }

    this.loading.set(true);
    this.api.getFootprint(id).subscribe({
      next: (response) => {
        this.footprint.set(response.data);
        this.loading.set(false);
      },
      error: () => {
        this.loading.set(false);
        this.message.error(this.translate.instant('ESG_COCKPIT.ACTION_ERROR'));
      },
    });
  }

  autoCalculate(): void {
    const id = this.periodId();
    if (id === null) {
      return;
    }

    this.calculating.set(true);
    this.api.autoCalculate(id).subscribe({
      next: (response) => {
        this.calculating.set(false);
        this.summary.set(response.data);
        this.refreshKey.update((key) => key + 1);
        this.loadFootprint();
      },
      error: (error: unknown) => {
        this.calculating.set(false);
        this.message.error(apiErrorText(error) ?? this.translate.instant('ESG_COCKPIT.ACTION_ERROR'));
      },
    });
  }

  onBillImported(): void {
    this.billVisible.set(false);
    this.refreshKey.update((key) => key + 1);
    this.loadFootprint();
  }

  verify(): void {
    this.transition(this.api.verifyPeriod(this.periodId() ?? ''), 'ESG_COCKPIT.VERIFIED_DONE');
  }

  publish(): void {
    this.transition(this.api.publishPeriod(this.periodId() ?? ''), 'ESG_COCKPIT.PUBLISHED_DONE');
  }

  private transition(request: ReturnType<EsgApiService['verifyPeriod']>, doneKey: string): void {
    request.subscribe({
      next: (response) => {
        this.message.success(this.translate.instant(doneKey));
        this.loadPeriods(response.data.id);
      },
      error: (error: unknown) => this.message.error(apiErrorText(error) ?? this.translate.instant('ESG_COCKPIT.ACTION_ERROR')),
    });
  }

  private refreshBasisOptions(): void {
    this.basisOptions.set([
      { value: 'location', label: this.translate.instant('ESG_COCKPIT.BASIS_LOCATION') },
      { value: 'market', label: this.translate.instant('ESG_COCKPIT.BASIS_MARKET') },
    ]);
  }
}
