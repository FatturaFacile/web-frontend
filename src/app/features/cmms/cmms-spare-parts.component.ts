import { DecimalPipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, inject, OnInit, signal } from '@angular/core';
import {
  FormControl,
  FormsModule,
  NonNullableFormBuilder,
  ReactiveFormsModule,
  Validators,
} from '@angular/forms';
import { NzAlertModule } from 'ng-zorro-antd/alert';
import { NzButtonModule } from 'ng-zorro-antd/button';
import { NzCardModule } from 'ng-zorro-antd/card';
import { NzCheckboxModule } from 'ng-zorro-antd/checkbox';
import { NzInputModule } from 'ng-zorro-antd/input';
import { NzInputNumberModule } from 'ng-zorro-antd/input-number';
import { NzModalModule } from 'ng-zorro-antd/modal';
import { NzPopconfirmModule } from 'ng-zorro-antd/popconfirm';
import { NzSelectModule } from 'ng-zorro-antd/select';
import { NzSpinModule } from 'ng-zorro-antd/spin';
import { NzStatisticModule } from 'ng-zorro-antd/statistic';
import { NzTableModule } from 'ng-zorro-antd/table';
import { NzTabsModule } from 'ng-zorro-antd/tabs';
import { NzTagModule } from 'ng-zorro-antd/tag';
import {
  CMMS_REORDER_STATUSES,
  CMMS_STOCK_HEALTHS,
  CmmsReorderRequest,
  CmmsReorderStatus,
  CmmsSparePart,
  CmmsStockHealth,
} from '@core';
import { PageHeaderComponent, TranslatePipe } from '@shared';
import {
  CmmsAssetSelectComponent,
  CmmsProductSelectComponent,
  CmmsWarehouseSelectComponent,
} from './cmms-selects.component';
import { CmmsSparePartsStore } from './cmms.stores';
import { activeFilters, healthColor, reorderStatusColor } from './cmms.util';

interface Feedback {
  type: 'success' | 'error';
  key: string;
  text: string | null;
  params?: Record<string, number>;
}

