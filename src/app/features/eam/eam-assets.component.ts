import { DatePipe, DecimalPipe } from '@angular/common';
import {
  ChangeDetectionStrategy,
  Component,
  computed,
  effect,
  inject,
  signal,
  untracked,
} from '@angular/core';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { NzAlertModule } from 'ng-zorro-antd/alert';
import { NzButtonModule } from 'ng-zorro-antd/button';
import { NzCardModule } from 'ng-zorro-antd/card';
import { NzDescriptionsModule } from 'ng-zorro-antd/descriptions';
import { NzInputModule } from 'ng-zorro-antd/input';
import { NzPopconfirmModule } from 'ng-zorro-antd/popconfirm';
import { NzSpinModule } from 'ng-zorro-antd/spin';
import { NzStatisticModule } from 'ng-zorro-antd/statistic';
import { NzTableModule } from 'ng-zorro-antd/table';
import { NzTabsModule } from 'ng-zorro-antd/tabs';
import { NzTagModule } from 'ng-zorro-antd/tag';
import { NzFormatEmitEvent, NzTreeModule, NzTreeNodeOptions } from 'ng-zorro-antd/tree';
import { PageHeaderComponent, TranslatePipe } from '@shared';
import { EamAssetFormComponent } from './eam-asset-form.component';
import { EamBreakdownModalComponent } from './eam-breakdown-modal.component';
import { EamEnumPipe, EamEventsService } from './eam-catalog.service';
import { EamCounterModalComponent } from './eam-counter-modal.component';
import { EamQrComponent } from './eam-qr.component';
import { EamTPipe, EamTranslationService } from './eam-translation.service';
import { EamAsset } from './eam.models';
import { EamAssetsStore } from './eam.stores';
import {
  assetStatusColor,
  availabilityColor,
  criticalityColor,
  criticalityLetter,
  formatMinutes,
  qrPayload,
  toTreeOptions,
  workOrderStatusColor,
} from './eam.util';

interface Feedback {
  type: 'success' | 'error';
  text: string;
}

