import { Component, computed, inject, OnInit, signal } from '@angular/core';
import {
  FormsModule,
  NonNullableFormBuilder,
  ReactiveFormsModule,
  Validators,
} from '@angular/forms';
import { firstValueFrom } from 'rxjs';
import { NzAlertModule } from 'ng-zorro-antd/alert';
import { NzButtonModule } from 'ng-zorro-antd/button';
import { NzCardModule } from 'ng-zorro-antd/card';
import { NzDrawerModule } from 'ng-zorro-antd/drawer';
import { NzEmptyModule } from 'ng-zorro-antd/empty';
import { NzInputModule } from 'ng-zorro-antd/input';
import { NzSelectModule } from 'ng-zorro-antd/select';
import { NzTableModule } from 'ng-zorro-antd/table';
import { NzTabsModule } from 'ng-zorro-antd/tabs';
import { NzTagModule } from 'ng-zorro-antd/tag';
import {
  QMC_CRITICALITIES,
  QMC_NODE_TYPES,
  QMC_OPERATIONAL_STATUSES,
  QmcApiService,
  QmcAssetHistory,
  QmcAssetProfilePayload,
  QmcConditionReading,
  QmcConditionRule,
  QmcCriticality,
  QmcFilters,
  QmcNodeType,
  QmcOperationalStatus,
  QmcPageMeta,
  QmcPlantAsset,
} from '@core';
import { PageHeaderComponent, TranslatePipe } from '@shared';
import { QmcNotifier } from './qmc-notifier';
import { QMC_PAGE_SIZE } from './qmc.stores';
import {
  attempt,
  colorOf,
  CONDITION_COLORS,
  CRITICALITY_COLORS,
  numberOrNull,
  OPERATIONAL_COLORS,
  qmcErrorText,
  qmcLabel,
  textOrNull,
  uuidOrNull,
  WO_STATUS_COLORS,
} from './qmc.util';

/** A node of the asset hierarchy flattened with its depth, so the tree renders without recursion. */
export interface QmcAssetRow {
  asset: QmcPlantAsset;
  depth: number;
}

/** The hierarchy site / line / machine / sub-assembly as a flat list in display order. */
export function flattenAssets(assets: readonly QmcPlantAsset[], depth = 0): QmcAssetRow[] {
  return assets.flatMap((asset) => [
    { asset, depth },
    ...flattenAssets(asset.children ?? [], depth + 1),
  ]);
}

type ViewMode = 'tree' | 'list';

