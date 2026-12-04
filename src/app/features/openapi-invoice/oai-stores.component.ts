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
import { NzTableModule } from 'ng-zorro-antd/table';
import { NzTagModule } from 'ng-zorro-antd/tag';
import {
  OAI_STORE_ACTIONS,
  OAI_STORE_DISCARD_REASONS,
  OaiStoreAction,
  OaiStoreActionPayload,
  OaiStoreEvent,
  PermissionsService,
  TranslateService,
} from '@core';
import { PageHeaderComponent, TranslatePipe } from '@shared';
import { OaiStoresStore } from './oai-stores.store';
import { OaiOutcome, OPENAPI_INVOICE_MODULE, prettyJson } from './openapi-invoice.util';

interface ActionForm {
  store_id: string;
  fiscal_id: string;
  action: OaiStoreAction;
  outage_started_at: string;
  reason: string;
  notes: string;
  start_at: string;
  end_at: string;
  datetime: string;
  documents_count: number;
  cash_payment_amount: string;
  electronic_payment_amount: string;
  partial_amount: string;
  vat_rate_code: string;
  vat_amount: string;
}

const BLANK_ACTION: ActionForm = {
  store_id: '',
  fiscal_id: '',
  action: 'close',
  outage_started_at: '',
  reason: 'pem-software-problems',
  notes: '',
  start_at: '',
  end_at: '',
  datetime: '',
  documents_count: 0,
  cash_payment_amount: '0.00',
  electronic_payment_amount: '0.00',
  partial_amount: '0.00',
  vat_rate_code: '22.00',
  vat_amount: '0.00',
};

