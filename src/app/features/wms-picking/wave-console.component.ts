import { DecimalPipe } from '@angular/common';
import { Component, computed, inject, OnInit, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import { NzAlertModule } from 'ng-zorro-antd/alert';
import { NzButtonModule } from 'ng-zorro-antd/button';
import { NzCardModule } from 'ng-zorro-antd/card';
import { NzSwitchModule } from 'ng-zorro-antd/switch';
import { NzInputModule } from 'ng-zorro-antd/input';
import { NzPopconfirmModule } from 'ng-zorro-antd/popconfirm';
import { NzProgressModule } from 'ng-zorro-antd/progress';
import { NzSelectModule } from 'ng-zorro-antd/select';
import { NzTableModule } from 'ng-zorro-antd/table';
import { NzTooltipModule } from 'ng-zorro-antd/tooltip';
import { WP_STRATEGIES, WP_WAVE_STATUSES, WpStrategy, WpWave, WpWaveStatus } from '@core';
import { PageHeaderComponent, TranslatePipe } from '@shared';
import { WavePreviewDrawerComponent } from './wave-preview-drawer.component';
import { WavePickingLookupStore, WavePlanningStore } from './wms-picking.stores';
import {
  blankPlanner,
  buildWaveRequest,
  formatMeters,
  plannerReady,
  progressPercent,
  saveBlob,
  trimQuantity,
  waveStatusColor,
  waveStatusIcon,
  WpPlannerState,
} from './wms-picking.util';
import { WpContactSelectComponent } from './wp-contact-select.component';
import { WpTagComponent } from './wp-tag.component';

/** Wave planning and optimization console: filters or a rule, the simulation, the waves with their quick actions. */
@Component({
  selector: 'app-wave-console',
  imports: [
    DecimalPipe,
    FormsModule,
    NzAlertModule,
    NzButtonModule,
    NzCardModule,
    NzSwitchModule,
    NzInputModule,
    NzPopconfirmModule,
    NzProgressModule,
    NzSelectModule,
    NzTableModule,
    NzTooltipModule,
    PageHeaderComponent,
    RouterLink,
    TranslatePipe,
    WavePreviewDrawerComponent,
    WpContactSelectComponent,
    WpTagComponent,
  ],
  providers: [WavePlanningStore],
  styleUrl: './wms-picking.scss',
  template: `
    <app-page-header
      [title]="'PAGE_TITLE.WMS_PICKING_WAVES' | translate"
      [subtitle]="'WMSPICK.UI.waves.subtitle' | translate"
    ></app-page-header>

    @if (store.feedback(); as f) {
      <nz-alert
        class="feedback"
        data-test="waves-feedback"
        [nzType]="f.type"
        nzShowIcon
        nzCloseable
        [nzMessage]="f.text ?? (f.key | translate: f.params)"
        (nzOnClose)="store.dismiss()"
      ></nz-alert>
    }

    <nz-card [nzTitle]="'WMSPICK.UI.planner.title' | translate">
      <div class="toolbar" data-test="planner">
        <label class="field" for="wp-rule">
          <span>{{ 'WMSPICK.UI.field.rule' | translate }}</span>
          <nz-select
            nzId="wp-rule"
            nzAllowClear
            [nzPlaceHolder]="'WMSPICK.UI.planner.noRule' | translate"
            [ngModel]="planner().ruleId"
            (ngModelChange)="pickRule($event)"
          >
            @for (rule of lookups.activeRules(); track rule.id) {
              <nz-option [nzValue]="rule.id" [nzLabel]="rule.code + ' · ' + rule.name"></nz-option>
            }
          </nz-select>
        </label>
        <label class="field" for="wp-warehouse">
          <span>{{ 'WMSPICK.UI.field.warehouse' | translate }}</span>
          <nz-select
            nzId="wp-warehouse"
            [ngModel]="planner().warehouseId"
            (ngModelChange)="patch({ warehouseId: $event ?? null })"
          >
            @for (warehouse of lookups.warehouses(); track warehouse.id) {
              <nz-option [nzValue]="warehouse.id" [nzLabel]="warehouse.label"></nz-option>
            }
          </nz-select>
        </label>
        <label class="field" for="wp-strategy">
          <span>{{ 'WMSPICK.UI.field.strategy' | translate }}</span>
          <nz-select
            nzId="wp-strategy"
            [ngModel]="planner().strategy"
            (ngModelChange)="patch({ strategy: $event })"
          >
            @for (strategy of strategies; track strategy) {
              <nz-option
                [nzValue]="strategy"
                [nzLabel]="'WMSPICK.V.' + strategy | translate"
              ></nz-option>
            }
          </nz-select>
        </label>
        <label class="field" for="wp-customer">
          <span>{{ 'WMSPICK.UI.field.customer' | translate }}</span>
          <app-wp-contact-select
            inputId="wp-customer"
            [value]="planner().customerId"
            (valueChange)="patch({ customerId: $event })"
          />
        </label>
        <label class="field" for="wp-carriers">
          <span>{{ 'WMSPICK.UI.field.carriers' | translate }}</span>
          <nz-select
            nzId="wp-carriers"
            nzMode="multiple"
            nzAllowClear
            [ngModel]="planner().carrierIds"
            (ngModelChange)="patch({ carrierIds: $event ?? [] })"
          >
            @for (carrier of lookups.carriers(); track carrier.id) {
              <nz-option [nzValue]="carrier.id" [nzLabel]="carrier.name"></nz-option>
            }
          </nz-select>
        </label>
        <label class="field" for="wp-category">
          <span>{{ 'WMSPICK.UI.field.productLine' | translate }}</span>
          <nz-select
            nzId="wp-category"
            nzAllowClear
            nzShowSearch
            [ngModel]="planner().categoryId"
            (ngModelChange)="patch({ categoryId: $event ?? null })"
          >
            @for (category of lookups.categories(); track category.id) {
              <nz-option [nzValue]="category.id" [nzLabel]="category.name"></nz-option>
            }
          </nz-select>
        </label>
        <label class="field" for="wp-from">
          <span>{{ 'WMSPICK.UI.field.deliveryFrom' | translate }}</span>
          <input
            nz-input
            id="wp-from"
            type="date"
            [ngModel]="planner().deliveryFrom"
            (ngModelChange)="patch({ deliveryFrom: $event })"
          />
        </label>
        <label class="field" for="wp-to">
          <span>{{ 'WMSPICK.UI.field.deliveryTo' | translate }}</span>
          <input
            nz-input
            id="wp-to"
            type="date"
            [ngModel]="planner().deliveryTo"
            (ngModelChange)="patch({ deliveryTo: $event })"
          />
        </label>
        <label class="field" for="wp-cutoff">
          <span>{{ 'WMSPICK.UI.field.cutoff' | translate }}</span>
          <input
            nz-input
            id="wp-cutoff"
            type="time"
            [ngModel]="planner().cutoffTime"
            (ngModelChange)="patch({ cutoffTime: $event })"
          />
        </label>
        @if (planner().strategy === 'cluster') {
          <label class="field" for="wp-cart">
            <span>{{ 'WMSPICK.UI.field.cart' | translate }}</span>
            <nz-select
              nzId="wp-cart"
              [ngModel]="planner().cartId"
              (ngModelChange)="patch({ cartId: $event ?? null })"
            >
              @for (cart of lookups.availableCarts(); track cart.id) {
                <nz-option
                  [nzValue]="cart.id"
                  [nzLabel]="cart.code + ' (' + cart.slot_count + ')'"
                ></nz-option>
              }
            </nz-select>
          </label>
        }
        <label class="field" for="wp-operator">
          <span>{{ 'WMSPICK.UI.field.operator' | translate }}</span>
          <nz-select
            nzId="wp-operator"
            nzAllowClear
            nzShowSearch
            [ngModel]="planner().operatorId"
            (ngModelChange)="patch({ operatorId: $event ?? null })"
          >
            @for (operator of lookups.operators(); track operator.id) {
              <nz-option [nzValue]="operator.id" [nzLabel]="operator.label"></nz-option>
            }
          </nz-select>
        </label>
        <label class="field" for="wp-single">
          <span>{{ 'WMSPICK.UI.field.singleLine' | translate }}</span>
          <nz-switch
            nzId="wp-single"
            [ngModel]="planner().singleLineOnly"
            (ngModelChange)="patch({ singleLineOnly: $event })"
          ></nz-switch>
        </label>
        <label class="field" for="wp-auto">
          <span>{{ 'WMSPICK.UI.field.autoRelease' | translate }}</span>
          <nz-switch
            nzId="wp-auto"
            [ngModel]="planner().autoRelease"
            (ngModelChange)="patch({ autoRelease: $event })"
          ></nz-switch>
        </label>
        <button
          nz-button
          nzType="primary"
          data-test="preview-wave"
          [disabled]="!ready()"
          [nzLoading]="store.previewing()"
          (click)="preview()"
        >
          <i class="fa-solid fa-chart-line" aria-hidden="true"></i>
          {{ 'WMSPICK.UI.planner.preview' | translate }}
        </button>
      </div>
      <p class="hint">
        {{ 'WMSPICK.UI.strategyHelp.' + (planner().strategy ?? 'wave') | translate }}
      </p>
    </nz-card>

    <h3 class="section-title">{{ 'WMSPICK.UI.waves.list' | translate }}</h3>
    <div class="toolbar">
      <label class="field" for="wp-filter-status">
        <span>{{ 'WMSPICK.UI.column.status' | translate }}</span>
        <nz-select
          nzId="wp-filter-status"
          nzAllowClear
          [nzPlaceHolder]="'WMSPICK.UI.filter.all' | translate"
          [ngModel]="statusFilter()"
          (ngModelChange)="filterStatus($event)"
        >
          @for (status of statuses; track status) {
            <nz-option [nzValue]="status" [nzLabel]="'WMSPICK.V.' + status | translate"></nz-option>
          }
        </nz-select>
      </label>
      <label class="field" for="wp-filter-strategy">
        <span>{{ 'WMSPICK.UI.field.strategy' | translate }}</span>
        <nz-select
          nzId="wp-filter-strategy"
          nzAllowClear
          [nzPlaceHolder]="'WMSPICK.UI.filter.all' | translate"
          [ngModel]="strategyFilter()"
          (ngModelChange)="filterStrategy($event)"
        >
          @for (strategy of strategies; track strategy) {
            <nz-option
              [nzValue]="strategy"
              [nzLabel]="'WMSPICK.V.' + strategy | translate"
            ></nz-option>
          }
        </nz-select>
      </label>
      <label class="field" for="wp-filter-search">
        <span>{{ 'WMSPICK.UI.filter.search' | translate }}</span>
        <input
          nz-input
          id="wp-filter-search"
          [ngModel]="search()"
          (ngModelChange)="search.set($event)"
          (keydown.enter)="reload()"
        />
      </label>
      <button nz-button (click)="reload()">{{ 'WMSPICK.UI.action.refresh' | translate }}</button>
    </div>

    <nz-table
      #waves
      nzSize="middle"
      data-test="waves-table"
      [nzData]="store.waves()"
      [nzLoading]="store.loading()"
      [nzFrontPagination]="false"
      [nzTotal]="store.meta()?.total ?? 0"
      [nzPageIndex]="store.meta()?.current_page ?? 1"
      [nzPageSize]="store.meta()?.per_page ?? 25"
      (nzPageIndexChange)="page($event)"
      [nzScroll]="{ x: '1100px' }"
    >
      <thead>
        <tr>
          <th>{{ 'WMSPICK.UI.column.wave' | translate }}</th>
          <th>{{ 'WMSPICK.UI.column.status' | translate }}</th>
          <th>{{ 'WMSPICK.UI.column.strategy' | translate }}</th>
          <th>{{ 'WMSPICK.UI.column.orders' | translate }}</th>
          <th>{{ 'WMSPICK.UI.column.progress' | translate }}</th>
          <th>{{ 'WMSPICK.UI.column.distance' | translate }}</th>
          <th>{{ 'WMSPICK.UI.column.operator' | translate }}</th>
          <th nzRight>{{ 'WMSPICK.UI.column.actions' | translate }}</th>
        </tr>
      </thead>
      <tbody>
        @for (wave of waves.data; track wave.id) {
          <tr>
            <td>
              <a class="mono" [routerLink]="['/wms/picking/waves', wave.id]">{{
                wave.wave_number
              }}</a>
              <div class="hint">{{ wave.warehouse?.code }}</div>
            </td>
            <td>
              <app-wp-tag
                [value]="wave.status"
                [color]="statusColor(wave.status)"
                [icon]="statusIcon(wave.status)"
              />
            </td>
            <td><app-wp-tag [value]="wave.strategy" /></td>
            <td>{{ wave.total_orders }} / {{ wave.total_lines }}</td>
            <td class="progress-cell">
              <nz-progress
                nzSize="small"
                [nzPercent]="percent(wave)"
                [attr.aria-label]="'WMSPICK.UI.column.progress' | translate"
              ></nz-progress>
              <span class="hint">{{ trim(wave.units_picked) }} / {{ trim(wave.total_units) }}</span>
            </td>
            <td>
              {{ meters(wave.estimated_walk_distance_meters) }}
              <div class="hint">
                {{ 'WMSPICK.UI.preview.saved' | translate }}
                {{ wave.distance_saved_percent | number: '1.0-1' }} %
              </div>
            </td>
            <td>
              @if (wave.status === 'draft' || wave.status === 'released') {
                <nz-select
                  class="operator-select"
                  nzAllowClear
                  nzShowSearch
                  [nzPlaceHolder]="'WMSPICK.UI.field.operator' | translate"
                  [ngModel]="wave.assigned_user_id"
                  (ngModelChange)="assign(wave, $event)"
                >
                  @for (operator of lookups.operators(); track operator.id) {
                    <nz-option [nzValue]="operator.id" [nzLabel]="operator.label"></nz-option>
                  }
                </nz-select>
              } @else {
                {{ operatorName(wave.assigned_user_id) }}
              }
            </td>
            <td nzRight>
              <div class="actions">
                @if (wave.status === 'draft') {
                  <button
                    nz-button
                    nzSize="small"
                    nzType="primary"
                    data-test="release-wave"
                    (click)="store.release(wave)"
                  >
                    {{ 'WMSPICK.UI.action.release' | translate }}
                  </button>
                }
                @if (wave.status !== 'cancelled') {
                  <button
                    nz-button
                    nzSize="small"
                    data-test="print-pick-list"
                    (click)="printPickList(wave)"
                  >
                    <i class="fa-solid fa-print" aria-hidden="true"></i>
                    {{ 'WMSPICK.UI.action.printPickList' | translate }}
                  </button>
                }
                @if (canExecute(wave)) {
                  <button
                    nz-button
                    nzSize="small"
                    data-test="open-execution"
                    (click)="openExecution(wave)"
                  >
                    {{ 'WMSPICK.UI.action.execute' | translate }}
                  </button>
                }
                @if (canPack(wave)) {
                  <button
                    nz-button
                    nzSize="small"
                    data-test="open-packing"
                    (click)="openPacking(wave)"
                  >
                    {{ 'WMSPICK.UI.action.pack' | translate }}
                  </button>
                }
                @if (canCancel(wave)) {
                  <button
                    nz-button
                    nzSize="small"
                    nzDanger
                    nz-popconfirm
                    [nzPopconfirmTitle]="'WMSPICK.UI.confirm.cancelWave' | translate"
                    (nzOnConfirm)="store.cancel(wave)"
                  >
                    {{ 'WMSPICK.UI.action.cancel' | translate }}
                  </button>
                }
                @if (wave.status === 'draft' || wave.status === 'cancelled') {
                  <button
                    nz-button
                    nzSize="small"
                    nzDanger
                    nz-popconfirm
                    [nzPopconfirmTitle]="'WMSPICK.UI.confirm.deleteWave' | translate"
                    (nzOnConfirm)="store.remove(wave)"
                  >
                    {{ 'WMSPICK.UI.action.delete' | translate }}
                  </button>
                }
              </div>
            </td>
          </tr>
        } @empty {
          <tr>
            <td colspan="8" class="hint">{{ 'WMSPICK.UI.waves.empty' | translate }}</td>
          </tr>
        }
      </tbody>
    </nz-table>

    <app-wave-preview-drawer
      [preview]="store.preview()"
      [generating]="store.generating()"
      (closed)="store.clearPreview()"
      (confirmed)="generate()"
    />
  `,
})
export class WaveConsoleComponent implements OnInit {
  protected readonly store = inject(WavePlanningStore);
  protected readonly lookups = inject(WavePickingLookupStore);
  private readonly router = inject(Router);

  protected readonly strategies: readonly WpStrategy[] = WP_STRATEGIES;
  protected readonly statuses: readonly WpWaveStatus[] = WP_WAVE_STATUSES;
  protected readonly planner = signal<WpPlannerState>(blankPlanner());
  protected readonly statusFilter = signal<WpWaveStatus | null>(null);
  protected readonly strategyFilter = signal<WpStrategy | null>(null);
  protected readonly search = signal('');
  protected readonly ready = computed(() => plannerReady(this.planner()));

  async ngOnInit(): Promise<void> {
    await Promise.all([this.lookups.load(), this.store.load()]);
    const warehouses = this.lookups.warehouses();

    if (this.planner().warehouseId === null && warehouses.length === 1) {
      this.patch({ warehouseId: warehouses[0].id });
    }
  }

  protected patch(change: Partial<WpPlannerState>): void {
    this.planner.update((state) => ({ ...state, ...change }));
  }

  /** A rule brings its warehouse and strategy along; the filters typed afterwards override the rule. */
  protected pickRule(ruleId: string | null): void {
    const rule = this.lookups.rules().find((candidate) => candidate.id === ruleId);
    this.patch(
      rule
        ? {
            ruleId: rule.id,
            warehouseId: rule.warehouse_id,
            strategy: rule.default_picking_strategy,
          }
        : { ruleId: null },
    );
  }

  protected async preview(): Promise<void> {
    await this.store.requestPreview(buildWaveRequest(this.planner()));
  }

  protected async generate(): Promise<void> {
    const wave = await this.store.generate(buildWaveRequest(this.planner()));

    if (wave !== null) {
      await this.router.navigate(['/wms/picking/waves', wave.id]);
    }
  }

  protected reload(): Promise<void> {
    return this.store.load({
      ...this.store.filters(),
      page: 1,
      wave_status: this.statusFilter() ?? '',
      strategy: this.strategyFilter() ?? '',
      search: this.search().trim(),
    });
  }

  protected filterStatus(status: WpWaveStatus | null): void {
    this.statusFilter.set(status ?? null);
    void this.reload();
  }

  protected filterStrategy(strategy: WpStrategy | null): void {
    this.strategyFilter.set(strategy ?? null);
    void this.reload();
  }

  protected page(page: number): Promise<void> {
    return this.store.load({ ...this.store.filters(), page });
  }

  protected assign(wave: WpWave, userId: string | null): void {
    if (userId !== null) {
      void this.store.assign(wave, userId);
    }
  }

  protected async printPickList(wave: WpWave): Promise<void> {
    const blob = await this.store.downloadPickList(wave);

    if (blob !== null) {
      saveBlob(blob, `${wave.wave_number}.pdf`);
    }
  }

  protected async openExecution(wave: WpWave): Promise<void> {
    const taskId = await this.store.firstOpenTaskId(wave);

    if (taskId !== null) {
      await this.router.navigate(['/wms/picking/execute', taskId]);
    }
  }

  protected openPacking(wave: WpWave): Promise<boolean> {
    return this.router.navigate(['/wms/packing/workbench'], {
      queryParams: { scan: wave.wave_number },
    });
  }

  protected canExecute(wave: WpWave): boolean {
    return (
      wave.status === 'released' ||
      wave.status === 'in_progress' ||
      wave.status === 'partially_picked'
    );
  }

  protected canPack(wave: WpWave): boolean {
    return (
      wave.status === 'picked' || wave.status === 'partially_picked' || wave.status === 'packing'
    );
  }

  protected canCancel(wave: WpWave): boolean {
    return (
      wave.status === 'draft' ||
      wave.status === 'released' ||
      wave.status === 'in_progress' ||
      wave.status === 'partially_picked'
    );
  }

  protected statusColor(status: WpWaveStatus): string {
    return waveStatusColor(status);
  }

  protected statusIcon(status: WpWaveStatus): string {
    return waveStatusIcon(status);
  }

  protected percent(wave: WpWave): number {
    return progressPercent(wave.units_picked, wave.total_units);
  }

  protected meters(value: string): string {
    return formatMeters(value);
  }

  protected trim(value: string | undefined): string {
    return trimQuantity(value);
  }

  protected operatorName(userId: string | null): string {
    return this.lookups.operators().find((operator) => operator.id === userId)?.label ?? '-';
  }
}