/** Plant assets: tree or list with criticality and operational status, and the drawer with the profile, the meters, the condition readings and the history. */
@Component({
  selector: 'app-qmc-assets',
  imports: [
    FormsModule,
    ReactiveFormsModule,
    NzAlertModule,
    NzButtonModule,
    NzCardModule,
    NzDrawerModule,
    NzEmptyModule,
    NzInputModule,
    NzSelectModule,
    NzTableModule,
    NzTabsModule,
    NzTagModule,
    PageHeaderComponent,
    TranslatePipe,
  ],
  styleUrl: './qmc.scss',
  template: `
    <app-page-header
      [title]="'PAGE_TITLE.QMC_ASSETS' | translate"
      [subtitle]="'QMC.UI.assets.subtitle' | translate"
    ></app-page-header>

    <div class="toolbar">
      <div
        class="inline-row"
        role="group"
        [attr.aria-label]="'QMC.UI.common.view' | translate"
        data-test="view-toggle"
      >
        <button
          nz-button
          type="button"
          data-test="view-tree"
          [nzType]="view() === 'tree' ? 'primary' : 'default'"
          [attr.aria-pressed]="view() === 'tree'"
          (click)="setView('tree')"
        >
          {{ 'QMC.UI.assets.viewTree' | translate }}
        </button>
        <button
          nz-button
          type="button"
          data-test="view-list"
          [nzType]="view() === 'list' ? 'primary' : 'default'"
          [attr.aria-pressed]="view() === 'list'"
          (click)="setView('list')"
        >
          {{ 'QMC.UI.assets.viewList' | translate }}
        </button>
      </div>
      <label class="field">
        <span>{{ 'QMC.UI.common.search' | translate }}</span>
        <input
          nz-input
          [ngModel]="filters().q ?? ''"
          (ngModelChange)="applyFilters({ q: $event })"
        />
      </label>
      <label class="field">
        <span>{{ 'QMC.UI.assets.criticality' | translate }}</span>
        <nz-select
          nzAllowClear
          [ngModel]="filters().criticality ?? null"
          (ngModelChange)="applyFilters({ criticality: $event })"
          [nzPlaceHolder]="'QMC.UI.common.all' | translate"
        >
          @for (criticality of criticalities; track criticality) {
            <nz-option
              [nzValue]="criticality"
              [nzLabel]="label('CRITICALITY', criticality) | translate"
            ></nz-option>
          }
        </nz-select>
      </label>
      <label class="field">
        <span>{{ 'QMC.UI.assets.operationalStatus' | translate }}</span>
        <nz-select
          nzAllowClear
          [ngModel]="filters().status ?? null"
          (ngModelChange)="applyFilters({ status: $event })"
          [nzPlaceHolder]="'QMC.UI.common.all' | translate"
        >
          @for (status of operationalStatuses; track status) {
            <nz-option
              [nzValue]="status"
              [nzLabel]="label('OPERATIONAL_STATUS', status) | translate"
            ></nz-option>
          }
        </nz-select>
      </label>
    </div>

    @if (error() !== null) {
      <nz-alert
        class="feedback"
        data-test="load-error"
        nzType="error"
        nzShowIcon
        [nzMessage]="error() || ('QMC.UI.common.error' | translate)"
      ></nz-alert>
    }

    <nz-card [nzLoading]="loading()">
      @if (view() === 'tree') {
        <ul class="asset-tree" data-test="asset-tree">
          @for (row of treeRows(); track row.asset.asset_id) {
            <li class="asset-node" [style.padding-left.px]="row.depth * 24">
              <strong>{{ row.asset.code }}</strong>
              <span>{{ row.asset.name }}</span>
              <nz-tag>{{ label('NODE_TYPE', row.asset.node_type) | translate }}</nz-tag>
              <nz-tag [nzColor]="criticalityColor(row.asset.criticality)">{{
                label('CRITICALITY', row.asset.criticality) | translate
              }}</nz-tag>
              <nz-tag [nzColor]="operationalColor(row.asset.operational_status)">{{
                label('OPERATIONAL_STATUS', row.asset.operational_status) | translate
              }}</nz-tag>
              @if (row.asset.open_work_orders > 0) {
                <nz-tag nzColor="orange"
                  >{{ row.asset.open_work_orders }}
                  {{ 'QMC.UI.assets.openWorkOrders' | translate }}</nz-tag
                >
              }
              <button nz-button nzType="link" data-test="open-asset" (click)="openAsset(row.asset)">
                {{ 'QMC.UI.common.open' | translate }}
              </button>
            </li>
          }
        </ul>
        @if (!loading() && treeRows().length === 0 && error() === null) {
          <nz-empty
            data-test="empty"
            [nzNotFoundContent]="'QMC.UI.assets.empty' | translate"
          ></nz-empty>
        }
      } @else {
        <nz-table
          #table
          [nzData]="assets()"
          nzSize="small"
          [nzFrontPagination]="false"
          [nzTotal]="meta()?.total ?? 0"
          [nzPageIndex]="meta()?.current_page ?? 1"
          [nzPageSize]="pageSize"
          (nzPageIndexChange)="onPageChange($event)"
        >
          <thead>
            <tr>
              <th>{{ 'QMC.UI.common.code' | translate }}</th>
              <th>{{ 'QMC.UI.common.name' | translate }}</th>
              <th>{{ 'QMC.UI.assets.type' | translate }}</th>
              <th>{{ 'QMC.UI.assets.criticality' | translate }}</th>
              <th>{{ 'QMC.UI.assets.operationalStatus' | translate }}</th>
              <th class="num">{{ 'QMC.UI.assets.hours' | translate }}</th>
              <th class="num">{{ 'QMC.UI.assets.openWorkOrders' | translate }}</th>
              <th></th>
            </tr>
          </thead>
          <tbody>
            @for (row of table.data; track row.asset_id) {
              <tr>
                <td>{{ row.code }}</td>
                <td>{{ row.name }}</td>
                <td>{{ label('NODE_TYPE', row.node_type) | translate }}</td>
                <td>
                  <nz-tag [nzColor]="criticalityColor(row.criticality)">{{
                    label('CRITICALITY', row.criticality) | translate
                  }}</nz-tag>
                </td>
                <td>
                  <nz-tag [nzColor]="operationalColor(row.operational_status)">{{
                    label('OPERATIONAL_STATUS', row.operational_status) | translate
                  }}</nz-tag>
                </td>
                <td class="num">{{ row.operating_hours }}</td>
                <td class="num">{{ row.open_work_orders }}</td>
                <td>
                  <button nz-button nzType="link" data-test="open-asset" (click)="openAsset(row)">
                    {{ 'QMC.UI.common.open' | translate }}
                  </button>
                </td>
              </tr>
            }
          </tbody>
        </nz-table>
        @if (!loading() && assets().length === 0 && error() === null) {
          <nz-empty
            data-test="empty"
            [nzNotFoundContent]="'QMC.UI.assets.empty' | translate"
          ></nz-empty>
        }
      }
    </nz-card>

    <nz-drawer
      [nzVisible]="selected() !== null"
      [nzWidth]="860"
      [nzTitle]="drawerTitle()"
      (nzOnClose)="closeDrawer()"
    >
      <ng-container *nzDrawerContent>
        @if (selected(); as asset) {
          @if (drawerError() !== null) {
            <nz-alert
              class="feedback"
              data-test="drawer-error"
              nzType="error"
              nzShowIcon
              nzCloseable
              [nzMessage]="drawerError() || ('QMC.UI.common.error' | translate)"
              (nzOnClose)="drawerError.set(null)"
            ></nz-alert>
          }
          <nz-tabs>
            <nz-tab [nzTitle]="'QMC.UI.assets.profile' | translate">
              <form
                class="stack"
                [formGroup]="profileForm"
                (ngSubmit)="saveProfile()"
                data-test="profile-form"
              >
                <div class="form-grid">
                  <label class="field">
                    <span>{{ 'QMC.UI.assets.criticality' | translate }}</span>
                    <nz-select formControlName="criticality">
                      @for (criticality of criticalities; track criticality) {
                        <nz-option
                          [nzValue]="criticality"
                          [nzLabel]="label('CRITICALITY', criticality) | translate"
                        ></nz-option>
                      }
                    </nz-select>
                  </label>
                  <label class="field">
                    <span>{{ 'QMC.UI.assets.operationalStatus' | translate }}</span>
                    <nz-select formControlName="operational_status">
                      @for (status of operationalStatuses; track status) {
                        <nz-option
                          [nzValue]="status"
                          [nzLabel]="label('OPERATIONAL_STATUS', status) | translate"
                        ></nz-option>
                      }
                    </nz-select>
                  </label>
                  <label class="field">
                    <span>{{ 'QMC.UI.assets.type' | translate }}</span>
                    <nz-select formControlName="node_type">
                      @for (type of nodeTypes; track type) {
                        <nz-option
                          [nzValue]="type"
                          [nzLabel]="label('NODE_TYPE', type) | translate"
                        ></nz-option>
                      }
                    </nz-select>
                  </label>
                  <label class="field">
                    <span>{{ 'QMC.UI.assets.manufacturer' | translate }}</span>
                    <input nz-input formControlName="manufacturer" maxlength="160" />
                  </label>
                  <label class="field">
                    <span>{{ 'QMC.UI.assets.model' | translate }}</span>
                    <input nz-input formControlName="model" maxlength="160" />
                  </label>
                  <label class="field">
                    <span>{{ 'QMC.UI.assets.hoursMeterCode' | translate }}</span>
                    <input nz-input formControlName="hours_meter_code" maxlength="40" />
                    @if (profileForm.controls.hours_meter_code.invalid) {
                      <span class="error-text">{{
                        'QMC.UI.assets.meterCodeInvalid' | translate
                      }}</span>
                    }
                  </label>
                </div>
                <h4>{{ 'QMC.UI.assets.spareParts' | translate }}</h4>
                <div formArrayName="spare_parts">
                  @for (
                    part of profileForm.controls.spare_parts.controls;
                    track part;
                    let i = $index
                  ) {
                    <div class="inline-row" [formGroupName]="i">
                      <label class="field">
                        <span>{{ 'QMC.UI.assets.productId' | translate }}</span>
                        <input nz-input formControlName="product_id" maxlength="36" />
                      </label>
                      <label class="field">
                        <span>{{ 'QMC.UI.common.quantity' | translate }}</span>
                        <input
                          nz-input
                          type="number"
                          min="0"
                          step="any"
                          formControlName="quantity"
                        />
                      </label>
                      <label class="field">
                        <span>{{ 'QMC.UI.common.notes' | translate }}</span>
                        <input nz-input formControlName="notes" maxlength="500" />
                      </label>
                      <button
                        nz-button
                        nzType="link"
                        nzDanger
                        type="button"
                        (click)="profileForm.controls.spare_parts.removeAt(i)"
                      >
                        {{ 'QMC.UI.common.remove' | translate }}
                      </button>
                    </div>
                  }
                </div>
                <div class="inline-row">
                  <button nz-button type="button" (click)="addSparePart()">
                    {{ 'QMC.UI.assets.addSparePart' | translate }}
                  </button>
                  <button
                    nz-button
                    nzType="primary"
                    type="submit"
                    data-test="save-profile"
                    [nzLoading]="saving()"
                    [disabled]="profileForm.invalid || saving()"
                  >
                    {{ 'QMC.UI.common.save' | translate }}
                  </button>
                </div>
              </form>
            </nz-tab>

            <nz-tab [nzTitle]="'QMC.UI.assets.meters' | translate">
              <p>
                {{ 'QMC.UI.assets.hours' | translate }}:
                <strong>{{ asset.operating_hours }}</strong> ({{ asset.hours_meter_code }}) -
                {{ 'QMC.UI.assets.cycles' | translate }}: <strong>{{ asset.cycle_count }}</strong>
              </p>
              <form
                class="panel stack"
                [formGroup]="meterForm"
                (ngSubmit)="saveMeter()"
                data-test="meter-form"
              >
                <div class="form-grid">
                  <label class="field">
                    <span>{{ 'QMC.UI.assets.hours' | translate }}</span>
                    <input
                      nz-input
                      type="number"
                      min="0"
                      step="any"
                      formControlName="operating_hours"
                      data-test="meter-hours"
                    />
                  </label>
                  <label class="field">
                    <span>{{ 'QMC.UI.assets.cycles' | translate }}</span>
                    <input nz-input type="number" min="0" step="1" formControlName="cycle_count" />
                  </label>
                  <label class="field">
                    <span>{{ 'QMC.UI.common.date' | translate }}</span>
                    <input nz-input type="date" formControlName="read_at" />
                  </label>
                  <label class="field">
                    <span>{{ 'QMC.UI.common.notes' | translate }}</span>
                    <input nz-input formControlName="notes" maxlength="500" />
                  </label>
                </div>
                @if (meterForm.hasError('meterRequired') && meterForm.touched) {
                  <p class="error-text">{{ 'QMC.UI.assets.meterRequired' | translate }}</p>
                }
                <div class="inline-row">
                  <button
                    nz-button
                    nzType="primary"
                    type="submit"
                    data-test="save-meter"
                    [nzLoading]="saving()"
                    [disabled]="meterForm.invalid || saving()"
                  >
                    {{ 'QMC.UI.assets.recordMeter' | translate }}
                  </button>
                </div>
              </form>
              <nz-table
                [nzData]="history()?.meter_readings ?? []"
                nzSize="small"
                [nzShowPagination]="false"
              >
                <thead>
                  <tr>
                    <th>{{ 'QMC.UI.common.date' | translate }}</th>
                    <th>{{ 'QMC.UI.assets.meter' | translate }}</th>
                    <th class="num">{{ 'QMC.UI.assets.value' | translate }}</th>
                    <th>{{ 'QMC.UI.assets.source' | translate }}</th>
                  </tr>
                </thead>
                <tbody>
                  @for (reading of history()?.meter_readings ?? []; track reading.id) {
                    <tr>
                      <td>{{ reading.read_at ?? '-' }}</td>
                      <td>{{ reading.meter_code }}</td>
                      <td class="num">{{ reading.reading_value ?? '-' }}</td>
                      <td>{{ reading.source ?? '-' }}</td>
                    </tr>
                  }
                </tbody>
              </nz-table>
            </nz-tab>

            <nz-tab [nzTitle]="'QMC.UI.assets.readings' | translate">
              <form
                class="panel stack"
                [formGroup]="readingForm"
                (ngSubmit)="saveReading()"
                data-test="reading-form"
              >
                <div class="form-grid">
                  <label class="field">
                    <span>{{ 'QMC.UI.assets.rule' | translate }} *</span>
                    <nz-select
                      formControlName="rule_id"
                      [nzPlaceHolder]="'QMC.UI.assets.selectRule' | translate"
                    >
                      @for (rule of rules(); track rule.id) {
                        <nz-option
                          [nzValue]="rule.id"
                          [nzLabel]="rule.name + ' (' + rule.parameter_code + ')'"
                        ></nz-option>
                      }
                    </nz-select>
                  </label>
                  <label class="field">
                    <span>{{ 'QMC.UI.assets.value' | translate }} *</span>
                    <input
                      nz-input
                      type="number"
                      step="any"
                      formControlName="value"
                      data-test="reading-value"
                    />
                  </label>
                </div>
                @if (rules().length === 0) {
                  <p class="hint">{{ 'QMC.UI.assets.noRules' | translate }}</p>
                }
                <div class="inline-row">
                  <button
                    nz-button
                    nzType="primary"
                    type="submit"
                    data-test="save-reading"
                    [nzLoading]="saving()"
                    [disabled]="readingForm.invalid || saving()"
                  >
                    {{ 'QMC.UI.assets.recordReading' | translate }}
                  </button>
                </div>
              </form>
              <nz-table
                [nzData]="readings()"
                nzSize="small"
                [nzShowPagination]="false"
                data-test="readings"
              >
                <thead>
                  <tr>
                    <th>{{ 'QMC.UI.common.date' | translate }}</th>
                    <th>{{ 'QMC.UI.assets.rule' | translate }}</th>
                    <th class="num">{{ 'QMC.UI.assets.value' | translate }}</th>
                    <th>{{ 'QMC.UI.common.status' | translate }}</th>
                  </tr>
                </thead>
                <tbody>
                  @for (reading of readings(); track reading.id) {
                    <tr>
                      <td>{{ reading.read_at ?? '-' }}</td>
                      <td>{{ reading.rule_name ?? reading.parameter_code ?? '-' }}</td>
                      <td class="num">{{ reading.value ?? '-' }} {{ reading.unit ?? '' }}</td>
                      <td>
                        <nz-tag [nzColor]="conditionColor(reading.status)">{{
                          label('READING_STATUS', reading.status) | translate
                        }}</nz-tag>
                      </td>
                    </tr>
                  }
                </tbody>
              </nz-table>
            </nz-tab>

            <nz-tab [nzTitle]="'QMC.UI.assets.plans' | translate">
              <nz-table
                [nzData]="history()?.plans ?? []"
                nzSize="small"
                [nzShowPagination]="false"
                data-test="history-plans"
              >
                <thead>
                  <tr>
                    <th>{{ 'QMC.UI.common.name' | translate }}</th>
                    <th>{{ 'QMC.UI.plansCmms.trigger' | translate }}</th>
                    <th>{{ 'QMC.UI.plansCmms.nextDue' | translate }}</th>
                    <th>{{ 'QMC.UI.common.status' | translate }}</th>
                  </tr>
                </thead>
                <tbody>
                  @for (plan of history()?.plans ?? []; track plan.id) {
                    <tr>
                      <td>{{ plan.name }}</td>
                      <td>{{ label('TRIGGER_TYPE', plan.trigger_type) | translate }}</td>
                      <td>{{ plan.next_due_date ?? plan.next_due_meter ?? '-' }}</td>
                      <td>
                        @if (plan.is_due) {
                          <nz-tag nzColor="red">{{ 'QMC.UI.plansCmms.due' | translate }}</nz-tag>
                        }
                      </td>
                    </tr>
                  }
                </tbody>
              </nz-table>
            </nz-tab>

            <nz-tab [nzTitle]="'QMC.UI.assets.workOrders' | translate">
              <nz-table
                [nzData]="history()?.work_orders ?? []"
                nzSize="small"
                [nzShowPagination]="false"
                data-test="history-work-orders"
              >
                <thead>
                  <tr>
                    <th>{{ 'QMC.UI.common.number' | translate }}</th>
                    <th>{{ 'QMC.UI.workOrders.kind' | translate }}</th>
                    <th>{{ 'QMC.UI.common.date' | translate }}</th>
                    <th>{{ 'QMC.UI.common.status' | translate }}</th>
                  </tr>
                </thead>
                <tbody>
                  @for (workOrder of history()?.work_orders ?? []; track workOrder.id) {
                    <tr>
                      <td>{{ workOrder.work_order_number }}</td>
                      <td>{{ label('WO_KIND', workOrder.kind) | translate }}</td>
                      <td>{{ workOrder.scheduled_date ?? '-' }}</td>
                      <td>
                        <nz-tag [nzColor]="workOrderColor(workOrder.status)">{{
                          label('WO_STATUS', workOrder.status) | translate
                        }}</nz-tag>
                      </td>
                    </tr>
                  }
                </tbody>
              </nz-table>
            </nz-tab>
          </nz-tabs>
        }
      </ng-container>
    </nz-drawer>
  `,
})
export class QmcAssetsComponent implements OnInit {
  private readonly api = inject(QmcApiService);
  private readonly notifier = inject(QmcNotifier);
  private readonly fb = inject(NonNullableFormBuilder);

