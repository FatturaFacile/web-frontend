import { DecimalPipe } from '@angular/common';
import { Component, computed, DestroyRef, inject, OnInit, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { NzButtonModule } from 'ng-zorro-antd/button';
import { NzCardModule } from 'ng-zorro-antd/card';
import { NzProgressModule } from 'ng-zorro-antd/progress';
import { NzSelectModule } from 'ng-zorro-antd/select';
import { NzStatisticModule } from 'ng-zorro-antd/statistic';
import { NzTableModule } from 'ng-zorro-antd/table';
import { WE_LOAD_UNIT_STATUSES, WE_SHIPMENT_STATUSES, WE_TASK_TYPES } from '@core';
import { PageHeaderComponent, TranslatePipe } from '@shared';
import { WeFeedbackComponent } from './we-shared.components';
import { WeLookupStore, WeOverviewStore } from './we.stores';
import { formatCountdown } from './we.util';

/** The WMS command center: space utilisation, open work, load units, staging, shipments, cut-off countdowns and the dispatch trend. */
@Component({
  selector: 'app-we-command-center',
  imports: [
    DecimalPipe,
    FormsModule,
    RouterLink,
    NzButtonModule,
    NzCardModule,
    NzProgressModule,
    NzSelectModule,
    NzStatisticModule,
    NzTableModule,
    PageHeaderComponent,
    TranslatePipe,
    WeFeedbackComponent,
  ],
  styleUrl: './we.scss',
  template: `
    <app-page-header
      [title]="'WMSENT.UI.center.title' | translate"
      [subtitle]="'WMSENT.UI.center.subtitle' | translate"
    ></app-page-header>

    <app-we-feedback [feedback]="store.feedback()"></app-we-feedback>

    <div class="toolbar">
      <div class="field">
        <label for="we-center-warehouse">{{ 'WMSENT.UI.common.warehouse' | translate }}</label>
        <nz-select
          id="we-center-warehouse"
          style="min-width: 260px"
          [ngModel]="warehouseId()"
          (ngModelChange)="selectWarehouse($event)"
          [nzPlaceHolder]="'WMSENT.UI.common.selectWarehouse' | translate"
          nzAllowClear
        >
          @for (option of lookups.warehouses(); track option.id) {
            <nz-option [nzValue]="option.id" [nzLabel]="option.label"></nz-option>
          }
        </nz-select>
      </div>
      <div class="spacer"></div>
      <a nz-button routerLink="/wms/enterprise/map">{{ 'WMSENT.UI.center.openMap' | translate }}</a>
      <a nz-button routerLink="/wms/enterprise/load-units">{{
        'WMSENT.UI.center.openUnits' | translate
      }}</a>
      <a nz-button nzType="primary" routerLink="/wms/enterprise/dispatch">{{
        'WMSENT.UI.center.openDispatch' | translate
      }}</a>
    </div>

    @if (store.overview(); as data) {
      <div class="kpi-grid">
        @if (data.space; as space) {
          <nz-card>
            <nz-statistic
              [nzTitle]="'WMSENT.UI.center.occupancy' | translate"
              [nzValue]="(space.average_occupancy_pct | number: '1.0-1') + ' %'"
            ></nz-statistic>
            <nz-progress
              [nzPercent]="space.average_occupancy_pct"
              nzSize="small"
              [nzShowInfo]="false"
            ></nz-progress>
          </nz-card>
          <nz-card>
            <nz-statistic
              [nzTitle]="'WMSENT.UI.center.binsOccupied' | translate"
              [nzValue]="space.occupied_bins + ' / ' + space.bins"
            ></nz-statistic>
          </nz-card>
          <nz-card>
            <nz-statistic
              [nzTitle]="'WMSENT.UI.center.binsBlocked' | translate"
              [nzValue]="space.blocked_bins"
            ></nz-statistic>
          </nz-card>
        }
        <nz-card>
          <nz-statistic
            [nzTitle]="'WMSENT.UI.center.openTasks' | translate"
            [nzValue]="openTasks()"
          ></nz-statistic>
        </nz-card>
        <nz-card>
          <nz-statistic
            [nzTitle]="'WMSENT.UI.center.staged' | translate"
            [nzValue]="data.staged_units"
          ></nz-statistic>
        </nz-card>
        <nz-card>
          <nz-statistic
            [nzTitle]="'WMSENT.UI.center.openShipments' | translate"
            [nzValue]="openShipments()"
          ></nz-statistic>
        </nz-card>
      </div>

      <div class="kpi-grid" style="grid-template-columns: repeat(auto-fit, minmax(320px, 1fr))">
        <nz-card [nzTitle]="'WMSENT.UI.center.tasksByType' | translate">
          <nz-table #tasksTable [nzData]="taskRows()" nzSize="small" [nzShowPagination]="false">
            <tbody>
              @for (row of tasksTable.data; track row.type) {
                <tr>
                  <td>{{ 'WMSENT.V.task_' + row.type | translate }}</td>
                  <td>{{ row.count }}</td>
                </tr>
              }
            </tbody>
          </nz-table>
          <a routerLink="/wms/tasks">{{ 'WMSENT.UI.center.openTasksPage' | translate }}</a>
        </nz-card>

        <nz-card [nzTitle]="'WMSENT.UI.center.unitsByStatus' | translate">
          <nz-table #unitsTable [nzData]="unitRows()" nzSize="small" [nzShowPagination]="false">
            <tbody>
              @for (row of unitsTable.data; track row.status) {
                <tr>
                  <td>{{ 'WMSENT.V.' + row.status | translate }}</td>
                  <td>{{ row.count }}</td>
                </tr>
              }
            </tbody>
          </nz-table>
        </nz-card>

        <nz-card [nzTitle]="'WMSENT.UI.center.shipmentsByStatus' | translate">
          <nz-table
            #shipmentsTable
            [nzData]="shipmentRows()"
            nzSize="small"
            [nzShowPagination]="false"
          >
            <tbody>
              @for (row of shipmentsTable.data; track row.status) {
                <tr>
                  <td>{{ 'WMSENT.V.' + row.status | translate }}</td>
                  <td>{{ row.count }}</td>
                </tr>
              }
            </tbody>
          </nz-table>
        </nz-card>
      </div>

      <nz-card [nzTitle]="'WMSENT.UI.center.cutoffs' | translate" style="margin-bottom: 16px">
        @if (data.cutoffs.length === 0) {
          <p class="hint">{{ 'WMSENT.UI.center.noCutoffs' | translate }}</p>
        } @else {
          <nz-table #cutoffTable [nzData]="data.cutoffs" nzSize="small" [nzShowPagination]="false">
            <thead>
              <tr>
                <th>{{ 'WMSENT.UI.dispatch.carrier' | translate }}</th>
                <th>{{ 'WMSENT.UI.dispatch.service' | translate }}</th>
                <th>{{ 'WMSENT.UI.dispatch.cutoff' | translate }}</th>
                <th>{{ 'WMSENT.UI.center.countdown' | translate }}</th>
                <th>{{ 'WMSENT.UI.center.openShipments' | translate }}</th>
              </tr>
            </thead>
            <tbody>
              @for (cutoff of cutoffTable.data; track cutoff.service_id) {
                <tr>
                  <td>{{ cutoff.carrier_name }}</td>
                  <td>{{ cutoff.service_name }}</td>
                  <td>{{ cutoff.cutoff_time }}</td>
                  <td class="mono">
                    @if (countdown(cutoff.seconds_remaining); as text) {
                      <i class="fa-regular fa-clock" aria-hidden="true"></i> {{ text }}
                    } @else {
                      <i class="fa-solid fa-circle-check" aria-hidden="true"></i>
                      {{ 'WMSENT.UI.center.cutoffPassed' | translate }}
                    }
                  </td>
                  <td>{{ cutoff.open_shipments }}</td>
                </tr>
              }
            </tbody>
          </nz-table>
        }
      </nz-card>

      <nz-card [nzTitle]="'WMSENT.UI.center.trend' | translate">
        <nz-table
          #trendTable
          [nzData]="data.dispatch_trend"
          nzSize="small"
          [nzShowPagination]="false"
        >
          <thead>
            <tr>
              <th>{{ 'WMSENT.UI.common.date' | translate }}</th>
              <th>{{ 'WMSENT.UI.center.dispatched' | translate }}</th>
              <th></th>
            </tr>
          </thead>
          <tbody>
            @for (row of trendTable.data; track row.date) {
              <tr>
                <td>{{ row.date }}</td>
                <td>{{ row.shipments }}</td>
                <td style="width: 50%">
                  <nz-progress
                    [nzPercent]="trendPercent(row.shipments)"
                    nzSize="small"
                    [nzShowInfo]="false"
                  ></nz-progress>
                </td>
              </tr>
            }
          </tbody>
        </nz-table>
      </nz-card>
    } @else if (!store.loading()) {
      <p class="hint">{{ 'WMSENT.UI.common.noWarehouse' | translate }}</p>
    }
  `,
})
export class CommandCenterComponent implements OnInit {
  protected readonly store = inject(WeOverviewStore);
  protected readonly lookups = inject(WeLookupStore);
  private readonly destroyRef = inject(DestroyRef);

  protected readonly warehouseId = signal<string | undefined>(undefined);
  /** Ticks every second so the cut-off countdowns run without asking the API again. */
  private readonly elapsed = signal(0);
  private fetchedAt = Date.now();

  protected readonly openTasks = computed(() =>
    Object.values(this.store.overview()?.open_tasks ?? {}).reduce((sum, value) => sum + value, 0),
  );
  protected readonly openShipments = computed(() => {
    const shipments = this.store.overview()?.shipments;
    return shipments === undefined
      ? 0
      : shipments.draft + shipments.labelled + shipments.manifested;
  });
  protected readonly taskRows = computed(() =>
    WE_TASK_TYPES.map((type) => ({ type, count: this.store.overview()?.open_tasks[type] ?? 0 })),
  );
  protected readonly unitRows = computed(() =>
    WE_LOAD_UNIT_STATUSES.map((status) => ({
      status,
      count: this.store.overview()?.load_units[status] ?? 0,
    })),
  );
  protected readonly shipmentRows = computed(() =>
    WE_SHIPMENT_STATUSES.map((status) => ({
      status,
      count: this.store.overview()?.shipments[status] ?? 0,
    })),
  );
  private readonly trendMax = computed(() =>
    Math.max(1, ...(this.store.overview()?.dispatch_trend ?? []).map((row) => row.shipments)),
  );

  ngOnInit(): void {
    void this.lookups.load();
    void this.refresh();
    const timer = setInterval(() => this.elapsed.update((value) => value + 1), 1000);
    this.destroyRef.onDestroy(() => clearInterval(timer));
  }

  protected selectWarehouse(id: string | undefined): void {
    this.warehouseId.set(id);
    void this.refresh();
  }

  protected countdown(seconds: number | null): string | null {
    this.elapsed();
    const passed = Math.floor((Date.now() - this.fetchedAt) / 1000);
    return formatCountdown(seconds === null ? null : seconds - passed);
  }

  protected trendPercent(value: number): number {
    return Math.round((value / this.trendMax()) * 100);
  }

  private async refresh(): Promise<void> {
    await this.store.load(this.warehouseId());
    this.fetchedAt = Date.now();
    if (this.warehouseId() === undefined) {
      const resolved = this.store.overview()?.warehouse?.id;
      if (resolved !== undefined) {
        this.warehouseId.set(resolved);
      }
    }
  }
}
