import { ChangeDetectionStrategy, Component, inject, OnInit, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { NzAlertModule } from 'ng-zorro-antd/alert';
import { NzButtonModule } from 'ng-zorro-antd/button';
import { NzDatePickerModule } from 'ng-zorro-antd/date-picker';
import { NzInputModule } from 'ng-zorro-antd/input';
import { NzModalModule } from 'ng-zorro-antd/modal';
import { NzSelectModule } from 'ng-zorro-antd/select';
import { NzSpinModule } from 'ng-zorro-antd/spin';
import { NzTableModule } from 'ng-zorro-antd/table';
import { NzTagModule } from 'ng-zorro-antd/tag';
import {
  ADR_DELIVERY_STATUSES,
  ADR_LANGUAGES,
  ADR_SDS_TRIGGERS,
  AdrLanguage,
  AdrSdsDelivery,
} from '@core';
import { downloadBlob, PageHeaderComponent, TranslatePipe } from '@shared';
import { AdrProductSelectComponent } from './adr-product-select.component';
import { AdrLedgerStore } from './dangerous-goods.stores';
import { deliveryStatusColor, isoDate, shortHash, triggerColor } from './dangerous-goods.util';

/**
 * Evidentiary ledger of the safety data sheets sent to customers (REACH art. 31 / OPChim): who received which revision, when, through which
 * channel, with the SHA-256 of the file that was sent. Rows are immutable; a manual resend adds a new row.
 */
@Component({
  selector: 'app-adr-ledger',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    AdrProductSelectComponent,
    FormsModule,
    NzAlertModule,
    NzButtonModule,
    NzDatePickerModule,
    NzInputModule,
    NzModalModule,
    NzSelectModule,
    NzSpinModule,
    NzTableModule,
    NzTagModule,
    PageHeaderComponent,
    TranslatePipe,
  ],
  providers: [AdrLedgerStore],
  styleUrl: './dangerous-goods.scss',
  template: `
    <app-page-header
      [title]="'ADR.UI.ledger_title' | translate"
      [subtitle]="'ADR.UI.ledger_hint' | translate"
    >
      <button nz-button type="button" header-actions data-test="export-csv" (click)="export('csv')">
        {{ 'ADR.UI.export_csv' | translate }}
      </button>
      <button nz-button type="button" header-actions data-test="export-pdf" (click)="export('pdf')">
        {{ 'ADR.UI.export_pdf' | translate }}
      </button>
      <button
        nz-button
        nzType="primary"
        type="button"
        header-actions
        data-test="manual-resend"
        (click)="resendOpen.set(true)"
      >
        {{ 'ADR.UI.manual_resend' | translate }}
      </button>
    </app-page-header>

    @if (feedback(); as notice) {
      <nz-alert
        class="feedback"
        data-test="feedback"
        nzShowIcon
        [nzType]="notice.type"
        [nzMessage]="notice.text ?? (notice.key | translate)"
      ></nz-alert>
    }
    @if (store.error(); as error) {
      <nz-alert
        class="feedback"
        data-test="load-error"
        nzType="error"
        nzShowIcon
        [nzMessage]="error.detail ?? ('ADR.UI.load_error' | translate)"
      ></nz-alert>
    }

    <div class="toolbar">
      <div class="field">
        <span>{{ 'ADR.UI.col_product' | translate }}</span>
        <app-adr-product-select testId="ledger-product" [(value)]="productId" />
      </div>
      <label class="field">
        <span>{{ 'ADR.UI.f_status' | translate }}</span>
        <nz-select nzAllowClear data-test="filter-status" [(ngModel)]="status">
          @for (value of statuses; track value) {
            <nz-option
              [nzValue]="value"
              [nzLabel]="'ADR.V.DELIVERY_STATUS.' + value | translate"
            ></nz-option>
          }
        </nz-select>
      </label>
      <label class="field">
        <span>{{ 'ADR.UI.f_trigger' | translate }}</span>
        <nz-select nzAllowClear data-test="filter-trigger" [(ngModel)]="trigger">
          @for (value of triggers; track value) {
            <nz-option
              [nzValue]="value"
              [nzLabel]="'ADR.V.TRIGGER.' + value | translate"
            ></nz-option>
          }
        </nz-select>
      </label>
      <label class="field">
        <span>{{ 'ADR.UI.from' | translate }}</span>
        <nz-date-picker [(ngModel)]="from"></nz-date-picker>
      </label>
      <label class="field">
        <span>{{ 'ADR.UI.to' | translate }}</span>
        <nz-date-picker [(ngModel)]="to"></nz-date-picker>
      </label>
      <button nz-button type="button" data-test="apply" (click)="apply()">
        {{ 'ADR.UI.search' | translate }}
      </button>
    </div>

    <nz-spin [nzSpinning]="store.loading()">
      <nz-table
        nzSize="small"
        data-test="ledger-table"
        [nzData]="store.items()"
        [nzShowPagination]="false"
        [nzNoResult]="'ADR.UI.empty' | translate"
      >
        <thead>
          <tr>
            <th>{{ 'ADR.LEDGER.COL_SENT_AT' | translate }}</th>
            <th>{{ 'ADR.LEDGER.COL_RECIPIENT' | translate }}</th>
            <th>{{ 'ADR.LEDGER.COL_REVISION' | translate }}</th>
            <th>{{ 'ADR.LEDGER.COL_LANGUAGE' | translate }}</th>
            <th>{{ 'ADR.LEDGER.COL_TRIGGER' | translate }}</th>
            <th>{{ 'ADR.LEDGER.COL_CHANNEL' | translate }}</th>
            <th>{{ 'ADR.LEDGER.COL_STATUS' | translate }}</th>
            <th>{{ 'ADR.LEDGER.COL_SHA256' | translate }}</th>
          </tr>
        </thead>
        <tbody>
          @for (row of store.items(); track row.id) {
            <tr>
              <td>{{ row.sent_at ?? row.created_at }}</td>
              <td>{{ row.recipient_pec ?? row.recipient_email }}</td>
              <td>{{ row.revision_version }}</td>
              <td>{{ row.language_sent.toUpperCase() }}</td>
              <td>
                <nz-tag [nzColor]="triggerColor(row.trigger_type)">{{
                  'ADR.V.TRIGGER.' + row.trigger_type | translate
                }}</nz-tag>
              </td>
              <td>{{ 'ADR.V.CHANNEL.' + row.dispatch_channel | translate }}</td>
              <td>
                <nz-tag [nzColor]="statusColor(row)" [title]="row.error_message ?? ''">
                  {{ 'ADR.V.DELIVERY_STATUS.' + row.delivery_status | translate }}
                </nz-tag>
              </td>
              <td class="mono" [title]="row.sds_sha256_snapshot">
                {{ shortHash(row.sds_sha256_snapshot) }}
              </td>
            </tr>
          }
        </tbody>
      </nz-table>
    </nz-spin>

    <nz-modal
      [nzVisible]="resendOpen()"
      [nzTitle]="'ADR.UI.resend_title' | translate"
      [nzOkText]="'ADR.UI.manual_resend' | translate"
      [nzCancelText]="'ADR.UI.cancel' | translate"
      [nzOkDisabled]="resendProduct() === null || resendCustomer().trim() === ''"
      (nzOnOk)="resend()"
      (nzOnCancel)="resendOpen.set(false)"
    >
      <ng-container *nzModalContent>
        <div class="form-grid">
          <div class="field wide">
            <span>{{ 'ADR.UI.resend_product' | translate }}</span>
            <app-adr-product-select
              testId="resend-product"
              [value]="resendProduct()"
              (valueChange)="resendProduct.set($event)"
            />
          </div>
          <label class="field wide">
            <span>{{ 'ADR.UI.resend_customer' | translate }}</span>
            <input
              nz-input
              data-test="resend-customer"
              [ngModel]="resendCustomer()"
              (ngModelChange)="resendCustomer.set($event)"
            />
          </label>
          <label class="field">
            <span>{{ 'ADR.UI.language' | translate }}</span>
            <nz-select
              nzAllowClear
              [ngModel]="resendLanguage()"
              (ngModelChange)="resendLanguage.set($event ?? null)"
            >
              @for (code of languages; track code) {
                <nz-option
                  [nzValue]="code"
                  [nzLabel]="'ADR.V.LANGUAGE.' + code | translate"
                ></nz-option>
              }
            </nz-select>
          </label>
        </div>
      </ng-container>
    </nz-modal>
  `,
})
export class AdrLedgerComponent implements OnInit {
  protected readonly store = inject(AdrLedgerStore);