  readonly pageSize = QMC_PAGE_SIZE;
  readonly criticalities = QMC_CRITICALITIES;
  readonly operationalStatuses = QMC_OPERATIONAL_STATUSES;
  readonly nodeTypes = QMC_NODE_TYPES;
  readonly label = qmcLabel;

  readonly view = signal<ViewMode>('tree');
  readonly assets = signal<QmcPlantAsset[]>([]);
  readonly tree = signal<QmcPlantAsset[]>([]);
  readonly meta = signal<QmcPageMeta | null>(null);
  readonly filters = signal<QmcFilters>({ per_page: QMC_PAGE_SIZE, page: 1 });
  readonly loading = signal(false);
  readonly error = signal<string | null>(null);
  readonly saving = signal(false);

  readonly selected = signal<QmcPlantAsset | null>(null);
  readonly history = signal<QmcAssetHistory | null>(null);
  readonly readings = signal<QmcConditionReading[]>([]);
  readonly rules = signal<QmcConditionRule[]>([]);
  readonly drawerError = signal<string | null>(null);

  readonly treeRows = computed(() => flattenAssets(this.tree()));

  readonly profileForm = this.fb.group({
    criticality: ['medium' as QmcCriticality],
    operational_status: ['operational' as QmcOperationalStatus],
    node_type: ['machine' as QmcNodeType],
    manufacturer: [''],
    model: [''],
    hours_meter_code: [
      'hours',
      [Validators.required, Validators.pattern(/^[A-Za-z0-9_.-]+$/), Validators.maxLength(40)],
    ],
    spare_parts: this.fb.array<ReturnType<typeof sparePartGroup>>([]),
  });