/** Functional asset hierarchy (plant, department, line, machine, sub-assembly) with the detail panel: counters, KPIs, QR badge and the full asset CRUD. */
@Component({
  selector: 'app-eam-assets',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    DatePipe,
    DecimalPipe,
    EamAssetFormComponent,
    EamBreakdownModalComponent,
    EamCounterModalComponent,
    EamEnumPipe,
    EamQrComponent,
    EamTPipe,
    FormsModule,
    NzAlertModule,
    NzButtonModule,
    NzCardModule,
    NzDescriptionsModule,
    NzInputModule,
    NzPopconfirmModule,
    NzSpinModule,
    NzStatisticModule,
    NzTableModule,
    NzTabsModule,
    NzTagModule,
    NzTreeModule,
    PageHeaderComponent,
    RouterLink,
    TranslatePipe,
  ],
  providers: [EamAssetsStore],
  styleUrl: './eam.scss',
  template: `
    <app-page-header
      [title]="'PAGE_TITLE.EAM_ASSETS' | translate"
      [subtitle]="'EAM.UI.assets_hint' | eamT"
    >
      <button nz-button type="button" header-actions data-test="refresh" (click)="reload()">
        {{ 'EAM.UI.refresh' | eamT }}
      </button>
      <button
        nz-button
        nzType="primary"
        type="button"
        header-actions
        data-test="new-asset"
        (click)="openForm(null, null)"
      >
        {{ 'EAM.UI.new_asset' | eamT }}
      </button>
    </app-page-header>

    @if (feedback(); as message) {
      <nz-alert
        class="feedback"
        data-test="feedback"
        nzShowIcon
        nzCloseable
        [nzType]="message.type"
        [nzMessage]="message.text"
        (nzOnClose)="feedback.set(null)"
      ></nz-alert>
    }
    @if (store.error(); as error) {
      <nz-alert
        class="feedback"
        data-test="load-error"
        nzType="error"
        nzShowIcon
        [nzMessage]="error.detail ?? ('EAM.UI.load_error' | eamT)"
      ></nz-alert>
    }

    <div class="master-detail">
      <nz-card nzSize="small" [nzTitle]="'EAM.UI.hierarchy' | eamT">
        <input
          nz-input
          class="tree-search"
          data-test="tree-search"
          [attr.aria-label]="'EAM.UI.search' | eamT"
          [placeholder]="'EAM.UI.search' | eamT"
          [ngModel]="search()"
          (ngModelChange)="search.set($event)"
        />
        <nz-spin [nzSpinning]="store.loading()">
          @if (store.isEmpty() && !store.loading()) {
            <p class="hint" data-test="tree-empty">{{ 'EAM.UI.empty_assets' | eamT }}</p>
          }
          <nz-tree
            data-test="asset-tree"
            [nzData]="nodes()"
            [nzSearchValue]="search()"
            [nzSelectedKeys]="selectedKeys()"
            [nzTreeTemplate]="nodeTpl"
            (nzClick)="onNode($event)"
          ></nz-tree>
          <ng-template #nodeTpl let-node let-origin="origin">
            <span class="tree-node" [attr.data-test]="'node-' + node.key">
              <span
                class="status-dot"
                role="img"
                [class]="'status-dot ' + origin.status"
                [attr.aria-label]="origin.status | eamEnum: 'assetStatus'"
                [attr.title]="origin.status | eamEnum: 'assetStatus'"
              ></span>
              <span class="crit-badge" [class]="'crit-badge crit-' + letter(origin.criticality)">{{
                letter(origin.criticality)
              }}</span>
              <span class="tree-title">{{ node.title }}</span>
              @if (origin.openWorkOrders > 0) {
                <nz-tag nzColor="orange">{{ origin.openWorkOrders }}</nz-tag>
              }
            </span>
          </ng-template>
        </nz-spin>
      </nz-card>

      <section class="detail">
        @if (store.selected(); as asset) {
          <nz-spin [nzSpinning]="store.detailLoading()">
            <nav class="breadcrumb" data-test="breadcrumb">
              @for (crumb of store.path(); track crumb.id; let last = $last) {
                <button
                  nz-button
                  nzType="link"
                  nzSize="small"
                  type="button"
                  (click)="select(crumb.id)"
                >
                  {{ crumb.asset_code }} — {{ crumb.name }}
                </button>
                @if (!last) {
                  <span aria-hidden="true">/</span>
                }
              }
            </nav>

            <div class="detail-head">
              <div>
                <h2 data-test="asset-title">{{ asset.asset_code }} — {{ asset.name }}</h2>
                <nz-tag [nzColor]="statusColor(asset)">{{
                  asset.status | eamEnum: 'assetStatus'
                }}</nz-tag>
                <nz-tag [nzColor]="criticalityTone(asset)">
                  {{ asset.criticality_class | eamEnum: 'criticalityClass' }}
                </nz-tag>
                <nz-tag>{{ asset.hierarchy_level | eamEnum: 'hierarchyLevel' }}</nz-tag>
              </div>
              <div class="row-actions">
                <button
                  nz-button
                  type="button"
                  data-test="edit-asset"
                  (click)="openForm(asset, null)"
                >
                  {{ 'EAM.UI.edit' | eamT }}
                </button>
                <button
                  nz-button
                  type="button"
                  data-test="add-child"
                  (click)="openForm(null, asset.id)"
                >
                  {{ 'EAM.UI.add_child' | eamT }}
                </button>
                <button
                  nz-button
                  type="button"
                  data-test="record-counters"
                  (click)="counterVisible.set(true)"
                >
                  {{ 'EAM.UI.record_counters' | eamT }}
                </button>
                <button
                  nz-button
                  nzDanger
                  type="button"
                  data-test="asset-breakdown"
                  (click)="breakdownVisible.set(true)"
                >
                  {{ 'EAM.UI.report_breakdown' | eamT }}
                </button>
                <button
                  nz-button
                  nzDanger
                  nzType="text"
                  type="button"
                  data-test="delete-asset"
                  nz-popconfirm
                  [nzPopconfirmTitle]="'EAM.UI.delete_confirm' | eamT"
                  (nzOnConfirm)="remove(asset)"
                >
                  {{ 'EAM.UI.delete' | eamT }}
                </button>
              </div>
            </div>

            <nz-tabs>
              <nz-tab [nzTitle]="'EAM.UI.tab_general' | eamT">
                <nz-descriptions nzBordered nzSize="small" [nzColumn]="2" data-test="asset-details">
                  <nz-descriptions-item [nzTitle]="'EAM.UI.work_center' | eamT">{{
                    asset.work_center_name ?? '—'
                  }}</nz-descriptions-item>
                  <nz-descriptions-item [nzTitle]="'EAM.UI.jurisdiction' | eamT">{{
                    asset.jurisdiction ? (asset.jurisdiction | eamEnum: 'jurisdiction') : '—'
                  }}</nz-descriptions-item>
                  <nz-descriptions-item [nzTitle]="'EAM.UI.manufacturer' | eamT">{{
                    asset.manufacturer ?? '—'
                  }}</nz-descriptions-item>
                  <nz-descriptions-item [nzTitle]="'EAM.UI.model' | eamT">{{
                    asset.model ?? '—'
                  }}</nz-descriptions-item>
                  <nz-descriptions-item [nzTitle]="'EAM.UI.serial_number' | eamT">{{
                    asset.serial_number ?? '—'
                  }}</nz-descriptions-item>
                  <nz-descriptions-item [nzTitle]="'EAM.UI.commissioning_date' | eamT">{{
                    asset.commissioning_date ? (asset.commissioning_date | date: 'mediumDate') : '—'
                  }}</nz-descriptions-item>
                  <nz-descriptions-item [nzTitle]="'EAM.UI.equipment_class' | eamT">{{
                    asset.equipment_class ?? '—'
                  }}</nz-descriptions-item>
                  <nz-descriptions-item [nzTitle]="'EAM.UI.replacement_value' | eamT">{{
                    asset.replacement_value !== null
                      ? (asset.replacement_value | number: '1.2-2')
                      : '—'
                  }}</nz-descriptions-item>
                  <nz-descriptions-item [nzTitle]="'EAM.UI.tax_credit_program' | eamT">{{
                    asset.tax_credit_program | eamEnum: 'taxCreditProgram'
                  }}</nz-descriptions-item>
                  <nz-descriptions-item [nzTitle]="'EAM.UI.sworn_appraisal_reference' | eamT">{{
                    asset.sworn_appraisal_reference ?? '—'
                  }}</nz-descriptions-item>
                  <nz-descriptions-item [nzTitle]="'EAM.UI.sworn_appraisal_date' | eamT">{{
                    asset.sworn_appraisal_date
                      ? (asset.sworn_appraisal_date | date: 'mediumDate')
                      : '—'
                  }}</nz-descriptions-item>
                  <nz-descriptions-item [nzTitle]="'EAM.UI.open_work_orders' | eamT">{{
                    asset.open_work_orders
                  }}</nz-descriptions-item>
                </nz-descriptions>

                <h3 class="section-title">{{ 'EAM.UI.counters_title' | eamT }}</h3>
                <div class="kpi-grid" data-test="asset-counters">
                  <nz-card nzSize="small">
                    <nz-statistic
                      [nzTitle]="'EAM.UI.running_hours' | eamT"
                      [nzValue]="(asset.running_hours_counter | number: '1.0-1') ?? '0'"
                      nzSuffix="h"
                    ></nz-statistic>
                  </nz-card>
                  <nz-card nzSize="small">
                    <nz-statistic
                      [nzTitle]="'EAM.UI.cycles_stroke' | eamT"
                      [nzValue]="(asset.cycles_stroke_counter | number: '1.0-0') ?? '0'"
                    ></nz-statistic>
                  </nz-card>
                  <nz-card nzSize="small">
                    <nz-statistic
                      [nzTitle]="'EAM.UI.last_counter_at' | eamT"
                      [nzValue]="(asset.last_counter_at | date: 'short') ?? '—'"
                    ></nz-statistic>
                  </nz-card>
                </div>
                @if (metrics().length > 0) {
                  <h4>{{ 'EAM.UI.iot_metrics' | eamT }}</h4>
                  <div class="kpi-grid" data-test="asset-iot-metrics">
                    @for (metric of metrics(); track metric.key) {
                      <nz-card nzSize="small">
                        <nz-statistic
                          [nzTitle]="metric.key"
                          [nzValue]="metric.value"
                        ></nz-statistic>
                      </nz-card>
                    }
                  </div>
                }
              </nz-tab>

              <nz-tab [nzTitle]="'EAM.UI.tab_kpis' | eamT">
                @if (store.kpis(); as kpis) {
                  <div class="kpi-grid" data-test="asset-kpis">
                    <nz-card nzSize="small">
                      <nz-statistic
                        [nzTitle]="'EAM.UI.kpi_availability' | eamT"
                        [nzValue]="(kpis.availability_percentage | number: '1.1-1') ?? '—'"
                        nzSuffix="%"
                      ></nz-statistic>
                      <nz-tag [nzColor]="availabilityTone(kpis.availability_percentage)">
                        {{ 'EAM.UI.kpi_availability' | eamT }}
                      </nz-tag>
                    </nz-card>
                    <nz-card nzSize="small">
                      <nz-statistic
                        [nzTitle]="'EAM.UI.kpi_mtbf' | eamT"
                        [nzValue]="(kpis.mtbf_hours | number: '1.1-1') ?? '—'"
                        nzSuffix="h"
                      ></nz-statistic>
                    </nz-card>
                    <nz-card nzSize="small">
                      <nz-statistic
                        [nzTitle]="'EAM.UI.kpi_mttr' | eamT"
                        [nzValue]="(kpis.mttr_minutes | number: '1.0-0') ?? '—'"
                        nzSuffix="min"
                      ></nz-statistic>
                    </nz-card>
                    <nz-card nzSize="small">
                      <nz-statistic
                        [nzTitle]="'EAM.UI.kpi_breakdown_count' | eamT"
                        [nzValue]="kpis.breakdown_count"
                      ></nz-statistic>
                      <p class="hint">
                        {{
                          'EAM.UI.kpi_total_downtime'
                            | eamT: { time: minutes(kpis.total_downtime_minutes) }
                        }}
                      </p>
                    </nz-card>
                    <nz-card nzSize="small">
                      <nz-statistic
                        [nzTitle]="'EAM.UI.kpi_annual_cost' | eamT"
                        [nzValue]="(kpis.annual_cost | number: '1.2-2') ?? '0'"
                      ></nz-statistic>
                      <p class="hint">
                        {{ 'EAM.UI.cost_parts' | eamT }}:
                        {{ kpis.cost_breakdown.parts | number: '1.2-2' }} ·
                        {{ 'EAM.UI.cost_labor' | eamT }}:
                        {{ kpis.cost_breakdown.labor | number: '1.2-2' }} ·
                        {{ 'EAM.UI.cost_vendor' | eamT }}:
                        {{ kpis.cost_breakdown.vendor | number: '1.2-2' }}
                      </p>
                    </nz-card>
                    <nz-card
                      nzSize="small"
                      [class.danger]="(kpis.annual_cost_ratio_percentage ?? 0) >= 20"
                    >
                      <nz-statistic
                        [nzTitle]="'EAM.UI.col_cost_ratio' | eamT"
                        [nzValue]="(kpis.annual_cost_ratio_percentage | number: '1.1-1') ?? '—'"
                        nzSuffix="%"
                      ></nz-statistic>
                      <p class="hint">{{ 'EAM.UI.cost_ratio_hint' | eamT }}</p>
                    </nz-card>
                  </div>

                  <h3 class="section-title">{{ 'EAM.UI.recent_work_orders' | eamT }}</h3>
                  <nz-table
                    nzSize="small"
                    data-test="asset-work-orders"
                    [nzData]="kpis.recent_work_orders"
                    [nzShowPagination]="false"
                    [nzNoResult]="'EAM.UI.empty' | eamT"
                  >
                    <thead>
                      <tr>
                        <th>{{ 'EAM.UI.col_wo_number' | eamT }}</th>
                        <th>{{ 'EAM.UI.col_status' | eamT }}</th>
                        <th class="num">{{ 'EAM.UI.col_downtime' | eamT }}</th>
                      </tr>
                    </thead>
                    <tbody>
                      @for (order of kpis.recent_work_orders; track order.id) {
                        <tr>
                          <td>
                            <a
                              [routerLink]="['/eam/work-orders']"
                              [queryParams]="{ open: order.id }"
                              >{{ order.work_order_number }}</a
                            >
                          </td>
                          <td>
                            <nz-tag [nzColor]="orderTone(order.status)">{{
                              order.status | eamEnum: 'workOrderStatus'
                            }}</nz-tag>
                          </td>
                          <td class="num">{{ minutes(order.running_downtime_minutes) }}</td>
                        </tr>
                      }
                    </tbody>
                  </nz-table>
                }
              </nz-tab>

              <nz-tab [nzTitle]="'EAM.UI.tab_qr' | eamT">
                <div class="qr-box" data-test="asset-qr">
                  <app-eam-qr
                    [value]="qr(asset)"
                    [label]="'EAM.UI.qr_label' | eamT: { code: asset.asset_code }"
                  />
                  <strong>{{ asset.asset_code }}</strong>
                  <code data-test="qr-payload">{{ qr(asset) }}</code>
                </div>
                <p class="hint">{{ 'EAM.UI.qr_hint' | eamT }}</p>
              </nz-tab>
            </nz-tabs>
          </nz-spin>
        } @else {
          <p class="hint" data-test="no-selection">{{ 'EAM.UI.select_asset_hint' | eamT }}</p>
        }
      </section>
    </div>

    <app-eam-asset-form
      [(visible)]="formVisible"
      [asset]="editing()"
      [parentId]="newParentId()"
      (saved)="onSaved($event)"
    />
    <app-eam-counter-modal
      [(visible)]="counterVisible"
      [asset]="store.selected()"
      (saved)="onCounters()"
    />
    <app-eam-breakdown-modal
      [(visible)]="breakdownVisible"
      [assetId]="store.selectedId()"
      (reported)="onBreakdown()"
    />
  `,
})
export class EamAssetsComponent {
  protected readonly store = inject(EamAssetsStore);
  private readonly events = inject(EamEventsService);
  private readonly texts = inject(EamTranslationService);
  private readonly route = inject(ActivatedRoute);