/** Critical spare parts of the assets with the stock health, and the reorder requests (approval converts them into a draft purchase requisition). */
@Component({
  selector: 'app-cmms-spare-parts',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    CmmsAssetSelectComponent,
    CmmsProductSelectComponent,
    CmmsWarehouseSelectComponent,
    DecimalPipe,
    FormsModule,
    NzAlertModule,
    NzButtonModule,
    NzCardModule,
    NzCheckboxModule,
    NzInputModule,
    NzInputNumberModule,
    NzModalModule,
    NzPopconfirmModule,
    NzSelectModule,
    NzSpinModule,
    NzStatisticModule,
    NzTableModule,
    NzTabsModule,
    NzTagModule,
    PageHeaderComponent,
    ReactiveFormsModule,
    TranslatePipe,
  ],
  providers: [CmmsSparePartsStore],
  styleUrl: './cmms.scss',
  template: `
    <app-page-header
      [title]="'PAGE_TITLE.CMMS_SPARE_PARTS' | translate"
      [subtitle]="'CMMS.UI.spare_parts_hint' | translate"
    >
      <button
        nz-button
        type="button"
        header-actions
        data-test="evaluate-reorders"
        (click)="evaluate()"
      >
        {{ 'CMMS.UI.evaluate_reorders' | translate }}
      </button>
      <button
        nz-button
        nzType="primary"
        type="button"
        header-actions
        data-test="new-part"
        (click)="openNew()"
      >
        {{ 'CMMS.UI.new_spare_part' | translate }}
      </button>
    </app-page-header>

    @if (feedback(); as notice) {
      <nz-alert
        class="feedback"
        data-test="feedback"
        nzShowIcon
        nzCloseable
        [nzType]="notice.type"
        [nzMessage]="notice.text ?? (notice.key | translate: notice.params ?? {})"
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

    <div class="kpi-grid" data-test="stock-kpis">
      <nz-card nzSize="small" class="danger" data-test="kpi-critical">
        <nz-statistic
          [nzTitle]="'CMMS.V.HEALTH.critical' | translate"
          [nzValue]="store.criticalCount()"
        ></nz-statistic>
      </nz-card>
      <nz-card nzSize="small" class="warn" data-test="kpi-low">
        <nz-statistic
          [nzTitle]="'CMMS.V.HEALTH.low' | translate"
          [nzValue]="store.lowCount()"
        ></nz-statistic>
      </nz-card>
      <nz-card nzSize="small" data-test="kpi-pending">
        <nz-statistic
          [nzTitle]="'CMMS.UI.pending_reorders' | translate"
          [nzValue]="store.pendingCount()"
        ></nz-statistic>
      </nz-card>
    </div>

    <nz-tabs (nzSelectedIndexChange)="onTab($event)">
      <nz-tab [nzTitle]="'CMMS.UI.tab_inventory' | translate">
        <ng-template nz-tab>
          <div class="toolbar">
            <label class="field grow">
              <span>{{ 'CMMS.UI.search' | translate }}</span>
              <input
                nz-input
                data-test="filter-search"
                [(ngModel)]="filterSearch"
                (keyup.enter)="reload(1)"
              />
            </label>
            <label class="field">
              <span>{{ 'CMMS.UI.col_health' | translate }}</span>
              <nz-select nzAllowClear data-test="filter-health" [(ngModel)]="filterHealth">
                @for (value of healths; track value) {
                  <nz-option
                    [nzValue]="value"
                    [nzLabel]="'CMMS.V.HEALTH.' + value | translate"
                  ></nz-option>
                }
              </nz-select>
            </label>
            <div class="field">
              <span>{{ 'CMMS.UI.col_asset' | translate }}</span>
              <app-cmms-asset-select
                testId="filter-asset"
                [value]="filterAsset"
                (valueChange)="filterAsset = $event"
              />
            </div>
            <!-- eslint-disable-next-line @angular-eslint/template/label-has-associated-control -->
            <label nz-checkbox data-test="filter-critical" [(ngModel)]="filterCritical">{{
              'CMMS.UI.only_critical' | translate
            }}</label>
            <button nz-button type="button" data-test="apply" (click)="reload(1)">
              {{ 'CMMS.UI.search' | translate }}
            </button>
          </div>
          <nz-spin [nzSpinning]="store.loading()">
            <nz-table
              nzSize="small"
              data-test="parts-table"
              [nzData]="store.items()"
              [nzFrontPagination]="false"
              [nzTotal]="store.meta()?.total ?? store.items().length"
              [nzPageIndex]="store.meta()?.current_page ?? 1"
              [nzPageSize]="store.meta()?.per_page ?? 25"
              [nzNoResult]="'CMMS.UI.empty' | translate"
              (nzPageIndexChange)="reload($event)"
            >
              <thead>
                <tr>
                  <th>{{ 'CMMS.UI.col_product' | translate }}</th>
                  <th>{{ 'CMMS.UI.col_asset' | translate }}</th>
                  <th class="num">{{ 'CMMS.UI.on_hand' | translate }}</th>
                  <th class="num">{{ 'CMMS.UI.reorder_point' | translate }}</th>
                  <th class="num">{{ 'CMMS.UI.safety_stock' | translate }}</th>
                  <th class="num">{{ 'CMMS.UI.lead_time_days' | translate }}</th>
                  <th>{{ 'CMMS.UI.col_health' | translate }}</th>
                  <th>{{ 'CMMS.UI.col_actions' | translate }}</th>
                </tr>
              </thead>
              <tbody>
                @for (part of store.items(); track part.id) {
                  <tr [attr.data-test]="'part-' + part.id">
                    <td>
                      {{ part.product?.sku }} — {{ part.product?.name }}
                      @if (part.is_critical) {
                        <nz-tag nzColor="red">{{ 'CMMS.UI.is_critical' | translate }}</nz-tag>
                      }
                    </td>
                    <td>{{ part.asset?.code }} {{ part.asset?.name }}</td>
                    <td class="num">{{ part.on_hand | number: '1.0-3' }}</td>
                    <td class="num">{{ part.reorder_point ?? '—' }}</td>
                    <td class="num">{{ part.safety_stock ?? '—' }}</td>
                    <td class="num">{{ part.lead_time_days ?? '—' }}</td>
                    <td>
                      <nz-tag [nzColor]="healthColor(part.health)" data-test="health">{{
                        'CMMS.V.HEALTH.' + part.health | translate
                      }}</nz-tag>
                    </td>
                    <td class="row-actions">
                      <button
                        nz-button
                        nzSize="small"
                        type="button"
                        data-test="request-reorder"
                        (click)="requestReorder(part)"
                      >
                        {{ 'CMMS.UI.request_reorder' | translate }}
                      </button>
                      <button
                        nz-button
                        nzSize="small"
                        type="button"
                        data-test="edit"
                        (click)="openEdit(part)"
                      >
                        {{ 'CMMS.UI.edit' | translate }}
                      </button>
                      <button
                        nz-button
                        nzSize="small"
                        nzDanger
                        type="button"
                        data-test="delete"
                        nz-popconfirm
                        [nzPopconfirmTitle]="'CMMS.UI.delete_confirm' | translate"
                        (nzOnConfirm)="remove(part)"
                      >
                        {{ 'CMMS.UI.delete' | translate }}
                      </button>
                    </td>
                  </tr>
                }
              </tbody>
            </nz-table>
          </nz-spin>
        </ng-template>
      </nz-tab>

      <nz-tab [nzTitle]="'CMMS.UI.tab_reorders' | translate">
        <ng-template nz-tab>
          <div class="toolbar">
            <label class="field">
              <span>{{ 'CMMS.UI.col_status' | translate }}</span>
              <nz-select
                nzAllowClear
                data-test="filter-reorder-status"
                [(ngModel)]="filterReorderStatus"
                (ngModelChange)="reloadReorders()"
              >
                @for (value of reorderStatuses; track value) {
                  <nz-option
                    [nzValue]="value"
                    [nzLabel]="'CMMS.V.REORDER_STATUS.' + value | translate"
                  ></nz-option>
                }
              </nz-select>
            </label>
          </div>
          <nz-table
            nzSize="small"
            data-test="reorders-table"
            [nzData]="store.reorders()"
            [nzShowPagination]="false"
            [nzNoResult]="'CMMS.UI.empty' | translate"
          >
            <thead>
              <tr>
                <th>{{ 'CMMS.UI.col_number' | translate }}</th>
                <th>{{ 'CMMS.UI.col_product' | translate }}</th>
                <th class="num">{{ 'CMMS.UI.col_qty' | translate }}</th>
                <th>{{ 'CMMS.UI.reorder_trigger' | translate }}</th>
                <th>{{ 'CMMS.UI.col_status' | translate }}</th>
                <th>{{ 'CMMS.UI.col_actions' | translate }}</th>
              </tr>
            </thead>
            <tbody>
              @for (request of store.reorders(); track request.id) {
                <tr [attr.data-test]="'reorder-' + request.id">
                  <td>{{ request.number }}</td>
                  <td>{{ request.product?.sku }} — {{ request.product?.name }}</td>
                  <td class="num">{{ request.quantity | number: '1.0-3' }}</td>
                  <td>{{ 'CMMS.V.REORDER_TRIGGER.' + request.trigger | translate }}</td>
                  <td>
                    <nz-tag [nzColor]="reorderStatusColor(request.status)">{{
                      'CMMS.V.REORDER_STATUS.' + request.status | translate
                    }}</nz-tag>
                  </td>
                  <td class="row-actions">
                    @if (request.status === 'pending') {
                      <button
                        nz-button
                        nzType="primary"
                        nzSize="small"
                        type="button"
                        data-test="approve"
                        (click)="approve(request)"
                      >
                        {{ 'CMMS.UI.approve_convert' | translate }}
                      </button>
                      <button
                        nz-button
                        nzDanger
                        nzSize="small"
                        type="button"
                        data-test="reject"
                        (click)="beginReject(request)"
                      >
                        {{ 'CMMS.UI.reject' | translate }}
                      </button>
                    }
                  </td>
                </tr>
              }
            </tbody>
          </nz-table>
        </ng-template>
      </nz-tab>
    </nz-tabs>

    <nz-modal
      nzWidth="680px"
      [nzVisible]="formOpen()"
      [nzTitle]="(editing() ? 'CMMS.UI.edit_spare_part' : 'CMMS.UI.new_spare_part') | translate"
      [nzOkText]="'CMMS.UI.save' | translate"
      [nzCancelText]="'CMMS.UI.cancel' | translate"
      [nzOkDisabled]="form.invalid"
      (nzOnOk)="save()"
      (nzOnCancel)="formOpen.set(false)"
    >
      <ng-container *nzModalContent>
        @if (modalError(); as text) {
          <nz-alert
            class="feedback"
            data-test="part-error"
            nzType="error"
            nzShowIcon
            [nzMessage]="text | translate"
          ></nz-alert>
        }
        <form class="form-grid" [formGroup]="form" data-test="part-form">
          <div class="field">
            <span>{{ 'CMMS.UI.col_asset' | translate }}</span>
            <app-cmms-asset-select
              testId="part-asset"
              [value]="form.controls.asset_id.value"
              (valueChange)="form.controls.asset_id.setValue($event ?? '')"
            />
          </div>
          <div class="field">
            <span>{{ 'CMMS.UI.col_product' | translate }}</span>
            <app-cmms-product-select
              testId="part-product"
              [value]="form.controls.product_id.value"
              (valueChange)="form.controls.product_id.setValue($event ?? '')"
            />
          </div>
          <div class="field">
            <span>{{ 'CMMS.UI.warehouse' | translate }}</span>
            <app-cmms-warehouse-select
              testId="part-warehouse"
              [value]="form.controls.warehouse_id.value"
              (valueChange)="form.controls.warehouse_id.setValue($event)"
            />
          </div>
          <label class="field">
            <span>{{ 'CMMS.UI.recommended_quantity' | translate }}</span>
            <nz-input-number formControlName="recommended_quantity" [nzMin]="0" />
          </label>
          <label class="field">
            <span>{{ 'CMMS.UI.lead_time_days' | translate }}</span>
            <nz-input-number formControlName="lead_time_days" [nzMin]="0" />
          </label>
          <label class="field">
            <span>{{ 'CMMS.UI.reorder_point' | translate }}</span>
            <nz-input-number
              formControlName="reorder_point"
              [nzMin]="0"
              data-test="part-reorder-point"
            />
          </label>
          <label class="field">
            <span>{{ 'CMMS.UI.min_stock' | translate }}</span>
            <nz-input-number formControlName="min_stock" [nzMin]="0" />
          </label>
          <label class="field">
            <span>{{ 'CMMS.UI.safety_stock' | translate }}</span>
            <nz-input-number formControlName="safety_stock" [nzMin]="0" />
          </label>
          <label class="field">
            <span>{{ 'CMMS.UI.reorder_quantity' | translate }}</span>
            <nz-input-number formControlName="reorder_quantity" [nzMin]="0" />
          </label>
          <!-- eslint-disable-next-line @angular-eslint/template/label-has-associated-control -->
          <label class="field wide" nz-checkbox formControlName="is_critical">{{
            'CMMS.UI.is_critical' | translate
          }}</label>
        </form>
      </ng-container>
    </nz-modal>

    <nz-modal
      [nzVisible]="rejecting() !== null"
      [nzTitle]="'CMMS.UI.reject' | translate"
      [nzOkText]="'CMMS.UI.reject' | translate"
      [nzCancelText]="'CMMS.UI.cancel' | translate"
      [nzOkDisabled]="rejectReason().trim() === ''"
      (nzOnOk)="confirmReject()"
      (nzOnCancel)="rejecting.set(null)"
    >
      <ng-container *nzModalContent>
        <label class="field">
          <span>{{ 'CMMS.UI.reject_reason' | translate }}</span>
          <textarea
            nz-input
            rows="3"
            data-test="reject-reason"
            [ngModel]="rejectReason()"
            (ngModelChange)="rejectReason.set($event)"
          ></textarea>
        </label>
      </ng-container>
    </nz-modal>
  `,
})
export class CmmsSparePartsComponent implements OnInit {
  protected readonly store = inject(CmmsSparePartsStore);
  private readonly fb = inject(NonNullableFormBuilder);

