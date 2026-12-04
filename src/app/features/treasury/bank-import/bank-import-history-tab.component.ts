import { DecimalPipe } from '@angular/common';
import { Component, inject, OnInit, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { NzAlertModule } from 'ng-zorro-antd/alert';
import { NzButtonModule } from 'ng-zorro-antd/button';
import { NzDatePickerModule } from 'ng-zorro-antd/date-picker';
import { NzDrawerModule } from 'ng-zorro-antd/drawer';
import { NzSelectModule } from 'ng-zorro-antd/select';
import { NzTableModule } from 'ng-zorro-antd/table';
import { NzTagModule } from 'ng-zorro-antd/tag';
import { firstValueFrom } from 'rxjs';
import {
  BankImportApiService,
  BSI_BATCH_STATUSES,
  BSI_FILE_FORMATS,
  BSI_POSTING_MODES,
  BSI_RECON_STATUSES,
  BsiBatch,
  I18nService,
} from '@core';
import { TranslatePipe } from '@shared';
import { RECONCILIATION_ROUTE } from './bank-import-step-preview.component';
import { BankImportEnumPipe, BankImportProblemComponent } from './bank-import-shared.components';
import { BankImportBatchesStore, BankImportLookup } from './bank-import.stores';
import {
  amountTone,
  batchStatusColor,
  isoDateOf,
  reconStatusColor,
  toNumber,
  warningText,
} from './bank-import.util';

/**
 * History tab: the paged import batches with filters (bank account, status, format, period). A row opens the batch with
 * its header (balance verdict, counters, warnings) and its lines with the reconciliation status of each.
 */
@Component({
  selector: 'app-bank-import-history-tab',
  providers: [BankImportBatchesStore],
  imports: [
    DecimalPipe,
    FormsModule,
    RouterLink,
    NzAlertModule,
    NzButtonModule,
    NzDatePickerModule,
    NzDrawerModule,
    NzSelectModule,
    NzTableModule,
    NzTagModule,
    TranslatePipe,
    BankImportEnumPipe,
    BankImportProblemComponent,
  ],
  template: `
    <div class="toolbar">
      <nz-select
        class="filter wide"
        nzAllowClear
        nzShowSearch
        data-test="filter-account"
        [attr.aria-label]="'BANK_IMPORT.F.BANK_ACCOUNT' | translate"
        [nzPlaceHolder]="'BANK_IMPORT.F.BANK_ACCOUNT' | translate"
        [ngModel]="store.filters().bank_account_id ?? null"
        (ngModelChange)="store.filter({ bank_account_id: $event ?? undefined })"
      >
        @for (account of lookup.bankAccounts(); track account.id) {
          <nz-option
            [nzValue]="account.id"
            [nzLabel]="account.bank_name + ' ' + account.iban"
          ></nz-option>
        }
      </nz-select>
      <nz-select
        class="filter"
        nzAllowClear
        data-test="filter-status"
        [attr.aria-label]="'BANK_IMPORT.COL.STATUS' | translate"
        [nzPlaceHolder]="'BANK_IMPORT.COL.STATUS' | translate"
        [ngModel]="store.filters().status ?? null"
        (ngModelChange)="store.filter({ status: $event ?? undefined })"
      >
        @for (status of batchStatuses; track status) {
          <nz-option [nzValue]="status" [nzLabel]="status | biEnum: 'BATCH_STATUS'"></nz-option>
        }
      </nz-select>
      <nz-select
        class="filter"
        nzAllowClear
        data-test="filter-format"
        [attr.aria-label]="'BANK_IMPORT.COL.FORMAT' | translate"
        [nzPlaceHolder]="'BANK_IMPORT.COL.FORMAT' | translate"
        [ngModel]="store.filters().file_format ?? null"
        (ngModelChange)="store.filter({ file_format: $event ?? undefined })"
      >
        @for (format of fileFormats; track format) {
          <nz-option [nzValue]="format" [nzLabel]="format | biEnum: 'FILE_FORMAT'"></nz-option>
        }
      </nz-select>
      <nz-range-picker
        data-test="filter-period"
        [attr.aria-label]="'BANK_IMPORT.COL.PERIOD' | translate"
        (ngModelChange)="setPeriod($event)"
        [ngModel]="period()"
      ></nz-range-picker>
    </div>

    <app-bank-import-problem [problem]="store.problem()" />

    <nz-table
      nzSize="small"
      data-test="batches-table"
      [nzFrontPagination]="false"
      [nzData]="store.batches()"
      [nzLoading]="store.loading()"
      [nzTotal]="store.meta()?.total ?? 0"
      [nzPageIndex]="store.meta()?.current_page ?? 1"
      [nzPageSize]="store.meta()?.per_page ?? 20"
      [nzNoResult]="noBatches"
      (nzPageIndexChange)="store.load({ page: $event })"
    >
      <thead>
        <tr>
          <th>{{ 'BANK_IMPORT.COL.IMPORTED_AT' | translate }}</th>
          <th>{{ 'BANK_IMPORT.COL.FILE' | translate }}</th>
          <th>{{ 'BANK_IMPORT.F.BANK_ACCOUNT' | translate }}</th>
          <th>{{ 'BANK_IMPORT.COL.FORMAT' | translate }}</th>
          <th>{{ 'BANK_IMPORT.COL.PERIOD' | translate }}</th>
          <th nzAlign="right">{{ 'BANK_IMPORT.COL.IMPORTED' | translate }}</th>
          <th nzAlign="right">{{ 'BANK_IMPORT.COL.DUPLICATES' | translate }}</th>
          <th nzAlign="right">{{ 'BANK_IMPORT.COL.ERRORS' | translate }}</th>
          <th>{{ 'BANK_IMPORT.COL.BALANCE' | translate }}</th>
          <th>{{ 'BANK_IMPORT.COL.STATUS' | translate }}</th>
        </tr>
      </thead>
      <tbody>
        @for (batch of store.batches(); track batch.id) {
          <tr
            class="clickable"
            data-test="batch-row"
            tabindex="0"
            (click)="open(batch)"
            (keyup.enter)="open(batch)"
          >
            <td>{{ batch.imported_at }}</td>
            <td>{{ batch.file_name }}</td>
            <td>{{ batch.bank_account?.bank_name }} {{ batch.bank_account?.iban }}</td>
            <td>{{ batch.file_format | biEnum: 'FILE_FORMAT' }}</td>
            <td>
              {{ batch.period_from }}
              @if (batch.period_to) {
                &ndash; {{ batch.period_to }}
              }
            </td>
            <td nzAlign="right">{{ batch.imported_lines_count }} / {{ batch.total_lines }}</td>
            <td nzAlign="right">{{ batch.duplicate_lines_count }}</td>
            <td nzAlign="right">{{ batch.error_lines_count }}</td>
            <td>
              <nz-tag [nzColor]="balanceColor(batch)">{{
                balanceKey(batch) | biEnum: 'BALANCE_STATUS'
              }}</nz-tag>
            </td>
            <td>
              <nz-tag [nzColor]="statusColor(batch.status)">{{
                batch.status | biEnum: 'BATCH_STATUS'
              }}</nz-tag>
            </td>
          </tr>
        }
      </tbody>
    </nz-table>
    <ng-template #noBatches>{{ 'BANK_IMPORT.EMPTY.BATCHES' | translate }}</ng-template>

    <nz-drawer
      [nzVisible]="store.selected() !== null"
      [nzWidth]="1100"
      [nzTitle]="'BANK_IMPORT.TITLE.BATCH_DETAILS' | translate"
      (nzOnClose)="close()"
    >
      <ng-container *nzDrawerContent>
        @if (store.selected(); as batch) {
          <nz-alert
            class="block"
            nzShowIcon
            data-test="batch-balance"
            [nzType]="
              batch.balance_verified === true
                ? 'success'
                : batch.balance_verified === false
                  ? 'error'
                  : 'info'
            "
            [nzMessage]="balanceKey(batch) | biEnum: 'BALANCE_STATUS'"
            [nzDescription]="
              batch.balance_verified === false
                ? ('BANK_IMPORT.HINT.BALANCE_MISMATCH'
                  | translate
                    : {
                        opening: str(batch.opening_balance),
                        closing: str(batch.closing_balance),
                        calculated: str(batch.calculated_closing_balance),
                        discrepancy: str(batch.balance_discrepancy),
                      })
                : null
            "
          ></nz-alert>
          <dl class="header">
            <div>
              <dt>{{ 'BANK_IMPORT.COL.FILE' | translate }}</dt>
              <dd>{{ batch.file_name }}</dd>
            </div>
            <div>
              <dt>{{ 'BANK_IMPORT.COL.FORMAT' | translate }}</dt>
              <dd>{{ batch.file_format | biEnum: 'FILE_FORMAT' }}</dd>
            </div>
            <div>
              <dt>{{ 'BANK_IMPORT.COL.STATUS' | translate }}</dt>
              <dd>
                <nz-tag [nzColor]="statusColor(batch.status)">{{
                  batch.status | biEnum: 'BATCH_STATUS'
                }}</nz-tag>
              </dd>
            </div>
            <div>
              <dt>{{ 'BANK_IMPORT.COL.TOTAL_LINES' | translate }}</dt>
              <dd>{{ batch.total_lines }}</dd>
            </div>
            <div>
              <dt>{{ 'BANK_IMPORT.COL.IMPORTED' | translate }}</dt>
              <dd>{{ batch.imported_lines_count }}</dd>
            </div>
            <div>
              <dt>{{ 'BANK_IMPORT.COL.DUPLICATES' | translate }}</dt>
              <dd>{{ batch.duplicate_lines_count }}</dd>
            </div>
            <div>
              <dt>{{ 'BANK_IMPORT.COL.ERRORS' | translate }}</dt>
              <dd>{{ batch.error_lines_count }}</dd>
            </div>
            <div>
              <dt>{{ 'BANK_IMPORT.COL.OPENING_BALANCE' | translate }}</dt>
              <dd>{{ batch.opening_balance ?? '-' }}</dd>
            </div>
            <div>
              <dt>{{ 'BANK_IMPORT.COL.CLOSING_BALANCE' | translate }}</dt>
              <dd>{{ batch.closing_balance ?? '-' }}</dd>
            </div>
          </dl>
          @for (warning of batch.warnings; track $index) {
            <nz-alert
              class="block"
              nzShowIcon
              nzType="warning"
              [nzMessage]="warningMessage(warning)"
            ></nz-alert>
          }
          @if (batch.bank_statement_id) {
            <a
              nz-button
              class="block"
              data-test="open-reconciliation"
              [routerLink]="reconciliationRoute"
            >
              {{ 'BANK_IMPORT.BTN.GO_RECONCILIATION' | translate }}
            </a>
          }

          <div class="toolbar">
            <nz-select
              class="filter"
              nzAllowClear
              data-test="filter-recon"
              [attr.aria-label]="'BANK_IMPORT.COL.RECON_STATUS' | translate"
              [nzPlaceHolder]="'BANK_IMPORT.COL.RECON_STATUS' | translate"
              [ngModel]="store.lineFilters().reconciliation_status ?? null"
              (ngModelChange)="store.filterLines({ reconciliation_status: $event ?? undefined })"
            >
              @for (status of reconStatuses; track status) {
                <nz-option
                  [nzValue]="status"
                  [nzLabel]="status | biEnum: 'RECON_STATUS'"
                ></nz-option>
              }
            </nz-select>
            <nz-select
              class="filter"
              nzAllowClear
              data-test="filter-posting"
              [attr.aria-label]="'BANK_IMPORT.COL.POSTING_MODE' | translate"
              [nzPlaceHolder]="'BANK_IMPORT.COL.POSTING_MODE' | translate"
              [ngModel]="store.lineFilters().posting_mode ?? null"
              (ngModelChange)="store.filterLines({ posting_mode: $event ?? undefined })"
            >
              @for (mode of postingModes; track mode) {
                <nz-option [nzValue]="mode" [nzLabel]="mode | biEnum: 'POSTING_MODE'"></nz-option>
              }
            </nz-select>
          </div>

          <nz-table
            nzSize="small"
            data-test="batch-lines"
            [nzFrontPagination]="false"
            [nzData]="store.lines()"
            [nzLoading]="store.linesLoading()"
            [nzTotal]="store.linesMeta()?.total ?? 0"
            [nzPageIndex]="store.linesMeta()?.current_page ?? 1"
            [nzPageSize]="store.linesMeta()?.per_page ?? 20"
            [nzNoResult]="noLines"
            (nzPageIndexChange)="store.loadLines({ page: $event })"
          >
            <thead>
              <tr>
                <th>{{ 'BANK_IMPORT.COL.LINE' | translate }}</th>
                <th>{{ 'BANK_IMPORT.COL.BOOKING_DATE' | translate }}</th>
                <th nzAlign="right">{{ 'BANK_IMPORT.COL.AMOUNT' | translate }}</th>
                <th>{{ 'BANK_IMPORT.COL.DESCRIPTION' | translate }}</th>
                <th>{{ 'BANK_IMPORT.COL.POSTING_MODE' | translate }}</th>
                <th>{{ 'BANK_IMPORT.COL.GL' | translate }}</th>
                <th>{{ 'BANK_IMPORT.COL.RECON_STATUS' | translate }}</th>
                <th>{{ 'BANK_IMPORT.COL.POSTING_ERROR' | translate }}</th>
                <th>
                  <span class="sr-only">{{ 'BANK_IMPORT.COL.ACTIONS' | translate }}</span>
                </th>
              </tr>
            </thead>
            <tbody>
              @for (line of store.lines(); track line.id) {
                <tr data-test="batch-line">
                  <td>{{ line.line_number }}</td>
                  <td>{{ line.booking_date }}</td>
                  <td nzAlign="right" [class]="'amount ' + tone(line.amount)">
                    {{ num(line.amount) | number: '1.2-2' }} {{ line.currency }}
                  </td>
                  <td class="wrap">{{ line.description }}</td>
                  <td>{{ line.posting_mode | biEnum: 'POSTING_MODE' }}</td>
                  <td>{{ lookup.glAccountLabel(line.target_gl_account_id) }}</td>
                  <td>
                    <nz-tag [nzColor]="reconColor(line.reconciliation_status)">{{
                      line.reconciliation_status | biEnum: 'RECON_STATUS'
                    }}</nz-tag>
                  </td>
                  <td class="wrap">
                    @if (line.posting_error) {
                      <nz-tag nzColor="red" data-test="posting-error">{{
                        postingError(line.posting_error)
                      }}</nz-tag>
                    }
                  </td>
                  <td>
                    @if (line.reconciliation_ref_id) {
                      <a
                        nz-button
                        nzSize="small"
                        data-test="open-line-reconciliation"
                        [routerLink]="reconciliationRoute"
                        [queryParams]="{ line: line.reconciliation_ref_id }"
                      >
                        {{ 'BANK_IMPORT.BTN.OPEN_RECONCILIATION_LINE' | translate }}
                      </a>
                    }
                  </td>
                </tr>
              }
            </tbody>
          </nz-table>
          <ng-template #noLines>{{ 'BANK_IMPORT.EMPTY.LINES' | translate }}</ng-template>
        }
      </ng-container>
    </nz-drawer>
  `,
  styles: `
    :host {
      display: block;
    }
    .toolbar {
      display: flex;
      gap: 8px;
      align-items: center;
      flex-wrap: wrap;
      margin-bottom: 16px;
    }
    .filter {
      min-width: 170px;
    }
    .filter.wide {
      min-width: 280px;
    }
    .block {
      display: block;
      margin-bottom: 12px;
    }
    .header {
      display: grid;
      grid-template-columns: repeat(auto-fill, minmax(170px, 1fr));
      gap: 8px 24px;
      margin: 0 0 16px;
    }
    .header dt {
      color: var(--ant-color-text-secondary, #666);
      font-size: 12px;
    }
    .header dd {
      margin: 0;
      font-weight: 600;
    }
    tr.clickable {
      cursor: pointer;
    }
    .amount.negative {
      color: var(--ant-color-error, #cf1322);
    }
    .amount.positive {
      color: var(--ant-color-success, #389e0d);
    }
    .wrap {
      white-space: normal;
      word-break: break-word;
    }
    .sr-only {
      position: absolute;
      width: 1px;
      height: 1px;
      overflow: hidden;
      clip: rect(0 0 0 0);
    }
  `,
})
export class BankImportHistoryTabComponent implements OnInit {
  protected readonly store = inject(BankImportBatchesStore);
  protected readonly lookup = inject(BankImportLookup);
  private readonly api = inject(BankImportApiService);
  private readonly route = inject(ActivatedRoute);
  private readonly i18n = inject(I18nService);

  protected readonly batchStatuses = BSI_BATCH_STATUSES;
  protected readonly fileFormats = BSI_FILE_FORMATS;
  protected readonly reconStatuses = BSI_RECON_STATUSES;
  protected readonly postingModes = BSI_POSTING_MODES;
  protected readonly reconciliationRoute = RECONCILIATION_ROUTE;
  protected readonly statusColor = batchStatusColor;
  protected readonly reconColor = reconStatusColor;
  protected readonly period = signal<Date[]>([]);

  ngOnInit(): void {
    this.lookup.loadAll();
    void this.store.load();
    const batchId = this.route.snapshot.queryParamMap.get('batch');
    if (batchId) {
      void this.openById(batchId);
    }
  }

  protected setPeriod(range: Date[] | null): void {
    const dates = range ?? [];
    this.period.set(dates);
    void this.store.filter({
      from: dates[0] ? isoDateOf(dates[0]) : undefined,
      to: dates[1] ? isoDateOf(dates[1]) : undefined,
    });
  }

  protected open(batch: BsiBatch): void {
    void this.store.select(batch);
  }

  protected close(): void {
    void this.store.select(null);
  }

  private async openById(id: string): Promise<void> {
    try {
      const res = await firstValueFrom(this.api.getBatch(id));
      await this.store.select(res.data);
    } catch {
      // The batch is not there any more: the list stays as it is.
    }
  }

  protected balanceKey(batch: BsiBatch): string {
    if (batch.balance_verified === true) {
      return 'verified';
    }
    return batch.balance_verified === false ? 'mismatch' : 'not_verifiable';
  }

  protected balanceColor(batch: BsiBatch): string {
    if (batch.balance_verified === true) {
      return 'green';
    }
    return batch.balance_verified === false ? 'red' : 'default';
  }

  protected tone(amount: string | number | null): string {
    return amountTone(amount);
  }

  protected num(value: string | number | null): number {
    return toNumber(value);
  }

  protected str(value: string | number | null): string {
    return value === null || value === undefined ? '' : `${value}`;
  }

  protected warningMessage(warning: { code: string; detail: string | null }): string {
    return warningText(warning, (key, params) => this.i18n.translate(key, params));
  }

  /** The error of a failed posting is stored as `code` or `code:detail`; the code has a dictionary text. */
  protected postingError(value: string): string {
    const [code, ...rest] = value.split(':');
    const detail = rest.join(':');
    const key = `BANK_IMPORT.ERR.${code}`;
    const text = this.i18n.translate(key, { detail });
    return text === key ? value : text;
  }
}
