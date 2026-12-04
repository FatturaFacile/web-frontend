import { DatePipe } from '@angular/common';
import { Component, inject, OnInit, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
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
import { NzTimelineModule } from 'ng-zorro-antd/timeline';
import {
  OAI_CONFIGURABLE_COUNTRIES,
  OAI_DIRECTIONS,
  OAI_FOREIGN_COUNTRIES,
  OAI_FR_REASON_CODES,
  OAI_FR_RESPONSE_STATUSES,
  OAI_IMPORT_SDI_STATUSES,
  OAI_INVOICE_COUNTRIES,
  OAI_INVOICE_STATES,
  OaiConfigurableCountry,
  OaiDirection,
  OaiForeignCountry,
  OaiForeignInvoicePayload,
  OaiFrResponseStatus,
  OaiImportPayload,
  OaiInvoice,
  OaiInvoiceCountry,
  OaiInvoiceFilters,
  OaiInvoiceState,
  PermissionsService,
  TranslateService,
} from '@core';
import { PageHeaderComponent, TranslatePipe } from '@shared';
import { OaiInvoicesStore } from './oai-invoices.store';
import {
  OaiOutcome,
  invoiceStateColor,
  OPENAPI_INVOICE_MODULE,
  parseJsonObject,
  prettyJson,
  readFileText,
  saveBlob,
} from './openapi-invoice.util';

type XmlMode = 'validate' | 'send' | 'import' | 'simulate';

interface XmlForm {
  xml: string;
  send_now: boolean;
  signature_user: string;
  signature_password: string;
  sdi_status: string;
  sdi_id: string;
  sdi_filename: string;
  sdi_message: string;
  invoice_date: string;
  fiscal_id: string;
}

const BLANK_XML: XmlForm = {
  xml: '',
  send_now: false,
  signature_user: '',
  signature_password: '',
  sdi_status: '',
  sdi_id: '',
  sdi_filename: '',
  sdi_message: '',
  invoice_date: '',
  fiscal_id: '',
};

interface ForeignLine {
  description: string;
  quantity: number;
  unit_price: number;
  tax_rate: number;
}

interface ForeignForm {
  country: OaiForeignCountry;
  document_number: string;
  issue_date: string;
  currency: string;
  type: string;
  total_amount_excluding_tax: number;
  total_tax_amount: number;
  total_amount_including_tax: number;
  sender_name: string;
  sender_country: string;
  sender_fiscal_id: string;
  sender_email: string;
  recipient_name: string;
  recipient_country: string;
  recipient_vat: string;
  recipient_email: string;
  lines: ForeignLine[];
  extra: string;
}

const BLANK_FOREIGN: ForeignForm = {
  country: 'FR',
  document_number: '',
  issue_date: '',
  currency: 'EUR',
  type: '380',
  total_amount_excluding_tax: 0,
  total_tax_amount: 0,
  total_amount_including_tax: 0,
  sender_name: '',
  sender_country: '',
  sender_fiscal_id: '',
  sender_email: '',
  recipient_name: '',
  recipient_country: '',
  recipient_vat: '',
  recipient_email: '',
  lines: [{ description: '', quantity: 1, unit_price: 0, tax_rate: 20 }],
  extra: '',
};

const FOREIGN_TYPES = ['380', '384', '386', '389', '393', '472', '381', '261', '262', '396', '503'];

/** Electronic invoices through OpenAPI.com: SDI (validate, send, import, simulate), EU / worldwide, status timeline, downloads and the French buyer response. */
@Component({
  selector: 'app-oai-invoices',
  imports: [
    DatePipe,
    FormsModule,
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
    NzTimelineModule,
    PageHeaderComponent,
    TranslatePipe,
  ],
  providers: [OaiInvoicesStore],
  styleUrl: './openapi-invoice.scss',
  template: `
    <app-page-header
      [title]="'PAGE_TITLE.OPENAPI_INVOICE_INVOICES' | translate"
      [subtitle]="'openapiInvoice.hint.invoices' | translate"
    ></app-page-header>

    @if (store.error(); as error) {
      <nz-alert
        class="feedback"
        nzType="error"
        nzShowIcon
        [nzMessage]="error | translate"
      ></nz-alert>
    }

    <div class="toolbar">
      <label class="field" for="oai-i-country">
        <span>{{ 'openapiInvoice.filter.country' | translate }}</span>
        <nz-select
          nzId="oai-i-country"
          nzAllowClear
          [(ngModel)]="country"
          (ngModelChange)="reload()"
        >
          @for (item of countries; track item) {
            <nz-option
              [nzValue]="item"
              [nzLabel]="'openapiInvoice.country.' + item | translate"
            ></nz-option>
          }
        </nz-select>
      </label>
      <label class="field" for="oai-i-direction">
        <span>{{ 'openapiInvoice.filter.direction' | translate }}</span>
        <nz-select
          nzId="oai-i-direction"
          nzAllowClear
          [(ngModel)]="direction"
          (ngModelChange)="reload()"
        >
          @for (item of directions; track item) {
            <nz-option
              [nzValue]="item"
              [nzLabel]="'openapiInvoice.direction.' + item | translate"
            ></nz-option>
          }
        </nz-select>
      </label>
      <label class="field" for="oai-i-state">
        <span>{{ 'openapiInvoice.filter.state' | translate }}</span>
        <nz-select
          nzId="oai-i-state"
          nzMode="multiple"
          nzAllowClear
          [(ngModel)]="states"
          (ngModelChange)="reload()"
        >
          @for (item of stateOptions; track item) {
            <nz-option
              [nzValue]="item"
              [nzLabel]="'openapiInvoice.state.' + item | translate"
            ></nz-option>
          }
        </nz-select>
      </label>
      <label class="field" for="oai-i-search">
        <span>{{ 'openapiInvoice.filter.documentNumber' | translate }}</span>
        <input
          nz-input
          id="oai-i-search"
          [(ngModel)]="search"
          (keyup.enter)="reload()"
          (blur)="reload()"
        />
      </label>
      <span class="spacer"></span>
      <button nz-button type="button" data-test="refresh" (click)="reload()">
        {{ 'openapiInvoice.action.refresh' | translate }}
      </button>
    </div>

    <div class="actions feedback">
      <nz-select
        [(ngModel)]="syncCountry"
        [nzPlaceHolder]="'openapiInvoice.filter.country' | translate"
      >
        @for (item of configurable; track item) {
          <nz-option
            [nzValue]="item"
            [nzLabel]="'openapiInvoice.country.' + item | translate"
          ></nz-option>
        }
      </nz-select>
      <button
        nz-button
        type="button"
        data-test="sync"
        [disabled]="!canWrite || syncCountry === null"
        [nzLoading]="store.busy()"
        (click)="sync()"
      >
        {{ 'openapiInvoice.action.sync' | translate }}
      </button>
      <button
        nz-button
        type="button"
        data-test="validate"
        [disabled]="!canWrite"
        (click)="openXml('validate')"
      >
        {{ 'openapiInvoice.action.validateXml' | translate }}
      </button>
      <button
        nz-button
        nzType="primary"
        type="button"
        data-test="send-it"
        [disabled]="!canWrite"
        (click)="openXml('send')"
      >
        {{ 'openapiInvoice.action.sendItalian' | translate }}
      </button>
      <button
        nz-button
        nzType="primary"
        type="button"
        data-test="send-foreign"
        [disabled]="!canWrite"
        (click)="openForeign()"
      >
        {{ 'openapiInvoice.action.sendForeign' | translate }}
      </button>
      <button
        nz-button
        type="button"
        data-test="import"
        [disabled]="!canWrite"
        (click)="openXml('import')"
      >
        {{ 'openapiInvoice.action.import' | translate }}
      </button>
      <button
        nz-button
        type="button"
        data-test="simulate"
        [disabled]="!canWrite"
        (click)="openXml('simulate')"
      >
        {{ 'openapiInvoice.action.simulateSupplier' | translate }}
      </button>
    </div>

    <nz-spin [nzSpinning]="store.loading()">
      <nz-table
        #list
        nzSize="small"
        [nzData]="store.invoices()"
        [nzShowPagination]="false"
        [nzScroll]="{ x: '1100px' }"
      >
        <thead>
          <tr>
            <th scope="col">{{ 'openapiInvoice.column.state' | translate }}</th>
            <th scope="col">{{ 'openapiInvoice.column.country' | translate }}</th>
            <th scope="col">{{ 'openapiInvoice.column.direction' | translate }}</th>
            <th scope="col">{{ 'openapiInvoice.column.document' | translate }}</th>
            <th scope="col">{{ 'openapiInvoice.column.issueDate' | translate }}</th>
            <th scope="col">{{ 'openapiInvoice.column.total' | translate }}</th>
            <th scope="col">{{ 'openapiInvoice.column.externalStatus' | translate }}</th>
            <th scope="col">{{ 'openapiInvoice.column.synced' | translate }}</th>
            <th scope="col"></th>
          </tr>
        </thead>
        <tbody>
          @for (row of list.data; track row.id) {
            <tr>
              <td>
                <nz-tag [nzColor]="color(row.state)">{{
                  'openapiInvoice.state.' + row.state | translate
                }}</nz-tag>
                @if (row.simulated) {
                  <nz-tag>{{ 'openapiInvoice.flag.simulated' | translate }}</nz-tag>
                }
              </td>
              <td>{{ row.country }}</td>
              <td>{{ 'openapiInvoice.direction.' + row.direction | translate }}</td>
              <td>{{ row.document_number ?? row.remote_id }}</td>
              <td>{{ row.issue_date | date: 'mediumDate' }}</td>
              <td>{{ row.total_amount_including_tax }} {{ row.currency }}</td>
              <td>{{ row.external_status }}</td>
              <td>{{ row.last_synced_at | date: 'short' }}</td>
              <td>
                <button nz-button nzSize="small" type="button" data-test="open" (click)="open(row)">
                  {{ 'openapiInvoice.action.details' | translate }}
                </button>
              </td>
            </tr>
          } @empty {
            <tr>
              <td colspan="9">
                <nz-empty
                  [nzNotFoundContent]="'openapiInvoice.empty.invoices' | translate"
                ></nz-empty>
              </td>
            </tr>
          }
        </tbody>
      </nz-table>
    </nz-spin>

    <nz-drawer
      [nzVisible]="store.detail() !== null"
      nzWidth="640"
      [nzTitle]="store.detail()?.document_number ?? ''"
      (nzOnClose)="store.close()"
    >
      <ng-container *nzDrawerContent>
        @if (store.detail(); as invoice) {
          <div class="stack" data-test="detail">
            <div class="inline">
              <nz-tag [nzColor]="color(invoice.state)">{{
                'openapiInvoice.state.' + invoice.state | translate
              }}</nz-tag>
              @if (invoice.external_status) {
                <nz-tag>{{ invoice.external_status }}</nz-tag>
              }
              <span class="spacer"></span>
              <button
                nz-button
                nzSize="small"
                type="button"
                data-test="detail-refresh"
                [disabled]="!canWrite || invoice.remote_id === null"
                (click)="refresh(invoice)"
              >
                {{ 'openapiInvoice.action.refresh' | translate }}
              </button>
              @if (invoice.state === 'FAILED') {
                <button
                  nz-button
                  nzSize="small"
                  nzType="primary"
                  type="button"
                  data-test="retry"
                  [disabled]="!canWrite"
                  (click)="retry(invoice)"
                >
                  {{ 'openapiInvoice.action.retry' | translate }}
                </button>
              }
            </div>

            @if (invoice.error_code) {
              <nz-alert
                nzType="error"
                nzShowIcon
                data-test="invoice-error"
                [nzMessage]="'openapiInvoice.error.' + invoice.error_code | translate"
                [nzDescription]="invoice.error_message"
              ></nz-alert>
            }

            <dl class="meta">
              <dt>{{ 'openapiInvoice.column.country' | translate }}</dt>
              <dd>{{ invoice.country }}</dd>
              <dt>{{ 'openapiInvoice.column.direction' | translate }}</dt>
              <dd>{{ 'openapiInvoice.direction.' + invoice.direction | translate }}</dd>
              <dt>{{ 'openapiInvoice.field.remoteId' | translate }}</dt>
              <dd class="mono">{{ invoice.remote_id }}</dd>
              <dt>{{ 'openapiInvoice.column.issueDate' | translate }}</dt>
              <dd>{{ invoice.issue_date | date: 'mediumDate' }}</dd>
              <dt>{{ 'openapiInvoice.column.total' | translate }}</dt>
              <dd>{{ invoice.total_amount_including_tax }} {{ invoice.currency }}</dd>
              <dt>{{ 'openapiInvoice.field.attempts' | translate }}</dt>
              <dd>{{ invoice.attempts }}</dd>
            </dl>

            <div class="inline">
              @if (invoice.has_xml) {
                <button
                  nz-button
                  nzSize="small"
                  type="button"
                  data-test="download-xml"
                  (click)="download(invoice, 'xml')"
                >
                  {{ 'openapiInvoice.action.downloadXml' | translate }}
                </button>
              }
              @if (invoice.has_pdf) {
                <button
                  nz-button
                  nzSize="small"
                  type="button"
                  data-test="download-pdf"
                  (click)="download(invoice, 'pdf')"
                >
                  {{ 'openapiInvoice.action.downloadPdf' | translate }}
                </button>
              }
              @for (attachment of invoice.attachments; track $index) {
                <button
                  nz-button
                  nzSize="small"
                  type="button"
                  data-test="download-attachment"
                  (click)="downloadAttachment(invoice, $index, attachment.fileName)"
                >
                  {{
                    attachment.fileName ?? ('openapiInvoice.action.downloadAttachment' | translate)
                  }}
                </button>
              }
            </div>

            <h4>{{ 'openapiInvoice.section.timeline' | translate }}</h4>
            <nz-timeline data-test="timeline">
              @for (event of invoice.events ?? []; track event.id) {
                <nz-timeline-item [nzColor]="color($any(event.state))">
                  <div class="timeline-entry">
                    <strong>
                      @if (event.state) {
                        {{ 'openapiInvoice.state.' + event.state | translate }}
                      }
                      @if (event.external_status) {
                        · {{ event.external_status }}
                      }
                    </strong>
                    @if (event.message) {
                      <span>{{ event.message }}</span>
                    }
                    <span class="hint">
                      {{ 'openapiInvoice.source.' + event.source | translate }} ·
                      {{ event.occurred_at | date: 'medium' }}
                    </span>
                  </div>
                </nz-timeline-item>
              }
            </nz-timeline>

            @if (invoice.country === 'FR' && invoice.direction === 'incoming' && canWrite) {
              <h4>{{ 'openapiInvoice.section.frResponse' | translate }}</h4>
              <div class="grid">
                <label class="field" for="oai-r-status">
                  <span>{{ 'openapiInvoice.field.responseStatus' | translate }}</span>
                  <nz-select nzId="oai-r-status" [(ngModel)]="responseStatus">
                    @for (item of responseStatuses; track item) {
                      <nz-option
                        [nzValue]="item"
                        [nzLabel]="'openapiInvoice.frStatus.' + item | translate"
                      ></nz-option>
                    }
                  </nz-select>
                </label>
                <label class="field" for="oai-r-code">
                  <span>{{ 'openapiInvoice.field.reasonCode' | translate }}</span>
                  <nz-select nzId="oai-r-code" nzAllowClear [(ngModel)]="reasonCode">
                    @for (item of reasonCodes; track item) {
                      <nz-option
                        [nzValue]="item"
                        [nzLabel]="'openapiInvoice.frReason.' + item | translate"
                      ></nz-option>
                    }
                  </nz-select>
                </label>
                <label class="field wide" for="oai-r-reason">
                  <span>{{ 'openapiInvoice.field.reason' | translate }}</span>
                  <input nz-input id="oai-r-reason" [(ngModel)]="reason" />
                </label>
              </div>
              <div class="actions">
                <button
                  nz-button
                  nzType="primary"
                  type="button"
                  data-test="respond"
                  [nzLoading]="store.busy()"
                  (click)="respond(invoice)"
                >
                  {{ 'openapiInvoice.action.sendResponse' | translate }}
                </button>
              </div>
            }

            <h4>{{ 'openapiInvoice.section.rawDetails' | translate }}</h4>
            <pre class="json">{{ pretty(invoice.details) }}</pre>
          </div>
        }
      </ng-container>
    </nz-drawer>

    <nz-modal
      [nzVisible]="xmlMode() !== null"
      [nzTitle]="'openapiInvoice.title.xml.' + (xmlMode() ?? 'send') | translate"
      [nzOkText]="'openapiInvoice.action.xml.' + (xmlMode() ?? 'send') | translate"
      [nzCancelText]="'openapiInvoice.action.cancel' | translate"
      [nzOkLoading]="store.busy()"
      nzWidth="760"
      (nzOnCancel)="xmlMode.set(null)"
      (nzOnOk)="submitXml()"
    >
      <ng-container *nzModalContent>
        <div class="stack">
          @if (xmlMode() === 'simulate') {
            <p class="hint">{{ 'openapiInvoice.hint.simulate' | translate }}</p>
            <label class="field" for="oai-x-fiscal">
              <span>{{ 'openapiInvoice.field.fiscalId' | translate }}</span>
              <input
                nz-input
                id="oai-x-fiscal"
                [ngModel]="xmlForm().fiscal_id"
                (ngModelChange)="patchXml({ fiscal_id: $event })"
              />
            </label>
          }
          <label class="field" for="oai-x-xml">
            <span>{{ 'openapiInvoice.field.xml' | translate }}</span>
            <textarea
              nz-input
              id="oai-x-xml"
              rows="8"
              class="mono"
              [ngModel]="xmlForm().xml"
              (ngModelChange)="patchXml({ xml: $event })"
            ></textarea>
          </label>
          <label class="field" for="oai-x-file">
            <span>{{ 'openapiInvoice.field.xmlFile' | translate }}</span>
            <input
              id="oai-x-file"
              type="file"
              accept=".xml,text/xml,application/xml"
              data-test="xml-file"
              (change)="pickXml($event)"
            />
          </label>
          @if (xmlMode() === 'send') {
            <label class="field switch" for="oai-x-now">
              <span>{{ 'openapiInvoice.field.sendNow' | translate }}</span>
              <nz-switch
                nzId="oai-x-now"
                [ngModel]="xmlForm().send_now"
                (ngModelChange)="patchXml({ send_now: $event })"
              ></nz-switch>
            </label>
            <div class="grid">
              <label class="field" for="oai-x-sigu">
                <span>{{ 'openapiInvoice.field.signatureUser' | translate }}</span>
                <input
                  nz-input
                  id="oai-x-sigu"
                  autocomplete="off"
                  [ngModel]="xmlForm().signature_user"
                  (ngModelChange)="patchXml({ signature_user: $event })"
                />
              </label>
              <label class="field" for="oai-x-sigp">
                <span>{{ 'openapiInvoice.field.signaturePassword' | translate }}</span>
                <input
                  nz-input
                  id="oai-x-sigp"
                  type="password"
                  autocomplete="off"
                  [ngModel]="xmlForm().signature_password"
                  (ngModelChange)="patchXml({ signature_password: $event })"
                />
              </label>
            </div>
            <p class="hint">{{ 'openapiInvoice.hint.signature' | translate }}</p>
          }
          @if (xmlMode() === 'import') {
            <div class="grid">
              <label class="field" for="oai-x-status">
                <span>{{ 'openapiInvoice.field.sdiStatus' | translate }}</span>
                <nz-select
                  nzId="oai-x-status"
                  nzAllowClear
                  [ngModel]="xmlForm().sdi_status"
                  (ngModelChange)="patchXml({ sdi_status: $event ?? '' })"
                >
                  @for (item of sdiStatuses; track item) {
                    <nz-option [nzValue]="item" [nzLabel]="item"></nz-option>
                  }
                </nz-select>
              </label>
              <label class="field" for="oai-x-sdiid">
                <span>{{ 'openapiInvoice.field.sdiId' | translate }}</span>
                <input
                  nz-input
                  id="oai-x-sdiid"
                  [ngModel]="xmlForm().sdi_id"
                  (ngModelChange)="patchXml({ sdi_id: $event })"
                />
              </label>
              <label class="field" for="oai-x-sdifile">
                <span>{{ 'openapiInvoice.field.sdiFilename' | translate }}</span>
                <input
                  nz-input
                  id="oai-x-sdifile"
                  [ngModel]="xmlForm().sdi_filename"
                  (ngModelChange)="patchXml({ sdi_filename: $event })"
                />
              </label>
              <label class="field" for="oai-x-sdidate">
                <span>{{ 'openapiInvoice.field.invoiceDate' | translate }}</span>
                <input
                  nz-input
                  id="oai-x-sdidate"
                  type="date"
                  [ngModel]="xmlForm().invoice_date"
                  (ngModelChange)="patchXml({ invoice_date: $event })"
                />
              </label>
              <label class="field wide" for="oai-x-sdimsg">
                <span>{{ 'openapiInvoice.field.sdiMessage' | translate }}</span>
                <input
                  nz-input
                  id="oai-x-sdimsg"
                  [ngModel]="xmlForm().sdi_message"
                  (ngModelChange)="patchXml({ sdi_message: $event })"
                />
              </label>
            </div>
          }
          @if (store.validation(); as validation) {
            <nz-alert
              data-test="validation"
              [nzType]="validation.valid ? 'success' : 'error'"
              nzShowIcon
              [nzMessage]="
                (validation.valid
                  ? 'openapiInvoice.validation.valid'
                  : 'openapiInvoice.validation.invalid'
                ) | translate
              "
              [nzDescription]="validation.message"
            ></nz-alert>
          }
          @if (formError(); as formError) {
            <nz-alert nzType="error" nzShowIcon [nzMessage]="formError | translate"></nz-alert>
          }
        </div>
      </ng-container>
    </nz-modal>

    <nz-modal
      [nzVisible]="foreignOpen()"
      [nzTitle]="'openapiInvoice.title.foreign' | translate"
      [nzOkText]="'openapiInvoice.action.send' | translate"
      [nzCancelText]="'openapiInvoice.action.cancel' | translate"
      [nzOkLoading]="store.busy()"
      nzWidth="880"
      (nzOnCancel)="foreignOpen.set(false)"
      (nzOnOk)="submitForeign()"
    >
      <ng-container *nzModalContent>
        <div class="grid">
          <label class="field" for="oai-f-country">
            <span>{{ 'openapiInvoice.field.country' | translate }}</span>
            <nz-select
              nzId="oai-f-country"
              [ngModel]="foreignForm().country"
              (ngModelChange)="patchForeign({ country: $event })"
            >
              @for (item of foreignCountries; track item) {
                <nz-option
                  [nzValue]="item"
                  [nzLabel]="'openapiInvoice.country.' + item | translate"
                ></nz-option>
              }
            </nz-select>
          </label>
          <label class="field" for="oai-f-number">
            <span>{{ 'openapiInvoice.field.documentNumber' | translate }}</span>
            <input
              nz-input
              id="oai-f-number"
              [ngModel]="foreignForm().document_number"
              (ngModelChange)="patchForeign({ document_number: $event })"
            />
          </label>
          <label class="field" for="oai-f-date">
            <span>{{ 'openapiInvoice.field.issueDate' | translate }}</span>
            <input
              nz-input
              id="oai-f-date"
              type="date"
              [ngModel]="foreignForm().issue_date"
              (ngModelChange)="patchForeign({ issue_date: $event })"
            />
          </label>
          <label class="field" for="oai-f-currency">
            <span>{{ 'openapiInvoice.field.currency' | translate }}</span>
            <input
              nz-input
              id="oai-f-currency"
              maxlength="3"
              [ngModel]="foreignForm().currency"
              (ngModelChange)="patchForeign({ currency: $event })"
            />
          </label>
          <label class="field" for="oai-f-type">
            <span>{{ 'openapiInvoice.field.documentType' | translate }}</span>
            <nz-select
              nzId="oai-f-type"
              [ngModel]="foreignForm().type"
              (ngModelChange)="patchForeign({ type: $event })"
            >
              @for (item of typesFor(foreignForm().country); track item) {
                <nz-option
                  [nzValue]="item"
                  [nzLabel]="item + ' · ' + ('openapiInvoice.documentType.' + item | translate)"
                ></nz-option>
              }
            </nz-select>
          </label>
        </div>
        <h4>{{ 'openapiInvoice.section.parties' | translate }}</h4>
        <div class="grid">
          <label class="field" for="oai-f-sname">
            <span>{{ 'openapiInvoice.field.senderName' | translate }}</span>
            <input
              nz-input
              id="oai-f-sname"
              [ngModel]="foreignForm().sender_name"
              (ngModelChange)="patchForeign({ sender_name: $event })"
            />
          </label>
          <label class="field" for="oai-f-scountry">
            <span>{{ 'openapiInvoice.field.senderCountry' | translate }}</span>
            <input
              nz-input
              id="oai-f-scountry"
              maxlength="2"
              [ngModel]="foreignForm().sender_country"
              (ngModelChange)="patchForeign({ sender_country: $event })"
            />
          </label>
          <label class="field" for="oai-f-sfiscal">
            <span>{{ 'openapiInvoice.field.senderFiscalId' | translate }}</span>
            <input
              nz-input
              id="oai-f-sfiscal"
              [ngModel]="foreignForm().sender_fiscal_id"
              (ngModelChange)="patchForeign({ sender_fiscal_id: $event })"
            />
          </label>
          <label class="field" for="oai-f-semail">
            <span>{{ 'openapiInvoice.field.senderEmail' | translate }}</span>
            <input
              nz-input
              id="oai-f-semail"
              type="email"
              [ngModel]="foreignForm().sender_email"
              (ngModelChange)="patchForeign({ sender_email: $event })"
            />
          </label>
          <label class="field" for="oai-f-rname">
            <span>{{ 'openapiInvoice.field.recipientName' | translate }}</span>
            <input
              nz-input
              id="oai-f-rname"
              [ngModel]="foreignForm().recipient_name"
              (ngModelChange)="patchForeign({ recipient_name: $event })"
            />
          </label>
          <label class="field" for="oai-f-rcountry">
            <span>{{ 'openapiInvoice.field.recipientCountry' | translate }}</span>
            <input
              nz-input
              id="oai-f-rcountry"
              maxlength="2"
              [ngModel]="foreignForm().recipient_country"
              (ngModelChange)="patchForeign({ recipient_country: $event })"
            />
          </label>
          <label class="field" for="oai-f-rvat">
            <span>{{ 'openapiInvoice.field.recipientVat' | translate }}</span>
            <input
              nz-input
              id="oai-f-rvat"
              [ngModel]="foreignForm().recipient_vat"
              (ngModelChange)="patchForeign({ recipient_vat: $event })"
            />
          </label>
          <label class="field" for="oai-f-remail">
            <span>{{ 'openapiInvoice.field.recipientEmail' | translate }}</span>
            <input
              nz-input
              id="oai-f-remail"
              type="email"
              [ngModel]="foreignForm().recipient_email"
              (ngModelChange)="patchForeign({ recipient_email: $event })"
            />
          </label>
        </div>
        <h4>{{ 'openapiInvoice.section.lines' | translate }}</h4>
        <table class="items-table">
          <thead>
            <tr>
              <th scope="col">{{ 'openapiInvoice.field.description' | translate }}</th>
              <th scope="col">{{ 'openapiInvoice.field.quantity' | translate }}</th>
              <th scope="col">{{ 'openapiInvoice.field.unitPrice' | translate }}</th>
              <th scope="col">{{ 'openapiInvoice.field.taxRate' | translate }}</th>
              <th scope="col"></th>
            </tr>
          </thead>
          <tbody>
            @for (line of foreignForm().lines; track $index) {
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
                    [ngModel]="line.quantity"
                    (ngModelChange)="patchLine($index, { quantity: +$event })"
                  />
                </td>
                <td>
                  <input
                    nz-input
                    type="number"
                    [ngModel]="line.unit_price"
                    (ngModelChange)="patchLine($index, { unit_price: +$event })"
                  />
                </td>
                <td>
                  <input
                    nz-input
                    type="number"
                    [ngModel]="line.tax_rate"
                    (ngModelChange)="patchLine($index, { tax_rate: +$event })"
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
        <div class="grid">
          <label class="field" for="oai-f-net">
            <span>{{ 'openapiInvoice.field.totalNet' | translate }}</span>
            <input
              nz-input
              id="oai-f-net"
              type="number"
              [ngModel]="foreignForm().total_amount_excluding_tax"
              (ngModelChange)="patchForeign({ total_amount_excluding_tax: +$event })"
            />
          </label>
          <label class="field" for="oai-f-tax">
            <span>{{ 'openapiInvoice.field.totalTax' | translate }}</span>
            <input
              nz-input
              id="oai-f-tax"
              type="number"
              [ngModel]="foreignForm().total_tax_amount"
              (ngModelChange)="patchForeign({ total_tax_amount: +$event })"
            />
          </label>
          <label class="field" for="oai-f-gross">
            <span>{{ 'openapiInvoice.field.totalGross' | translate }}</span>
            <input
              nz-input
              id="oai-f-gross"
              type="number"
              [ngModel]="foreignForm().total_amount_including_tax"
              (ngModelChange)="patchForeign({ total_amount_including_tax: +$event })"
            />
          </label>
          <label class="field wide" for="oai-f-extra">
            <span>{{ 'openapiInvoice.field.advancedJson' | translate }}</span>
            <textarea
              nz-input
              id="oai-f-extra"
              rows="4"
              class="mono"
              [ngModel]="foreignForm().extra"
              (ngModelChange)="patchForeign({ extra: $event })"
            ></textarea>
            <span class="hint">{{ 'openapiInvoice.hint.advancedJson' | translate }}</span>
          </label>
        </div>
        @if (formError(); as formError) {
          <nz-alert nzType="error" nzShowIcon [nzMessage]="formError | translate"></nz-alert>
        }
      </ng-container>
    </nz-modal>
  `,
})
export class OaiInvoicesComponent implements OnInit {
  protected readonly store = inject(OaiInvoicesStore);
  private readonly message = inject(NzMessageService);
  private readonly i18n = inject(TranslateService);

  protected readonly canWrite = inject(PermissionsService).canWrite(OPENAPI_INVOICE_MODULE);
  protected readonly countries = OAI_INVOICE_COUNTRIES;
  protected readonly configurable = OAI_CONFIGURABLE_COUNTRIES;
  protected readonly foreignCountries = OAI_FOREIGN_COUNTRIES;
  protected readonly directions = OAI_DIRECTIONS;
  protected readonly stateOptions = OAI_INVOICE_STATES;
  protected readonly responseStatuses = OAI_FR_RESPONSE_STATUSES;
  protected readonly reasonCodes = OAI_FR_REASON_CODES;
  protected readonly sdiStatuses = OAI_IMPORT_SDI_STATUSES;
  protected readonly color = invoiceStateColor;
  protected readonly pretty = prettyJson;

  protected country: OaiInvoiceCountry | null = null;
  protected direction: OaiDirection | null = null;
  protected states: OaiInvoiceState[] = [];
  protected search = '';
  protected syncCountry: OaiConfigurableCountry | null = null;
  protected responseStatus: OaiFrResponseStatus = 'accepted';
  protected reasonCode: string | null = null;
  protected reason = '';

  protected readonly xmlMode = signal<XmlMode | null>(null);
  protected readonly xmlForm = signal<XmlForm>({ ...BLANK_XML });
  protected readonly foreignOpen = signal(false);
  protected readonly foreignForm = signal<ForeignForm>({
    ...BLANK_FOREIGN,
    lines: [...BLANK_FOREIGN.lines],
  });
  protected readonly formError = signal<string | null>(null);

  ngOnInit(): void {
    void this.reload();
  }

  protected filters(): OaiInvoiceFilters {
    return {
      country: this.country ?? undefined,
      direction: this.direction ?? undefined,
      state: this.states.length > 0 ? this.states.join(',') : undefined,
      document_number: this.search.trim() === '' ? undefined : this.search.trim(),
    };
  }

  protected async reload(): Promise<void> {
    await this.store.load(this.filters());
  }

  protected async open(row: OaiInvoice): Promise<void> {
    await this.store.open(row.id);
  }

  protected async sync(): Promise<void> {
    if (this.syncCountry !== null) {
      this.report(await this.store.sync(this.syncCountry), 'openapiInvoice.toast.synced');
    }
  }

  protected async refresh(invoice: OaiInvoice): Promise<void> {
    this.report(await this.store.refresh(invoice.id), 'openapiInvoice.toast.refreshed');
  }

  protected async retry(invoice: OaiInvoice): Promise<void> {
    this.report(await this.store.retry(invoice.id), 'openapiInvoice.toast.invoiceQueued');
    await this.store.open(invoice.id);
  }

  protected async respond(invoice: OaiInvoice): Promise<void> {
    const payload = {
      status: this.responseStatus,
      ...(this.reasonCode ? { reason_code: this.reasonCode } : {}),
      ...(this.reason.trim() !== '' ? { reason: this.reason.trim() } : {}),
    };
    this.report(await this.store.respond(invoice.id, payload), 'openapiInvoice.toast.responseSent');
  }

  protected async download(invoice: OaiInvoice, format: 'xml' | 'pdf'): Promise<void> {
    const blob = await this.store.download(invoice.id, format);
    if (blob) {
      saveBlob(blob, `${invoice.document_number ?? invoice.id}.${format}`);
    }
  }

  protected async downloadAttachment(
    invoice: OaiInvoice,
    index: number,
    name: string | null,
  ): Promise<void> {
    const blob = await this.store.downloadAttachment(invoice.id, index);
    if (blob) {
      saveBlob(blob, name ?? `attachment-${index}`);
    }
  }

  // --- XML flows ---

  protected openXml(mode: XmlMode): void {
    this.xmlForm.set({ ...BLANK_XML });
    this.formError.set(null);
    this.xmlMode.set(mode);
    this.store.clearValidation();
  }

  protected patchXml(change: Partial<XmlForm>): void {
    this.xmlForm.update((current) => ({ ...current, ...change }));
  }

  protected async pickXml(event: Event): Promise<void> {
    const file = (event.target as HTMLInputElement).files?.[0];
    if (file) {
      this.patchXml({ xml: await readFileText(file) });
    }
  }

  protected async submitXml(): Promise<void> {
    const mode = this.xmlMode();
    const form = this.xmlForm();
    if (!mode) {
      return;
    }
    if (form.xml.trim() === '' && mode !== 'simulate') {
      this.formError.set('openapiInvoice.error.requiredFields');
      return;
    }
    if (mode === 'simulate' && form.fiscal_id.trim() === '') {
      this.formError.set('openapiInvoice.error.requiredFields');
      return;
    }
    this.formError.set(null);

    switch (mode) {
      case 'validate': {
        const outcome = await this.store.validate(form.xml);
        if (!outcome.ok) {
          this.report(outcome, '');
        }
        return;
      }
      case 'send': {
        const outcome = await this.store.sendItalian({
          xml: form.xml,
          send_now: form.send_now || form.signature_user.trim() !== '',
          ...(form.signature_user.trim() !== ''
            ? {
                signature_user: form.signature_user.trim(),
                signature_password: form.signature_password,
              }
            : {}),
        });
        this.close(outcome);
        this.report(
          outcome,
          form.send_now ? 'openapiInvoice.toast.invoiceSent' : 'openapiInvoice.toast.invoiceQueued',
        );
        return;
      }
      case 'import': {
        const payload: OaiImportPayload = { invoice: form.xml };
        const details: NonNullable<OaiImportPayload['details']> = {};
        if (form.sdi_status !== '') {
          details.sdi_status = form.sdi_status as (typeof OAI_IMPORT_SDI_STATUSES)[number];
        }
        if (form.sdi_id.trim() !== '') {
          details.sdi_id = form.sdi_id.trim();
        }
        if (form.sdi_filename.trim() !== '') {
          details.sdi_filename = form.sdi_filename.trim();
        }
        if (form.sdi_message.trim() !== '') {
          details.sdi_message = form.sdi_message.trim();
        }
        if (form.invoice_date !== '') {
          details.invoice_date = form.invoice_date;
        }
        if (Object.keys(details).length > 0) {
          payload.details = details;
        }
        const outcome = await this.store.importInvoice(payload);
        this.close(outcome);
        this.report(outcome, 'openapiInvoice.toast.invoiceImported');
        return;
      }
      case 'simulate': {
        const outcome = await this.store.simulateSupplier(
          form.fiscal_id.trim(),
          form.xml.trim() === '' ? undefined : form.xml,
        );
        this.close(outcome);
        this.report(outcome, 'openapiInvoice.toast.invoiceSimulated');
        return;
      }
    }
  }

  private close(outcome: OaiOutcome): void {
    if (outcome.ok) {
      this.xmlMode.set(null);
    }
  }

  // --- EU / WW flow ---

  protected typesFor(country: OaiForeignCountry): string[] {
    return country === 'WW' ? ['380', '381'] : FOREIGN_TYPES;
  }

  protected openForeign(): void {
    this.foreignForm.set({ ...BLANK_FOREIGN, lines: [{ ...BLANK_FOREIGN.lines[0] }] });
    this.formError.set(null);
    this.foreignOpen.set(true);
  }

  protected patchForeign(change: Partial<ForeignForm>): void {
    this.foreignForm.update((current) => {
      const next = { ...current, ...change };
      return change.country && !this.typesFor(change.country).includes(next.type)
        ? { ...next, type: '380' }
        : next;
    });
  }

  protected patchLine(index: number, change: Partial<ForeignLine>): void {
    this.foreignForm.update((current) => ({
      ...current,
      lines: current.lines.map((line, position) =>
        position === index ? { ...line, ...change } : line,
      ),
    }));
  }

  protected addLine(): void {
    this.foreignForm.update((current) => ({
      ...current,
      lines: [...current.lines, { description: '', quantity: 1, unit_price: 0, tax_rate: 20 }],
    }));
  }

  protected removeLine(index: number): void {
    this.foreignForm.update((current) => ({
      ...current,
      lines: current.lines.filter((_, position) => position !== index),
    }));
  }

  protected async submitForeign(): Promise<void> {
    const form = this.foreignForm();
    const extra = parseJsonObject(form.extra);
    const missing =
      form.document_number.trim() === '' ||
      form.issue_date === '' ||
      form.sender_name.trim() === '' ||
      form.recipient_name.trim() === '' ||
      form.lines.length === 0 ||
      form.lines.some((line) => line.description.trim() === '');
    if (missing) {
      this.formError.set('openapiInvoice.error.requiredFields');
      return;
    }
    if (form.extra.trim() !== '' && extra === null) {
      this.formError.set('openapiInvoice.error.invalidJson');
      return;
    }
    this.formError.set(null);

    const sender: Record<string, unknown> & { name: string } = { name: form.sender_name.trim() };
    const recipient: Record<string, unknown> & { name: string } = {
      name: form.recipient_name.trim(),
    };
    if (form.sender_country.trim() !== '')
      sender['country'] = form.sender_country.trim().toUpperCase();
    if (form.sender_fiscal_id.trim() !== '') sender['fiscal_id'] = form.sender_fiscal_id.trim();
    if (form.sender_email.trim() !== '') sender['email'] = form.sender_email.trim();
    if (form.recipient_country.trim() !== '')
      recipient['country'] = form.recipient_country.trim().toUpperCase();
    if (form.recipient_vat.trim() !== '')
      recipient[form.country === 'WW' ? 'vat_number' : 'vat_id'] = form.recipient_vat.trim();
    if (form.recipient_email.trim() !== '') recipient['email'] = form.recipient_email.trim();

    const payload: OaiForeignInvoicePayload = {
      ...(extra ?? {}),
      document_number: form.document_number.trim(),
      issue_date: form.issue_date,
      currency: form.currency.trim().toUpperCase() || 'EUR',
      type: form.type,
      total_amount_excluding_tax: form.total_amount_excluding_tax,
      total_tax_amount: form.total_tax_amount,
      total_amount_including_tax: form.total_amount_including_tax,
      sender,
      recipient,
      invoice_lines: form.lines.map((line) => ({
        description: line.description.trim(),
        quantity: line.quantity,
        unit_price: line.unit_price,
        tax_rate: line.tax_rate,
      })),
    };
    const outcome = await this.store.sendForeign(form.country, payload);
    if (outcome.ok) {
      this.foreignOpen.set(false);
    }
    this.report(outcome, 'openapiInvoice.toast.invoiceQueued');
  }

  private report(outcome: OaiOutcome, successKey: string): void {
    if (outcome.ok) {
      if (successKey !== '') {
        this.message.success(this.i18n.instant(successKey));
      }
    } else {
      this.message.error(this.i18n.instant(outcome.errorKey ?? 'openapiInvoice.error.unknown'));
    }
  }
}