  readonly meterForm = this.fb.group(
    {
      operating_hours: this.fb.control<number | null>(null, [Validators.min(0)]),
      cycle_count: this.fb.control<number | null>(null, [Validators.min(0)]),
      read_at: [''],
      notes: [''],
    },
    {
      validators: (group) =>
        numberOrNull(group.get('operating_hours')?.value as number | null) === null &&
        numberOrNull(group.get('cycle_count')?.value as number | null) === null
          ? { meterRequired: true }
          : null,
    },
  );

  readonly readingForm = this.fb.group({
    rule_id: ['', [Validators.required]],
    value: this.fb.control<number | null>(null, [Validators.required]),
  });

  ngOnInit(): void {
    this.load();
  }

  criticalityColor(value: string): string {
    return colorOf(CRITICALITY_COLORS, value);
  }

  operationalColor(value: string): string {
    return colorOf(OPERATIONAL_COLORS, value);
  }

  conditionColor(value: string): string {
    return colorOf(CONDITION_COLORS, value);
  }

  workOrderColor(value: string): string {
    return colorOf(WO_STATUS_COLORS, value);
  }

  drawerTitle(): string {
    const asset = this.selected();
    return asset ? `${asset.code} - ${asset.name}` : '';
  }

  setView(view: ViewMode): void {
    this.view.set(view);
    this.load();
  }