/** Cashiers, store lifecycle (close, emergency report, offline / inactivity communications, discard, activate) and the store event journal. */
@Component({
  selector: 'app-oai-stores',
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
    NzTableModule,
    NzTagModule,
    PageHeaderComponent,
    TranslatePipe,
  ],
  providers: [OaiStoresStore],
  styleUrl: './openapi-invoice.scss',
  template: `
    <app-page-header
      [title]="'PAGE_TITLE.OPENAPI_INVOICE_STORES' | translate"
      [subtitle]="'openapiInvoice.hint.stores' | translate"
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
      <h3>{{ 'openapiInvoice.section.cashiers' | translate }}</h3>
      <div class="grid">
        <label class="field" for="oai-ca-name">
          <span>{{ 'openapiInvoice.field.name' | translate }}</span>
          <input nz-input id="oai-ca-name" [(ngModel)]="cashierName" [disabled]="!canWrite" />
        </label>
        <label class="field" for="oai-ca-email">
          <span>{{ 'openapiInvoice.field.email' | translate }}</span>
          <input
            nz-input
            id="oai-ca-email"
            type="email"
            [(ngModel)]="cashierEmail"
            [disabled]="!canWrite"
          />
        </label>
        <label class="field" for="oai-ca-fiscal">
          <span>{{ 'openapiInvoice.field.fiscalId' | translate }}</span>
          <input nz-input id="oai-ca-fiscal" [(ngModel)]="cashierFiscalId" [disabled]="!canWrite" />
        </label>
      </div>
      <div class="actions">
        <button
          nz-button
          type="button"
          data-test="sync-cashiers"
          [disabled]="!canWrite"
          [nzLoading]="store.busy()"
          (click)="syncCashiers()"
        >
          {{ 'openapiInvoice.action.sync' | translate }}
        </button>
        <button
          nz-button
          nzType="primary"
          type="button"
          data-test="add-cashier"
          [disabled]="!canWrite"
          [nzLoading]="store.busy()"
          (click)="addCashier()"
        >
          {{ 'openapiInvoice.action.addCashier' | translate }}
        </button>
      </div>
      @if (cashierError(); as cashierError) {
        <nz-alert nzType="error" nzShowIcon [nzMessage]="cashierError | translate"></nz-alert>
      }
      <nz-spin [nzSpinning]="store.loading()">
        <nz-table #cashiers nzSize="small" [nzData]="store.cashiers()" [nzShowPagination]="false">
          <thead>
            <tr>
              <th scope="col">{{ 'openapiInvoice.field.name' | translate }}</th>
              <th scope="col">{{ 'openapiInvoice.field.email' | translate }}</th>
              <th scope="col">{{ 'openapiInvoice.field.status' | translate }}</th>
              <th scope="col">{{ 'openapiInvoice.field.remoteId' | translate }}</th>
              <th scope="col"></th>
            </tr>
          </thead>
          <tbody>
            @for (row of cashiers.data; track row.id) {
              <tr>
                <td>{{ row.name }}</td>
                <td>{{ row.email }}</td>
                <td>
                  <nz-tag>{{ row.status }}</nz-tag>
                </td>
                <td class="mono">{{ row.remote_id }}</td>
                <td>
                  <div class="inline">
                    <button
                      nz-button
                      nzSize="small"
                      type="button"
                      [disabled]="!canWrite"
                      (click)="refreshCashier(row.id)"
                    >
                      {{ 'openapiInvoice.action.refresh' | translate }}
                    </button>
                    <button
                      nz-button
                      nzSize="small"
                      nzDanger
                      type="button"
                      nz-popconfirm
                      [nzPopconfirmTitle]="'openapiInvoice.confirm.deleteCashier' | translate"
                      [disabled]="!canWrite"
                      (nzOnConfirm)="deleteCashier(row.id)"
                    >
                      {{ 'openapiInvoice.action.delete' | translate }}
                    </button>
                  </div>
                </td>
              </tr>
            } @empty {
              <tr>
                <td colspan="5">
                  <nz-empty
                    [nzNotFoundContent]="'openapiInvoice.empty.cashiers' | translate"
                  ></nz-empty>
                </td>
              </tr>
            }
          </tbody>
        </nz-table>
      </nz-spin>
    </section>

    <section class="panel">
      <h3>{{ 'openapiInvoice.section.storeActions' | translate }}</h3>
      <p class="hint">{{ 'openapiInvoice.hint.storeActions' | translate }}</p>
      <div class="grid">
        <label class="field" for="oai-st-id">
          <span>{{ 'openapiInvoice.field.storeId' | translate }}</span>
          <input
            nz-input
            id="oai-st-id"
            [ngModel]="actionForm().store_id"
            (ngModelChange)="patchAction({ store_id: $event })"
            [disabled]="!canWrite"
          />
        </label>
        <label class="field" for="oai-st-fiscal">
          <span>{{ 'openapiInvoice.field.fiscalId' | translate }}</span>
          <input
            nz-input
            id="oai-st-fiscal"
            [ngModel]="actionForm().fiscal_id"
            (ngModelChange)="patchAction({ fiscal_id: $event })"
            [disabled]="!canWrite"
          />
        </label>
        <label class="field" for="oai-st-action">
          <span>{{ 'openapiInvoice.field.action' | translate }}</span>
          <nz-select
            nzId="oai-st-action"
            [ngModel]="actionForm().action"
            (ngModelChange)="patchAction({ action: $event })"
            [nzDisabled]="!canWrite"
          >
            @for (item of actions; track item) {
              <nz-option
                [nzValue]="item"
                [nzLabel]="'openapiInvoice.storeAction.' + item | translate"
              ></nz-option>
            }
          </nz-select>
        </label>
        @if (actionForm().action === 'emergency-report') {
          <label class="field" for="oai-st-outage">
            <span>{{ 'openapiInvoice.field.outageStartedAt' | translate }}</span>
            <input
              nz-input
              id="oai-st-outage"
              type="datetime-local"
              [ngModel]="actionForm().outage_started_at"
              (ngModelChange)="patchAction({ outage_started_at: $event })"
            />
          </label>
          <label class="field" for="oai-st-reason">
            <span>{{ 'openapiInvoice.field.reason' | translate }}</span>
            <nz-select
              nzId="oai-st-reason"
              [ngModel]="actionForm().reason"
              (ngModelChange)="patchAction({ reason: $event })"
            >
              <nz-option
                nzValue="pem-software-problems"
                [nzLabel]="'openapiInvoice.discardReason.pem-software-problems' | translate"
              ></nz-option>
              <nz-option
                nzValue="pem-hardware-problems"
                [nzLabel]="'openapiInvoice.discardReason.pem-hardware-problems' | translate"
              ></nz-option>
            </nz-select>
          </label>
          <label class="field wide" for="oai-st-notes">
            <span>{{ 'openapiInvoice.field.notes' | translate }}</span>
            <input
              nz-input
              id="oai-st-notes"
              [ngModel]="actionForm().notes"
              (ngModelChange)="patchAction({ notes: $event })"
            />
          </label>
        }
        @if (actionForm().action === 'offline-communication') {
          <label class="field" for="oai-st-start">
            <span>{{ 'openapiInvoice.field.offlineStart' | translate }}</span>
            <input
              nz-input
              id="oai-st-start"
              type="datetime-local"
              [ngModel]="actionForm().start_at"
              (ngModelChange)="patchAction({ start_at: $event })"
            />
          </label>
          <label class="field" for="oai-st-end">
            <span>{{ 'openapiInvoice.field.offlineEnd' | translate }}</span>
            <input
              nz-input
              id="oai-st-end"
              type="datetime-local"
              [ngModel]="actionForm().end_at"
              (ngModelChange)="patchAction({ end_at: $event })"
            />
          </label>
        }
        @if (actionForm().action === 'inactivity-communication') {
          <label class="field" for="oai-st-datetime">
            <span>{{ 'openapiInvoice.field.inactivityDate' | translate }}</span>
            <input
              nz-input
              id="oai-st-datetime"
              type="datetime-local"
              [ngModel]="actionForm().datetime"
              (ngModelChange)="patchAction({ datetime: $event })"
            />
          </label>
          <label class="field" for="oai-st-docs">
            <span>{{ 'openapiInvoice.field.documentsCount' | translate }}</span>
            <input
              nz-input
              id="oai-st-docs"
              type="number"
              min="0"
              [ngModel]="actionForm().documents_count"
              (ngModelChange)="patchAction({ documents_count: +$event })"
            />
          </label>
          <label class="field" for="oai-st-cash">
            <span>{{ 'openapiInvoice.field.cashPayment' | translate }}</span>
            <input
              nz-input
              id="oai-st-cash"
              [ngModel]="actionForm().cash_payment_amount"
              (ngModelChange)="patchAction({ cash_payment_amount: $event })"
            />
          </label>
          <label class="field" for="oai-st-electronic">
            <span>{{ 'openapiInvoice.field.electronicPayment' | translate }}</span>
            <input
              nz-input
              id="oai-st-electronic"
              [ngModel]="actionForm().electronic_payment_amount"
              (ngModelChange)="patchAction({ electronic_payment_amount: $event })"
            />
          </label>
          <label class="field" for="oai-st-vat">
            <span>{{ 'openapiInvoice.field.vatRate' | translate }}</span>
            <input
              nz-input
              id="oai-st-vat"
              [ngModel]="actionForm().vat_rate_code"
              (ngModelChange)="patchAction({ vat_rate_code: $event })"
            />
          </label>
          <label class="field" for="oai-st-vatamount">
            <span>{{ 'openapiInvoice.field.vatAmount' | translate }}</span>
            <input
              nz-input
              id="oai-st-vatamount"
              [ngModel]="actionForm().vat_amount"
              (ngModelChange)="patchAction({ vat_amount: $event })"
            />
          </label>
          <label class="field" for="oai-st-partial">
            <span>{{ 'openapiInvoice.field.partialAmount' | translate }}</span>
            <input
              nz-input
              id="oai-st-partial"
              [ngModel]="actionForm().partial_amount"
              (ngModelChange)="patchAction({ partial_amount: $event })"
            />
          </label>
        }
      </div>
      @if (actionError(); as actionError) {
        <nz-alert nzType="error" nzShowIcon [nzMessage]="actionError | translate"></nz-alert>
      }
      <div class="actions">
        <button
          nz-button
          nzType="primary"
          type="button"
          data-test="run-action"
          [disabled]="!canWrite"
          [nzLoading]="store.busy()"
          (click)="runAction()"
        >
          {{ 'openapiInvoice.action.runStoreAction' | translate }}
        </button>
        <button
          nz-button
          type="button"
          data-test="activate-store"
          [disabled]="!canWrite"
          (click)="activate()"
        >
          {{ 'openapiInvoice.action.activateStore' | translate }}
        </button>
        <button
          nz-button
          nzDanger
          type="button"
          data-test="discard-store"
          [disabled]="!canWrite"
          (click)="discardOpen.set(true)"
        >
          {{ 'openapiInvoice.action.discardStore' | translate }}
        </button>
      </div>
    </section>

    <section class="panel">
      <h3>{{ 'openapiInvoice.section.storeEvents' | translate }}</h3>
      <div class="actions">
        <button
          nz-button
          type="button"
          data-test="sync-events"
          [disabled]="!canWrite"
          [nzLoading]="store.busy()"
          (click)="syncEvents()"
        >
          {{ 'openapiInvoice.action.sync' | translate }}
        </button>
      </div>
      <nz-table
        #events
        nzSize="small"
        [nzData]="store.events()"
        [nzShowPagination]="false"
        [nzScroll]="{ x: '800px' }"
      >
        <thead>
          <tr>
            <th scope="col">{{ 'openapiInvoice.field.action' | translate }}</th>
            <th scope="col">{{ 'openapiInvoice.field.storeId' | translate }}</th>
            <th scope="col">{{ 'openapiInvoice.field.pemSerial' | translate }}</th>
            <th scope="col">{{ 'openapiInvoice.column.date' | translate }}</th>
            <th scope="col"></th>
          </tr>
        </thead>
        <tbody>
          @for (row of events.data; track row.id) {
            <tr>
              <td>{{ 'openapiInvoice.storeAction.' + row.action | translate }}</td>
              <td class="mono">{{ row.store_id }}</td>
              <td class="mono">{{ row.pem_serial }}</td>
              <td>{{ row.occurred_at | date: 'medium' }}</td>
              <td>
                <button nz-button nzSize="small" type="button" (click)="inspected.set(row)">
                  {{ 'openapiInvoice.action.inspect' | translate }}
                </button>
              </td>
            </tr>
          } @empty {
            <tr>
              <td colspan="5">
                <nz-empty
                  [nzNotFoundContent]="'openapiInvoice.empty.storeEvents' | translate"
                ></nz-empty>
              </td>
            </tr>
          }
        </tbody>
      </nz-table>
    </section>

    <nz-modal
      [nzVisible]="inspected() !== null"
      [nzTitle]="'openapiInvoice.title.rawEvent' | translate"
      [nzFooter]="null"
      nzWidth="720"
      (nzOnCancel)="inspected.set(null)"
    >
      <ng-container *nzModalContent>
        @if (inspected(); as event) {
          <h4>{{ 'openapiInvoice.section.request' | translate }}</h4>
          <pre class="json">{{ pretty(event.request_data) }}</pre>
          <h4>{{ 'openapiInvoice.section.response' | translate }}</h4>
          <pre class="json">{{ pretty(event.response) }}</pre>
        }
      </ng-container>
    </nz-modal>

    <nz-modal
      [nzVisible]="discardOpen()"
      [nzTitle]="'openapiInvoice.title.discardStore' | translate"
      [nzOkText]="'openapiInvoice.action.discardStore' | translate"
      [nzCancelText]="'openapiInvoice.action.cancel' | translate"
      [nzOkDanger]="true"
      [nzOkLoading]="store.busy()"
      (nzOnCancel)="discardOpen.set(false)"
      (nzOnOk)="discard()"
    >
      <ng-container *nzModalContent>
        <p class="hint">{{ 'openapiInvoice.hint.discardStore' | translate }}</p>
        <label class="field" for="oai-st-discard">
          <span>{{ 'openapiInvoice.field.reason' | translate }}</span>
          <nz-select nzId="oai-st-discard" nzAllowClear [(ngModel)]="discardReason">
            @for (item of discardReasons; track item) {
              <nz-option
                [nzValue]="item"
                [nzLabel]="'openapiInvoice.discardReason.' + item | translate"
              ></nz-option>
            }
          </nz-select>
        </label>
      </ng-container>
    </nz-modal>
  `,
})
export class OaiStoresComponent implements OnInit {
  protected readonly store = inject(OaiStoresStore);
  private readonly message = inject(NzMessageService);
  private readonly i18n = inject(TranslateService);

