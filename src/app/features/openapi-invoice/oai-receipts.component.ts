import { DatePipe } from '@angular/common';
import { Component, inject, OnInit, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { NzAlertModule } from 'ng-zorro-antd/alert';
import { NzButtonModule } from 'ng-zorro-antd/button';
import { NzEmptyModule } from 'ng-zorro-antd/empty';
import { NzInputModule } from 'ng-zorro-antd/input';
import { NzMessageService } from 'ng-zorro-antd/message';
import { NzModalModule } from 'ng-zorro-antd/modal';
import { NzPopconfirmModule } from 'ng-zorro-antd/popconfirm';
import { NzSelectModule } from 'ng-zorro-antd/select';
import { NzSpinModule } from 'ng-zorro-antd/spin';
import { NzSwitchModule } from 'ng-zorro-antd/switch';
import { NzTableModule } from 'ng-zorro-antd/table';
import { NzTagModule } from 'ng-zorro-antd/tag';
import {
  OAI_RECEIPT_KINDS,
  OAI_RECEIPT_STATUSES,
  OAI_RECEIPT_TYPES,
  OAI_VAT_RATE_CODES,
  OaiReceipt,
  OaiReceiptKind,
  OaiReceiptPayload,
  OaiReturnPayload,
  PermissionsService,
  TranslateService,
} from '@core';
import { PageHeaderComponent, TranslatePipe } from '@shared';
import { OaiReceiptsStore } from './oai-receipts.store';
import { OaiOutcome, OPENAPI_INVOICE_MODULE, receiptStatusColor } from './openapi-invoice.util';

interface IssueLine {
  description: string;
  quantity: number;
  unit_price: number;
  vat_rate_code: string;
  discount: number;
}

interface IssueForm {
  fiscal_id: string;
  lines: IssueLine[];
  cash: number;
  electronic: number;
  ticket_amount: number;
  ticket_quantity: number;
  discount: number;
  invoice_issuing: boolean;
  lottery_code: string;
  store_id: string;
  cr_id: string;
  cashier_id: string;
  customer_tax_code: string;
  additional_text: string;
}

const BLANK_ISSUE: IssueForm = {
  fiscal_id: '',
  lines: [{ description: '', quantity: 1, unit_price: 0, vat_rate_code: '22', discount: 0 }],
  cash: 0,
  electronic: 0,
  ticket_amount: 0,
  ticket_quantity: 0,
  discount: 0,
  invoice_issuing: false,
  lottery_code: '',
  store_id: '',
  cr_id: '',
  cashier_id: '',
  customer_tax_code: '',
  additional_text: '',
};

/** The VAT code as an e-receipt wants it: numeric rates with two decimals (`22.00`), natures (`N1`...) unchanged. */
export function eReceiptVatCode(code: string): string {
  return /^\d/.test(code) ? Number(code).toFixed(2) : code;
}

/** Whether the clock of Rome is inside the 23:55-00:00 window in which the Agency queues receipts. */
export function isInQueueWindow(now: Date = new Date()): boolean {
  const parts = new Intl.DateTimeFormat('en-GB', {
    timeZone: 'Europe/Rome',
    hour: '2-digit',
    minute: '2-digit',
    hourCycle: 'h23',
  }).formatToParts(now);
  const hour = Number(parts.find((part) => part.type === 'hour')?.value ?? '0');
  const minute = Number(parts.find((part) => part.type === 'minute')?.value ?? '0');
  return hour * 60 + minute >= 23 * 60 + 55;
}

/** Italian receipts (IT-receipts) and e-receipts (IT-e-receipts): history, issue, return, void, returnable items and the Agency queue window notice. */
@Component({
  selector: 'app-oai-receipts',
  imports: [
    DatePipe,
    FormsModule,
    NzAlertModule,
    NzButtonModule,
    NzEmptyModule,
    NzInputModule,
    NzModalModule,
    NzPopconfirmModule,
    NzSelectModule,
    NzSpinModule,
    NzSwitchModule,
    NzTableModule,
    NzTagModule,
    PageHeaderComponent,
    TranslatePipe,
  ],
  providers: [OaiReceiptsStore],
  styleUrl: './openapi-invoice.scss',
  template: `
    <app-page-header
      [title]="'PAGE_TITLE.OPENAPI_INVOICE_RECEIPTS' | translate"
      [subtitle]="'openapiInvoice.hint.receipts' | translate"
    ></app-page-header>

    @if (store.error(); as error) {
      <nz-alert
        class="feedback"
        nzType="error"
        nzShowIcon
        [nzMessage]="error | translate"
      ></nz-alert>
    }

    @if (windowActive()) {
      <nz-alert
        class="feedback"
        nzType="warning"
        nzShowIcon
        data-test="queue-window-active"
        [nzMessage]="'openapiInvoice.notice.queueWindowActive' | translate"
        [nzDescription]="'openapiInvoice.notice.queueWindow' | translate"
      ></nz-alert>
    } @else {
      <nz-alert
        class="feedback"
        nzType="info"
        nzShowIcon
        data-test="queue-window"
        [nzMessage]="'openapiInvoice.notice.queueWindow' | translate"
      ></nz-alert>
    }

    <div class="toolbar">
      <div class="field">
        <span>{{ 'openapiInvoice.filter.kind' | translate }}</span>
        <nz-select [ngModel]="store.kind()" (ngModelChange)="switchKind($event)" data-test="kind">
          @for (item of kinds; track item) {
            <nz-option
              [nzValue]="item"
              [nzLabel]="'openapiInvoice.receiptKind.' + item | translate"
            ></nz-option>
          }
        </nz-select>
      </div>
      <label class="field" for="oai-rc-status">
        <span>{{ 'openapiInvoice.filter.status' | translate }}</span>
        <nz-select
          nzId="oai-rc-status"
          nzMode="multiple"
          nzAllowClear
          [(ngModel)]="statuses"
          (ngModelChange)="reload()"
        >
          @for (item of statusOptions; track item) {
            <nz-option
              [nzValue]="item"
              [nzLabel]="'openapiInvoice.receiptStatus.' + item | translate"
            ></nz-option>
          }
        </nz-select>
      </label>
      <label class="field" for="oai-rc-type">
        <span>{{ 'openapiInvoice.filter.type' | translate }}</span>
        <nz-select
          nzId="oai-rc-type"
          nzMode="multiple"
          nzAllowClear
          [(ngModel)]="types"
          (ngModelChange)="reload()"
        >
          @for (item of typeOptions; track item) {
            <nz-option
              [nzValue]="item"
              [nzLabel]="'openapiInvoice.receiptType.' + item | translate"
            ></nz-option>
          }
        </nz-select>
      </label>
      <label class="field" for="oai-rc-search">
        <span>{{ 'openapiInvoice.filter.documentNumber' | translate }}</span>
        <input
          nz-input
          id="oai-rc-search"
          [(ngModel)]="search"
          (keyup.enter)="reload()"
          (blur)="reload()"
        />
      </label>
      <span class="spacer"></span>
      <button
        nz-button
        type="button"
        data-test="sync"
        [disabled]="!canWrite"
        [nzLoading]="store.busy()"
        (click)="sync()"
      >
        {{ 'openapiInvoice.action.sync' | translate }}
      </button>
      <button
        nz-button
        nzType="primary"
        type="button"
        data-test="issue"
        [disabled]="!canWrite"
        (click)="openIssue()"
      >
        {{ 'openapiInvoice.action.issueReceipt' | translate }}
      </button>
    </div>

    <nz-spin [nzSpinning]="store.loading()">
      <nz-table
        #list
        nzSize="small"
        [nzData]="store.receipts()"
        [nzShowPagination]="false"
        [nzScroll]="{ x: '1000px' }"
      >
        <thead>
          <tr>
            <th scope="col">{{ 'openapiInvoice.column.status' | translate }}</th>
            <th scope="col">{{ 'openapiInvoice.column.type' | translate }}</th>
            <th scope="col">{{ 'openapiInvoice.column.document' | translate }}</th>
            <th scope="col">{{ 'openapiInvoice.column.documentDate' | translate }}</th>
            <th scope="col">{{ 'openapiInvoice.column.total' | translate }}</th>
            <th scope="col">{{ 'openapiInvoice.column.error' | translate }}</th>
            <th scope="col"></th>
          </tr>
        </thead>
        <tbody>
          @for (row of list.data; track row.id) {
            <tr>
              <td>
                <nz-tag [nzColor]="color(row.status)">{{
                  'openapiInvoice.receiptStatus.' + row.status | translate
                }}</nz-tag>
                @if (row.queued_window_notice_at) {
                  <nz-tag nzColor="orange">{{
                    'openapiInvoice.flag.queuedWindow' | translate
                  }}</nz-tag>
                }
              </td>
              <td>{{ 'openapiInvoice.receiptType.' + row.type | translate }}</td>
              <td>{{ row.document_number ?? row.remote_id }}</td>
              <td>{{ row.document_date | date: 'short' }}</td>
              <td>{{ row.total_amount }}</td>
              <td>
                @if (row.error_message) {
                  <span class="hint">{{ row.error_code }} {{ row.error_message }}</span>
                }
              </td>
              <td>
                <div class="inline">
                  <button
                    nz-button
                    nzSize="small"
                    type="button"
                    data-test="refresh"
                    [disabled]="!canWrite"
                    (click)="refresh(row)"
                  >
                    {{ 'openapiInvoice.action.refresh' | translate }}
                  </button>
                  <button
                    nz-button
                    nzSize="small"
                    type="button"
                    data-test="return"
                    [disabled]="!canWrite || row.type !== 'sale' || !returnable(row)"
                    (click)="openReturn(row)"
                  >
                    {{ 'openapiInvoice.action.returnItems' | translate }}
                  </button>
                  <button
                    nz-button
                    nzSize="small"
                    nzDanger
                    type="button"
                    data-test="void"
                    nz-popconfirm
                    [nzPopconfirmTitle]="'openapiInvoice.confirm.voidReceipt' | translate"
                    [disabled]="!canWrite || row.type !== 'sale' || !voidable(row)"
                    (nzOnConfirm)="voidReceipt(row)"
                  >
                    {{ 'openapiInvoice.action.voidReceipt' | translate }}
                  </button>
                </div>
              </td>
            </tr>
          } @empty {
            <tr>
              <td colspan="7">
                <nz-empty
                  [nzNotFoundContent]="'openapiInvoice.empty.receipts' | translate"
                ></nz-empty>
              </td>
            </tr>
          }
        </tbody>
      </nz-table>
    </nz-spin>

    <nz-modal
      [nzVisible]="issueOpen()"
      [nzTitle]="'openapiInvoice.title.issueReceipt' | translate"
      [nzOkText]="'openapiInvoice.action.issue' | translate"
      [nzCancelText]="'openapiInvoice.action.cancel' | translate"
      [nzOkLoading]="store.busy()"
      nzWidth="880"
      (nzOnCancel)="issueOpen.set(false)"
      (nzOnOk)="issue()"
    >
      <ng-container *nzModalContent>
        @if (windowActive()) {
          <nz-alert
            nzType="warning"
            nzShowIcon
            [nzMessage]="'openapiInvoice.notice.queueWindowActive' | translate"
          ></nz-alert>
        }
        <div class="grid">
          <label class="field" for="oai-is-fiscal">
            <span>{{ 'openapiInvoice.field.fiscalId' | translate }}</span>
            <input
              nz-input
              id="oai-is-fiscal"
              [ngModel]="issueForm().fiscal_id"
              (ngModelChange)="patchIssue({ fiscal_id: $event })"
            />
          </label>
          @if (store.kind() === 'e-receipt') {
            <label class="field" for="oai-is-store">
              <span>{{ 'openapiInvoice.field.storeId' | translate }}</span>
              <input
                nz-input
                id="oai-is-store"
                [ngModel]="issueForm().store_id"
                (ngModelChange)="patchIssue({ store_id: $event })"
              />
            </label>
            <label class="field" for="oai-is-cr">
              <span>{{ 'openapiInvoice.field.cashRegisterId' | translate }}</span>
              <input
                nz-input
                id="oai-is-cr"
                [ngModel]="issueForm().cr_id"
                (ngModelChange)="patchIssue({ cr_id: $event })"
              />
            </label>
            <label class="field" for="oai-is-cashier">
              <span>{{ 'openapiInvoice.field.cashierId' | translate }}</span>
              <input
                nz-input
                id="oai-is-cashier"
                [ngModel]="issueForm().cashier_id"
                (ngModelChange)="patchIssue({ cashier_id: $event })"
              />
            </label>
            <label class="field" for="oai-is-customer">
              <span>{{ 'openapiInvoice.field.customerTaxCode' | translate }}</span>
              <input
                nz-input
                id="oai-is-customer"
                maxlength="16"
                [ngModel]="issueForm().customer_tax_code"
                (ngModelChange)="patchIssue({ customer_tax_code: $event })"
              />
            </label>
          }
        </div>
        <h4>{{ 'openapiInvoice.section.lines' | translate }}</h4>
        <table class="items-table">
          <thead>
            <tr>
              <th scope="col">{{ 'openapiInvoice.field.description' | translate }}</th>
              <th scope="col">{{ 'openapiInvoice.field.quantity' | translate }}</th>
              <th scope="col">{{ 'openapiInvoice.field.unitPrice' | translate }}</th>
              <th scope="col">{{ 'openapiInvoice.field.vatRate' | translate }}</th>
              <th scope="col">{{ 'openapiInvoice.field.discount' | translate }}</th>
              <th scope="col"></th>
            </tr>
          </thead>
          <tbody>
            @for (line of issueForm().lines; track $index) {
              <tr>
                <td>
                  <input
                    nz-input
                    [ngModel]="line.description"
                    (ngModelChange)="patchLine($index, { description: $event })"
                  />
                </td>
                <td>
                  <input
                    nz-input
                    type="number"
                    step="0.001"
                    [ngModel]="line.quantity"
                    (ngModelChange)="patchLine($index, { quantity: +$event })"
                  />
                </td>
                <td>
                  <input
                    nz-input
                    type="number"
                    step="0.01"
                    [ngModel]="line.unit_price"
                    (ngModelChange)="patchLine($index, { unit_price: +$event })"
                  />
                </td>
                <td>
                  <nz-select
                    [ngModel]="line.vat_rate_code"
                    (ngModelChange)="patchLine($index, { vat_rate_code: $event })"
                  >
                    @for (code of vatCodes; track code) {
                      <nz-option [nzValue]="code" [nzLabel]="code"></nz-option>
                    }
                  </nz-select>
                </td>
                <td>
                  <input
                    nz-input
                    type="number"
                    step="0.01"
                    [ngModel]="line.discount"
                    (ngModelChange)="patchLine($index, { discount: +$event })"
                  />
                </td>
                <td>
                  <button
                    nz-button
                    nzSize="small"
                    nzDanger
                    type="button"
                    (click)="removeLine($index)"
                  >
                    {{ 'openapiInvoice.action.remove' | translate }}
                  </button>
                </td>
              </tr>
            }
          </tbody>
        </table>
        <button nz-button nzSize="small" type="button" data-test="add-line" (click)="addLine()">
          {{ 'openapiInvoice.action.addLine' | translate }}
        </button>
        <h4>{{ 'openapiInvoice.section.payments' | translate }}</h4>
        <div class="grid">
          <label class="field" for="oai-is-cash">
            <span>{{ 'openapiInvoice.field.cashPayment' | translate }}</span>
            <input
              nz-input
              id="oai-is-cash"
              type="number"
              step="0.01"
              [ngModel]="issueForm().cash"
              (ngModelChange)="patchIssue({ cash: +$event })"
            />
          </label>
          <label class="field" for="oai-is-electronic">
            <span>{{ 'openapiInvoice.field.electronicPayment' | translate }}</span>
            <input
              nz-input
              id="oai-is-electronic"
              type="number"
              step="0.01"
              [ngModel]="issueForm().electronic"
              (ngModelChange)="patchIssue({ electronic: +$event })"
            />
          </label>
          <label class="field" for="oai-is-ticket">
            <span>{{ 'openapiInvoice.field.ticketPayment' | translate }}</span>
            <input
              nz-input
              id="oai-is-ticket"
              type="number"
              step="0.01"
              [ngModel]="issueForm().ticket_amount"
              (ngModelChange)="patchIssue({ ticket_amount: +$event })"
            />
          </label>
          <label class="field" for="oai-is-ticketq">
            <span>{{ 'openapiInvoice.field.ticketQuantity' | translate }}</span>
            <input
              nz-input
              id="oai-is-ticketq"
              type="number"
              [ngModel]="issueForm().ticket_quantity"
              (ngModelChange)="patchIssue({ ticket_quantity: +$event })"
            />
          </label>
          <label class="field" for="oai-is-discount">
            <span>{{ 'openapiInvoice.field.discount' | translate }}</span>
            <input
              nz-input
              id="oai-is-discount"
              type="number"
              step="0.01"
              [ngModel]="issueForm().discount"
              (ngModelChange)="patchIssue({ discount: +$event })"
            />
          </label>
          <label class="field" for="oai-is-lottery">
            <span>{{ 'openapiInvoice.field.lotteryCode' | translate }}</span>
            <input
              nz-input
              id="oai-is-lottery"
              maxlength="8"
              [ngModel]="issueForm().lottery_code"
              (ngModelChange)="patchIssue({ lottery_code: $event })"
            />
          </label>
          <label class="field switch" for="oai-is-invoice">
            <span>{{ 'openapiInvoice.field.invoiceIssuing' | translate }}</span>
            <nz-switch
              nzId="oai-is-invoice"
              [ngModel]="issueForm().invoice_issuing"
              (ngModelChange)="patchIssue({ invoice_issuing: $event })"
            ></nz-switch>
          </label>
          @if (store.kind() === 'e-receipt') {
            <label class="field wide" for="oai-is-text">
              <span>{{ 'openapiInvoice.field.additionalText' | translate }}</span>
              <input
                nz-input
                id="oai-is-text"
                [ngModel]="issueForm().additional_text"
                (ngModelChange)="patchIssue({ additional_text: $event })"
              />
            </label>
          }
        </div>
        @if (formError(); as formError) {
          <nz-alert nzType="error" nzShowIcon [nzMessage]="formError | translate"></nz-alert>
        }
      </ng-container>
    </nz-modal>

    <nz-modal
      [nzVisible]="returning() !== null"
      [nzTitle]="'openapiInvoice.title.returnItems' | translate"
      [nzOkText]="'openapiInvoice.action.confirmReturn' | translate"
      [nzCancelText]="'openapiInvoice.action.cancel' | translate"
      [nzOkLoading]="store.busy()"
      nzWidth="720"
      (nzOnCancel)="returning.set(null)"
      (nzOnOk)="confirmReturn()"
    >
      <ng-container *nzModalContent>
        <p class="hint">{{ 'openapiInvoice.hint.returnItems' | translate }}</p>
        <table class="items-table">
          <thead>
            <tr>
              <th scope="col">{{ 'openapiInvoice.field.description' | translate }}</th>
              <th scope="col">{{ 'openapiInvoice.field.quantity' | translate }}</th>
              <th scope="col">{{ 'openapiInvoice.field.quantityToReturn' | translate }}</th>
            </tr>
          </thead>
          <tbody>
            @for (item of returnRows(); track item.id) {
              <tr>
                <td>{{ item.description }}</td>
                <td>{{ item.available }}</td>
                <td>
                  <input
                    nz-input
                    type="number"
                    min="0"
                    step="0.001"
                    [ngModel]="returnQuantities()[item.id] ?? 0"
                    (ngModelChange)="setReturnQuantity(item.id, +$event)"
                  />
                </td>
              </tr>
            } @empty {
              <tr>
                <td colspan="3">{{ 'openapiInvoice.empty.returnable' | translate }}</td>
              </tr>
            }
          </tbody>
        </table>
        @if (formError(); as formError) {
          <nz-alert nzType="error" nzShowIcon [nzMessage]="formError | translate"></nz-alert>
        }
      </ng-container>
    </nz-modal>
  `,
})
export class OaiReceiptsComponent implements OnInit {
  protected readonly store = inject(OaiReceiptsStore);
  private readonly message = inject(NzMessageService);
  private readonly i18n = inject(TranslateService);

  protected readonly canWrite = inject(PermissionsService).canWrite(OPENAPI_INVOICE_MODULE);
  protected readonly kinds = OAI_RECEIPT_KINDS;
  protected readonly statusOptions = OAI_RECEIPT_STATUSES;
  protected readonly typeOptions = OAI_RECEIPT_TYPES;
  protected readonly vatCodes = OAI_VAT_RATE_CODES;
  protected readonly color = receiptStatusColor;

  protected statuses: string[] = [];
  protected types: string[] = [];
  protected search = '';

  protected readonly windowActive = signal(isInQueueWindow());
  protected readonly issueOpen = signal(false);
  protected readonly issueForm = signal<IssueForm>({
    ...BLANK_ISSUE,
    lines: [...BLANK_ISSUE.lines],
  });
  protected readonly formError = signal<string | null>(null);
  protected readonly returning = signal<OaiReceipt | null>(null);
  protected readonly returnQuantities = signal<Record<string, number>>({});

  ngOnInit(): void {
    void this.reload();
  }

  protected async reload(): Promise<void> {
    this.windowActive.set(isInQueueWindow());
    await this.store.load(this.store.kind(), {
      status: this.statuses.length > 0 ? this.statuses.join(',') : undefined,
      type: this.types.length > 0 ? this.types.join(',') : undefined,
      document_number: this.search.trim() === '' ? undefined : this.search.trim(),
    });
  }

  protected async switchKind(kind: OaiReceiptKind): Promise<void> {
    await this.store.load(kind, {});
    this.statuses = [];
    this.types = [];
    this.search = '';
  }

  protected voidable(row: OaiReceipt): boolean {
    return row.kind === 'e-receipt' ? row.is_voidable : row.status !== 'voided';
  }

  protected returnable(row: OaiReceipt): boolean {
    return row.kind === 'e-receipt' ? row.is_returnable : row.status !== 'voided';
  }

  protected async sync(): Promise<void> {
    this.report(await this.store.sync(), 'openapiInvoice.toast.synced');
  }

  protected async refresh(row: OaiReceipt): Promise<void> {
    this.report(await this.store.refresh(row.id), 'openapiInvoice.toast.refreshed');
  }

  protected async voidReceipt(row: OaiReceipt): Promise<void> {
    this.report(await this.store.voidReceipt(row.id), 'openapiInvoice.toast.receiptVoided');
  }

  // --- Issue ---

  protected openIssue(): void {
    this.issueForm.set({ ...BLANK_ISSUE, lines: [{ ...BLANK_ISSUE.lines[0] }] });
    this.formError.set(null);
    this.windowActive.set(isInQueueWindow());
    this.issueOpen.set(true);
  }

  protected patchIssue(change: Partial<IssueForm>): void {
    this.issueForm.update((current) => ({ ...current, ...change }));
  }

  protected patchLine(index: number, change: Partial<IssueLine>): void {
    this.issueForm.update((current) => ({
      ...current,
      lines: current.lines.map((line, position) =>
        position === index ? { ...line, ...change } : line,
      ),
    }));
  }

  protected addLine(): void {
    this.issueForm.update((current) => ({
      ...current,
      lines: [
        ...current.lines,
        { description: '', quantity: 1, unit_price: 0, vat_rate_code: '22', discount: 0 },
      ],
    }));
  }

  protected removeLine(index: number): void {
    this.issueForm.update((current) => ({
      ...current,
      lines: current.lines.filter((_, position) => position !== index),
    }));
  }

  protected payloadOf(form: IssueForm): OaiReceiptPayload {
    const electronic = this.store.kind() === 'e-receipt';
    const money = (value: number): number | string => (electronic ? value.toFixed(2) : value);
    const payload: OaiReceiptPayload = {
      fiscal_id: form.fiscal_id.trim(),
      items: form.lines.map((line) => ({
        description: line.description.trim(),
        quantity: electronic ? String(line.quantity) : line.quantity,
        unit_price: money(line.unit_price),
        vat_rate_code: electronic ? eReceiptVatCode(line.vat_rate_code) : line.vat_rate_code,
        ...(line.discount > 0 ? { discount: money(line.discount) } : {}),
      })),
      cash_payment_amount: money(form.cash),
      invoice_issuing: form.invoice_issuing,
    };
    if (form.electronic > 0) payload.electronic_payment_amount = money(form.electronic);
    if (form.ticket_amount > 0)
      payload.ticket_restaurant_payment_amount = money(form.ticket_amount);
    if (form.ticket_quantity > 0) payload.ticket_restaurant_quantity = form.ticket_quantity;
    if (form.discount > 0) payload.discount = money(form.discount);
    if (form.lottery_code.trim() !== '')
      payload.lottery_code = form.lottery_code.trim().toUpperCase();
    if (electronic) {
      if (form.store_id.trim() !== '') payload.store_id = form.store_id.trim();
      if (form.cr_id.trim() !== '') payload.cr_id = form.cr_id.trim();
      if (form.cashier_id.trim() !== '') payload.cashier_id = form.cashier_id.trim();
      if (form.customer_tax_code.trim() !== '')
        payload.customer_tax_code = form.customer_tax_code.trim().toUpperCase();
      if (form.additional_text.trim() !== '') payload.additional_text = form.additional_text.trim();
    }
    return payload;
  }

  protected async issue(): Promise<void> {
    const form = this.issueForm();
    if (
      form.fiscal_id.trim() === '' ||
      form.lines.length === 0 ||
      form.lines.some((line) => line.description.trim() === '')
    ) {
      this.formError.set('openapiInvoice.error.requiredFields');
      return;
    }
    this.formError.set(null);
    const outcome = await this.store.create(this.payloadOf(form));
    if (outcome.ok) {
      this.issueOpen.set(false);
      if (this.store.queueWindow()?.active) {
        this.message.warning(this.i18n.instant('openapiInvoice.notice.queueWindowActive'));
      }
    }
    this.report(outcome, 'openapiInvoice.toast.receiptIssued');
  }

  // --- Return ---

  protected async openReturn(row: OaiReceipt): Promise<void> {
    this.returnQuantities.set({});
    this.formError.set(null);
    this.returning.set(row);
    if (row.kind === 'e-receipt') {
      await this.store.loadReturnable(row.id);
    }
  }

  protected returnRows(): { id: string; description: string; available: number }[] {
    const row = this.returning();
    if (!row) {
      return [];
    }
    if (row.kind === 'e-receipt') {
      return this.store.returnable().map((item, index) => ({
        id: String(item.id ?? index),
        description: String(item.description ?? ''),
        available: Number(item.returnable_quantity ?? item.quantity ?? 0),
      }));
    }
    return row.items.map((item, index) => ({
      id: String(item.id ?? index),
      description: item.description,
      available: Number(item.quantity) - Number(item.return ?? 0),
    }));
  }

  protected setReturnQuantity(id: string, quantity: number): void {
    this.returnQuantities.update((current) => ({ ...current, [id]: quantity }));
  }

  protected async confirmReturn(): Promise<void> {
    const row = this.returning();
    if (!row) {
      return;
    }
    const items = this.returnRows()
      .map((item) => ({
        id: row.kind === 'e-receipt' ? Number(item.id) : item.id,
        quantity: this.returnQuantities()[item.id] ?? 0,
        available: item.available,
      }))
      .filter((item) => item.quantity > 0);
    if (items.length === 0 || items.some((item) => item.quantity > item.available)) {
      this.formError.set('openapiInvoice.error.returnQuantity');
      return;
    }
    this.formError.set(null);
    const payload: OaiReturnPayload = {
      items: items.map(({ id, quantity }) => ({ id, quantity })),
    };
    if (row.kind === 'e-receipt') {
      if (row.store_id) payload.store_id = row.store_id;
      if (row.cr_id) payload.cr_id = row.cr_id;
      if (row.cashier_id) payload.cashier_id = row.cashier_id;
    }
    const outcome = await this.store.returnItems(row.id, payload);
    if (outcome.ok) {
      this.returning.set(null);
    }
    this.report(outcome, 'openapiInvoice.toast.receiptReturned');
  }

  private report(outcome: OaiOutcome, successKey: string): void {
    if (outcome.ok) {
      this.message.success(this.i18n.instant(successKey));
    } else {
      this.message.error(this.i18n.instant(outcome.errorKey ?? 'openapiInvoice.error.unknown'));
    }
  }
}