  load(): void {
    this.loading.set(true);
    this.error.set(null);
    const done = (): void => this.loading.set(false);
    const failed = (error: unknown): void => {
      done();
      this.error.set(qmcErrorText(error) ?? '');
    };
    if (this.view() === 'tree') {
      const filters: QmcFilters = { ...this.filters(), per_page: null, page: null };
      this.api.getAssetTree(filters).subscribe({
        next: (tree) => {
          this.tree.set(tree);
          done();
        },
        error: failed,
      });
    } else {
      this.api.listAssets(this.filters()).subscribe({
        next: (page) => {
          this.assets.set(page.items);
          this.meta.set(page.meta);
          done();
        },
        error: failed,
      });
    }
  }

  onPageChange(page: number): void {
    if (page === (this.meta()?.current_page ?? this.filters().page ?? 1)) {
      return;
    }
    this.applyFilters({ page });
  }

  applyFilters(patch: QmcFilters): void {
    this.filters.update((current) => ({
      ...current,
      ...(patch.page === undefined ? { page: 1 } : {}),
      ...patch,
    }));
    this.load();
  }

  // --- Drawer ---

  openAsset(asset: QmcPlantAsset): void {
    this.drawerError.set(null);
    this.history.set(null);
    this.readings.set([]);
    this.rules.set([]);
    this.show(asset);
    this.loadDetail(asset.asset_id);
  }