  protected readonly statuses = ADR_DELIVERY_STATUSES;
  protected readonly triggers = ADR_SDS_TRIGGERS;
  protected readonly languages = ADR_LANGUAGES;
  protected readonly shortHash = shortHash;
  protected readonly triggerColor = triggerColor;

  protected productId: string | null = null;
  protected status: AdrSdsDelivery['delivery_status'] | null = null;
  protected trigger: AdrSdsDelivery['trigger_type'] | null = null;
  protected from: Date | null = null;
  protected to: Date | null = null;

  protected readonly resendOpen = signal(false);
  protected readonly resendProduct = signal<string | null>(null);
  protected readonly resendCustomer = signal('');
  protected readonly resendLanguage = signal<AdrLanguage | null>(null);
  protected readonly feedback = signal<{
    type: 'success' | 'error';
    key: string;
    text: string | null;
  } | null>(null);

  ngOnInit(): void {
    void this.store.load({});
  }

  protected statusColor(row: AdrSdsDelivery): string {
    return deliveryStatusColor(row.delivery_status);
  }

  protected apply(): Promise<void> {
    return this.store.load({
      product_id: this.productId ?? undefined,
      status: this.status ?? '',
      trigger: this.trigger ?? '',
      from: this.from === null ? undefined : isoDate(this.from),
      to: this.to === null ? undefined : isoDate(this.to),
    });
  }

  protected async export(format: 'csv' | 'pdf'): Promise<void> {
    const { outcome, blob } = await this.store.export(format);
    if (blob !== null) {
      downloadBlob(blob, `sds-ledger.${format}`);
    } else if (!outcome.ok) {
      this.feedback.set({
        type: 'error',
        key: 'ADR.UI.save_error',
        text: outcome.problem?.detail ?? null,
      });
    }
  }

  protected async resend(): Promise<void> {
    const productId = this.resendProduct();
    if (productId === null) {
      return;
    }
    const outcome = await this.store.manualSend({
      customer_id: this.resendCustomer().trim(),
      product_id: productId,
      language: this.resendLanguage(),
    });
    if (outcome.ok) {
      this.resendOpen.set(false);
    }
    this.feedback.set(
      outcome.ok
        ? { type: 'success', key: 'ADR.UI.resent', text: null }
        : { type: 'error', key: 'ADR.UI.save_error', text: outcome.problem?.detail ?? null },
    );
  }
}
