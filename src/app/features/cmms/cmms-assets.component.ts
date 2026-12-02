import { DatePipe, DecimalPipe } from '@angular/common';
import {
  ChangeDetectionStrategy,
  Component,
  computed,
  inject,
  OnInit,
  signal,
} from '@angular/core';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { NzAlertModule } from 'ng-zorro-antd/alert';
import { NzButtonModule } from 'ng-zorro-antd/button';
import { NzCardModule } from 'ng-zorro-antd/card';
import { NzDescriptionsModule } from 'ng-zorro-antd/descriptions';
import { NzInputModule } from 'ng-zorro-antd/input';
import { NzModalModule } from 'ng-zorro-antd/modal';
import { NzPopconfirmModule } from 'ng-zorro-antd/popconfirm';
import { NzSpinModule } from 'ng-zorro-antd/spin';
import { NzStatisticModule } from 'ng-zorro-antd/statistic';
import { NzTableModule } from 'ng-zorro-antd/table';
import { NzTabsModule } from 'ng-zorro-antd/tabs';
import { NzTagModule } from 'ng-zorro-antd/tag';
import { NzFormatEmitEvent, NzTreeModule, NzTreeNodeOptions } from 'ng-zorro-antd/tree';
import { CmmsAsset } from '@core';
import { PageHeaderComponent, RecordAttachmentsComponent, TranslatePipe } from '@shared';
import { CmmsAssetFormComponent } from './cmms-asset-form.component';
import { CmmsBreakdownModalComponent } from './cmms-breakdown-modal.component';
import { CmmsReadingDrawerComponent } from './cmms-reading-drawer.component';
import { CmmsAssetSelectComponent } from './cmms-selects.component';
import { CmmsAssetsStore } from './cmms.stores';
import {
  criticalityColor,
  descendantIds,
  healthColor,
  priorityColor,
  statusColor,
  toTreeOptions,
  workOrderStatusColor,
} from './cmms.util';

interface Feedback {
  type: 'success' | 'error';
  key: string;
  text: string | null;
}

/**
 * Asset registry: the five level hierarchy as a tree on the left (plant, production line, machine, sub-assembly, component) and the detail of the selected asset
 * on the right with its KPIs, sub-assets, plans, work orders, spare parts (BOM), meter readings and attachments.
 */