  protected readonly healths = CMMS_STOCK_HEALTHS;
  protected readonly reorderStatuses = CMMS_REORDER_STATUSES;
  protected readonly healthColor = healthColor;
  protected readonly reorderStatusColor = reorderStatusColor;

  protected filterSearch = '';
  protected filterHealth: CmmsStockHealth | null = null;
  protected filterAsset: string | null = null;
  protected filterCritical = false;
  protected filterReorderStatus: CmmsReorderStatus | null = null;

  protected readonly feedback = signal<Feedback | null>(null);
  protected readonly formOpen = signal(false);
  protected readonly editing = signal<CmmsSparePart | null>(null);
  protected readonly modalError = signal<string | null>(null);
  protected readonly rejecting = signal<CmmsReorderRequest | null>(null);
  protected readonly rejectReason = signal('');

  protected readonly form = this.fb.group({
    asset_id: ['', Validators.required],
    product_id: ['', Validators.required],
    warehouse_id: new FormControl<string | null>(null),
    is_critical: [true],
    recommended_quantity: [1],
    lead_time_days: new FormControl<number | null>(null),
    reorder_point: new FormControl<number | null>(null),
    min_stock: new FormControl<number | null>(null),
    safety_stock: new FormControl<number | null>(null),
    reorder_quantity: new FormControl<number | null>(null),
  });