  private show(asset: QmcPlantAsset): void {
    this.selected.set(asset);
    this.profileForm.controls.spare_parts.clear();
    for (const part of asset.spare_parts ?? []) {
      this.profileForm.controls.spare_parts.push(
        sparePartGroup(this.fb, part.product_id, part.quantity, part.notes ?? ''),
      );
    }
    this.profileForm.patchValue({
      criticality: asset.criticality,
      operational_status: asset.operational_status,
      node_type: asset.node_type,
      manufacturer: asset.manufacturer ?? '',
      model: asset.model ?? '',
      hours_meter_code: asset.hours_meter_code,
    });
    this.meterForm.reset({ operating_hours: null, cycle_count: null, read_at: '', notes: '' });
    this.readingForm.reset({ rule_id: '', value: null });
  }

  private loadDetail(assetId: string): void {
    this.api.getAssetHistory(assetId).subscribe({
      next: (history) => this.history.set(history),
      error: (error: unknown) => this.drawerError.set(qmcErrorText(error) ?? ''),
    });
    this.api.listAssetReadings(assetId, { per_page: 50 }).subscribe({
      next: (page) => this.readings.set(page.items),
      error: (error: unknown) => this.drawerError.set(qmcErrorText(error) ?? ''),
    });
    this.api.listConditionRules({ asset_id: assetId, per_page: 100 }).subscribe({
      next: (page) => this.rules.set(page.items),
      error: () => this.rules.set([]),
    });
  }