@Component({
  selector: 'app-cmms-assets',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    CmmsAssetFormComponent,
    CmmsAssetSelectComponent,
    CmmsBreakdownModalComponent,
    CmmsReadingDrawerComponent,
    DatePipe,
    DecimalPipe,
    FormsModule,
    NzAlertModule,
    NzButtonModule,
    NzCardModule,
    NzDescriptionsModule,
    NzInputModule,
    NzModalModule,
    NzPopconfirmModule,
    NzSpinModule,
    NzStatisticModule,
    NzTableModule,
    NzTabsModule,
    NzTagModule,
    NzTreeModule,
    PageHeaderComponent,
    RecordAttachmentsComponent,
    RouterLink,
    TranslatePipe,
  ],
  providers: [CmmsAssetsStore],
  styleUrl: './cmms.scss',
  template: `
    <app-page-header
      [title]="'PAGE_TITLE.CMMS_ASSETS' | translate"
      [subtitle]="'CMMS.UI.assets_hint' | translate"
    >
      <button
        nz-button
        type="button"
        header-actions
        data-test="new-root-asset"
        (click)="openNew(null)"
      >
        {{ 'CMMS.UI.new_asset' | translate }}
      </button>
    </app-page-header>

    @if (feedback(); as notice) {
      <nz-alert
        class="feedback"
        data-test="feedback"
        nzShowIcon
        nzCloseable
        [nzType]="notice.type"
        [nzMessage]="notice.text ?? (notice.key | translate)"
        (nzOnClose)="feedback.set(null)"
      ></nz-alert>
    }
    @if (store.error(); as error) {
      <nz-alert
        class="feedback"
        data-test="load-error"
        nzType="error"
        nzShowIcon
        [nzMessage]="error.detail ?? ('CMMS.UI.load_error' | translate)"
      ></nz-alert>
    }

    <div class="master-detail">
      <nz-card nzSize="small" class="master" [nzTitle]="'CMMS.UI.hierarchy' | translate">
        <input
          nz-input
          class="tree-search"
          data-test="tree-search"
          [placeholder]="'CMMS.UI.search' | translate"
          [ngModel]="search()"
          (ngModelChange)="search.set($event)"
        />
        <nz-spin [nzSpinning]="store.loading()">
          @if (store.isEmpty() && !store.loading()) {
            <p class="hint" data-test="tree-empty">{{ 'CMMS.UI.empty_assets' | translate }}</p>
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
              <span class="tree-title">{{ node.title }}</span>
              <nz-tag [nzColor]="statusColor(origin.status)">
                {{ 'CMMS.V.OPERATIONAL_STATUS.' + origin.status | translate }}
              </nz-tag>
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
              @for (crumb of store.breadcrumb(); track crumb.id; let last = $last) {
                <button
                  nz-button
                  nzType="link"
                  nzSize="small"
                  type="button"
                  (click)="select(crumb.id)"
                >
                  {{ crumb.code }} — {{ crumb.name }}
                </button>
                @if (!last) {
                  <span>/</span>
                }
              }
            </nav>

            <div class="detail-head">
              <h3>
                {{ asset.code }} — {{ asset.name }}
                <nz-tag [nzColor]="statusColor(asset.operational_status)" data-test="asset-status">
                  {{ 'CMMS.V.OPERATIONAL_STATUS.' + asset.operational_status | translate }}
                </nz-tag>
                <nz-tag [nzColor]="criticalityColor(asset.criticality)">
                  {{ 'CMMS.V.CRITICALITY.' + asset.criticality | translate }}
                </nz-tag>
                <nz-tag>{{ 'CMMS.V.ASSET_LEVEL.' + asset.asset_level | translate }}</nz-tag>
              </h3>
              <div class="row-actions">
                <button
                  nz-button
                  nzDanger
                  type="button"
                  data-test="report-breakdown"
                  (click)="breakdownOpen.set(true)"
                >
                  {{ 'CMMS.UI.report_breakdown' | translate }}
                </button>
                <button nz-button type="button" data-test="add-child" (click)="openNew(asset.id)">
                  {{ 'CMMS.UI.add_sub_asset' | translate }}
                </button>
                <button nz-button type="button" data-test="edit-asset" (click)="openEdit(asset)">
                  {{ 'CMMS.UI.edit' | translate }}
                </button>
                <button nz-button type="button" data-test="move-asset" (click)="openMove(asset)">
                  {{ 'CMMS.UI.move' | translate }}
                </button>
                <button
                  nz-button
                  nzDanger
                  type="button"
                  data-test="delete-asset"
                  nz-popconfirm
                  [nzPopconfirmTitle]="'CMMS.UI.delete_confirm' | translate"
                  (nzOnConfirm)="remove(asset)"
                >
                  {{ 'CMMS.UI.delete' | translate }}
                </button>
              </div>
            </div>

            @if (store.summary(); as summary) {
              <div class="kpi-grid" data-test="asset-kpis">
                <nz-card nzSize="small" data-test="kpi-open">
                  <nz-statistic
                    [nzTitle]="'CMMS.UI.kpi_open_wo' | translate"
                    [nzValue]="summary.open_work_orders"
                  ></nz-statistic>
                </nz-card>
                <nz-card nzSize="small" data-test="kpi-uptime">
                  <nz-statistic
                    [nzTitle]="'CMMS.UI.kpi_availability' | translate"
                    [nzValue]="
                      summary.availability_percentage === null
                        ? '—'
                        : (summary.availability_percentage | number: '1.1-1') + ' %'
                    "
                  ></nz-statistic>
                </nz-card>
                <nz-card nzSize="small" data-test="kpi-cost">
                  <nz-statistic
                    [nzTitle]="'CMMS.UI.kpi_total_cost' | translate"
                    [nzValue]="(summary.total_maintenance_cost | number: '1.2-2') ?? ''"
                  ></nz-statistic>
                </nz-card>
                <nz-card nzSize="small" data-test="kpi-mtbf">
                  <nz-statistic
                    [nzTitle]="'CMMS.UI.kpi_mtbf' | translate"
                    [nzValue]="
                      summary.mtbf_hours === null ? '—' : (summary.mtbf_hours | number: '1.1-1')
                    "
                    nzSuffix="h"
                  ></nz-statistic>
                </nz-card>
                <nz-card nzSize="small" data-test="kpi-mttr">
                  <nz-statistic
                    [nzTitle]="'CMMS.UI.kpi_mttr' | translate"
                    [nzValue]="
                      summary.mttr_hours === null ? '—' : (summary.mttr_hours | number: '1.1-1')
                    "
                    nzSuffix="h"
                  ></nz-statistic>
                </nz-card>
              </div>
            }

            <nz-tabs>
              <nz-tab [nzTitle]="'CMMS.UI.tab_details' | translate">
                <ng-template nz-tab>
                  <nz-descriptions
                    nzBordered
                    nzSize="small"
                    [nzColumn]="2"
                    data-test="asset-details"
                  >
                    <nz-descriptions-item [nzTitle]="'CMMS.UI.serial_number' | translate">{{
                      asset.serial_number ?? '—'
                    }}</nz-descriptions-item>
                    <nz-descriptions-item [nzTitle]="'CMMS.UI.manufacturer' | translate">{{
                      asset.manufacturer ?? '—'
                    }}</nz-descriptions-item>
                    <nz-descriptions-item [nzTitle]="'CMMS.UI.model' | translate">{{
                      asset.model ?? '—'
                    }}</nz-descriptions-item>
                    <nz-descriptions-item [nzTitle]="'CMMS.UI.manufacture_year' | translate">{{
                      asset.manufacture_year ?? '—'
                    }}</nz-descriptions-item>
                    <nz-descriptions-item [nzTitle]="'CMMS.UI.installation_date' | translate">
                      {{
                        asset.installation_date
                          ? (asset.installation_date | date: 'dd/MM/yyyy')
                          : '—'
                      }}
                    </nz-descriptions-item>
                    <nz-descriptions-item [nzTitle]="'CMMS.UI.warranty_expires_at' | translate">
                      {{
                        asset.warranty_expires_at
                          ? (asset.warranty_expires_at | date: 'dd/MM/yyyy')
                          : '—'
                      }}
                    </nz-descriptions-item>
                    <nz-descriptions-item [nzTitle]="'CMMS.UI.location' | translate">{{
                      asset.location ?? '—'
                    }}</nz-descriptions-item>
                    <nz-descriptions-item [nzTitle]="'CMMS.UI.department' | translate">{{
                      asset.department ?? '—'
                    }}</nz-descriptions-item>
                    <nz-descriptions-item [nzTitle]="'CMMS.UI.barcode' | translate">{{
                      asset.barcode ?? '—'
                    }}</nz-descriptions-item>
                    <nz-descriptions-item [nzTitle]="'CMMS.UI.meter_type' | translate">
                      @if (asset.meter_type) {
                        {{ 'CMMS.V.METER_TYPE.' + asset.meter_type | translate }}
                        {{ asset.meter_unit ? '(' + asset.meter_unit + ')' : '' }}
                      } @else {
                        —
                      }
                    </nz-descriptions-item>
                    <nz-descriptions-item
                      [nzTitle]="'CMMS.UI.description' | translate"
                      [nzSpan]="2"
                      >{{ asset.description ?? '—' }}</nz-descriptions-item
                    >
                  </nz-descriptions>
                  <h4 class="section-title">{{ 'CMMS.UI.specs' | translate }}</h4>
                  <nz-table
                    nzSize="small"
                    data-test="specs-table"
                    [nzData]="specsOf(asset)"
                    [nzShowPagination]="false"
                  >
                    <thead>
                      <tr>
                        <th>{{ 'CMMS.UI.spec_key' | translate }}</th>
                        <th>{{ 'CMMS.UI.spec_value' | translate }}</th>
                      </tr>
                    </thead>
                    <tbody>
                      @for (spec of specsOf(asset); track spec.key) {
                        <tr>
                          <td>{{ spec.key }}</td>
                          <td>{{ spec.value }}</td>
                        </tr>
                      }
                    </tbody>
                  </nz-table>
                  <h4 class="section-title">{{ 'CMMS.UI.attachments' | translate }}</h4>
                  <app-record-attachments attachableType="cmms_asset" [attachableId]="asset.id" />
                </ng-template>
              </nz-tab>

              <nz-tab [nzTitle]="'CMMS.UI.tab_sub_assets' | translate">
                <ng-template nz-tab>
                  <nz-table
                    nzSize="small"
                    data-test="children-table"
                    [nzData]="store.children()"
                    [nzShowPagination]="false"
                    [nzNoResult]="'CMMS.UI.empty' | translate"
                  >
                    <thead>
                      <tr>
                        <th>{{ 'CMMS.UI.col_code' | translate }}</th>
                        <th>{{ 'CMMS.UI.col_name' | translate }}</th>
                        <th>{{ 'CMMS.UI.col_level' | translate }}</th>
                        <th>{{ 'CMMS.UI.col_status' | translate }}</th>
                      </tr>
                    </thead>
                    <tbody>
                      @for (child of store.children(); track child.id) {
                        <tr>
                          <td>
                            <button
                              nz-button
                              nzType="link"
                              nzSize="small"
                              type="button"
                              (click)="select(child.id)"
                            >
                              {{ child.code }}
                            </button>
                          </td>
                          <td>{{ child.name }}</td>
                          <td>{{ 'CMMS.V.ASSET_LEVEL.' + child.asset_level | translate }}</td>
                          <td>
                            <nz-tag [nzColor]="statusColor(child.operational_status)">
                              {{
                                'CMMS.V.OPERATIONAL_STATUS.' + child.operational_status | translate
                              }}
                            </nz-tag>
                          </td>
                        </tr>
                      }
                    </tbody>
                  </nz-table>
                </ng-template>
              </nz-tab>

              <nz-tab [nzTitle]="'CMMS.UI.tab_plans' | translate">
                <ng-template nz-tab>
                  <nz-table
                    nzSize="small"
                    data-test="plans-table"
                    [nzData]="store.plans()"
                    [nzShowPagination]="false"
                    [nzNoResult]="'CMMS.UI.empty' | translate"
                  >
                    <thead>
                      <tr>
                        <th>{{ 'CMMS.UI.col_code' | translate }}</th>
                        <th>{{ 'CMMS.UI.col_name' | translate }}</th>
                        <th>{{ 'CMMS.UI.col_trigger' | translate }}</th>
                        <th>{{ 'CMMS.UI.col_next_due' | translate }}</th>
                      </tr>
                    </thead>
                    <tbody>
                      @for (plan of store.plans(); track plan.id) {
                        <tr>
                          <td>{{ plan.code }}</td>
                          <td>{{ plan.name }}</td>
                          <td>{{ 'CMMS.V.TRIGGER_TYPE.' + plan.trigger_type | translate }}</td>
                          <td>
                            {{
                              plan.next_due_date ? (plan.next_due_date | date: 'dd/MM/yyyy') : '—'
                            }}
                          </td>
                        </tr>
                      }
                    </tbody>
                  </nz-table>
                </ng-template>
              </nz-tab>

              <nz-tab [nzTitle]="'CMMS.UI.tab_work_orders' | translate">
                <ng-template nz-tab>
                  <nz-table
                    nzSize="small"
                    data-test="wo-table"
                    [nzData]="store.workOrders()"
                    [nzShowPagination]="false"
                    [nzNoResult]="'CMMS.UI.empty' | translate"
                  >
                    <thead>
                      <tr>
                        <th>{{ 'CMMS.UI.col_number' | translate }}</th>
                        <th>{{ 'CMMS.UI.col_title' | translate }}</th>
                        <th>{{ 'CMMS.UI.col_type' | translate }}</th>
                        <th>{{ 'CMMS.UI.col_priority' | translate }}</th>
                        <th>{{ 'CMMS.UI.col_status' | translate }}</th>
                        <th class="num">{{ 'CMMS.UI.col_cost' | translate }}</th>
                      </tr>
                    </thead>
                    <tbody>
                      @for (order of store.workOrders(); track order.id) {
                        <tr>
                          <td>
                            <a [routerLink]="['/cmms/work-orders', order.id]">{{ order.number }}</a>
                          </td>
                          <td>{{ order.title }}</td>
                          <td>{{ 'CMMS.V.WO_TYPE.' + order.type | translate }}</td>
                          <td>
                            <nz-tag [nzColor]="priorityColor(order.priority)">{{
                              'CMMS.V.PRIORITY.' + order.priority | translate
                            }}</nz-tag>
                          </td>
                          <td>
                            <nz-tag [nzColor]="workOrderStatusColor(order.status)">{{
                              'CMMS.V.WO_STATUS.' + order.status | translate
                            }}</nz-tag>
                          </td>
                          <td class="num">{{ order.total_cost ?? 0 | number: '1.2-2' }}</td>
                        </tr>
                      }
                    </tbody>
                  </nz-table>
                </ng-template>
              </nz-tab>

              <nz-tab [nzTitle]="'CMMS.UI.tab_spare_parts' | translate">
                <ng-template nz-tab>
                  <nz-table
                    nzSize="small"
                    data-test="bom-table"
                    [nzData]="store.spareParts()"
                    [nzShowPagination]="false"
                    [nzNoResult]="'CMMS.UI.empty' | translate"
                  >
                    <thead>
                      <tr>
                        <th>{{ 'CMMS.UI.col_product' | translate }}</th>
                        <th class="num">{{ 'CMMS.UI.recommended_quantity' | translate }}</th>
                        <th class="num">{{ 'CMMS.UI.on_hand' | translate }}</th>
                        <th>{{ 'CMMS.UI.col_health' | translate }}</th>
                        <th>{{ 'CMMS.UI.is_critical' | translate }}</th>
                      </tr>
                    </thead>
                    <tbody>
                      @for (part of store.spareParts(); track part.id) {
                        <tr>
                          <td>{{ part.product?.sku }} — {{ part.product?.name }}</td>
                          <td class="num">{{ part.recommended_quantity | number: '1.0-3' }}</td>
                          <td class="num">{{ part.on_hand | number: '1.0-3' }}</td>
                          <td>
                            <nz-tag [nzColor]="healthColor(part.health)">{{
                              'CMMS.V.HEALTH.' + part.health | translate
                            }}</nz-tag>
                          </td>
                          <td>
                            {{ (part.is_critical ? 'CMMS.UI.yes' : 'CMMS.UI.no') | translate }}
                          </td>
                        </tr>
                      }
                    </tbody>
                  </nz-table>
                </ng-template>
              </nz-tab>

              <nz-tab [nzTitle]="'CMMS.UI.tab_meter' | translate">
                <ng-template nz-tab>
                  <div class="totals">
                    <span data-test="current-reading">
                      {{ 'CMMS.UI.current_reading' | translate }}:
                      <strong
                        >{{ asset.current_reading ?? '—' }} {{ asset.meter_unit ?? '' }}</strong
                      >
                    </span>
                    <button
                      nz-button
                      nzType="primary"
                      type="button"
                      data-test="add-reading"
                      (click)="readingOpen.set(true)"
                    >
                      {{ 'CMMS.UI.add_reading' | translate }}
                    </button>
                  </div>
                  <nz-table
                    nzSize="small"
                    data-test="readings-table"
                    [nzData]="store.readings()"
                    [nzShowPagination]="false"
                    [nzNoResult]="'CMMS.UI.empty' | translate"
                  >
                    <thead>
                      <tr>
                        <th>{{ 'CMMS.UI.reading_at' | translate }}</th>
                        <th class="num">{{ 'CMMS.UI.reading_value' | translate }}</th>
                        <th class="num">{{ 'CMMS.UI.reading_delta' | translate }}</th>
                        <th>{{ 'CMMS.UI.reading_source' | translate }}</th>
                        <th>{{ 'CMMS.UI.notes' | translate }}</th>
                      </tr>
                    </thead>
                    <tbody>
                      @for (reading of store.readings(); track reading.id) {
                        <tr>
                          <td>{{ reading.recorded_at | date: 'dd/MM/yyyy HH:mm' }}</td>
                          <td class="num">{{ reading.reading_value | number: '1.0-2' }}</td>
                          <td class="num">{{ reading.delta ?? 0 | number: '1.0-2' }}</td>
                          <td>{{ 'CMMS.V.READING_SOURCE.' + reading.source | translate }}</td>
                          <td>{{ reading.notes ?? '' }}</td>
                        </tr>
                      }
                    </tbody>
                  </nz-table>
                </ng-template>
              </nz-tab>
            </nz-tabs>
          </nz-spin>
        } @else {
          <nz-card nzSize="small">
            <p class="hint" data-test="no-selection">{{ 'CMMS.UI.select_asset' | translate }}</p>
          </nz-card>
        }
      </section>
    </div>

    <app-cmms-asset-form
      [(visible)]="formOpen"
      [asset]="editing()"
      [defaultParentId]="defaultParent()"
      (saved)="onSaved()"
    />
    <app-cmms-reading-drawer
      [(visible)]="readingOpen"
      [assetId]="store.selectedId()"
      (recorded)="store.reloadSelected()"
    />
    <app-cmms-breakdown-modal
      [(visible)]="breakdownOpen"
      [assetId]="store.selectedId()"
      (reported)="onBreakdown()"
    />

    <nz-modal
      [nzVisible]="moveOpen()"
      [nzTitle]="'CMMS.UI.move_asset' | translate"
      [nzOkText]="'CMMS.UI.move' | translate"
      [nzCancelText]="'CMMS.UI.cancel' | translate"
      (nzOnOk)="confirmMove()"
      (nzOnCancel)="moveOpen.set(false)"
    >
      <ng-container *nzModalContent>
        <p class="hint">{{ 'CMMS.UI.move_hint' | translate }}</p>
        <app-cmms-asset-select
          testId="move-target"
          [value]="moveTarget()"
          (valueChange)="moveTarget.set($event)"
        />
      </ng-container>
    </nz-modal>
  `,
})
export class CmmsAssetsComponent implements OnInit {
  protected readonly store = inject(CmmsAssetsStore);

