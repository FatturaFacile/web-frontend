import { DecimalPipe } from '@angular/common';
import { Component, inject, OnInit, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { I18nService } from '@core/i18n';
import { isReversalPending, toPeriodKey } from '@domain/procurement/grir-closing.models';
import { DateFormatPipe, PageHeaderComponent, TranslatePipe } from '@shared';
import { NzAlertModule } from 'ng-zorro-antd/alert';
import { NzButtonModule } from 'ng-zorro-antd/button';
import { NzDatePickerModule } from 'ng-zorro-antd/date-picker';
import { NzDescriptionsModule } from 'ng-zorro-antd/descriptions';
import { NzEmptyModule } from 'ng-zorro-antd/empty';
import { NzMessageService } from 'ng-zorro-antd/message';
import { NzPopconfirmModule } from 'ng-zorro-antd/popconfirm';
import { NzTableModule } from 'ng-zorro-antd/table';
import { NzTagModule } from 'ng-zorro-antd/tag';
import { GrIrClosingStore } from './grir-closing.store';

/**
 * Month-end GR/IR closing: pick a month, preview the goods received not invoiced with the accounts of the accounting
 * standard of the company, close the month (accrual entry) and reverse an accrual whose automatic reversal is pending.
 */
@Component({
  selector: 'app-grir-closing-page',
  providers: [GrIrClosingStore],
  imports: [
    DecimalPipe,
    DateFormatPipe,
    FormsModule,
    PageHeaderComponent,
    RouterLink,
    TranslatePipe,
    NzAlertModule,
    NzButtonModule,
    NzDatePickerModule,
    NzDescriptionsModule,
    NzEmptyModule,
    NzPopconfirmModule,
    NzTableModule,
    NzTagModule,
  ],
  template: `
    <app-page-header
      [title]="'PAGE_TITLE.PROCUREMENT_INVOICE_MATCHING_GRIR' | translate"
      [subtitle]="'invoiceMatching.grirClosing.subtitle' | translate"
    >
      <ng-container ngProjectAs="[header-actions]">
        <a nz-button routerLink="/procurement/invoice-matching">{{
          'invoiceMatching.page.backToWorkbench' | translate
        }}</a>
      </ng-container>
    </app-page-header>

    @if (store.failed()) {
      <nz-alert
        nzType="error"
        nzShowIcon
        [nzMessage]="store.error() || ('invoiceMatching.grirClosing.message.loadError' | translate)"
      />
    }

    <div class="toolbar">
      <nz-date-picker
        nzMode="month"
        [ngModel]="month()"
        (ngModelChange)="month.set($event)"
        [nzPlaceHolder]="'invoiceMatching.grirClosing.period' | translate"
        data-testid="grir-period"
      />
      <button
        nz-button
        type="button"
        [disabled]="month() === null"
        [nzLoading]="store.previewing()"
        (click)="preview()"
        data-testid="grir-preview"
      >
        {{ 'invoiceMatching.grirClosing.previewButton' | translate }}
      </button>
    </div>

    @if (store.preview(); as preview) {
      <section data-testid="grir-preview-panel">
        <nz-descriptions nzBordered nzSize="small" [nzColumn]="2">
          <nz-descriptions-item [nzTitle]="'invoiceMatching.grirClosing.standard' | translate">
            {{ standardText(preview.accounts.accounting_standard) | translate }}
          </nz-descriptions-item>
          <nz-descriptions-item [nzTitle]="'invoiceMatching.grirClosing.totalAccrual' | translate">
            <strong data-testid="grir-total">{{ preview.total_amount | number: '1.2-2' }} {{ preview.currency }}</strong>
          </nz-descriptions-item>
          <nz-descriptions-item [nzTitle]="'invoiceMatching.grirClosing.clearingAccount' | translate">
            {{ preview.accounts.clearing_account_code }} - {{ preview.accounts.clearing_account_name }}
          </nz-descriptions-item>
          <nz-descriptions-item [nzTitle]="'invoiceMatching.grirClosing.accruedAccount' | translate">
            {{ preview.accounts.accrued_account_code }} - {{ preview.accounts.accrued_account_name }}
          </nz-descriptions-item>
          <nz-descriptions-item [nzTitle]="'invoiceMatching.grirClosing.lineCount' | translate">
            {{ preview.line_count }}
          </nz-descriptions-item>
          <nz-descriptions-item [nzTitle]="'invoiceMatching.grirClosing.reversalDate' | translate">
            {{ preview.reversal_date | appDate }}
          </nz-descriptions-item>
        </nz-descriptions>

        @if (preview.existing_run) {
          <nz-alert
            class="hint"
            nzType="info"
            nzShowIcon
            data-testid="grir-already-closed"
            [nzMessage]="'invoiceMatching.grirClosing.alreadyClosed' | translate"
          />
        }

        <nz-table
          nzSize="small"
          [nzData]="preview.lines"
          [nzShowPagination]="false"
          [nzPageSize]="1000"
          [nzNoResult]="noLines"
          data-testid="grir-lines"
        >
          <thead>
            <tr>
              <th>{{ 'invoiceMatching.grirClosing.column.order' | translate }}</th>
              <th class="num">{{ 'invoiceMatching.grirClosing.column.received' | translate }}</th>
              <th class="num">{{ 'invoiceMatching.grirClosing.column.returned' | translate }}</th>
              <th class="num">{{ 'invoiceMatching.grirClosing.column.invoiced' | translate }}</th>
              <th class="num">{{ 'invoiceMatching.grirClosing.column.open' | translate }}</th>
              <th class="num">{{ 'invoiceMatching.grirClosing.column.overInvoiced' | translate }}</th>
              <th class="num">{{ 'invoiceMatching.grirClosing.column.unitPrice' | translate }}</th>
              <th class="num">{{ 'invoiceMatching.grirClosing.column.amount' | translate }}</th>
              <th class="num">{{ 'invoiceMatching.grirClosing.column.amountBase' | translate }}</th>
            </tr>
          </thead>
          <tbody>
            @for (line of preview.lines; track line.purchase_order_line_id) {
              <tr>
                <td>
                  {{ line.purchase_order_id }}
                </td>
                <td class="num">{{ line.received_quantity | number: '1.0-4' }}</td>
                <td class="num">{{ line.returned_quantity | number: '1.0-4' }}</td>
                <td class="num">{{ line.invoiced_quantity | number: '1.0-4' }}</td>
                <td class="num">{{ line.open_quantity | number: '1.0-4' }}</td>
                <td class="num">{{ line.over_invoiced_quantity | number: '1.0-4' }}</td>
                <td class="num">{{ line.unit_price | number: '1.2-6' }} {{ line.currency }}</td>
                <td class="num">{{ line.amount | number: '1.2-2' }}</td>
                <td class="num">{{ line.amount_base | number: '1.2-2' }}</td>
              </tr>
            }
          </tbody>
        </nz-table>
        <ng-template #noLines>
          <nz-empty [nzNotFoundContent]="'invoiceMatching.grirClosing.noLines' | translate" />
        </ng-template>

        <button
          nz-button
          nzType="primary"
          type="button"
          nz-popconfirm
          [nzPopconfirmTitle]="'invoiceMatching.grirClosing.confirmClose' | translate"
          (nzOnConfirm)="close()"
          [disabled]="!store.canClose()"
          [nzLoading]="store.busy()"
          data-testid="grir-close"
        >
          {{ 'invoiceMatching.grirClosing.closeButton' | translate }}
        </button>
      </section>
    }

    <h3 class="history-title">{{ 'invoiceMatching.grirClosing.history' | translate }}</h3>
    <nz-table
      nzSize="small"
      [nzData]="store.runs()"
      [nzLoading]="store.loading()"
      [nzShowPagination]="false"
      [nzPageSize]="1000"
      [nzNoResult]="noRuns"
      data-testid="grir-runs"
    >
      <thead>
        <tr>
          <th>{{ 'invoiceMatching.grirClosing.column.period' | translate }}</th>
          <th>{{ 'invoiceMatching.grirClosing.standard' | translate }}</th>
          <th>{{ 'invoiceMatching.grirClosing.column.status' | translate }}</th>
          <th>{{ 'invoiceMatching.grirClosing.column.reversal' | translate }}</th>
          <th class="num">{{ 'invoiceMatching.grirClosing.column.total' | translate }}</th>
          <th>{{ 'invoiceMatching.grirClosing.column.actions' | translate }}</th>
        </tr>
      </thead>
      <tbody>
        @for (run of store.runs(); track run.id) {
          <tr [attr.data-testid]="'grir-run-' + run.id">
            <td>{{ run.period_key }}</td>
            <td>{{ standardText(run.accounting_standard) | translate }}</td>
            <td>
              <nz-tag>{{ statusText(run.status) | translate }}</nz-tag>
            </td>
            <td>
              <nz-tag [nzColor]="run.reversal_status === 'pending' ? 'gold' : 'default'">{{
                reversalText(run.reversal_status) | translate
              }}</nz-tag>
              {{ run.reversal_date | appDate }}
            </td>
            <td class="num">{{ run.total_amount | number: '1.2-2' }} {{ run.currency }}</td>
            <td>
              @if (isPending(run)) {
                <button
                  nz-button
                  nzSize="small"
                  type="button"
                  nz-popconfirm
                  [nzPopconfirmTitle]="'invoiceMatching.grirClosing.confirmReverse' | translate"
                  (nzOnConfirm)="reverse(run.id)"
                  data-testid="grir-reverse"
                >
                  {{ 'invoiceMatching.grirClosing.reverseButton' | translate }}
                </button>
              }
            </td>
          </tr>
        }
      </tbody>
    </nz-table>
    <ng-template #noRuns>
      <nz-empty [nzNotFoundContent]="'invoiceMatching.grirClosing.noRuns' | translate" />
    </ng-template>
  `,
  styles: `
    .toolbar {
      display: flex;
      gap: 8px;
      margin-bottom: 16px;
    }
    .hint {
      margin: 12px 0;
    }
    .num {
      text-align: right;
    }
    .history-title {
      margin-top: 24px;
    }
  `,
})
export class GrIrClosingPageComponent implements OnInit {
  protected readonly store = inject(GrIrClosingStore);
  private readonly i18n = inject(I18nService);
  private readonly message = inject(NzMessageService);

  protected readonly month = signal<Date | null>(null);
  protected readonly isPending = isReversalPending;

  protected standardText(standard: string): string {
    return `invoiceMatching.grirClosing.standardName.${standard}`;
  }

  protected statusText(status: string): string {
    return `invoiceMatching.grirClosing.status.${status}`;
  }

  protected reversalText(status: string): string {
    return `invoiceMatching.grirClosing.reversal.${status}`;
  }

  ngOnInit(): void {
    void this.store.load();
  }

  async preview(): Promise<void> {
    const month = this.month();
    if (month === null) {
      return;
    }
    const outcome = await this.store.loadPreview(toPeriodKey(month));
    if (!outcome.ok) {
      this.fail(outcome.message);
    }
  }

  async close(): Promise<void> {
    const preview = this.store.preview();
    if (!preview || !this.store.canClose()) {
      return;
    }
    const outcome = await this.store.close(preview.period_key);
    if (outcome.ok) {
      this.message.success(this.i18n.translate('invoiceMatching.grirClosing.message.closed'));
    } else {
      this.fail(outcome.message);
    }
  }

  async reverse(id: string): Promise<void> {
    const outcome = await this.store.reverse(id);
    if (outcome.ok) {
      this.message.success(this.i18n.translate('invoiceMatching.grirClosing.message.reversed'));
    } else {
      this.fail(outcome.message);
    }
  }

  private fail(message: string | null): void {
    this.message.error(message || this.i18n.translate('invoiceMatching.grirClosing.message.genericError'));
  }
}