  protected readonly canWrite = inject(PermissionsService).canWrite(OPENAPI_INVOICE_MODULE);
  protected readonly actions = OAI_STORE_ACTIONS;
  protected readonly discardReasons = OAI_STORE_DISCARD_REASONS;
  protected readonly pretty = prettyJson;

  protected cashierName = '';
  protected cashierEmail = '';
  protected cashierFiscalId = '';
  protected discardReason: string | null = null;

  protected readonly cashierError = signal<string | null>(null);
  protected readonly actionError = signal<string | null>(null);
  protected readonly actionForm = signal<ActionForm>({ ...BLANK_ACTION });
  protected readonly discardOpen = signal(false);
  protected readonly inspected = signal<OaiStoreEvent | null>(null);

  ngOnInit(): void {
    void this.store.load();
  }

  protected patchAction(change: Partial<ActionForm>): void {
    this.actionForm.update((current) => ({ ...current, ...change }));
  }

  protected async syncCashiers(): Promise<void> {
    this.report(await this.store.syncCashiers(), 'openapiInvoice.toast.synced');
  }

  protected async syncEvents(): Promise<void> {
    this.report(await this.store.syncEvents(), 'openapiInvoice.toast.synced');
  }

  protected async addCashier(): Promise<void> {
    if (
      this.cashierName.trim() === '' ||
      this.cashierEmail.trim() === '' ||
      this.cashierFiscalId.trim() === ''
    ) {
      this.cashierError.set('openapiInvoice.error.requiredFields');
      return;
    }
    this.cashierError.set(null);
    const outcome = await this.store.createCashier({
      name: this.cashierName.trim(),
      email: this.cashierEmail.trim(),
      fiscal_id: this.cashierFiscalId.trim(),
    });
    if (outcome.ok) {
      this.cashierName = '';
      this.cashierEmail = '';
    }
    this.report(outcome, 'openapiInvoice.toast.cashierCreated');
  }