  protected readonly statusColor = statusColor;
  protected readonly criticalityColor = criticalityColor;
  protected readonly priorityColor = priorityColor;
  protected readonly workOrderStatusColor = workOrderStatusColor;
  protected readonly healthColor = healthColor;

  protected readonly feedback = signal<Feedback | null>(null);
  protected readonly search = signal('');
  protected readonly formOpen = signal(false);
  protected readonly readingOpen = signal(false);
  protected readonly breakdownOpen = signal(false);
  protected readonly moveOpen = signal(false);
  protected readonly moveTarget = signal<string | null>(null);
  protected readonly editing = signal<CmmsAsset | null>(null);
  protected readonly defaultParent = signal<string | null>(null);

  protected readonly nodes = computed<NzTreeNodeOptions[]>(
    () => toTreeOptions(this.store.tree()) as NzTreeNodeOptions[],
  );
  protected readonly selectedKeys = computed(() => {
    const id = this.store.selectedId();
    return id === null ? [] : [id];
  });

  ngOnInit(): void {
    void this.store.loadTree();
  }

  protected specsOf(asset: CmmsAsset): { key: string; value: string }[] {
    return Object.entries(asset.specs ?? {}).map(([key, value]) => ({ key, value: String(value) }));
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

  protected openNew(parentId: string | null): void {
    this.editing.set(null);
    this.defaultParent.set(parentId);
    this.formOpen.set(true);
  }

  protected openEdit(asset: CmmsAsset): void {
    this.editing.set(asset);
    this.formOpen.set(true);
  }

  protected openMove(asset: CmmsAsset): void {
    this.moveTarget.set(asset.parent_id);
    this.moveOpen.set(true);
  }

  protected onSaved(): void {
    this.feedback.set({ type: 'success', key: 'CMMS.UI.saved', text: null });
  }

  protected onBreakdown(): void {
    this.feedback.set({ type: 'success', key: 'CMMS.UI.breakdown_reported', text: null });
    void this.store.reloadSelected();
  }

  protected async confirmMove(): Promise<void> {
    const asset = this.store.selected();
    if (asset === null) {
      return;
    }
    const target = this.moveTarget();
    if (target !== null && descendantIds(this.store.tree(), asset.id).has(target)) {
      this.feedback.set({ type: 'error', key: 'CMMS.UI.move_invalid', text: null });
      this.moveOpen.set(false);
      return;
    }
    const outcome = await this.store.move(asset.id, target);
    this.moveOpen.set(false);
    this.feedback.set(
      outcome.ok
        ? { type: 'success', key: 'CMMS.UI.moved', text: null }
        : { type: 'error', key: 'CMMS.UI.save_error', text: outcome.problem?.detail ?? null },
    );
  }

  protected async remove(asset: CmmsAsset): Promise<void> {
    const outcome = await this.store.remove(asset.id);
    this.feedback.set(
      outcome.ok
        ? { type: 'success', key: 'CMMS.UI.deleted', text: null }
        : { type: 'error', key: 'CMMS.UI.save_error', text: outcome.problem?.detail ?? null },
    );
  }
}