  protected readonly search = signal('');
  protected readonly feedback = signal<Feedback | null>(null);
  protected readonly formVisible = signal(false);
  protected readonly counterVisible = signal(false);
  protected readonly breakdownVisible = signal(false);
  protected readonly editing = signal<EamAsset | null>(null);
  protected readonly newParentId = signal<string | null>(null);

  protected readonly nodes = computed(
    () => toTreeOptions(this.store.tree()) as NzTreeNodeOptions[],
  );
  /** The latest IoT metric values of the selected asset. */
  protected readonly metrics = computed(() =>
    Object.entries(this.store.selected()?.iot_metrics ?? {}).map(([key, value]) => ({
      key,
      value,
    })),
  );
  protected readonly selectedKeys = computed(() => {
    const id = this.store.selectedId();
    return id === null ? [] : [id];
  });

  constructor() {
    // Loads on creation and whenever a breakdown / work order changed somewhere in the EAM area.
    effect(() => {
      this.events.changes();
      untracked(() => void this.reload());
    });

    const preselected = this.route.snapshot.queryParamMap.get('asset');
    if (preselected !== null) {
      void this.store.select(preselected);
    }
  }

  protected async reload(): Promise<void> {
    await this.store.loadTree();
    await this.store.reloadSelected();
  }