  closeDrawer(): void {
    this.selected.set(null);
    this.load();
  }

  addSparePart(): void {
    this.profileForm.controls.spare_parts.push(sparePartGroup(this.fb));
  }

  /** The body of the profile save. */
  profilePayload(): QmcAssetProfilePayload {
    const value = this.profileForm.getRawValue();
    return {
      criticality: value.criticality,
      operational_status: value.operational_status,
      node_type: value.node_type,
      manufacturer: textOrNull(value.manufacturer),
      model: textOrNull(value.model),
      hours_meter_code: value.hours_meter_code.trim(),
      spare_parts: value.spare_parts
        .filter((part) => uuidOrNull(part.product_id) !== null)
        .map((part) => ({
          product_id: part.product_id.trim(),
          quantity: numberOrNull(part.quantity) ?? 0,
          notes: textOrNull(part.notes),
        })),
    };
  }

  async saveProfile(): Promise<void> {
    const asset = this.selected();
    if (asset === null || this.profileForm.invalid) {
      return;
    }
    this.saving.set(true);
    const outcome = await attempt(() =>
      firstValueFrom(this.api.saveAssetProfile(asset.asset_id, this.profilePayload())),
    );
    this.saving.set(false);
    if (this.notifier.outcome(outcome) && outcome.data) {
      this.show(outcome.data);
      this.load();
    } else {
      this.drawerError.set(outcome.error);
    }
  }