  protected async refreshCashier(id: string): Promise<void> {
    this.report(await this.store.refreshCashier(id), 'openapiInvoice.toast.refreshed');
  }

  protected async deleteCashier(id: string): Promise<void> {
    this.report(await this.store.deleteCashier(id), 'openapiInvoice.toast.cashierDeleted');
  }

  protected payloadOf(form: ActionForm): OaiStoreActionPayload {
    const payload: OaiStoreActionPayload =
      form.fiscal_id.trim() === '' ? {} : { fiscal_id: form.fiscal_id.trim() };
    switch (form.action) {
      case 'emergency-report':
        return {
          ...payload,
          outage_started_at: form.outage_started_at,
          reason: form.reason,
          ...(form.notes.trim() !== '' ? { notes: form.notes.trim() } : {}),
        };
      case 'offline-communication':
        return { ...payload, start_at: form.start_at, end_at: form.end_at };
      case 'inactivity-communication':
        return {
          ...payload,
          datetime: form.datetime,
          documents_count: form.documents_count,
          cash_payment_amount: form.cash_payment_amount,
          electronic_payment_amount: form.electronic_payment_amount,
          entries: [
            {
              vat_rate_code: form.vat_rate_code,
              vat_amount: form.vat_amount,
              partial_amount: form.partial_amount,
            },
          ],
        };
      default:
        return payload;
    }
  }

