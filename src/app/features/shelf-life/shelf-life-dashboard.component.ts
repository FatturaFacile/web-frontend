import { DatePipe, DecimalPipe } from '@angular/common';
import { Component, inject, OnInit, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import {
  I18nService,
  PermissionsService,
  SHELF_LIFE_LOT_STATUSES,
  SHELF_LIFE_TRAFFIC_LIGHTS,
  ShelfLifeRow,
  ShelfLifeTrafficLight,
} from '@core';
import { PageHeaderComponent, TranslatePipe } from '@shared';
import { NzAlertModule } from 'ng-zorro-antd/alert';
import { NzButtonModule } from 'ng-zorro-antd/button';
import { NzDescriptionsModule } from 'ng-zorro-antd/descriptions';
import { NzDrawerModule } from 'ng-zorro-antd/drawer';
import { NzEmptyModule } from 'ng-zorro-antd/empty';
import { NzInputModule } from 'ng-zorro-antd/input';
import { NzMessageService } from 'ng-zorro-antd/message';
import { NzModalModule } from 'ng-zorro-antd/modal';
import { NzProgressModule } from 'ng-zorro-antd/progress';
import { NzSelectModule } from 'ng-zorro-antd/select';
import { NzSpinModule } from 'ng-zorro-antd/spin';
import { NzTableModule } from 'ng-zorro-antd/table';
import { NzTagModule } from 'ng-zorro-antd/tag';
import { ShelfLifeDashboardStore, ShelfLifeLookupStore } from './shelf-life.stores';
import {
  canQuarantine,
  lotStatusColor,
  progressPercent,
  SHELF_LIFE_MODULE,
  toNumber,
  trafficLightStroke,
  zoneKey,
} from './shelf-life.util';
import { TrafficLightTagComponent } from './traffic-light-tag.component';

const MIN_REASON_LENGTH = 3;

/**
 * Expiry dashboard: four traffic-light cards (green over 90 days, yellow 30-90, red under 30, black expired) that filter
 * the lot table, the value at risk, and the quick actions (move a lot to quarantine, run the expired-lot sweep).
 */
@Component({
  selector: 'app-shelf-life-dashboard',
  imports: [
    DatePipe,
    DecimalPipe,
    FormsModule,
    NzAlertModule,
    NzButtonModule,
    NzDescriptionsModule,
    NzDrawerModule,
    NzEmptyModule,
    NzInputModule,
    NzModalModule,
    NzProgressModule,
    NzSelectModule,
    NzSpinModule,
    NzTableModule,
    NzTagModule,
    PageHeaderComponent,
    TrafficLightTagComponent,
    TranslatePipe,
  ],
  providers: [ShelfLifeDashboardStore],
  styleUrl: './shelf-life.scss',
  template: `
    <app-page-header
      [title]="'PAGE_TITLE.SHELF_LIFE_DASHBOARD' | translate"
      [subtitle]="
        store.kpis() ? ('shelfLife.kpi.asOf' | translate: { date: store.kpis()!.as_of }) : ''
      "
    >
      <div header-actions class="toolbar">
        <button nz-button type="button" data-test="refresh" (click)="store.load()">
          {{ 'shelfLife.action.refresh' | translate }}
        </button>
        @if (canWrite) {
          <button
            nz-button
            nzType="primary"
            nzDanger
            type="button"
            data-test="run-sweep"
            (click)="sweepOpen.set(true)"
          >
            {{ 'shelfLife.action.runSweep' | translate }}
          </button>
        }
      </div>
    </app-page-header>

    @if (store.failed()) {
      <nz-alert
        class="feedback"
        nzType="error"
        nzShowIcon
        [nzMessage]="'shelfLife.message.loadFailed' | translate"
      ></nz-alert>
    }

    @if (store.sweep(); as sweep) {
      <nz-alert
        class="feedback"
        data-test="sweep-result"
        nzType="success"
        nzShowIcon
        nzCloseable
        [nzMessage]="'shelfLife.sweep.title' | translate"
        [nzDescription]="sweepDetail"
        (nzOnClose)="store.clearSweep()"
      ></nz-alert>
      <ng-template #sweepDetail>
        <nz-descriptions nzSize="small" [nzColumn]="{ xs: 1, md: 2, xl: 4 }">
          <nz-descriptions-item [nzTitle]="'shelfLife.sweep.lots' | translate">{{
            sweep.lots
          }}</nz-descriptions-item>
          <nz-descriptions-item [nzTitle]="'shelfLife.sweep.quantity' | translate">{{
            sweep.quantity_moved | number: '1.0-4'
          }}</nz-descriptions-item>
          <nz-descriptions-item [nzTitle]="'shelfLife.sweep.reservations' | translate">{{
            sweep.reservations_released
          }}</nz-descriptions-item>
          <nz-descriptions-item [nzTitle]="'shelfLife.sweep.pickLines' | translate">{{
            sweep.pick_lines_released
          }}</nz-descriptions-item>
        </nz-descriptions>
      </ng-template>
    }

    @if (store.kpis(); as kpis) {
      <div class="light-grid">
        @for (light of lights; track light) {
          <button
            type="button"
            class="light-card"
            [attr.data-light]="light"
            [attr.data-test]="'light-' + light"
            [attr.aria-pressed]="store.filters().traffic_light === light"
            (click)="store.toggleTrafficLight(light)"
          >
            <span class="light-title">{{ 'shelfLife.trafficLight.' + light | translate }}</span>
            <span class="light-range">{{ 'shelfLife.trafficLightRange.' + light | translate }}</span>
            <span class="light-range">{{ 'shelfLife.trafficLightHint.' + light | translate }}</span>
            <span class="light-figures">
              <span class="light-figure">
                <span>{{ 'shelfLife.kpi.lots' | translate }}</span>
                <strong>{{ kpis.buckets[light].lots }}</strong>
              </span>
              <span class="light-figure">
                <span>{{ 'shelfLife.kpi.quantity' | translate }}</span>
                <strong>{{ kpis.buckets[light].quantity | number: '1.0-2' }}</strong>
              </span>
              <span class="light-figure">
                <span>{{ 'shelfLife.kpi.value' | translate }}</span>
                <strong>{{ kpis.buckets[light].value | number: '1.2-2' }}</strong>
              </span>
            </span>
          </button>
        }
      </div>

      <div class="stat-grid">
        <div class="stat" data-test="kpi-expiring-soon">
          <div class="stat-title">{{ 'shelfLife.kpi.expiringSoonValue' | translate }}</div>
          <div class="stat-value">{{ kpis.expiring_soon_value | number: '1.2-2' }}</div>
        </div>
        <div class="stat" data-test="kpi-quarantine">
          <div class="stat-title">{{ 'shelfLife.kpi.quarantineValue' | translate }}</div>
          <div class="stat-value">{{ kpis.quarantine_value | number: '1.2-2' }}</div>
        </div>
        <div class="stat" data-test="kpi-total">
          <div class="stat-title">{{ 'shelfLife.kpi.totalValue' | translate }}</div>
          <div class="stat-value">{{ kpis.total_value | number: '1.2-2' }}</div>
        </div>
      </div>
    }

    <div class="toolbar">
      <label class="field" for="sl-f-search">
        <span>{{ 'shelfLife.filter.search' | translate }}</span>
        <input
          nz-input
          id="sl-f-search"
          [ngModel]="search()"
          (ngModelChange)="search.set($event)"
          (keyup.enter)="applySearch()"
          (blur)="applySearch()"
        />
      </label>
      <label class="field" for="sl-f-warehouse">
        <span>{{ 'shelfLife.filter.warehouse' | translate }}</span>
        <nz-select
          nzId="sl-f-warehouse"
          nzAllowClear
          nzShowSearch
          [ngModel]="store.filters().warehouse_id ?? null"
          (ngModelChange)="store.setFilter('warehouse_id', $event)"
        >
          @for (option of lookups.warehouses(); track option.value) {
            <nz-option [nzValue]="option.value" [nzLabel]="option.label"></nz-option>
          }
        </nz-select>
      </label>
      <label class="field" for="sl-f-item">
        <span>{{ 'shelfLife.filter.item' | translate }}</span>
        <nz-select
          nzId="sl-f-item"
          nzAllowClear
          nzShowSearch
          [ngModel]="store.filters().stock_item_id ?? null"
          (ngModelChange)="store.setFilter('stock_item_id', $event)"
        >
          @for (option of lookups.items(); track option.value) {
            <nz-option [nzValue]="option.value" [nzLabel]="option.label"></nz-option>
          }
        </nz-select>
      </label>
      <label class="field" for="sl-f-status">
        <span>{{ 'shelfLife.filter.status' | translate }}</span>
        <nz-select
          nzId="sl-f-status"
          nzAllowClear
          [ngModel]="store.filters().status ?? null"
          (ngModelChange)="store.setFilter('status', $event)"
        >
          @for (status of statuses; track status) {
            <nz-option
              [nzValue]="status"
              [nzLabel]="'shelfLife.status.' + status | translate"
            ></nz-option>
          }
        </nz-select>
      </label>
      <label class="field" for="sl-f-light">
        <span>{{ 'shelfLife.filter.trafficLight' | translate }}</span>
        <nz-select
          nzId="sl-f-light"
          nzAllowClear
          [ngModel]="store.filters().traffic_light ?? null"
          (ngModelChange)="store.setFilter('traffic_light', $event)"
        >
          @for (light of lights; track light) {
            <nz-option
              [nzValue]="light"
              [nzLabel]="'shelfLife.trafficLight.' + light | translate"
            ></nz-option>
          }
        </nz-select>
      </label>
      <button nz-button type="button" data-test="clear-filters" (click)="clear()">
        {{ 'shelfLife.filter.clear' | translate }}
      </button>
    </div>

    <nz-spin [nzSpinning]="store.loading()">
      <nz-table
        #table
        nzSize="small"
        [nzFrontPagination]="false"
        [nzData]="store.rows()"
        [nzTotal]="store.meta()?.total ?? 0"
        [nzPageSize]="store.meta()?.per_page ?? 20"
        [nzPageIndex]="store.meta()?.current_page ?? 1"
        [nzScroll]="{ x: '1500px' }"
        [nzNoResult]="noData"
        (nzPageIndexChange)="store.setPage($event)"
      >
        <thead>
          <tr>
            <th scope="col">{{ 'shelfLife.column.lot' | translate }}</th>
            <th scope="col">{{ 'shelfLife.column.product' | translate }}</th>
            <th scope="col">{{ 'shelfLife.column.warehouse' | translate }}</th>
            <th scope="col" class="numeric">{{ 'shelfLife.column.quantity' | translate }}</th>
            <th scope="col">{{ 'shelfLife.column.production' | translate }}</th>
            <th scope="col">{{ 'shelfLife.column.bestBefore' | translate }}</th>
            <th scope="col">{{ 'shelfLife.column.expiry' | translate }}</th>
            <th scope="col">{{ 'shelfLife.column.alertDate' | translate }}</th>
            <th scope="col" class="numeric">{{ 'shelfLife.column.remainingDays' | translate }}</th>
            <th scope="col">{{ 'shelfLife.column.residual' | translate }}</th>
            <th scope="col">{{ 'shelfLife.column.status' | translate }}</th>
            <th scope="col">{{ 'shelfLife.column.actions' | translate }}</th>
          </tr>
        </thead>
        <tbody>
          @for (row of table.data; track row.quant_id) {
            <tr [attr.data-test]="'row-' + row.lot_number">
              <td>
                <button
                  nz-button
                  nzType="link"
                  type="button"
                  class="mono"
                  (click)="store.openLot(row)"
                >
                  {{ row.lot_number }}
                </button>
              </td>
              <td>
                <div>{{ row.sku }}</div>
                <div class="hint">{{ row.item_name }}</div>
              </td>
              <td>
                <div>{{ row.warehouse_name }}</div>
                <div class="hint">
                  {{ row.bin_code }}
                  @if (zone(row); as key) {
                    <nz-tag nzColor="orange">{{ key | translate }}</nz-tag>
                  }
                </div>
              </td>
              <td class="numeric">
                {{ row.quantity_on_hand | number: '1.0-4' }}
                @if (reserved(row) > 0) {
                  <div class="hint">
                    {{ 'shelfLife.column.reserved' | translate }}:
                    {{ row.quantity_reserved | number: '1.0-4' }}
                  </div>
                }
              </td>
              <td>{{ row.production_date | date: 'yyyy-MM-dd' }}</td>
              <td>{{ row.best_before_date | date: 'yyyy-MM-dd' }}</td>
              <td>{{ row.expiration_date | date: 'yyyy-MM-dd' }}</td>
              <td>{{ row.removal_alert_date | date: 'yyyy-MM-dd' }}</td>
              <td class="numeric" [class.negative]="(row.remaining_days ?? 0) < 0">
                {{ row.remaining_days ?? '-' }}
              </td>
              <td>
                @if (row.residual_percent !== null) {
                  <nz-progress
                    nzSize="small"
                    [nzPercent]="percent(row.residual_percent)"
                    [nzStrokeColor]="stroke(row.traffic_light)"
                  ></nz-progress>
                } @else {
                  <span class="muted">-</span>
                }
              </td>
              <td>
                <app-traffic-light-tag [light]="row.traffic_light" />
                <nz-tag [nzColor]="statusColor(row.compliance_status)">{{
                  'shelfLife.status.' + row.compliance_status | translate
                }}</nz-tag>
              </td>
              <td>
                <button nz-button nzSize="small" type="button" (click)="store.openLot(row)">
                  {{ 'shelfLife.action.details' | translate }}
                </button>
                @if (canWrite && quarantinable(row)) {
                  <button
                    nz-button
                    nzSize="small"
                    nzDanger
                    type="button"
                    data-test="quarantine"
                    (click)="askQuarantine(row)"
                  >
                    {{ 'shelfLife.action.moveToQuarantine' | translate }}
                  </button>
                }
              </td>
            </tr>
          }
        </tbody>
      </nz-table>
      <ng-template #noData>
        <nz-empty [nzNotFoundContent]="'shelfLife.message.noData' | translate"></nz-empty>
      </ng-template>
    </nz-spin>

    <nz-drawer
      [nzVisible]="store.selected() !== null"
      [nzWidth]="560"
      [nzTitle]="
        store.selected()
          ? ('shelfLife.drawer.title' | translate: { lot: store.selected()!.lot_number })
          : ''
      "
      (nzOnClose)="store.closeLot()"
    >
      <ng-container *nzDrawerContent>
        @if (store.selected(); as row) {
          <nz-descriptions nzBordered nzSize="small" [nzColumn]="1">
            <nz-descriptions-item [nzTitle]="'shelfLife.column.product' | translate">
              {{ row.sku }} - {{ row.item_name }}
            </nz-descriptions-item>
            <nz-descriptions-item [nzTitle]="'shelfLife.column.warehouse' | translate">
              {{ row.warehouse_name }} / {{ row.bin_code }}
            </nz-descriptions-item>
            <nz-descriptions-item [nzTitle]="'shelfLife.column.quantity' | translate">
              {{ row.quantity_on_hand | number: '1.0-4' }}
              ({{ 'shelfLife.column.reserved' | translate }}:
              {{ row.quantity_reserved | number: '1.0-4' }})
            </nz-descriptions-item>
            <nz-descriptions-item [nzTitle]="'shelfLife.column.value' | translate">{{
              row.stock_value | number: '1.2-2'
            }}</nz-descriptions-item>
            <nz-descriptions-item [nzTitle]="'shelfLife.column.production' | translate">{{
              row.production_date | date: 'yyyy-MM-dd'
            }}</nz-descriptions-item>
            <nz-descriptions-item [nzTitle]="'shelfLife.column.bestBefore' | translate">{{
              row.best_before_date | date: 'yyyy-MM-dd'
            }}</nz-descriptions-item>
            <nz-descriptions-item [nzTitle]="'shelfLife.column.expiry' | translate">{{
              row.expiration_date | date: 'yyyy-MM-dd'
            }}</nz-descriptions-item>
            <nz-descriptions-item [nzTitle]="'shelfLife.column.alertDate' | translate">{{
              row.removal_alert_date | date: 'yyyy-MM-dd'
            }}</nz-descriptions-item>
            <nz-descriptions-item [nzTitle]="'shelfLife.drawer.totalShelfLife' | translate">{{
              row.total_days ?? '-'
            }}</nz-descriptions-item>
            <nz-descriptions-item [nzTitle]="'shelfLife.column.remainingDays' | translate">{{
              row.remaining_days ?? '-'
            }}</nz-descriptions-item>
            <nz-descriptions-item [nzTitle]="'shelfLife.column.residual' | translate">
              @if (row.residual_percent !== null) {
                <nz-progress
                  [nzPercent]="percent(row.residual_percent)"
                  [nzStrokeColor]="stroke(row.traffic_light)"
                ></nz-progress>
              }
            </nz-descriptions-item>
            <nz-descriptions-item [nzTitle]="'shelfLife.column.status' | translate">
              <app-traffic-light-tag [light]="row.traffic_light" />
              <nz-tag [nzColor]="statusColor(row.compliance_status)">{{
                'shelfLife.status.' + row.compliance_status | translate
              }}</nz-tag>
            </nz-descriptions-item>
            @if (store.lot(); as lot) {
              @if (lot.quarantined_at) {
                <nz-descriptions-item [nzTitle]="'shelfLife.drawer.quarantinedAt' | translate">{{
                  lot.quarantined_at | date: 'yyyy-MM-dd HH:mm'
                }}</nz-descriptions-item>
              }
              @if (lot.quarantine_reason) {
                <nz-descriptions-item
                  [nzTitle]="'shelfLife.drawer.quarantineReason' | translate"
                  >{{ lot.quarantine_reason }}</nz-descriptions-item
                >
              }
            }
          </nz-descriptions>
          @if (canWrite && quarantinable(row)) {
            <div class="drawer-actions">
              <button
                nz-button
                nzDanger
                nzType="primary"
                type="button"
                (click)="askQuarantine(row)"
              >
                {{ 'shelfLife.action.moveToQuarantine' | translate }}
              </button>
            </div>
          }
        }
      </ng-container>
    </nz-drawer>

    <nz-modal
      [nzVisible]="quarantineTarget() !== null"
      [nzTitle]="'shelfLife.action.moveToQuarantine' | translate"
      [nzOkText]="'shelfLife.action.moveToQuarantine' | translate"
      [nzCancelText]="'shelfLife.common.cancel' | translate"
      [nzOkDanger]="true"
      [nzOkDisabled]="reason().trim().length < minReason"
      [nzOkLoading]="store.busy()"
      (nzOnOk)="confirmQuarantine()"
      (nzOnCancel)="quarantineTarget.set(null)"
    >
      <ng-container *nzModalContent>
        @if (quarantineTarget(); as target) {
          <p>
            <strong class="mono">{{ target.lot_number }}</strong> - {{ target.sku }}
            {{ target.item_name }}
          </p>
        }
        <nz-alert
          nzType="warning"
          nzShowIcon
          [nzMessage]="'shelfLife.drawer.quarantineHint' | translate"
        ></nz-alert>
        <label class="field" for="sl-quarantine-reason">
          <span>{{ 'shelfLife.drawer.quarantineReason' | translate }}</span>
          <textarea
            nz-input
            id="sl-quarantine-reason"
            rows="3"
            [ngModel]="reason()"
            (ngModelChange)="reason.set($event)"
          ></textarea>
        </label>
      </ng-container>
    </nz-modal>

    <nz-modal
      [nzVisible]="sweepOpen()"
      [nzTitle]="'shelfLife.sweep.title' | translate"
      [nzOkText]="'shelfLife.action.runSweep' | translate"
      [nzCancelText]="'shelfLife.common.cancel' | translate"
      [nzOkDanger]="true"
      [nzOkLoading]="store.busy()"
      (nzOnOk)="confirmSweep()"
      (nzOnCancel)="sweepOpen.set(false)"
    >
      <ng-container *nzModalContent>
        <p>{{ 'shelfLife.message.confirmSweep' | translate }}</p>
      </ng-container>
    </nz-modal>
  `,
})
export class ShelfLifeDashboardComponent implements OnInit {
  protected readonly store = inject(ShelfLifeDashboardStore);
  protected readonly lookups = inject(ShelfLifeLookupStore);
  private readonly i18n = inject(I18nService);
  private readonly message = inject(NzMessageService);

  protected readonly canWrite = inject(PermissionsService).canWrite(SHELF_LIFE_MODULE);
  protected readonly lights = SHELF_LIFE_TRAFFIC_LIGHTS;
  protected readonly statuses = SHELF_LIFE_LOT_STATUSES;
  protected readonly minReason = MIN_REASON_LENGTH;

  protected readonly search = signal('');
  protected readonly quarantineTarget = signal<ShelfLifeRow | null>(null);
  protected readonly reason = signal('');
  protected readonly sweepOpen = signal(false);

  ngOnInit(): void {
    void this.lookups.load();
    void this.store.load();
  }

  protected applySearch(): void {
    const value = this.search().trim();
    if (value !== (this.store.filters().search ?? '')) {
      void this.store.setFilter('search', value || null);
    }
  }

  protected clear(): void {
    this.search.set('');
    void this.store.clearFilters();
  }

  protected askQuarantine(row: ShelfLifeRow): void {
    this.reason.set('');
    this.quarantineTarget.set(row);
  }

  protected async confirmQuarantine(): Promise<void> {
    const target = this.quarantineTarget();
    if (!target || this.reason().trim().length < MIN_REASON_LENGTH) {
      return;
    }
    const outcome = await this.store.quarantine(target.lot_id, this.reason().trim());
    if (outcome.ok) {
      this.quarantineTarget.set(null);
      this.message.success(this.i18n.translate('shelfLife.message.quarantineDone'));
    } else if (outcome.status === 403) {
      this.message.error(this.i18n.translate('shelfLife.message.forbidden'));
    }
  }

  protected async confirmSweep(): Promise<void> {
    const outcome = await this.store.runSweep();
    this.sweepOpen.set(false);
    if (outcome.ok) {
      this.message.success(
        this.i18n.translate('shelfLife.message.sweepDone', { lots: this.store.sweep()?.lots ?? 0 }),
      );
    } else if (outcome.status === 403) {
      this.message.error(this.i18n.translate('shelfLife.message.forbidden'));
    }
  }

  protected percent(value: number | null): number {
    return progressPercent(value);
  }

  protected stroke(light: ShelfLifeTrafficLight): string {
    return trafficLightStroke(light);
  }

  protected statusColor(status: string): string {
    return lotStatusColor(status);
  }

  protected zone(row: ShelfLifeRow): string | null {
    return zoneKey(row.zone_type);
  }

  protected reserved(row: ShelfLifeRow): number {
    return toNumber(row.quantity_reserved);
  }

  protected quarantinable(row: ShelfLifeRow): boolean {
    return canQuarantine(row.compliance_status, row.is_quarantined_location);
  }
}
