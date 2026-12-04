import { DatePipe } from '@angular/common';
import { Component, inject, OnInit, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { NzAlertModule } from 'ng-zorro-antd/alert';
import { NzButtonModule } from 'ng-zorro-antd/button';
import { NzEmptyModule } from 'ng-zorro-antd/empty';
import { NzMessageService } from 'ng-zorro-antd/message';
import { NzModalModule } from 'ng-zorro-antd/modal';
import { NzSelectModule } from 'ng-zorro-antd/select';
import { NzSpinModule } from 'ng-zorro-antd/spin';
import { NzSwitchModule } from 'ng-zorro-antd/switch';
import { NzTableModule } from 'ng-zorro-antd/table';
import { NzTabsModule } from 'ng-zorro-antd/tabs';
import { NzTagModule } from 'ng-zorro-antd/tag';
import {
  OAI_WEBHOOK_STATUSES,
  OaiApiLog,
  OaiWebhookEvent,
  PermissionsService,
  TranslateService,
} from '@core';
import { PageHeaderComponent, TranslatePipe } from '@shared';
import { OaiLogsStore } from './oai-logs.store';
import { OPENAPI_INVOICE_MODULE, prettyJson, webhookStatusColor } from './openapi-invoice.util';

/** Audit logs: calls to the OpenAPI.com API (with the raw answers) and the callbacks received, with manual reprocessing. */
@Component({
  selector: 'app-oai-logs',
  imports: [
    DatePipe,
    FormsModule,
    NzAlertModule,
    NzButtonModule,
    NzEmptyModule,
    NzModalModule,
    NzSelectModule,
    NzSpinModule,
    NzSwitchModule,
    NzTableModule,
    NzTabsModule,
    NzTagModule,
    PageHeaderComponent,
    TranslatePipe,
  ],
  providers: [OaiLogsStore],
  styleUrl: './openapi-invoice.scss',
  template: `
    <app-page-header
      [title]="'PAGE_TITLE.OPENAPI_INVOICE_LOGS' | translate"
      [subtitle]="'openapiInvoice.hint.logs' | translate"
    ></app-page-header>

    @if (store.error(); as error) {
      <nz-alert
        class="feedback"
        nzType="error"
        nzShowIcon
        [nzMessage]="error | translate"
      ></nz-alert>
    }

    <nz-tabs [nzSelectedIndex]="tab()" (nzSelectedIndexChange)="switchTab($event)">
      <nz-tab [nzTitle]="'openapiInvoice.tab.apiCalls' | translate">
        <div class="toolbar">
          <label class="field switch" for="oai-l-failed">
            <span>{{ 'openapiInvoice.filter.onlyFailed' | translate }}</span>
            <nz-switch
              nzId="oai-l-failed"
              [ngModel]="store.apiOnlyFailed()"
              (ngModelChange)="store.loadApi(1, $event)"
            ></nz-switch>
          </label>
          <span class="spacer"></span>
          <button nz-button type="button" data-test="refresh-api" (click)="store.loadApi(1)">
            {{ 'openapiInvoice.action.refresh' | translate }}
          </button>
        </div>
        <nz-spin [nzSpinning]="store.loading()">
          <nz-table
            #calls
            nzSize="small"
            [nzData]="store.apiLogs()"
            [nzShowPagination]="false"
            [nzScroll]="{ x: '900px' }"
          >
            <thead>
              <tr>
                <th scope="col">{{ 'openapiInvoice.column.date' | translate }}</th>
                <th scope="col">{{ 'openapiInvoice.column.method' | translate }}</th>
                <th scope="col">{{ 'openapiInvoice.column.path' | translate }}</th>
                <th scope="col">{{ 'openapiInvoice.column.httpStatus' | translate }}</th>
                <th scope="col">{{ 'openapiInvoice.column.duration' | translate }}</th>
                <th scope="col">{{ 'openapiInvoice.column.attempts' | translate }}</th>
                <th scope="col"></th>
              </tr>
            </thead>
            <tbody>
              @for (row of calls.data; track row.id) {
                <tr>
                  <td>{{ row.created_at | date: 'medium' }}</td>
                  <td>{{ row.method }}</td>
                  <td class="mono">{{ row.path }}</td>
                  <td>
                    <nz-tag [nzColor]="row.success ? 'green' : 'red'">{{
                      row.status_code ?? ('openapiInvoice.log.noResponse' | translate)
                    }}</nz-tag>
                  </td>
                  <td>{{ row.duration_ms }} ms</td>
                  <td>{{ row.attempts }}</td>
                  <td>
                    <button
                      nz-button
                      nzSize="small"
                      type="button"
                      data-test="inspect-call"
                      (click)="call.set(row)"
                    >
                      {{ 'openapiInvoice.action.inspect' | translate }}
                    </button>
                  </td>
                </tr>
              } @empty {
                <tr>
                  <td colspan="7">
                    <nz-empty
                      [nzNotFoundContent]="'openapiInvoice.empty.apiLogs' | translate"
                    ></nz-empty>
                  </td>
                </tr>
              }
            </tbody>
          </nz-table>
        </nz-spin>
      </nz-tab>

      <nz-tab [nzTitle]="'openapiInvoice.tab.webhooks' | translate">
        <div class="toolbar">
          <label class="field" for="oai-l-status">
            <span>{{ 'openapiInvoice.filter.status' | translate }}</span>
            <nz-select
              nzId="oai-l-status"
              nzAllowClear
              [ngModel]="store.eventStatus()"
              (ngModelChange)="store.loadEvents(1, $event)"
            >
              @for (item of statuses; track item) {
                <nz-option
                  [nzValue]="item"
                  [nzLabel]="'openapiInvoice.webhookStatus.' + item | translate"
                ></nz-option>
              }
            </nz-select>
          </label>
          <span class="spacer"></span>
          <button nz-button type="button" data-test="refresh-events" (click)="store.loadEvents(1)">
            {{ 'openapiInvoice.action.refresh' | translate }}
          </button>
        </div>
        <nz-spin [nzSpinning]="store.loading()">
          <nz-table
            #events
            nzSize="small"
            [nzData]="store.events()"
            [nzShowPagination]="false"
            [nzScroll]="{ x: '900px' }"
          >
            <thead>
              <tr>
                <th scope="col">{{ 'openapiInvoice.column.received' | translate }}</th>
                <th scope="col">{{ 'openapiInvoice.column.event' | translate }}</th>
                <th scope="col">{{ 'openapiInvoice.field.remoteId' | translate }}</th>
                <th scope="col">{{ 'openapiInvoice.column.state' | translate }}</th>
                <th scope="col">{{ 'openapiInvoice.column.attempts' | translate }}</th>
                <th scope="col"></th>
              </tr>
            </thead>
            <tbody>
              @for (row of events.data; track row.id) {
                <tr>
                  <td>{{ row.received_at | date: 'medium' }}</td>
                  <td>{{ row.event }}</td>
                  <td class="mono">{{ row.remote_id }}</td>
                  <td>
                    <nz-tag [nzColor]="statusColor(row.status)">{{
                      'openapiInvoice.webhookStatus.' + row.status | translate
                    }}</nz-tag>
                  </td>
                  <td>{{ row.attempts }}</td>
                  <td>
                    <div class="inline">
                      <button
                        nz-button
                        nzSize="small"
                        type="button"
                        data-test="inspect-event"
                        (click)="event.set(row)"
                      >
                        {{ 'openapiInvoice.action.inspect' | translate }}
                      </button>
                      <button
                        nz-button
                        nzSize="small"
                        type="button"
                        data-test="reprocess"
                        [disabled]="!canWrite || row.status === 'processed'"
                        (click)="reprocess(row)"
                      >
                        {{ 'openapiInvoice.action.reprocess' | translate }}
                      </button>
                    </div>
                  </td>
                </tr>
              } @empty {
                <tr>
                  <td colspan="6">
                    <nz-empty
                      [nzNotFoundContent]="'openapiInvoice.empty.webhooks' | translate"
                    ></nz-empty>
                  </td>
                </tr>
              }
            </tbody>
          </nz-table>
        </nz-spin>
      </nz-tab>
    </nz-tabs>

    <nz-modal
      [nzVisible]="call() !== null"
      [nzTitle]="'openapiInvoice.title.rawCall' | translate"
      [nzFooter]="null"
      nzWidth="760"
      (nzOnCancel)="call.set(null)"
    >
      <ng-container *nzModalContent>
        @if (call(); as row) {
          @if (row.error_message) {
            <nz-alert nzType="error" nzShowIcon [nzMessage]="row.error_message"></nz-alert>
          }
          <h4>{{ 'openapiInvoice.section.request' | translate }}</h4>
          <pre class="json">{{ pretty(row.request_summary) }}</pre>
          <h4>{{ 'openapiInvoice.section.response' | translate }}</h4>
          <pre class="json" data-test="raw-response">{{ pretty(row.response_summary) }}</pre>
        }
      </ng-container>
    </nz-modal>

    <nz-modal
      [nzVisible]="event() !== null"
      [nzTitle]="'openapiInvoice.title.rawEvent' | translate"
      [nzFooter]="null"
      nzWidth="760"
      (nzOnCancel)="event.set(null)"
    >
      <ng-container *nzModalContent>
        @if (event(); as row) {
          @if (row.error_message) {
            <nz-alert nzType="error" nzShowIcon [nzMessage]="row.error_message"></nz-alert>
          }
          <pre class="json">{{ pretty(row.payload) }}</pre>
        }
      </ng-container>
    </nz-modal>
  `,
})
export class OaiLogsComponent implements OnInit {
  protected readonly store = inject(OaiLogsStore);
  private readonly message = inject(NzMessageService);
  private readonly i18n = inject(TranslateService);

  protected readonly canWrite = inject(PermissionsService).canWrite(OPENAPI_INVOICE_MODULE);
  protected readonly statuses = OAI_WEBHOOK_STATUSES;
  protected readonly statusColor = webhookStatusColor;
  protected readonly pretty = prettyJson;

  protected readonly tab = signal(0);
  protected readonly call = signal<OaiApiLog | null>(null);
  protected readonly event = signal<OaiWebhookEvent | null>(null);

  ngOnInit(): void {
    void this.store.loadApi(1);
  }

  protected switchTab(index: number): void {
    this.tab.set(index);
    void (index === 0 ? this.store.loadApi(1) : this.store.loadEvents(1));
  }

  protected async reprocess(row: OaiWebhookEvent): Promise<void> {
    const outcome = await this.store.reprocess(row.id);
    if (outcome.ok) {
      this.message.success(this.i18n.instant('openapiInvoice.toast.webhookReprocessed'));
    } else {
      this.message.error(this.i18n.instant(outcome.errorKey ?? 'openapiInvoice.error.unknown'));
    }
  }
}