  protected async runAction(): Promise<void> {
    const form = this.actionForm();
    if (form.store_id.trim() === '') {
      this.actionError.set('openapiInvoice.error.requiredFields');
      return;
    }
    this.actionError.set(null);
    this.report(
      await this.store.runAction(form.store_id.trim(), form.action, this.payloadOf(form)),
      'openapiInvoice.toast.storeActionDone',
    );
  }

  protected async activate(): Promise<void> {
    const id = this.actionForm().store_id.trim();
    if (id === '') {
      this.actionError.set('openapiInvoice.error.requiredFields');
      return;
    }
    this.actionError.set(null);
    this.report(await this.store.activateStore(id), 'openapiInvoice.toast.storeActivated');
  }

  protected async discard(): Promise<void> {
    const id = this.actionForm().store_id.trim();
    if (id === '') {
      this.discardOpen.set(false);
      this.actionError.set('openapiInvoice.error.requiredFields');
      return;
    }
    const outcome = await this.store.discardStore(id, this.discardReason ?? undefined);
    if (outcome.ok) {
      this.discardOpen.set(false);
    }
    this.report(outcome, 'openapiInvoice.toast.storeDiscarded');
  }

  private report(outcome: OaiOutcome, successKey: string): void {
    if (outcome.ok) {
      this.message.success(this.i18n.instant(successKey));
    } else {
      this.message.error(this.i18n.instant(outcome.errorKey ?? 'openapiInvoice.error.unknown'));
    }
  }
}