  ngOnInit(): void {
    void this.reload(1);
    void this.reloadReorders();
  }

  protected reload(page = 1): Promise<void> {
    return this.store.load(
      activeFilters({
        search: this.filterSearch.trim(),
        health: this.filterHealth ?? undefined,
        asset_id: this.filterAsset ?? undefined,
        is_critical: this.filterCritical ? true : undefined,
        page,
      }),
    );
  }

  protected reloadReorders(): Promise<void> {
    return this.store.loadReorders(
      activeFilters({ status: this.filterReorderStatus ?? undefined }),
    );
  }

  protected onTab(index: number): void {
    if (index === 1) {
      void this.reloadReorders();
    }
  }

  protected openNew(): void {
    this.editing.set(null);
    this.modalError.set(null);
    this.form.reset({ is_critical: true, recommended_quantity: 1 });
    this.formOpen.set(true);
  }

  protected openEdit(part: CmmsSparePart): void {
    this.editing.set(part);
    this.modalError.set(null);
    this.form.reset({
      asset_id: part.asset_id,
      product_id: part.product_id,
      warehouse_id: part.warehouse_id,
      is_critical: part.is_critical,
      recommended_quantity: part.recommended_quantity,
      lead_time_days: part.lead_time_days,
      reorder_point: part.reorder_point,
      min_stock: part.min_stock,
      safety_stock: part.safety_stock,
      reorder_quantity: part.reorder_quantity,
    });
    this.formOpen.set(true);
  }

