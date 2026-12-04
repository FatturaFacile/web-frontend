import { Component, DestroyRef, inject, OnInit, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { NonNullableFormBuilder, ReactiveFormsModule } from '@angular/forms';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { GoodsReceivingApiService } from '@data-access/goods-receiving/goods-receiving-api.service';
import {
  GoodsReceipt,
  GR_PACKAGE_CONDITIONS,
  GR_STATUSES,
  GrListQuery,
  GrLookupOption,
  GrPackageCondition,
  GrStatus,
} from '@domain/goods-receiving/goods-receiving.models';
import { DateFormatPipe, downloadBlob, PageHeaderComponent, TranslatePipe } from '@shared';
import { toIsoDate } from '@shared/utils/iso-date';
import { NzButtonModule } from 'ng-zorro-antd/button';
import { NzDatePickerModule } from 'ng-zorro-antd/date-picker';
import { NzIconModule } from 'ng-zorro-antd/icon';
import { NzInputModule } from 'ng-zorro-antd/input';
import { NzMessageService } from 'ng-zorro-antd/message';
import { NzPopconfirmModule } from 'ng-zorro-antd/popconfirm';
import { NzSelectModule } from 'ng-zorro-antd/select';
import { NzTableModule } from 'ng-zorro-antd/table';
import { NzTagModule } from 'ng-zorro-antd/tag';
import { I18nService } from '@core';
import { packageKey, postNotice, STATUS_COLORS, statusKey } from './goods-receiving.labels';
import { GoodsReceivingStore } from './goods-receiving.store';
import { GrProblemAlertComponent } from './gr-problem-alert.component';

export const GR_PAGE_SIZE = 25;

/** The goods receipts with their filters (kept in the query string), status tags and the quick actions the abilities allow. */
@Component({
  selector: 'app-gr-list-page',
  imports: [
    DateFormatPipe,
    GrProblemAlertComponent,
    NzButtonModule,
    NzDatePickerModule,
    NzIconModule,
    NzInputModule,
    NzPopconfirmModule,
    NzSelectModule,
    NzTableModule,
    NzTagModule,
    PageHeaderComponent,
    ReactiveFormsModule,
    RouterLink,
    TranslatePipe,
  ],
  providers: [GoodsReceivingStore],
  template: `
    <app-page-header [title]="'GR.LIST.TITLE' | translate" [subtitle]="'GR.LIST.SUBTITLE' | translate" />

    <div class="toolbar">
      <a nz-button nzType="primary" routerLink="/procurement/goods-receiving/new" data-testid="new-receipt">
        <span nz-icon nzType="plus"></span>{{ 'GR.ACTION.NEW_RECEIPT' | translate }}
      </a>
      <a nz-button routerLink="/procurement/goods-receiving/settings" data-testid="open-settings">
        <span nz-icon nzType="setting"></span>{{ 'GR.ACTION.SETTINGS' | translate }}
      </a>
    </div>

    <app-gr-problem-alert [problem]="store.error()" />

    <form class="filters" [formGroup]="filters" (ngSubmit)="load(1)" data-testid="filters">
      <div>
        <label for="gr-f-number">{{ 'GR.FIELD.RECEIPT_NUMBER' | translate }}</label>
        <input nz-input id="gr-f-number" formControlName="receiptNumber" />
      </div>
      <div>
        <label for="gr-f-po">{{ 'GR.FIELD.PO_NUMBER' | translate }}</label>
        <input nz-input id="gr-f-po" formControlName="poNumber" />
      </div>
      <div>
        <label for="gr-f-ddt">{{ 'GR.FIELD.DDT_NUMBER' | translate }}</label>
        <input nz-input id="gr-f-ddt" formControlName="ddtNumber" />
      </div>
      <div>
        <label for="gr-f-supplier">{{ 'GR.FIELD.SUPPLIER' | translate }}</label>
        <nz-select
          nzId="gr-f-supplier"
          formControlName="supplierId"
          nzShowSearch
          nzServerSearch
          nzAllowClear
          [nzPlaceHolder]="'GR.FILTER.ALL_SUPPLIERS' | translate"
          (nzOnSearch)="searchSuppliers($event)"
        >
          @for (supplier of suppliers(); track supplier.id) {
            <nz-option [nzValue]="supplier.id" [nzLabel]="supplier.name" />
          }
        </nz-select>
      </div>
      <div>
        <label for="gr-f-warehouse">{{ 'GR.FIELD.WAREHOUSE' | translate }}</label>
        <nz-select
          nzId="gr-f-warehouse"
          formControlName="warehouseId"
          nzAllowClear
          [nzPlaceHolder]="'GR.FILTER.ALL_WAREHOUSES' | translate"
        >
          @for (warehouse of warehouses(); track warehouse.id) {
            <nz-option [nzValue]="warehouse.id" [nzLabel]="warehouse.name" />
          }
        </nz-select>
      </div>
      <div>
        <label for="gr-f-arrival">{{ 'GR.FIELD.ARRIVAL_RANGE' | translate }}</label>
        <nz-range-picker id="gr-f-arrival" formControlName="arrival" />
      </div>
      <div>
        <label for="gr-f-status">{{ 'GR.FIELD.STATUS' | translate }}</label>
        <nz-select
          nzId="gr-f-status"
          formControlName="status"
          nzAllowClear
          [nzPlaceHolder]="'GR.FILTER.ALL_STATUSES' | translate"
        >
          @for (status of statuses; track status) {
            <nz-option [nzValue]="status" [nzLabel]="statusKey(status) | translate" />
          }
        </nz-select>
      </div>
      <div>
        <label for="gr-f-package">{{ 'GR.FIELD.PACKAGE_CONDITION' | translate }}</label>
        <nz-select
          nzId="gr-f-package"
          formControlName="packageCondition"
          nzAllowClear
          [nzPlaceHolder]="'GR.FILTER.ALL_CONDITIONS' | translate"
        >
          @for (condition of conditions; track condition) {
            <nz-option [nzValue]="condition" [nzLabel]="packageKey(condition) | translate" />
          }
        </nz-select>
      </div>
      <button nz-button nzType="primary" type="submit" data-testid="search">{{ 'GR.ACTION.SEARCH' | translate }}</button>
      <button nz-button type="button" (click)="reset()" data-testid="reset">{{ 'GR.ACTION.RESET' | translate }}</button>
    </form>

    <nz-table
      #table
      nzSize="small"
      [nzData]="store.items()"
      [nzLoading]="store.loading()"
      [nzFrontPagination]="false"
      [nzTotal]="store.meta().total"
      [nzPageIndex]="store.meta().current_page"
      [nzPageSize]="store.meta().per_page"
      (nzPageIndexChange)="load($event)"
    >
      <thead>
        <tr>
          <th>{{ 'GR.FIELD.RECEIPT_NUMBER' | translate }}</th>
          <th>{{ 'GR.FIELD.PO_NUMBER' | translate }}</th>
          <th>{{ 'GR.FIELD.SUPPLIER' | translate }}</th>
          <th>{{ 'GR.FIELD.DDT_NUMBER' | translate }}</th>
          <th>{{ 'GR.FIELD.WAREHOUSE' | translate }}</th>
          <th>{{ 'GR.FIELD.ARRIVAL_DATE' | translate }}</th>
          <th>{{ 'GR.FIELD.PACKAGE_CONDITION' | translate }}</th>
          <th>{{ 'GR.FIELD.STATUS' | translate }}</th>
          <th><span class="sr-only">{{ 'GR.COL.ACTIONS' | translate }}</span></th>
        </tr>
      </thead>
      <tbody>
        @for (receipt of table.data; track receipt.id) {
          <tr data-testid="receipt-row">
            <td>{{ receipt.receipt_number }}</td>
            <td>{{ receipt.purchase_order_number }}</td>
            <td>{{ receipt.supplier_name }}</td>
            <td>{{ receipt.supplier_ddt_number }}</td>
            <td>{{ receipt.warehouse_name }}</td>
            <td>{{ receipt.physical_arrival_date | appDate: 'shortDate' }}</td>
            <td>{{ packageKey(receipt.package_condition) | translate }}</td>
            <td>
              <nz-tag [nzColor]="colors[receipt.status]" data-testid="status-tag">{{ statusKey(receipt.status) | translate }}</nz-tag>
            </td>
            <td class="actions">
              <a
                nz-button
                nzSize="small"
                [routerLink]="['/procurement/goods-receiving', receipt.id]"
                data-testid="action-view"
              >
                {{ 'GR.ACTION.VIEW' | translate }}
              </a>
              @if (receipt.status === 'draft' && receipt.abilities.update) {
                <a
                  nz-button
                  nzSize="small"
                  [routerLink]="['/procurement/goods-receiving', receipt.id, 'edit']"
                  data-testid="action-edit"
                >
                  {{ 'GR.ACTION.EDIT' | translate }}
                </a>
              }
              @if (receipt.status === 'pending_tolerance_approval' && receipt.abilities.approve_tolerance) {
                <a
                  nz-button
                  nzSize="small"
                  nzType="primary"
                  [routerLink]="['/procurement/goods-receiving', receipt.id]"
                  data-testid="action-approve"
                >
                  {{ 'GR.ACTION.APPROVE_TOLERANCE' | translate }}
                </a>
              }
              @if (receipt.abilities.download_voucher) {
                <button
                  nz-button
                  nzSize="small"
                  type="button"
                  (click)="downloadVoucher(receipt)"
                  data-testid="action-voucher"
                >
                  <span nz-icon nzType="file-pdf"></span>{{ 'GR.ACTION.VOUCHER' | translate }}
                </button>
              }
              @if (receipt.status === 'draft' && receipt.abilities.post) {
                <button
                  nz-button
                  nzSize="small"
                  nzType="primary"
                  type="button"
                  nz-popconfirm
                  [nzPopconfirmTitle]="'GR.CONFIRM.POST' | translate"
                  (nzOnConfirm)="post(receipt)"
                  data-testid="action-post"
                >
                  {{ 'GR.ACTION.POST' | translate }}
                </button>
              }
            </td>
          </tr>
        } @empty {
          <tr>
            <td colspan="9" class="empty">{{ 'GR.LIST.EMPTY' | translate }}</td>
          </tr>
        }
      </tbody>
    </nz-table>
  `,
  styles: `
    .toolbar {
      display: flex;
      gap: 8px;
      margin-bottom: 12px;
    }
    .filters {
      display: flex;
      flex-wrap: wrap;
      align-items: flex-end;
      gap: 12px;
      margin-bottom: 12px;
    }
    .filters nz-select {
      min-width: 200px;
    }
    label {
      display: block;
      margin-bottom: 4px;
    }
    .actions {
      display: flex;
      flex-wrap: wrap;
      gap: 4px;
    }
    .empty {
      text-align: center;
    }
    .sr-only {
      position: absolute;
      width: 1px;
      height: 1px;
      overflow: hidden;
      clip: rect(0, 0, 0, 0);
    }
  `,
})
export class GrListPageComponent implements OnInit {
  protected readonly store = inject(GoodsReceivingStore);
  private readonly api = inject(GoodsReceivingApiService);
  private readonly fb = inject(NonNullableFormBuilder);
  private readonly router = inject(Router);
  private readonly route = inject(ActivatedRoute);
  private readonly message = inject(NzMessageService);
  private readonly i18n = inject(I18nService);
  private readonly destroyRef = inject(DestroyRef);

  protected readonly statuses = GR_STATUSES;
  protected readonly conditions = GR_PACKAGE_CONDITIONS;
  protected readonly colors = STATUS_COLORS;
  protected readonly statusKey = statusKey;
  protected readonly packageKey = packageKey;

  protected readonly suppliers = signal<GrLookupOption[]>([]);
  protected readonly warehouses = signal<GrLookupOption[]>([]);

  readonly filters = this.fb.group({
    receiptNumber: [''],
    poNumber: [''],
    ddtNumber: [''],
    supplierId: this.fb.control<string | null>(null),
    warehouseId: this.fb.control<string | null>(null),
    arrival: this.fb.control<Date[]>([]),
    status: this.fb.control<GrStatus | null>(null),
    packageCondition: this.fb.control<GrPackageCondition | null>(null),
  });

  ngOnInit(): void {
    this.api
      .warehouses()
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({ next: (list) => this.warehouses.set(list), error: () => this.warehouses.set([]) });
    this.searchSuppliers('');

    const params = this.route.snapshot.queryParamMap;
    const status = params.get('status');
    const condition = params.get('package_condition');
    const from = params.get('arrival_from');
    const to = params.get('arrival_to');
    this.filters.patchValue({
      receiptNumber: params.get('receipt_number') ?? '',
      poNumber: params.get('po_number') ?? '',
      ddtNumber: params.get('supplier_ddt_number') ?? '',
      supplierId: params.get('supplier_id'),
      warehouseId: params.get('warehouse_id'),
      arrival: from && to ? [new Date(`${from}T00:00:00`), new Date(`${to}T00:00:00`)] : [],
      status: GR_STATUSES.find((entry) => entry === status) ?? null,
      packageCondition: GR_PACKAGE_CONDITIONS.find((entry) => entry === condition) ?? null,
    });
    this.load(Number(params.get('page')) || 1);
  }

  protected searchSuppliers(text: string): void {
    this.api
      .suppliers(text)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({ next: (list) => this.suppliers.set(list), error: () => this.suppliers.set([]) });
  }

  /** The API query of the current filters; empty filters are left out. */
  buildQuery(page: number): GrListQuery {
    const value = this.filters.getRawValue();
    const [from, to] = value.arrival;
    return {
      receipt_number: value.receiptNumber.trim(),
      po_number: value.poNumber.trim(),
      supplier_ddt_number: value.ddtNumber.trim(),
      supplier_id: value.supplierId ?? undefined,
      warehouse_id: value.warehouseId ?? undefined,
      status: value.status ?? undefined,
      package_condition: value.packageCondition ?? undefined,
      arrival_from: from ? toIsoDate(from) : undefined,
      arrival_to: to ? toIsoDate(to) : undefined,
      page,
      per_page: GR_PAGE_SIZE,
    };
  }

  load(page: number): void {
    const query = this.buildQuery(page);
    const queryParams: Record<string, string | number> = {};
    for (const [key, value] of Object.entries(query)) {
      if (value !== undefined && value !== '' && key !== 'per_page' && !(key === 'page' && value === 1)) {
        queryParams[key] = value as string | number;
      }
    }
    void this.router.navigate([], { relativeTo: this.route, queryParams, replaceUrl: true });
    this.store.loadList(query);
  }

  reset(): void {
    this.filters.reset();
    this.load(1);
  }

  post(receipt: GoodsReceipt): void {
    this.store
      .post(receipt.id)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe((result) => {
        if (!result) {
          return;
        }
        const notice = postNotice(result.status);
        this.message[notice.level](this.i18n.translate(notice.key));
        this.load(this.store.meta().current_page);
      });
  }

  downloadVoucher(receipt: GoodsReceipt): void {
    this.api
      .voucherPdf(receipt.id)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (blob) => downloadBlob(blob, `${receipt.receipt_number}.pdf`),
        error: () => this.message.error(this.i18n.translate('GR.ERR.generic')),
      });
  }
}
