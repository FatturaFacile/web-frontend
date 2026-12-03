import { DatePipe } from '@angular/common';
import { Component, inject, OnInit, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { PageHeaderComponent, TranslatePipe } from '@shared';
import { NzAlertModule } from 'ng-zorro-antd/alert';
import { NzButtonModule } from 'ng-zorro-antd/button';
import { NzCardModule } from 'ng-zorro-antd/card';
import { NzInputModule } from 'ng-zorro-antd/input';
import { NzSelectModule } from 'ng-zorro-antd/select';
import { NzStatisticModule } from 'ng-zorro-antd/statistic';
import { NzTagModule } from 'ng-zorro-antd/tag';
import { MpsHorizonDrawerComponent } from './mps-horizon-drawer.component';
import { MpsItemModalComponent } from './mps-item-modal.component';
import { MpsMatrixComponent } from './mps-matrix.component';
import { MpsRccpChartComponent } from './mps-rccp-chart.component';
import { MpsReleaseModalComponent } from './mps-release-modal.component';
import { MpsFilters, MpsForecastSource, MpsGranularity, MpsRule, MpsSchedule } from './mps.models';
import { MpsStore } from './mps.store';
import {
  GRANULARITIES,
  GRANULARITY_KEYS,
  horizonToPayload,
  RULE_KEYS,
  RULES,
  ZONE_COLORS,
  ZONE_KEYS,
} from './mps.utils';

const SOURCES: readonly MpsForecastSource[] = ['Auto', 'AiForecast', 'SalesQuota'];
const SOURCE_KEYS: Record<MpsForecastSource, string> = {
  Auto: 'MPS.SOURCE_AUTO',
  AiForecast: 'MPS.SOURCE_AI',
  SalesQuota: 'MPS.SOURCE_QUOTA',
};

/**
 * Master Production Schedule workspace (`/manufacturing/mps`): the horizon selector and its configuration, the import,
 * recalculation and release actions, the filters, the time fence legend, the spreadsheet-style matrix and the RCCP chart. The
 * store is provided here and shared by the child components; every label comes from the API translations.
 */
@Component({
  selector: 'app-mps-page',
  providers: [MpsStore],
  imports: [
    DatePipe,
    FormsModule,
    PageHeaderComponent,
    TranslatePipe,
    NzAlertModule,
    NzButtonModule,
    NzCardModule,
    NzInputModule,
    NzSelectModule,
    NzStatisticModule,
    NzTagModule,
    MpsHorizonDrawerComponent,
    MpsItemModalComponent,
    MpsMatrixComponent,
    MpsRccpChartComponent,
    MpsReleaseModalComponent,
  ],
  styles: `
    .bar {
      display: flex;
      flex-wrap: wrap;
      gap: 8px;
      align-items: center;
      margin-bottom: 12px;
    }
    .select {
      min-width: 220px;
    }
    .select.narrow {
      min-width: 150px;
    }
    .spacer {
      flex: 1;
    }
    .kpis {
      display: grid;
      grid-template-columns: repeat(auto-fit, minmax(170px, 1fr));
      gap: 12px;
      margin-bottom: 12px;
    }
    .legend {
      display: flex;
      gap: 8px;
      align-items: center;
      margin-bottom: 8px;
    }
    .muted {
      color: var(--ant-text-color-secondary, rgba(0, 0, 0, 0.45));
    }
    .chart {
      margin-top: 16px;
    }
  `,
  template: `
    <app-page-header
      [title]="'MPS.TITLE' | translate"
      [subtitle]="'MPS.SUBTITLE' | translate"
    ></app-page-header>

    <div class="bar">
      <nz-select
        class="select"
        data-testid="horizon-select"
        [ngModel]="store.selectedHorizonId()"
        [nzLoading]="store.horizonsLoading()"
        [nzPlaceHolder]="'MPS.HORIZON_SELECT' | translate"
        [attr.aria-label]="'MPS.HORIZON_SELECT' | translate"
        (ngModelChange)="selectHorizon($event)"
      >
        @for (horizon of store.horizons(); track horizon.id) {
          <nz-option
            [nzValue]="horizon.id"
            [nzLabel]="horizon.code + ' · ' + horizon.name"
          ></nz-option>
        }
      </nz-select>
      <button nz-button type="button" data-testid="horizon-new" (click)="openHorizon(false)">
        {{ 'MPS.HORIZON_NEW' | translate }}
      </button>
      @if (store.horizon(); as horizon) {
        <button nz-button type="button" data-testid="horizon-edit" (click)="openHorizon(true)">
          {{ 'MPS.HORIZON_EDIT' | translate }}
        </button>

        <nz-select
          class="select narrow"
          data-testid="granularity-select"
          [ngModel]="horizon.bucket_granularity"
          [attr.aria-label]="'MPS.FILTER_GRANULARITY' | translate"
          (ngModelChange)="changeGranularity($event)"
        >
          @for (granularity of granularities; track granularity) {
            <nz-option
              [nzValue]="granularity"
              [nzLabel]="granularityKeys[granularity] | translate"
            ></nz-option>
          }
        </nz-select>
        <nz-select
          class="select"
          data-testid="rule-select"
          [ngModel]="horizon.net_demand_consumption_rule"
          [attr.aria-label]="'MPS.FILTER_RULE' | translate"
          (ngModelChange)="changeRule($event)"
        >
          @for (rule of rules; track rule) {
            <nz-option [nzValue]="rule" [nzLabel]="ruleKeys[rule] | translate"></nz-option>
          }
        </nz-select>
      }
    </div>

    @if (store.horizon(); as horizon) {
      <div class="bar">
        <nz-select
          class="select narrow"
          nzAllowClear
          data-testid="warehouse-filter"
          [ngModel]="store.filters().warehouseId"
          [nzPlaceHolder]="'MPS.ALL_WAREHOUSES' | translate"
          [attr.aria-label]="'MPS.FILTER_WAREHOUSE' | translate"
          (ngModelChange)="filter({ warehouseId: $event })"
        >
          @for (warehouse of store.warehouses(); track warehouse.id) {
            <nz-option [nzValue]="warehouse.id" [nzLabel]="warehouse.name"></nz-option>
          }
        </nz-select>
        <input
          nz-input
          class="select narrow"
          data-testid="search-filter"
          [ngModel]="store.filters().search"
          [placeholder]="'MPS.FILTER_SEARCH' | translate"
          [attr.aria-label]="'MPS.FILTER_SEARCH' | translate"
          (ngModelChange)="filter({ search: $event })"
        />
        <span class="spacer"></span>
        <button nz-button type="button" data-testid="add-item" (click)="openItem(null)">
          {{ 'MPS.ACTION_ADD_ITEM' | translate }}
        </button>
        <nz-select
          class="select narrow"
          data-testid="source-select"
          [ngModel]="source()"
          [attr.aria-label]="'MPS.FILTER_SOURCE' | translate"
          (ngModelChange)="source.set($event)"
        >
          @for (entry of sources; track entry) {
            <nz-option [nzValue]="entry" [nzLabel]="sourceKeys[entry] | translate"></nz-option>
          }
        </nz-select>
        <button
          nz-button
          type="button"
          data-testid="import"
          [nzLoading]="store.importing()"
          [disabled]="store.busy()"
          (click)="runImport()"
        >
          {{ 'MPS.ACTION_IMPORT' | translate }}
        </button>
        <button
          nz-button
          type="button"
          data-testid="recalculate"
          [nzLoading]="store.recalculating()"
          [disabled]="store.busy()"
          (click)="recalculate()"
        >
          {{ 'MPS.ACTION_RECALCULATE' | translate }}
        </button>
        <button
          nz-button
          nzType="primary"
          type="button"
          data-testid="release"
          [disabled]="store.busy() || store.rows().length === 0"
          (click)="releaseOpen.set(true)"
        >
          {{ 'MPS.ACTION_RELEASE' | translate }}
        </button>
      </div>

      <div class="kpis" data-testid="kpis">
        <nz-card nzSize="small">
          <nz-statistic
            data-testid="kpi-shortages"
            [nzTitle]="'MPS.KPI_SHORTAGES' | translate"
            [nzValue]="store.shortageCount()"
            [nzValueStyle]="store.shortageCount() > 0 ? { color: '#cf1322' } : {}"
          ></nz-statistic>
        </nz-card>
        <nz-card nzSize="small">
          <nz-statistic
            data-testid="kpi-overloads"
            [nzTitle]="'MPS.KPI_OVERLOADS' | translate"
            [nzValue]="store.overloadedCount()"
            [nzValueStyle]="store.overloadedCount() > 0 ? { color: '#cf1322' } : {}"
          ></nz-statistic>
        </nz-card>
        <nz-card nzSize="small">
          <nz-statistic
            [nzTitle]="'MPS.KPI_FROZEN' | translate"
            [nzValue]="store.frozenCount()"
          ></nz-statistic>
        </nz-card>
        <nz-card nzSize="small">
          <div class="muted">{{ 'MPS.LAST_RECALCULATED' | translate }}</div>
          <div data-testid="last-recalculated">
            @if (horizon.last_recalculated_at) {
              {{ horizon.last_recalculated_at | date: 'short' }}
            } @else {
              {{ 'MPS.NEVER' | translate }}
            }
          </div>
        </nz-card>
      </div>

      <div class="legend" data-testid="zone-legend">
        @for (zone of zones; track zone) {
          <nz-tag [nzColor]="zoneColors[zone]">{{ zoneKeys[zone] | translate }}</nz-tag>
        }
        <span class="muted">{{ 'MPS.LEGEND_HELP' | translate }}</span>
      </div>

      <app-mps-matrix (editItem)="openItem($event)"></app-mps-matrix>

      <div class="chart">
        <app-mps-rccp-chart></app-mps-rccp-chart>
      </div>
    } @else {
      <nz-alert
        nzType="info"
        nzShowIcon
        data-testid="no-horizon"
        [nzMessage]="'MPS.EMPTY_HORIZON' | translate"
      ></nz-alert>
    }

    <app-mps-horizon-drawer
      [horizon]="horizonEditing() ? store.horizon() : null"
      [(open)]="horizonOpen"
    ></app-mps-horizon-drawer>
    <app-mps-item-modal [schedule]="itemEditing()" [(open)]="itemOpen"></app-mps-item-modal>
    <app-mps-release-modal [(open)]="releaseOpen"></app-mps-release-modal>
  `,
})
export class MpsPageComponent implements OnInit {
  protected readonly store = inject(MpsStore);

  protected readonly granularities = GRANULARITIES;
  protected readonly granularityKeys = GRANULARITY_KEYS;
  protected readonly rules = RULES;
  protected readonly ruleKeys = RULE_KEYS;
  protected readonly sources = SOURCES;
  protected readonly sourceKeys = SOURCE_KEYS;
  protected readonly zones = ['Frozen', 'Slushy', 'Liquid'] as const;
  protected readonly zoneKeys = ZONE_KEYS;
  protected readonly zoneColors = ZONE_COLORS;

  protected readonly source = signal<MpsForecastSource>('Auto');
  protected readonly horizonOpen = signal(false);
  protected readonly horizonEditing = signal(false);
  protected readonly itemOpen = signal(false);
  protected readonly itemEditing = signal<MpsSchedule | null>(null);
  protected readonly releaseOpen = signal(false);

  ngOnInit(): void {
    this.store.loadHorizons().subscribe((horizons) => {
      const current = horizons?.find((horizon) => horizon.is_active) ?? horizons?.[0];

      if (current) {
        this.selectHorizon(current.id);
      }
    });
  }

  protected selectHorizon(id: string | null): void {
    this.store.selectHorizon(id);
    this.store.loadMatrix().subscribe();
  }

  protected openHorizon(edit: boolean): void {
    this.horizonEditing.set(edit);
    this.horizonOpen.set(true);
  }

  protected openItem(schedule: MpsSchedule | null): void {
    this.itemEditing.set(schedule);
    this.itemOpen.set(true);
  }

  protected filter(patch: Partial<MpsFilters>): void {
    this.store.setFilters(patch);
    this.store.loadMatrix().subscribe();
  }

  protected changeGranularity(granularity: MpsGranularity): void {
    const horizon = this.store.horizon();

    if (horizon !== null && granularity !== horizon.bucket_granularity) {
      this.store
        .saveHorizon(horizonToPayload(horizon, { bucket_granularity: granularity }), horizon.id)
        .subscribe();
    }
  }

  protected changeRule(rule: MpsRule): void {
    const horizon = this.store.horizon();

    if (horizon !== null && rule !== horizon.net_demand_consumption_rule) {
      this.store
        .saveHorizon(horizonToPayload(horizon, { net_demand_consumption_rule: rule }), horizon.id)
        .subscribe();
    }
  }

  protected runImport(): void {
    this.store.importDemand(this.source()).subscribe();
  }

  protected recalculate(): void {
    this.store.recalculate().subscribe();
  }
}