  protected async save(): Promise<void> {
    const outcome = await this.store.save(this.form.getRawValue(), this.editing()?.id ?? null);

    if (!outcome.ok) {
      this.modalError.set(outcome.problem?.detail ?? 'CMMS.UI.save_error');
      return;
    }

    this.formOpen.set(false);
    this.feedback.set({ type: 'success', key: 'CMMS.UI.saved', text: null });
    void this.reload(this.store.filters().page ?? 1);
  }

  protected async remove(part: CmmsSparePart): Promise<void> {
    const outcome = await this.store.remove(part.id);
    this.notify(outcome.ok, 'CMMS.UI.deleted', outcome.problem?.detail ?? null);
  }

  protected async requestReorder(part: CmmsSparePart): Promise<void> {
    const quantity = part.reorder_quantity ?? part.recommended_quantity;
    const outcome = await this.store.requestReorder(part.id, quantity);
    this.notify(outcome.ok, 'CMMS.UI.reorder_requested', outcome.problem?.detail ?? null);
  }

  protected async approve(request: CmmsReorderRequest): Promise<void> {
    const outcome = await this.store.approve(request.id, true);
    this.notify(outcome.ok, 'CMMS.UI.reorder_converted', outcome.problem?.detail ?? null);
  }

  protected beginReject(request: CmmsReorderRequest): void {
    this.rejectReason.set('');
    this.rejecting.set(request);
  }

  protected async confirmReject(): Promise<void> {
    const request = this.rejecting();
    if (request === null) {
      return;
    }
    const outcome = await this.store.reject(request.id, this.rejectReason().trim());
    this.rejecting.set(null);
    this.notify(outcome.ok, 'CMMS.UI.reorder_rejected', outcome.problem?.detail ?? null);
  }

  protected async evaluate(): Promise<void> {
    const outcome = await this.store.evaluate();
    this.feedback.set(
      outcome.ok
        ? {
            type: 'success',
            key: 'CMMS.UI.reorders_evaluated',
            text: null,
            params: { count: outcome.value ?? 0 },
          }
        : { type: 'error', key: 'CMMS.UI.save_error', text: outcome.problem?.detail ?? null },
    );
  }

  private notify(ok: boolean, successKey: string, detail: string | null): void {
    this.feedback.set(
      ok
        ? { type: 'success', key: successKey, text: null }
        : { type: 'error', key: 'CMMS.UI.save_error', text: detail },
    );
  }
}
