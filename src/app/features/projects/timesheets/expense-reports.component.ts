import { Component, computed, inject, OnDestroy, OnInit, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { DomSanitizer, SafeResourceUrl } from '@angular/platform-browser';
import { RouterLink } from '@angular/router';
import { firstValueFrom, Observable } from 'rxjs';
import { NzAlertModule } from 'ng-zorro-antd/alert';
import { NzButtonModule } from 'ng-zorro-antd/button';
import { NzDrawerModule } from 'ng-zorro-antd/drawer';
import { NzEmptyModule } from 'ng-zorro-antd/empty';
import { NzInputModule } from 'ng-zorro-antd/input';
import { NzMessageService } from 'ng-zorro-antd/message';
import { NzModalModule } from 'ng-zorro-antd/modal';
import { NzSelectModule } from 'ng-zorro-antd/select';
import { NzSpinModule } from 'ng-zorro-antd/spin';
import { NzSwitchModule } from 'ng-zorro-antd/switch';
import { NzTableModule } from 'ng-zorro-antd/table';
import { NzTagModule } from 'ng-zorro-antd/tag';
import { I18nService, PermissionsService } from '@core';
import { MoneyPipe, PageHeaderComponent, TranslatePipe } from '@shared';
import { RejectReasonModalComponent } from './reject-reason-modal.component';
import { TimesheetsApiService } from './timesheets-api.service';
import {
  ExpenseCategory,
  ExpenseCurrency,
  ExpenseItem,
  ExpenseItemPayload,
  ExpenseReport,
  ExpenseReportPayload,
  ExpenseStatus,
  ProjectOption,
  TimesheetOptions,
  WbsOption,
} from './timesheets.models';
import { mileageAmount, statusColor, todayIso, vatOfGross } from './timesheets.utils';

/** An expense line being edited. Amounts are numbers here and strings on the wire. */
export interface ItemDraft {
  id: string | null;
  expense_date: string;
  project_id: string | null;
  wbs_node_id: string | null;
  category_code: ExpenseCategory;
  description: string;
  amount: number | null;
  currency: ExpenseCurrency;
  exchange_rate: number;
  vat_rate: number;
  is_billable: boolean;
  is_reimbursable: boolean;
  mileage_km: number | null;
  mileage_rate: number | null;
  has_receipt: boolean;
}

export interface ReportDraft {
  id: string | null;
  title: string;
  period_start: string;
  period_end: string;
  currency: ExpenseCurrency;
  status: ExpenseStatus;
  rejection_reason: string | null;
  items: ItemDraft[];
}

/** The amount of a line in its own currency: kilometres times the rate for mileage, the typed amount otherwise. */
export function itemAmount(item: ItemDraft): number {
  return item.category_code === 'MILEAGE'
    ? mileageAmount(item.mileage_km, item.mileage_rate)
    : (item.amount ?? 0);
}

/** The amount of a line in the currency of the report. */
export function itemInReportCurrency(item: ItemDraft, reportCurrency: ExpenseCurrency): number {
  const amount = itemAmount(item);

  return item.currency === reportCurrency
    ? amount
    : Math.round(amount * (item.exchange_rate || 1) * 100) / 100;
}

export function draftTotals(draft: ReportDraft): {
  total: number;
  billable: number;
  reimbursable: number;
  vat: number;
} {
  let total = 0;
  let billable = 0;
  let reimbursable = 0;
  let vat = 0;

  for (const item of draft.items) {
    const amount = itemInReportCurrency(item, draft.currency);
    total += amount;
    billable += item.is_billable ? amount : 0;
    reimbursable += item.is_reimbursable ? amount : 0;
    vat += vatOfGross(amount, item.vat_rate);
  }

  const round = (value: number): number => Math.round(value * 100) / 100;

  return {
    total: round(total),
    billable: round(billable),
    reimbursable: round(reimbursable),
    vat: round(vat),
  };
}

/** The body of the save call: the server recomputes mileage amounts, so only km and rate are sent for them. */
export function toPayload(draft: ReportDraft): ExpenseReportPayload {
  return {
    title: draft.title.trim(),
    period_start: draft.period_start,
    period_end: draft.period_end,
    currency: draft.currency,
    items: draft.items.map((item): ExpenseItemPayload => {
      const mileage = item.category_code === 'MILEAGE';

      return {
        ...(item.id ? { id: item.id } : {}),
        expense_date: item.expense_date,
        project_id: item.project_id ?? '',
        wbs_node_id: item.wbs_node_id,
        category_code: item.category_code,
        description: item.description.trim(),
        amount: mileage ? null : item.amount,
        currency: item.currency,
        exchange_rate: item.exchange_rate,
        vat_rate: item.vat_rate,
        is_billable: item.is_billable,
        is_reimbursable: item.is_reimbursable,
        mileage_km: mileage ? item.mileage_km : null,
        mileage_rate: mileage ? item.mileage_rate : null,
      };
    }),
  };
}

function fromItem(item: ExpenseItem): ItemDraft {
  return {
    id: item.id,
    expense_date: item.expense_date,
    project_id: item.project_id,
    wbs_node_id: item.wbs_node_id,
    category_code: item.category_code,
    description: item.description,
    amount: Number(item.amount),
    currency: item.currency,
    exchange_rate: Number(item.exchange_rate) || 1,
    vat_rate: Number(item.vat_rate) || 0,
    is_billable: item.is_billable,
    is_reimbursable: item.is_reimbursable,
    mileage_km: item.mileage_km === null ? null : Number(item.mileage_km),
    mileage_rate: item.mileage_rate === null ? null : Number(item.mileage_rate),
    has_receipt: item.receipt_path !== null,
  };
}

export function fromReport(report: ExpenseReport): ReportDraft {
  return {
    id: report.id,
    title: report.title,
    period_start: report.period_start,
    period_end: report.period_end,
    currency: report.currency,
    status: report.status,
    rejection_reason: report.rejection_reason,
    items: report.items.map(fromItem),
  };
}

const EDITABLE: readonly ExpenseStatus[] = ['Draft', 'Rejected'];

/**
 * Project expense reports (Mod 080): the list with the workflow actions, and an editor with the itemised expenses
 * (travel, meals, lodging, mileage with kilometres times rate, materials, other), currency and VAT, the billable and
 * reimbursable flags and the receipts.
 */
@Component({
  selector: 'app-expense-reports',
  styleUrl: './expense-reports.component.scss',
  imports: [
    FormsModule,
    RouterLink,
    NzAlertModule,
    NzButtonModule,
    NzDrawerModule,
    NzEmptyModule,
    NzInputModule,
    NzModalModule,
    NzSelectModule,
    NzSpinModule,
    NzSwitchModule,
    NzTableModule,
    NzTagModule,
    MoneyPipe,
    PageHeaderComponent,
    RejectReasonModalComponent,
    TranslatePipe,
  ],
  template: `
    <app-page-header
      [title]="'PROJECT_TIMESHEETS.EXPENSES_TITLE' | translate"
      [subtitle]="'PROJECT_TIMESHEETS.EXPENSES_SUBTITLE' | translate"
    />
    <p class="ex-links">
      <a routerLink="/projects/timesheets">{{ 'PROJECT_TIMESHEETS.TITLE' | translate }}</a>
      <a routerLink="/projects/timesheets/approvals">{{
        'PROJECT_TIMESHEETS.APPROVALS_LINK' | translate
      }}</a>
    </p>

    <div class="ex-toolbar">
      <label for="ex-scope">{{ 'PROJECT_TIMESHEETS.EXP_SCOPE' | translate }}</label>
      <nz-select
        nzId="ex-scope"
        class="ex-select"
        [ngModel]="mine()"
        (ngModelChange)="onScope($event)"
      >
        <nz-option [nzValue]="true" [nzLabel]="'PROJECT_TIMESHEETS.EXP_SCOPE_MINE' | translate" />
        <nz-option [nzValue]="false" [nzLabel]="'PROJECT_TIMESHEETS.EXP_SCOPE_ALL' | translate" />
      </nz-select>
      <label for="ex-status">{{ 'PROJECT_TIMESHEETS.EXP_STATUS' | translate }}</label>
      <nz-select
        nzId="ex-status"
        nzAllowClear
        class="ex-select"
        [ngModel]="status()"
        (ngModelChange)="onStatus($event)"
      >
        @for (value of statuses; track value) {
          <nz-option
            [nzValue]="value"
            [nzLabel]="'PROJECT_TIMESHEETS.EXP_STATUS_' + value.toUpperCase() | translate"
          />
        }
      </nz-select>
      <span class="ex-spacer"></span>
      @if (canWrite) {
        <button nz-button nzType="primary" type="button" data-testid="ex-new" (click)="openNew()">
          {{ 'PROJECT_TIMESHEETS.EXP_NEW' | translate }}
        </button>
      }
    </div>

    @if (error()) {
      <nz-alert
        class="ex-block"
        nzType="error"
        nzShowIcon
        [nzMessage]="'PROJECT_TIMESHEETS.ERROR_GENERIC' | translate"
      />
    }

    <nz-spin [nzSpinning]="loading()">
      <nz-table
        #table
        nzSize="small"
        [nzData]="reports()"
        [nzShowPagination]="false"
        [nzNoResult]="empty"
        [attr.aria-label]="'PROJECT_TIMESHEETS.EXPENSES_TITLE' | translate"
      >
        <thead>
          <tr>
            <th scope="col">{{ 'PROJECT_TIMESHEETS.EXP_TITLE' | translate }}</th>
            <th scope="col">{{ 'PROJECT_TIMESHEETS.EMPLOYEE' | translate }}</th>
            <th scope="col">{{ 'PROJECT_TIMESHEETS.EXP_PERIOD' | translate }}</th>
            <th scope="col" class="ex-num">{{ 'PROJECT_TIMESHEETS.EXP_TOTAL' | translate }}</th>
            <th scope="col" class="ex-num">
              {{ 'PROJECT_TIMESHEETS.EXP_BILLABLE_AMOUNT' | translate }}
            </th>
            <th scope="col" class="ex-num">
              {{ 'PROJECT_TIMESHEETS.EXP_REIMBURSABLE_AMOUNT' | translate }}
            </th>
            <th scope="col">{{ 'PROJECT_TIMESHEETS.EXP_STATUS' | translate }}</th>
            <th scope="col">{{ 'PROJECT_TIMESHEETS.ACTIONS' | translate }}</th>
          </tr>
        </thead>
        <tbody>
          @for (report of table.data; track report.id) {
            <tr [attr.data-testid]="'ex-row-' + report.id">
              <td>{{ report.title }}</td>
              <td>{{ report.employee_name }}</td>
              <td>{{ report.period_start }} – {{ report.period_end }}</td>
              <td class="ex-num">{{ report.total_amount | money: report.currency }}</td>
              <td class="ex-num">{{ report.billable_amount | money: report.currency }}</td>
              <td class="ex-num">{{ report.reimbursable_amount | money: report.currency }}</td>
              <td>
                <nz-tag [nzColor]="statusColor(report.status)">{{
                  'PROJECT_TIMESHEETS.EXP_STATUS_' + report.status.toUpperCase() | translate
                }}</nz-tag>
              </td>
              <td class="ex-actions">
                <button nz-button nzSize="small" type="button" (click)="open(report.id)">
                  {{
                    (canEdit(report.status) && mine()
                      ? 'PROJECT_TIMESHEETS.EDIT'
                      : 'PROJECT_TIMESHEETS.OPEN'
                    ) | translate
                  }}
                </button>
                @if (!mine() && report.status === 'Submitted' && canWrite) {
                  <button
                    nz-button
                    nzSize="small"
                    nzType="primary"
                    type="button"
                    data-testid="ex-approve"
                    (click)="approve(report)"
                  >
                    {{ 'PROJECT_TIMESHEETS.APPROVE' | translate }}
                  </button>
                  <button
                    nz-button
                    nzSize="small"
                    nzDanger
                    type="button"
                    data-testid="ex-reject"
                    (click)="askReject(report)"
                  >
                    {{ 'PROJECT_TIMESHEETS.REJECT' | translate }}
                  </button>
                }
                @if (!mine() && report.status === 'Approved' && canWrite) {
                  <button
                    nz-button
                    nzSize="small"
                    type="button"
                    data-testid="ex-paid"
                    (click)="markPaid(report)"
                  >
                    {{ 'PROJECT_TIMESHEETS.EXP_MARK_PAID' | translate }}
                  </button>
                }
              </td>
            </tr>
          }
        </tbody>
      </nz-table>
      <ng-template #empty>
        <nz-empty
          data-testid="ex-empty"
          [nzNotFoundContent]="'PROJECT_TIMESHEETS.EXP_EMPTY' | translate"
        />
      </ng-template>
    </nz-spin>

    <nz-drawer
      [nzVisible]="draft() !== null"
      nzWidth="min(960px, 100vw)"
      [nzTitle]="
        (draft()?.id ? 'PROJECT_TIMESHEETS.EXP_EDIT' : 'PROJECT_TIMESHEETS.EXP_NEW') | translate
      "
      (nzOnClose)="closeEditor()"
    >
      <ng-container *nzDrawerContent>
        @if (draft(); as d) {
          @if (d.status === 'Rejected' && d.rejection_reason) {
            <nz-alert
              class="ex-block"
              nzType="warning"
              nzShowIcon
              [nzMessage]="'PROJECT_TIMESHEETS.REJECTED_BANNER' | translate"
              [nzDescription]="d.rejection_reason"
            />
          }
          @if (!editable()) {
            <nz-alert
              class="ex-block"
              nzType="info"
              nzShowIcon
              [nzMessage]="'PROJECT_TIMESHEETS.EXP_READ_ONLY' | translate"
            />
          }
          <div class="ex-head">
            <div>
              <label for="ex-title">{{ 'PROJECT_TIMESHEETS.EXP_TITLE' | translate }}</label>
              <input
                nz-input
                id="ex-title"
                maxlength="255"
                [disabled]="!editable()"
                [ngModel]="d.title"
                (ngModelChange)="patch({ title: $event })"
              />
            </div>
            <div>
              <label for="ex-start">{{ 'PROJECT_TIMESHEETS.EXP_PERIOD_START' | translate }}</label>
              <input
                nz-input
                id="ex-start"
                type="date"
                [disabled]="!editable()"
                [ngModel]="d.period_start"
                (ngModelChange)="patch({ period_start: $event })"
              />
            </div>
            <div>
              <label for="ex-end">{{ 'PROJECT_TIMESHEETS.EXP_PERIOD_END' | translate }}</label>
              <input
                nz-input
                id="ex-end"
                type="date"
                [disabled]="!editable()"
                [ngModel]="d.period_end"
                (ngModelChange)="patch({ period_end: $event })"
              />
            </div>
            <div>
              <label for="ex-currency">{{ 'PROJECT_TIMESHEETS.CURRENCY' | translate }}</label>
              <nz-select
                nzId="ex-currency"
                [nzDisabled]="!editable()"
                [ngModel]="d.currency"
                (ngModelChange)="patch({ currency: $event })"
              >
                @for (currency of currencies(); track currency) {
                  <nz-option [nzValue]="currency" [nzLabel]="currency" />
                }
              </nz-select>
            </div>
          </div>

          @for (item of d.items; track $index; let i = $index) {
            <fieldset class="ex-item" [attr.data-testid]="'ex-item-' + i" [disabled]="!editable()">
              <legend>{{ 'PROJECT_TIMESHEETS.EXP_ITEM' | translate: { number: i + 1 } }}</legend>
              <div class="ex-grid">
                <div>
                  <label [for]="'ex-date-' + i">{{ 'PROJECT_TIMESHEETS.DATE' | translate }}</label>
                  <input
                    nz-input
                    [id]="'ex-date-' + i"
                    type="date"
                    [ngModel]="item.expense_date"
                    (ngModelChange)="patchItem(i, { expense_date: $event })"
                  />
                </div>
                <div>
                  <label [for]="'ex-category-' + i">{{
                    'PROJECT_TIMESHEETS.EXP_CATEGORY' | translate
                  }}</label>
                  <nz-select
                    [nzId]="'ex-category-' + i"
                    [ngModel]="item.category_code"
                    (ngModelChange)="patchItem(i, { category_code: $event })"
                  >
                    @for (category of categories(); track category.code) {
                      <nz-option
                        [nzValue]="category.code"
                        [nzLabel]="category.label_key | translate"
                      />
                    }
                  </nz-select>
                </div>
                <div>
                  <label [for]="'ex-project-' + i">{{
                    'PROJECT_TIMESHEETS.PROJECT' | translate
                  }}</label>
                  <nz-select
                    [nzId]="'ex-project-' + i"
                    nzShowSearch
                    [ngModel]="item.project_id"
                    (ngModelChange)="patchItem(i, { project_id: $event, wbs_node_id: null })"
                  >
                    @for (project of projects(); track project.id) {
                      <nz-option
                        [nzValue]="project.id"
                        [nzLabel]="project.project_number + ' · ' + project.name"
                      />
                    }
                  </nz-select>
                </div>
                <div>
                  <label [for]="'ex-wbs-' + i">{{ 'PROJECT_TIMESHEETS.WBS' | translate }}</label>
                  <nz-select
                    [nzId]="'ex-wbs-' + i"
                    nzAllowClear
                    [ngModel]="item.wbs_node_id"
                    (ngModelChange)="patchItem(i, { wbs_node_id: $event })"
                  >
                    @for (node of wbsOf(item.project_id); track node.id) {
                      <nz-option [nzValue]="node.id" [nzLabel]="node.code + ' ' + node.name" />
                    }
                  </nz-select>
                </div>
                <div class="ex-wide">
                  <label [for]="'ex-desc-' + i">{{
                    'PROJECT_TIMESHEETS.DESCRIPTION' | translate
                  }}</label>
                  <input
                    nz-input
                    [id]="'ex-desc-' + i"
                    maxlength="500"
                    [ngModel]="item.description"
                    (ngModelChange)="patchItem(i, { description: $event })"
                  />
                </div>
                @if (item.category_code === 'MILEAGE') {
                  <div>
                    <label [for]="'ex-km-' + i">{{
                      'PROJECT_TIMESHEETS.EXP_MILEAGE_KM' | translate
                    }}</label>
                    <input
                      nz-input
                      [id]="'ex-km-' + i"
                      type="number"
                      min="0"
                      step="0.1"
                      [ngModel]="item.mileage_km"
                      (ngModelChange)="patchItem(i, { mileage_km: $event })"
                    />
                  </div>
                  <div>
                    <label [for]="'ex-rate-' + i">{{
                      'PROJECT_TIMESHEETS.EXP_MILEAGE_RATE' | translate
                    }}</label>
                    <input
                      nz-input
                      [id]="'ex-rate-' + i"
                      type="number"
                      min="0"
                      step="0.01"
                      [ngModel]="item.mileage_rate"
                      (ngModelChange)="patchItem(i, { mileage_rate: $event })"
                    />
                  </div>
                  <div>
                    <span class="ex-label">{{ 'PROJECT_TIMESHEETS.EXP_AMOUNT' | translate }}</span>
                    <output class="ex-computed" data-testid="ex-mileage-amount">{{
                      amountOf(item).toFixed(2)
                    }}</output>
                  </div>
                } @else {
                  <div>
                    <label [for]="'ex-amount-' + i">{{
                      'PROJECT_TIMESHEETS.EXP_AMOUNT' | translate
                    }}</label>
                    <input
                      nz-input
                      [id]="'ex-amount-' + i"
                      type="number"
                      min="0"
                      step="0.01"
                      [ngModel]="item.amount"
                      (ngModelChange)="patchItem(i, { amount: $event })"
                    />
                  </div>
                }
                <div>
                  <label [for]="'ex-item-currency-' + i">{{
                    'PROJECT_TIMESHEETS.CURRENCY' | translate
                  }}</label>
                  <nz-select
                    [nzId]="'ex-item-currency-' + i"
                    [ngModel]="item.currency"
                    (ngModelChange)="patchItem(i, { currency: $event })"
                  >
                    @for (currency of currencies(); track currency) {
                      <nz-option [nzValue]="currency" [nzLabel]="currency" />
                    }
                  </nz-select>
                </div>
                @if (item.currency !== d.currency) {
                  <div>
                    <label [for]="'ex-fx-' + i">{{
                      'PROJECT_TIMESHEETS.EXP_EXCHANGE_RATE' | translate
                    }}</label>
                    <input
                      nz-input
                      [id]="'ex-fx-' + i"
                      type="number"
                      min="0"
                      step="0.0001"
                      [ngModel]="item.exchange_rate"
                      (ngModelChange)="patchItem(i, { exchange_rate: $event })"
                    />
                  </div>
                }
                <div>
                  <label [for]="'ex-vat-' + i">{{
                    'PROJECT_TIMESHEETS.EXP_VAT_RATE' | translate
                  }}</label>
                  <input
                    nz-input
                    [id]="'ex-vat-' + i"
                    type="number"
                    min="0"
                    max="100"
                    step="0.1"
                    [ngModel]="item.vat_rate"
                    (ngModelChange)="patchItem(i, { vat_rate: $event })"
                  />
                </div>
                <div>
                  <span class="ex-label">{{
                    'PROJECT_TIMESHEETS.EXP_VAT_AMOUNT' | translate
                  }}</span>
                  <output class="ex-computed" data-testid="ex-vat-amount">{{
                    vatOf(item).toFixed(2)
                  }}</output>
                </div>
                <div class="ex-switch">
                  <label [for]="'ex-billable-' + i">{{
                    'PROJECT_TIMESHEETS.BILLABLE' | translate
                  }}</label>
                  <nz-switch
                    [nzId]="'ex-billable-' + i"
                    [ngModel]="item.is_billable"
                    (ngModelChange)="patchItem(i, { is_billable: $event })"
                  />
                </div>
                <div class="ex-switch">
                  <label [for]="'ex-reimb-' + i">{{
                    'PROJECT_TIMESHEETS.EXP_REIMBURSABLE' | translate
                  }}</label>
                  <nz-switch
                    [nzId]="'ex-reimb-' + i"
                    [ngModel]="item.is_reimbursable"
                    (ngModelChange)="patchItem(i, { is_reimbursable: $event })"
                  />
                </div>
              </div>
              <div class="ex-receipt">
                @if (item.id) {
                  <label [for]="'ex-file-' + i">{{
                    'PROJECT_TIMESHEETS.EXP_RECEIPT' | translate
                  }}</label>
                  <input
                    [id]="'ex-file-' + i"
                    type="file"
                    accept="image/jpeg,image/png,application/pdf"
                    [disabled]="!editable()"
                    (change)="onFile(item, $event)"
                  />
                  @if (item.has_receipt) {
                    <button
                      nz-button
                      nzSize="small"
                      type="button"
                      data-testid="ex-preview"
                      (click)="preview(item)"
                    >
                      {{ 'PROJECT_TIMESHEETS.EXP_RECEIPT_PREVIEW' | translate }}
                    </button>
                  }
                } @else {
                  <span class="ex-label">{{
                    'PROJECT_TIMESHEETS.EXP_RECEIPT_SAVE_FIRST' | translate
                  }}</span>
                }
                @if (editable()) {
                  <button
                    nz-button
                    nzSize="small"
                    nzDanger
                    nzType="text"
                    type="button"
                    (click)="removeItem(i)"
                  >
                    {{ 'PROJECT_TIMESHEETS.EXP_REMOVE_ITEM' | translate }}
                  </button>
                }
              </div>
            </fieldset>
          }

          @if (editable()) {
            <button nz-button type="button" data-testid="ex-add-item" (click)="addItem()">
              {{ 'PROJECT_TIMESHEETS.EXP_ADD_ITEM' | translate }}
            </button>
          }

          <div class="ex-summary" data-testid="ex-summary">
            <span
              >{{ 'PROJECT_TIMESHEETS.EXP_TOTAL' | translate }}:
              <strong>{{ totals().total | money: d.currency }}</strong></span
            >
            <span
              >{{ 'PROJECT_TIMESHEETS.EXP_BILLABLE_AMOUNT' | translate }}:
              <strong>{{ totals().billable | money: d.currency }}</strong></span
            >
            <span
              >{{ 'PROJECT_TIMESHEETS.EXP_REIMBURSABLE_AMOUNT' | translate }}:
              <strong>{{ totals().reimbursable | money: d.currency }}</strong></span
            >
            <span
              >{{ 'PROJECT_TIMESHEETS.EXP_VAT_AMOUNT' | translate }}:
              <strong>{{ totals().vat | money: d.currency }}</strong></span
            >
          </div>

          <div class="ex-footer">
            <button nz-button type="button" (click)="closeEditor()">
              {{ 'PROJECT_TIMESHEETS.CLOSE' | translate }}
            </button>
            @if (editable()) {
              @if (d.id) {
                <button
                  nz-button
                  nzDanger
                  type="button"
                  data-testid="ex-delete"
                  [disabled]="d.status !== 'Draft'"
                  (click)="remove()"
                >
                  {{ 'PROJECT_TIMESHEETS.DELETE' | translate }}
                </button>
              }
              <button
                nz-button
                type="button"
                data-testid="ex-save"
                [nzLoading]="saving()"
                (click)="save(false)"
              >
                {{ 'PROJECT_TIMESHEETS.SAVE' | translate }}
              </button>
              <button
                nz-button
                nzType="primary"
                type="button"
                data-testid="ex-submit"
                [nzLoading]="saving()"
                (click)="save(true)"
              >
                {{ 'PROJECT_TIMESHEETS.EXP_SUBMIT' | translate }}
              </button>
            }
          </div>
        }
      </ng-container>
    </nz-drawer>

    <nz-modal
      [nzVisible]="previewUrl() !== null"
      [nzTitle]="'PROJECT_TIMESHEETS.EXP_RECEIPT_PREVIEW' | translate"
      [nzFooter]="null"
      nzWidth="720px"
      (nzOnCancel)="closePreview()"
    >
      <ng-container *nzModalContent>
        @if (previewIsPdf()) {
          <iframe
            class="ex-preview"
            [src]="previewSafeUrl()"
            [title]="'PROJECT_TIMESHEETS.EXP_RECEIPT' | translate"
          ></iframe>
        } @else {
          <img
            class="ex-preview"
            [src]="previewUrl()"
            [alt]="'PROJECT_TIMESHEETS.EXP_RECEIPT' | translate"
          />
        }
      </ng-container>
    </nz-modal>

    <app-reject-reason-modal
      [(visible)]="rejectOpen"
      [subject]="rejecting()?.title ?? null"
      [busy]="saving()"
      (confirmed)="reject($event)"
    />
  `,
})
export class ExpenseReportsComponent implements OnInit, OnDestroy {
  private readonly api = inject(TimesheetsApiService);
  private readonly message = inject(NzMessageService);
  private readonly i18n = inject(I18nService);
  private readonly sanitizer = inject(DomSanitizer);
  readonly canWrite = inject(PermissionsService).canWrite('projects');

  readonly statuses: ExpenseStatus[] = ['Draft', 'Submitted', 'Approved', 'Rejected', 'Paid'];
  readonly statusColor = statusColor;

  readonly reports = signal<ExpenseReport[]>([]);
  readonly options = signal<TimesheetOptions | null>(null);
  readonly loading = signal(false);
  readonly saving = signal(false);
  readonly error = signal(false);
  readonly mine = signal(true);
  readonly status = signal<ExpenseStatus | null>(null);
  readonly draft = signal<ReportDraft | null>(null);
  readonly rejectOpen = signal(false);
  readonly rejecting = signal<ExpenseReport | null>(null);
  readonly previewUrl = signal<string | null>(null);
  readonly previewIsPdf = signal(false);

  readonly currencies = computed<ExpenseCurrency[]>(
    () => this.options()?.currencies ?? ['CHF', 'EUR'],
  );
  readonly categories = computed(() => this.options()?.expense_categories ?? []);
  readonly projects = computed<ProjectOption[]>(() => this.options()?.projects ?? []);
  readonly editable = computed(() => {
    const draft = this.draft();

    return draft !== null && EDITABLE.includes(draft.status) && (draft.id === null || this.mine());
  });
  readonly totals = computed(() => {
    const draft = this.draft();

    return draft === null ? { total: 0, billable: 0, reimbursable: 0, vat: 0 } : draftTotals(draft);
  });

  async ngOnInit(): Promise<void> {
    await Promise.all([this.load(), this.loadOptions()]);
  }

  ngOnDestroy(): void {
    this.closePreview();
  }

  canEdit(status: ExpenseStatus): boolean {
    return EDITABLE.includes(status);
  }

  previewSafeUrl(): SafeResourceUrl {
    return this.sanitizer.bypassSecurityTrustResourceUrl(this.previewUrl() ?? '');
  }

  async load(): Promise<void> {
    this.loading.set(true);
    this.error.set(false);

    try {
      this.reports.set(
        (
          await firstValueFrom(
            this.api.expenseReports({ status: this.status(), mine: this.mine() }),
          )
        ).data,
      );
    } catch {
      this.error.set(true);
    } finally {
      this.loading.set(false);
    }
  }

  private async loadOptions(): Promise<void> {
    try {
      this.options.set((await firstValueFrom(this.api.options())).data);
    } catch {
      this.error.set(true);
    }
  }

  async onScope(mine: boolean): Promise<void> {
    this.mine.set(mine);
    await this.load();
  }

  async onStatus(status: ExpenseStatus | null): Promise<void> {
    this.status.set(status);
    await this.load();
  }

  openNew(): void {
    const today = todayIso();

    this.draft.set({
      id: null,
      title: '',
      period_start: today,
      period_end: today,
      currency: this.currencies()[0],
      status: 'Draft',
      rejection_reason: null,
      items: [this.blankItem(today)],
    });
  }

  async open(id: string): Promise<void> {
    try {
      this.draft.set(fromReport((await firstValueFrom(this.api.expenseReport(id))).data));
    } catch {
      this.message.error(this.i18n.translate('PROJECT_TIMESHEETS.ERROR_GENERIC'));
    }
  }

  closeEditor(): void {
    this.draft.set(null);
    this.closePreview();
  }

  patch(change: Partial<ReportDraft>): void {
    this.draft.update((draft) => (draft === null ? draft : { ...draft, ...change }));
  }

  patchItem(index: number, change: Partial<ItemDraft>): void {
    this.draft.update((draft) =>
      draft === null
        ? draft
        : {
            ...draft,
            items: draft.items.map((item, i) => (i === index ? { ...item, ...change } : item)),
          },
    );
  }

  addItem(): void {
    const last = this.draft()?.items.at(-1);

    this.draft.update((draft) =>
      draft === null
        ? draft
        : {
            ...draft,
            items: [
              ...draft.items,
              {
                ...this.blankItem(last?.expense_date ?? todayIso()),
                project_id: last?.project_id ?? null,
              },
            ],
          },
    );
  }

  removeItem(index: number): void {
    this.draft.update((draft) =>
      draft === null ? draft : { ...draft, items: draft.items.filter((_, i) => i !== index) },
    );
  }

  wbsOf(projectId: string | null): WbsOption[] {
    return this.projects().find((project) => project.id === projectId)?.wbs_nodes ?? [];
  }

  amountOf(item: ItemDraft): number {
    return itemAmount(item);
  }

  vatOf(item: ItemDraft): number {
    return vatOfGross(itemAmount(item), item.vat_rate);
  }

  /** Switching a line to mileage fills the default rate per kilometre of the company when none is set. */
  private blankItem(date: string): ItemDraft {
    return {
      id: null,
      expense_date: date,
      project_id: null,
      wbs_node_id: null,
      category_code: 'TRAVEL',
      description: '',
      amount: null,
      currency: this.draft()?.currency ?? this.currencies()[0],
      exchange_rate: 1,
      vat_rate: 0,
      is_billable: true,
      is_reimbursable: true,
      mileage_km: null,
      mileage_rate: Number(this.options()?.default_mileage_rate ?? 0) || null,
      has_receipt: false,
    };
  }

  /** Pre-save checks the server repeats: a title, ordered dates and, on every line, a project, a description and an amount. */
  validationErrors(draft: ReportDraft): string[] {
    const errors: string[] = [];

    if (draft.title.trim() === '') {
      errors.push('PROJECT_TIMESHEETS.EXP_ERR_TITLE');
    }

    if (draft.period_end < draft.period_start) {
      errors.push('PROJECT_TIMESHEETS.EXP_ERR_PERIOD');
    }

    if (draft.items.length === 0) {
      errors.push('PROJECT_TIMESHEETS.EXP_ERR_NO_ITEMS');
    }

    if (
      draft.items.some(
        (item) =>
          item.project_id === null || item.description.trim() === '' || itemAmount(item) <= 0,
      )
    ) {
      errors.push('PROJECT_TIMESHEETS.EXP_ERR_ITEM');
    }

    return errors;
  }

  async save(submit: boolean): Promise<void> {
    const draft = this.draft();

    if (draft === null) {
      return;
    }

    const problems = this.validationErrors(draft);

    if (problems.length > 0) {
      this.message.error(this.i18n.translate(problems[0]));

      return;
    }

    this.saving.set(true);

    try {
      const payload = toPayload(draft);
      const saved = (
        await firstValueFrom(
          draft.id
            ? this.api.updateExpenseReport(draft.id, payload)
            : this.api.createExpenseReport(payload),
        )
      ).data;
      const final = submit
        ? (await firstValueFrom(this.api.submitExpenseReport(saved.id))).data
        : saved;

      this.message.success(
        this.i18n.translate(
          submit ? 'PROJECT_TIMESHEETS.EXP_SUBMITTED' : 'PROJECT_TIMESHEETS.SAVED',
        ),
      );
      this.draft.set(submit ? null : fromReport(final));
      await this.load();
    } catch {
      this.message.error(this.i18n.translate('PROJECT_TIMESHEETS.ERROR_GENERIC'));
    } finally {
      this.saving.set(false);
    }
  }

  async remove(): Promise<void> {
    const id = this.draft()?.id;

    if (!id) {
      return;
    }

    try {
      await firstValueFrom(this.api.deleteExpenseReport(id));
      this.closeEditor();
      await this.load();
    } catch {
      this.message.error(this.i18n.translate('PROJECT_TIMESHEETS.ERROR_GENERIC'));
    }
  }

  async onFile(item: ItemDraft, event: Event): Promise<void> {
    const input = event.target as HTMLInputElement;
    const file = input.files?.[0];
    const reportId = this.draft()?.id;

    if (!file || !item.id || !reportId) {
      return;
    }

    if (file.size > RECEIPT_MAX_BYTES || !RECEIPT_TYPES.includes(file.type)) {
      this.message.error(this.i18n.translate('PROJECT_TIMESHEETS.EXP_ERR_RECEIPT'));
      input.value = '';

      return;
    }

    try {
      await firstValueFrom(this.api.uploadReceipt(reportId, item.id, file));
      this.message.success(this.i18n.translate('PROJECT_TIMESHEETS.EXP_RECEIPT_UPLOADED'));
      await this.open(reportId);
    } catch {
      this.message.error(this.i18n.translate('PROJECT_TIMESHEETS.ERROR_GENERIC'));
    }
  }

  async preview(item: ItemDraft): Promise<void> {
    const reportId = this.draft()?.id;

    if (!item.id || !reportId) {
      return;
    }

    try {
      const blob = await firstValueFrom(this.api.receipt(reportId, item.id));

      this.closePreview();
      this.previewIsPdf.set(blob.type === 'application/pdf');
      this.previewUrl.set(URL.createObjectURL(blob));
    } catch {
      this.message.error(this.i18n.translate('PROJECT_TIMESHEETS.ERROR_GENERIC'));
    }
  }

  closePreview(): void {
    const url = this.previewUrl();

    if (url !== null) {
      URL.revokeObjectURL(url);
      this.previewUrl.set(null);
    }
  }

  async approve(report: ExpenseReport): Promise<void> {
    await this.act(
      () => this.api.approveExpenseReport(report.id),
      'PROJECT_TIMESHEETS.EXP_APPROVED',
    );
  }

  async markPaid(report: ExpenseReport): Promise<void> {
    await this.act(() => this.api.markExpenseReportPaid(report.id), 'PROJECT_TIMESHEETS.EXP_PAID');
  }

  askReject(report: ExpenseReport): void {
    this.rejecting.set(report);
    this.rejectOpen.set(true);
  }

  async reject(reason: string): Promise<void> {
    const report = this.rejecting();

    if (report === null) {
      return;
    }

    await this.act(
      () => this.api.rejectExpenseReport(report.id, reason),
      'PROJECT_TIMESHEETS.EXP_REJECTED',
    );
    this.rejectOpen.set(false);
  }

  private async act(call: () => Observable<unknown>, successKey: string): Promise<void> {
    this.saving.set(true);

    try {
      await firstValueFrom(call());
      this.message.success(this.i18n.translate(successKey));
      await this.load();
    } catch {
      this.message.error(this.i18n.translate('PROJECT_TIMESHEETS.ERROR_GENERIC'));
    } finally {
      this.saving.set(false);
    }
  }
}

const RECEIPT_MAX_BYTES = 10 * 1024 * 1024;
const RECEIPT_TYPES = ['image/jpeg', 'image/png', 'application/pdf'];