  async saveMeter(): Promise<void> {
    const asset = this.selected();
    this.meterForm.markAllAsTouched();
    if (asset === null || this.meterForm.invalid) {
      return;
    }
    const value = this.meterForm.getRawValue();
    this.saving.set(true);
    const outcome = await attempt(() =>
      firstValueFrom(
        this.api.recordMeter(asset.asset_id, {
          operating_hours: numberOrNull(value.operating_hours),
          cycle_count: numberOrNull(value.cycle_count),
          read_at: textOrNull(value.read_at),
          notes: textOrNull(value.notes),
        }),
      ),
    );
    this.saving.set(false);
    if (this.notifier.outcome(outcome) && outcome.data) {
      this.show(outcome.data);
      this.loadDetail(asset.asset_id);
    } else {
      this.drawerError.set(outcome.error);
    }
  }

  async saveReading(): Promise<void> {
    const asset = this.selected();
    const value = this.readingForm.getRawValue();
    if (asset === null || this.readingForm.invalid || value.value === null) {
      return;
    }
    this.saving.set(true);
    const outcome = await attempt(() =>
      firstValueFrom(
        this.api.recordConditionReadings([{ rule_id: value.rule_id, value: Number(value.value) }]),
      ),
    );
    this.saving.set(false);
    if (this.notifier.outcome(outcome)) {
      this.readingForm.reset({ rule_id: value.rule_id, value: null });
      this.loadDetail(asset.asset_id);
    } else {
      this.drawerError.set(outcome.error);
    }
  }
}

/** One spare part of the asset profile. */
function sparePartGroup(fb: NonNullableFormBuilder, productId = '', quantity = 1, notes = '') {
  return fb.group({
    product_id: [productId, [Validators.required, Validators.pattern(/^[0-9a-fA-F-]{36}$/)]],
    quantity: fb.control<number | null>(quantity, [Validators.required, Validators.min(0)]),
    notes: [notes],
  });
}
