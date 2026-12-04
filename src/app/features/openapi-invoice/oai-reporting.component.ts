import { DatePipe } from '@angular/common';
import { Component, inject, OnInit, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { NzAlertModule } from 'ng-zorro-antd/alert';
import { NzButtonModule } from 'ng-zorro-antd/button';
import { NzEmptyModule } from 'ng-zorro-antd/empty';
import { NzInputModule } from 'ng-zorro-antd/input';
import { NzMessageService } from 'ng-zorro-antd/message';
import { NzSelectModule } from 'ng-zorro-antd/select';
import { NzSpinModule } from 'ng-zorro-antd/spin';
import { NzTableModule } from 'ng-zorro-antd/table';
import { NzTagModule } from 'ng-zorro-antd/tag';
import { OaiEreport, OaiEreportPayload, PermissionsService, TranslateService } from '@core';
import { PageHeaderComponent, TranslatePipe } from '@shared';
import { OaiReportingStore } from './oai-reporting.store';
import {
  OaiOutcome,
  OPENAPI_INVOICE_MODULE,
  parseJsonObject,
  prettyJson,
} from './openapi-invoice.util';

/** French e-reporting (transaction and payment reports) and payment notifications of invoices. */
@Component({
  selector: 'app-oai-reporting',
  imports: [
    DatePipe,
    FormsModule,
    NzAlertModule,
    NzButtonModule,
    NzEmptyModule,
    NzInputModule,
    NzSelectModule,
    NzSpinModule,
    NzTableModule,
    NzTagModule,
    PageHeaderComponent,
    TranslatePipe,
  ],
  providers: [OaiReportingStore],
  styleUrl: './openapi-invoice.scss',
  template: `
    <app-page-header
      [title]="'PAGE_TITLE.OPENAPI_INVOICE_REPORTING' | translate"
      [subtitle]="'openapiInvoice.hint.reporting' | translate"
    ></app-page-header>

    @if (store.error(); as error) {
      <nz-alert
        class="feedback"
        nzType="error"
        nzShowIcon
        [nzMessage]="error | translate"
      ></nz-alert>
    }

    <section class="panel">
      <h3>{{ 'openapiInvoice.section.newEreport' | translate }}</h3>
      <div class="grid">
        <label class="field" for="oai-er-fiscal">
          <span>{{ 'openapiInvoice.field.fiscalId' | translate }}</span>
          <input nz-input id="oai-er-fiscal" [(ngModel)]="fiscalId" [disabled]="!canWrite" />
        </label>
        <label class="field" for="oai-er-type">
          <span>{{ 'openapiInvoice.field.typeCode' | translate }}</span>
          <nz-select nzId="oai-er-type" [(ngModel)]="typeCode" [nzDisabled]="!canWrite">
            <nz-option
              nzValue="IN"
              [nzLabel]="'openapiInvoice.typeCode.IN' | translate"
            ></nz-option>
            <nz-option
              nzValue="RE"
              [nzLabel]="'openapiInvoice.typeCode.RE' | translate"
            ></nz-option>
          </nz-select>
        </label>
        <label class="field" for="oai-er-document">
          <span>{{ 'openapiInvoice.field.documentId' | translate }}</span>
          <input nz-input id="oai-er-document" [(ngModel)]="documentId" [disabled]="!canWrite" />
        </label>
        <label class="field" for="oai-er-date">
          <span>{{ 'openapiInvoice.field.issueDate' | translate }}</span>
          <input
            nz-input
            id="oai-er-date"
            type="date"
            [(ngModel)]="issueDate"
            [disabled]="!canWrite"
          />
        </label>
        <label class="field wide" for="oai-er-transaction">
          <span>{{ 'openapiInvoice.field.transactionReport' | translate }}</span>
          <textarea
            nz-input
            id="oai-er-transaction"
            rows="5"
            class="mono"
            [(ngModel)]="transactionReport"
            [disabled]="!canWrite"
          ></textarea>
        </label>
        <label class="field wide" for="oai-er-payment">
          <span>{{ 'openapiInvoice.field.paymentReport' | translate }}</span>
          <textarea
            nz-input
            id="oai-er-payment"
            rows="5"
            class="mono"
            [(ngModel)]="paymentReport"
            [disabled]="!canWrite"
          ></textarea>
          <span class="hint">{{ 'openapiInvoice.hint.reportJson' | translate }}</span>
        </label>
      </div>
      @if (formError(); as formError) {
        <nz-alert nzType="error" nzShowIcon [nzMessage]="formError | translate"></nz-alert>
      }
      <div class="actions">
        <button
          nz-button
          nzType="primary"
          type="button"
          data-test="submit-report"
          [disabled]="!canWrite"
          [nzLoading]="store.busy()"
          (click)="submit()"
        >
          {{ 'openapiInvoice.action.submitReport' | translate }}
        </button>
      </div>
    </section>

    <section class="panel">
      <h3>{{ 'openapiInvoice.section.paymentNotification' | translate }}</h3>
      <p class="hint">{{ 'openapiInvoice.hint.paymentNotification' | translate }}</p>
      <div class="grid">
        <label class="field" for="oai-pn-invoice">
          <span>{{ 'openapiInvoice.field.invoiceId' | translate }}</span>
          <input
            nz-input
            id="oai-pn-invoice"
            [(ngModel)]="paymentInvoiceId"
            [disabled]="!canWrite"
          />
        </label>
        <label class="field" for="oai-pn-number">
          <span>{{ 'openapiInvoice.field.documentNumber' | translate }}</span>
          <input
            nz-input
            id="oai-pn-number"
            [(ngModel)]="paymentDocumentNumber"
            [disabled]="!canWrite"
          />
        </label>
      </div>
      @if (paymentError(); as paymentError) {
        <nz-alert nzType="error" nzShowIcon [nzMessage]="paymentError | translate"></nz-alert>
      }
      <div class="actions">
        <button
          nz-button
          type="button"
          data-test="notify-payment"
          [disabled]="!canWrite"
          [nzLoading]="store.busy()"
          (click)="notify()"
        >
          {{ 'openapiInvoice.action.notifyPayment' | translate }}
        </button>
      </div>
    </section>

    <div class="actions feedback">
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
    </div>

    <nz-spin [nzSpinning]="store.loading()">
      <nz-table
        #list
        nzSize="small"
        [nzData]="store.reports()"
        [nzShowPagination]="false"
        [nzScroll]="{ x: '860px' }"
      >
        <thead>
          <tr>
            <th scope="col">{{ 'openapiInvoice.column.kind' | translate }}</th>
            <th scope="col">{{ 'openapiInvoice.field.documentId' | translate }}</th>
            <th scope="col">{{ 'openapiInvoice.field.typeCode' | translate }}</th>
            <th scope="col">{{ 'openapiInvoice.column.state' | translate }}</th>
            <th scope="col">{{ 'openapiInvoice.column.synced' | translate }}</th>
            <th scope="col"></th>
          </tr>
        </thead>
        <tbody>
          @for (row of list.data; track row.id) {
            <tr>
              <td>
                <nz-tag>{{ 'openapiInvoice.ereportKind.' + row.kind | translate }}</nz-tag>
              </td>
              <td class="mono">{{ row.document_id }}</td>
              <td>{{ row.type_code }}</td>
              <td>
                {{ row.state }}
                @if (row.error_message) {
                  <span class="hint">{{ row.error_message }}</span>
                }
              </td>
              <td>{{ row.last_synced_at | date: 'short' }}</td>
              <td>
                <div class="inline">
                  <button
                    nz-button
                    nzSize="small"
                    type="button"
                    [disabled]="
                      !canWrite || row.remote_id === null || row.kind === 'payment_notification'
                    "
                    (click)="refresh(row)"
                  >
                    {{ 'openapiInvoice.action.refresh' | translate }}
                  </button>
                  <button nz-button nzSize="small" type="button" (click)="inspected.set(row)">
                    {{ 'openapiInvoice.action.inspect' | translate }}
                  </button>
                </div>
              </td>
            </tr>
          } @empty {
            <tr>
              <td colspan="6">
                <nz-empty
                  [nzNotFoundContent]="'openapiInvoice.empty.ereports' | translate"
                ></nz-empty>
              </td>
            </tr>
          }
        </tbody>
      </nz-table>
    </nz-spin>

    @if (inspected(); as report) {
      <section class="panel">
        <h3>{{ 'openapiInvoice.section.rawDetails' | translate }}</h3>
        <pre class="json">{{ pretty(report.payload) }}</pre>
      </section>
    }
  `,
})
export class OaiReportingComponent implements OnInit {
  protected readonly store = inject(OaiReportingStore);
  private readonly message = inject(NzMessageService);
  private readonly i18n = inject(TranslateService);

  protected readonly canWrite = inject(PermissionsService).canWrite(OPENAPI_INVOICE_MODULE);
  protected readonly pretty = prettyJson;

  protected fiscalId = '';
  protected typeCode: 'IN' | 'RE' = 'IN';
  protected documentId = '';
  protected issueDate = '';
  protected transactionReport = '';
  protected paymentReport = '';
  protected paymentInvoiceId = '';
  protected paymentDocumentNumber = '';

  protected readonly formError = signal<string | null>(null);
  protected readonly paymentError = signal<string | null>(null);
  protected readonly inspected = signal<OaiEreport | null>(null);

  ngOnInit(): void {
    void this.store.load();
  }

  protected async submit(): Promise<void> {
    const transaction = parseJsonObject(this.transactionReport);
    const payment = parseJsonObject(this.paymentReport);
    if (this.fiscalId.trim() === '' || this.documentId.trim() === '') {
      this.formError.set('openapiInvoice.error.requiredFields');
      return;
    }
    if (
      (this.transactionReport.trim() !== '' && transaction === null) ||
      (this.paymentReport.trim() !== '' && payment === null)
    ) {
      this.formError.set('openapiInvoice.error.invalidJson');
      return;
    }
    if (transaction === null && payment === null) {
      this.formError.set('openapiInvoice.error.reportRequired');
      return;
    }
    this.formError.set(null);
    const payload: OaiEreportPayload = {
      fiscal_id: this.fiscalId.trim(),
      type_code: this.typeCode,
      document_id: this.documentId.trim(),
      ...(this.issueDate !== '' ? { issue_date: this.issueDate } : {}),
      ...(transaction ? { transaction_report: transaction } : {}),
      ...(payment ? { payment_report: payment } : {}),
    };
    this.report(await this.store.create(payload), 'openapiInvoice.toast.ereportSubmitted');
  }

  protected async notify(): Promise<void> {
    if (this.paymentInvoiceId.trim() === '' && this.paymentDocumentNumber.trim() === '') {
      this.paymentError.set('openapiInvoice.error.requiredFields');
      return;
    }
    this.paymentError.set(null);
    const outcome = await this.store.notifyPayment({
      ...(this.paymentInvoiceId.trim() !== '' ? { invoice_id: this.paymentInvoiceId.trim() } : {}),
      ...(this.paymentDocumentNumber.trim() !== ''
        ? { document_number: this.paymentDocumentNumber.trim() }
        : {}),
    });
    this.report(outcome, 'openapiInvoice.toast.paymentNotified');
  }

  protected async sync(): Promise<void> {
    this.report(await this.store.sync(), 'openapiInvoice.toast.synced');
  }

  protected async refresh(row: OaiEreport): Promise<void> {
    this.report(await this.store.refresh(row.id), 'openapiInvoice.toast.refreshed');
  }

  private report(outcome: OaiOutcome, successKey: string): void {
    if (outcome.ok) {
      this.message.success(this.i18n.instant(successKey));
    } else {
      this.message.error(this.i18n.instant(outcome.errorKey ?? 'openapiInvoice.error.unknown'));
    }
  }
}