  protected onNode(event: NzFormatEmitEvent): void {
    const key = event.node?.key;
    if (key) {
      void this.store.select(key);
    }
  }

  protected select(id: string): void {
    void this.store.select(id);
  }

  protected openForm(asset: EamAsset | null, parentId: string | null): void {
    this.editing.set(asset);
    this.newParentId.set(parentId);
    this.formVisible.set(true);
  }

  protected onSaved(asset: EamAsset): void {
    this.feedback.set({
      type: 'success',
      text: this.texts.t('EAM.UI.asset_saved', { code: asset.asset_code }),
    });
  }

  protected onCounters(): void {
    this.feedback.set({ type: 'success', text: this.texts.t('EAM.UI.counters_saved') });
  }

  protected onBreakdown(): void {
    this.events.notify();
  }

  protected async remove(asset: EamAsset): Promise<void> {
    const outcome = await this.store.remove(asset.id);
    this.feedback.set(
      outcome.ok
        ? {
            type: 'success',
            text: this.texts.t('EAM.UI.asset_deleted', { code: asset.asset_code }),
          }
        : { type: 'error', text: outcome.problem?.detail ?? this.texts.t('EAM.UI.save_error') },
    );
  }

  protected statusColor(asset: EamAsset): string {
    return assetStatusColor(asset.status);
  }

  protected criticalityTone(asset: EamAsset): string {
    return criticalityColor(asset.criticality_class);
  }

  protected availabilityTone(percentage: number | null): string {
    return availabilityColor(percentage);
  }

  protected orderTone = workOrderStatusColor;
  protected letter = criticalityLetter;
  protected minutes = formatMinutes;

  protected qr(asset: EamAsset): string {
    return qrPayload(asset);
  }
}
