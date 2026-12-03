import { DatePipe, DecimalPipe } from '@angular/common';
import { Component, computed, inject, OnInit, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { NzButtonModule } from 'ng-zorro-antd/button';
import { NzCardModule } from 'ng-zorro-antd/card';
import { NzInputModule } from 'ng-zorro-antd/input';
import { NzInputNumberModule } from 'ng-zorro-antd/input-number';
import { NzModalModule, NzModalService } from 'ng-zorro-antd/modal';
import { NzSelectModule } from 'ng-zorro-antd/select';
import { NzSpinModule } from 'ng-zorro-antd/spin';
import { NzStatisticModule } from 'ng-zorro-antd/statistic';
import { NzTableModule } from 'ng-zorro-antd/table';
import { NzTabsModule } from 'ng-zorro-antd/tabs';
import {
  MSP_CLOUD_VENDORS,
  MspCloudVendor,
  MspDistributorInvoice,
  MspDistributorInvoicePayload,
  MspFinding,
  MspFixAction,
  TranslateService,
} from '@core';
import { AppMoneyPipe, PageHeaderComponent, TranslatePipe } from '@shared';
import { MspCustomerSelectComponent } from './components/msp-customer-select.component';
import { MspNoticeComponent } from './components/msp-notice.component';
import { MspTagComponent } from './components/msp-tag.component';
import { MspReconciliationStore } from './msp.stores';
import {
  blankLine,
  blankToNull,
  feedbackOf,
  findingColor,
  findingIcon,
  isLeakage,
  linesTotal,
  MspFeedback,
  MspLineDraft,
  parseDistributorCsv,
  quickFixOf,
  sortFindings,
  toNumber,
  todayIso,
  validLines,
} from './msp.util';

/** Payload of a distributor invoice from the form; null while a required field is missing. */
export function distributorPayloadOf(
  vendor: MspCloudVendor,
  distributorName: string,
  invoiceNumber: string,
  periodStart: string,
  periodEnd: string,
  currency: string,
  lines: readonly MspLineDraft[],
): MspDistributorInvoicePayload | null {
  const sent = validLines(lines);
  if (invoiceNumber.trim() === '' || periodStart === '' || periodEnd === '' || sent.length === 0) {
    return null;
  }
  return {
    vendor,
    distributor_name: blankToNull(distributorName),
    invoice_number: invoiceNumber.trim(),
    period_start: periodStart,
    period_end: periodEnd,
    currency,
    lines: sent.map((line) => ({
      customer_id: line.customer_id,
      customer_ref: blankToNull(line.customer_ref),
      sku: line.sku.trim(),
      description: blankToNull(line.description),
      quantity: toNumber(line.quantity),
      unit_cost: toNumber(line.unit_cost),
    })),
  };
}

/** Reconciliation of the distributor bills against what is billed to the customers: finds unbilled seats and margin leaks. */
@Component({
  selector: 'app-msp-reconciliation',
  imports: [
    AppMoneyPipe,
    DatePipe,
    DecimalPipe,
    FormsModule,
    MspCustomerSelectComponent,
    MspNoticeComponent,
    MspTagComponent,
    NzButtonModule,
    NzCardModule,
    NzInputModule,
    NzInputNumberModule,
    NzModalModule,
    NzSelectModule,
    NzSpinModule,
    NzStatisticModule,
    NzTableModule,
    NzTabsModule,
    PageHeaderComponent,
    TranslatePipe,
  ],
  providers: [MspReconciliationStore],
  styleUrl: './msp.scss',
  template: `
    <app-page-header
      [title]="'PAGE_TITLE.MSP_RECONCILIATION' | translate"
      [subtitle]="'MSP.UI.reconciliation.subtitle' | translate"
    ></app-page-header>

    <app-msp-notice [error]="store.error()" [feedback]="feedback()"></app-msp-notice>

    <nz-tabs [nzSelectedIndex]="tab()" (nzSelectedIndexChange)="tab.set($event)">
      <nz-tab [nzTitle]="'MSP.UI.reconciliation.tabInvoices' | translate">
        <nz-card [nzTitle]="'MSP.UI.reconciliation.newInvoice' | translate">
          <div class="form-grid">
            <label class="field" for="msp-dist-vendor">
              <span>{{ 'MSP.UI.cloud.vendor' | translate }}</span>
              <nz-select
                nzId="msp-dist-vendor"
                [ngModel]="vendor()"
                (ngModelChange)="vendor.set($event)"
              >
                @for (value of vendors; track value) {
                  <nz-option
                    [nzValue]="value"
                    [nzLabel]="'MSP.V.cloud_vendor.' + value | translate"
                  ></nz-option>
                }
              </nz-select>
            </label>
            <label class="field" for="msp-dist-name">
              <span>{{ 'MSP.UI.reconciliation.distributor' | translate }}</span>
              <input
                nz-input
                id="msp-dist-name"
                [ngModel]="distributor()"
                (ngModelChange)="distributor.set($event)"
              />
            </label>
            <label class="field" for="msp-dist-number">
              <span>{{ 'MSP.UI.reconciliation.invoiceNumber' | translate }} *</span>
              <input
                nz-input
                id="msp-dist-number"
                data-test="dist-number"
                [ngModel]="invoiceNumber()"
                (ngModelChange)="invoiceNumber.set($event)"
              />
            </label>
            <label class="field" for="msp-dist-start">
              <span>{{ 'MSP.UI.sla.periodStart' | translate }} *</span>
              <input
                nz-input
                id="msp-dist-start"
                type="date"
                [ngModel]="periodStart()"
                (ngModelChange)="periodStart.set($event)"
              />
            </label>
            <label class="field" for="msp-dist-end">
              <span>{{ 'MSP.UI.sla.periodEnd' | translate }} *</span>
              <input
                nz-input
                id="msp-dist-end"
                type="date"
                [ngModel]="periodEnd()"
                (ngModelChange)="periodEnd.set($event)"
              />
            </label>
            <label class="field" for="msp-dist-currency">
              <span>{{ 'MSP.UI.contract.currency' | translate }}</span>
              <nz-select
                nzId="msp-dist-currency"
                [ngModel]="currency()"
                (ngModelChange)="currency.set($event)"
              >
                <nz-option nzValue="EUR" nzLabel="EUR"></nz-option>
                <nz-option nzValue="CHF" nzLabel="CHF"></nz-option>
              </nz-select>
            </label>
          </div>

          <h4 class="section-title">{{ 'MSP.UI.reconciliation.lines' | translate }}</h4>
          <nz-table #entry nzSize="small" [nzData]="lines()" [nzShowPagination]="false">
            <thead>
              <tr>
                <th>{{ 'MSP.UI.cloud.sku' | translate }}</th>
                <th>{{ 'MSP.UI.column.customer' | translate }}</th>
                <th>{{ 'MSP.UI.reconciliation.customerRef' | translate }}</th>
                <th>{{ 'MSP.UI.cloud.quantity' | translate }}</th>
                <th>{{ 'MSP.UI.cloud.unitCost' | translate }}</th>
                <th>
                  <span class="visually-hidden">{{ 'MSP.UI.column.actions' | translate }}</span>
                </th>
              </tr>
            </thead>
            <tbody>
              @for (line of entry.data; track $index; let index = $index) {
                <tr data-test="line-row">
                  <td>
                    <input
                      nz-input
                      data-test="line-sku"
                      [attr.aria-label]="'MSP.UI.cloud.sku' | translate"
                      [ngModel]="line.sku"
                      (ngModelChange)="patchLine(index, { sku: $event })"
                    />
                  </td>
                  <td>
                    <app-msp-customer-select
                      [inputId]="'msp-line-customer-' + index"
                      [value]="line.customer_id"
                      (valueChange)="patchLine(index, { customer_id: $event })"
                    ></app-msp-customer-select>
                  </td>
                  <td>
                    <input
                      nz-input
                      [attr.aria-label]="'MSP.UI.reconciliation.customerRef' | translate"
                      [ngModel]="line.customer_ref"
                      (ngModelChange)="patchLine(index, { customer_ref: $event })"
                    />
                  </td>
                  <td>
                    <nz-input-number
                      data-test="line-quantity"
                      [nzMin]="0"
                      [ngModel]="line.quantity"
                      (ngModelChange)="patchLine(index, { quantity: $event })"
                    ></nz-input-number>
                  </td>
                  <td>
                    <nz-input-number
                      data-test="line-cost"
                      [nzMin]="0"
                      [nzPrecision]="2"
                      [ngModel]="line.unit_cost"
                      (ngModelChange)="patchLine(index, { unit_cost: $event })"
                    ></nz-input-number>
                  </td>
                  <td>
                    <button
                      nz-button
                      nzSize="small"
                      [attr.aria-label]="'MSP.UI.action.remove' | translate"
                      (click)="removeLine(index)"
                    >
                      <i class="fa-solid fa-xmark" aria-hidden="true"></i>
                    </button>
                  </td>
                </tr>
              }
            </tbody>
          </nz-table>
          <div class="toolbar section-title">
            <button nz-button data-test="add-line" (click)="addLine()">
              {{ 'MSP.UI.reconciliation.addLine' | translate }}
            </button>
            <span class="spacer"></span>
            <strong data-test="lines-total">{{
              'MSP.UI.reconciliation.total'
                | translate: { amount: (total() | number: '1.2-2') ?? '' }
            }}</strong>
          </div>

          <label class="field" for="msp-dist-csv">
            <span>{{ 'MSP.UI.reconciliation.csvPaste' | translate }}</span>
            <textarea
              nz-input
              id="msp-dist-csv"
              class="lines-input"
              data-test="csv-input"
              [placeholder]="'MSP.UI.reconciliation.csvHint' | translate"
              [ngModel]="csv()"
              (ngModelChange)="csv.set($event)"
            ></textarea>
          </label>
          <div class="toolbar section-title">
            <button
              nz-button
              data-test="import-csv"
              [disabled]="csv().trim() === ''"
              (click)="importCsv()"
            >
              {{ 'MSP.UI.reconciliation.importCsv' | translate }}
            </button>
            <button
              nz-button
              nzType="primary"
              data-test="save-invoice"
              [nzLoading]="saving()"
              [disabled]="!canSave()"
              (click)="saveInvoice()"
            >
              {{ 'MSP.UI.reconciliation.saveInvoice' | translate }}
            </button>
          </div>
        </nz-card>

        <h3 class="section-title">{{ 'MSP.UI.reconciliation.invoices' | translate }}</h3>
        <nz-spin [nzSpinning]="store.loading()">
          <nz-table #invoices nzSize="small" [nzData]="store.invoices()" [nzShowPagination]="false">
            <thead>
              <tr>
                <th>{{ 'MSP.UI.reconciliation.invoiceNumber' | translate }}</th>
                <th>{{ 'MSP.UI.cloud.vendor' | translate }}</th>
                <th>{{ 'MSP.UI.column.period' | translate }}</th>
                <th class="right">{{ 'MSP.UI.reconciliation.cost' | translate }}</th>
                <th>{{ 'MSP.UI.column.actions' | translate }}</th>
              </tr>
            </thead>
            <tbody>
              @for (invoice of invoices.data; track invoice.id) {
                <tr data-test="invoice-row">
                  <td>{{ invoice.invoice_number }}</td>
                  <td>{{ 'MSP.V.cloud_vendor.' + invoice.vendor | translate }}</td>
                  <td>
                    {{ invoice.period_start | date: 'shortDate' }} –
                    {{ invoice.period_end | date: 'shortDate' }}
                  </td>
                  <td class="right">{{ invoice.total_cost | appMoney: invoice.currency }}</td>
                  <td>
                    <button
                      nz-button
                      nzSize="small"
                      data-test="open-invoice"
                      (click)="openInvoice(invoice)"
                    >
                      {{ 'MSP.UI.reconciliation.mapLines' | translate }}
                    </button>
                    <button
                      nz-button
                      nzSize="small"
                      nzType="primary"
                      data-test="run-reconciliation"
                      [nzLoading]="store.running()"
                      (click)="run(invoice)"
                    >
                      {{ 'MSP.UI.reconciliation.run' | translate }}
                    </button>
                    <button
                      nz-button
                      nzSize="small"
                      nzDanger
                      [attr.aria-label]="'MSP.UI.action.delete' | translate"
                      (click)="confirmDelete(invoice)"
                    >
                      <i class="fa-solid fa-trash" aria-hidden="true"></i>
                    </button>
                  </td>
                </tr>
              } @empty {
                <tr>
                  <td colspan="5" class="hint">
                    {{ 'MSP.UI.reconciliation.invoicesEmpty' | translate }}
                  </td>
                </tr>
              }
            </tbody>
          </nz-table>
        </nz-spin>

        @if (store.invoice(); as invoice) {
          <h3 class="section-title">
            {{ 'MSP.UI.reconciliation.mapTitle' | translate: { number: invoice.invoice_number } }}
          </h3>
          <nz-table
            #mapping
            nzSize="small"
            [nzData]="invoice.lines ?? []"
            [nzShowPagination]="false"
          >
            <thead>
              <tr>
                <th>{{ 'MSP.UI.cloud.sku' | translate }}</th>
                <th>{{ 'MSP.UI.reconciliation.customerRef' | translate }}</th>
                <th class="right">{{ 'MSP.UI.cloud.quantity' | translate }}</th>
                <th>{{ 'MSP.UI.column.customer' | translate }}</th>
              </tr>
            </thead>
            <tbody>
              @for (line of mapping.data; track line.id) {
                <tr data-test="map-row">
                  <td>{{ line.sku }}</td>
                  <td>{{ line.customer_ref }}</td>
                  <td class="right">{{ line.quantity }}</td>
                  <td>
                    <app-msp-customer-select
                      [inputId]="'msp-map-' + line.id"
                      [value]="line.customer_id"
                      (valueChange)="mapLine(line.id, $event)"
                    ></app-msp-customer-select>
                  </td>
                </tr>
              }
            </tbody>
          </nz-table>
        }
      </nz-tab>

      <nz-tab [nzTitle]="'MSP.UI.reconciliation.tabFindings' | translate">
        <div class="toolbar">
          <label class="field" for="msp-run-select">
            <span>{{ 'MSP.UI.reconciliation.run' | translate }}</span>
            <nz-select
              nzId="msp-run-select"
              data-test="run-select"
              [ngModel]="store.run()?.id ?? null"
              (ngModelChange)="openRun($event)"
            >
              @for (item of store.runs(); track item.id) {
                <nz-option
                  [nzValue]="item.id"
                  [nzLabel]="item.invoice_number + ' · ' + (item.ran_at | date: 'short')"
                ></nz-option>
              }
            </nz-select>
          </label>
          <label class="field" for="msp-min-margin">
            <span>{{ 'MSP.UI.reconciliation.minMargin' | translate }}</span>
            <nz-input-number
              nzId="msp-min-margin"
              [nzMin]="0"
              [nzMax]="100"
              [ngModel]="minMargin()"
              (ngModelChange)="minMargin.set($event)"
            ></nz-input-number>
          </label>
        </div>

        @if (store.run(); as run) {
          <div class="kpi-grid">
            <nz-card data-test="summary-leakage" [class.kpi-alert]="run.summary.leakage_total > 0">
              <nz-statistic
                [nzTitle]="'MSP.UI.reconciliation.leakage' | translate"
                [nzValue]="
                  run.summary.leakage_total | appMoney: currencyOf(run.distributor_invoice_id)
                "
              ></nz-statistic>
            </nz-card>
            <nz-card>
              <nz-statistic
                [nzTitle]="'MSP.UI.reconciliation.cost' | translate"
                [nzValue]="(run.summary.cost_total | number: '1.2-2') ?? ''"
              ></nz-statistic>
            </nz-card>
            <nz-card>
              <nz-statistic
                [nzTitle]="'MSP.UI.reconciliation.revenue' | translate"
                [nzValue]="(run.summary.revenue_total | number: '1.2-2') ?? ''"
              ></nz-statistic>
            </nz-card>
            <nz-card>
              <nz-statistic
                [nzTitle]="'MSP.V.finding_flag.matched' | translate"
                [nzValue]="run.summary.matched + ' / ' + run.summary.total"
              ></nz-statistic>
            </nz-card>
          </div>

          <nz-table #findings nzSize="small" [nzData]="sorted()" [nzShowPagination]="false">
            <thead>
              <tr>
                <th>{{ 'MSP.UI.reconciliation.flag' | translate }}</th>
                <th>{{ 'MSP.UI.column.customer' | translate }}</th>
                <th>{{ 'MSP.UI.cloud.sku' | translate }}</th>
                <th class="right">{{ 'MSP.UI.reconciliation.distributorQty' | translate }}</th>
                <th class="right">{{ 'MSP.UI.reconciliation.billedQty' | translate }}</th>
                <th class="right">{{ 'MSP.UI.reconciliation.margin' | translate }}</th>
                <th class="right">{{ 'MSP.UI.reconciliation.leak' | translate }}</th>
                <th>{{ 'MSP.UI.column.actions' | translate }}</th>
              </tr>
            </thead>
            <tbody>
              @for (finding of findings.data; track finding.id) {
                <tr
                  data-test="finding-row"
                  [class.finding-leak]="isLeak(finding)"
                  [attr.data-flag]="finding.flag"
                >
                  <td>
                    <app-msp-tag
                      enumName="finding_flag"
                      [value]="finding.flag"
                      [color]="flagColor(finding.flag)"
                      [icon]="flagIcon(finding.flag)"
                    ></app-msp-tag>
                  </td>
                  <td>{{ finding.customer_name ?? '–' }}</td>
                  <td class="mono">{{ finding.sku }}</td>
                  <td class="right">{{ finding.distributor_quantity }}</td>
                  <td class="right">{{ finding.billed_quantity }}</td>
                  <td class="right">{{ finding.margin_percent | number: '1.0-1' }}%</td>
                  <td class="right">{{ finding.leakage_amount | number: '1.2-2' }}</td>
                  <td>
                    @if (finding.resolved_at) {
                      <span class="hint" data-test="finding-resolved">{{
                        finding.resolution
                      }}</span>
                    } @else {
                      @if (fixOf(finding); as fix) {
                        <button
                          nz-button
                          nzSize="small"
                          nzType="primary"
                          data-test="fix-finding"
                          (click)="fixFinding(finding, fix)"
                        >
                          {{ 'MSP.UI.reconciliation.fix.' + fix | translate }}
                        </button>
                      }
                      @if (finding.flag !== 'matched') {
                        <button
                          nz-button
                          nzSize="small"
                          data-test="dismiss-finding"
                          (click)="fixFinding(finding, 'dismiss')"
                        >
                          {{ 'MSP.UI.reconciliation.fix.dismiss' | translate }}
                        </button>
                      }
                    }
                  </td>
                </tr>
              } @empty {
                <tr>
                  <td colspan="8" class="hint">
                    {{ 'MSP.UI.reconciliation.findingsEmpty' | translate }}
                  </td>
                </tr>
              }
            </tbody>
          </nz-table>
        } @else {
          <p class="hint" data-test="no-run">{{ 'MSP.UI.reconciliation.noRun' | translate }}</p>
        }
      </nz-tab>
    </nz-tabs>
  `,
})
export class MspReconciliationComponent implements OnInit {
  protected readonly store = inject(MspReconciliationStore);
  private readonly modal = inject(NzModalService);
  private readonly i18n = inject(TranslateService);

  protected readonly vendors = MSP_CLOUD_VENDORS;
  protected readonly tab = signal(0);
  protected readonly feedback = signal<MspFeedback | null>(null);
  protected readonly saving = signal(false);
  protected readonly minMargin = signal<number | null>(15);

  protected readonly vendor = signal<MspCloudVendor>('microsoft_csp');
  protected readonly distributor = signal('');
  protected readonly invoiceNumber = signal('');
  protected readonly periodStart = signal(todayIso());
  protected readonly periodEnd = signal(todayIso());
  protected readonly currency = signal('EUR');
  protected readonly lines = signal<MspLineDraft[]>([blankLine()]);
  protected readonly csv = signal('');

  protected readonly total = computed(() => linesTotal(this.lines()));
  protected readonly sorted = computed(() => sortFindings(this.store.findings()));
  protected readonly flagColor = findingColor;
  protected readonly flagIcon = findingIcon;
  protected readonly isLeak = isLeakage;
  protected readonly fixOf = quickFixOf;

  ngOnInit(): void {
    void this.store.load();
  }

  protected payload(): MspDistributorInvoicePayload | null {
    return distributorPayloadOf(
      this.vendor(),
      this.distributor(),
      this.invoiceNumber(),
      this.periodStart(),
      this.periodEnd(),
      this.currency(),
      this.lines(),
    );
  }

  protected canSave(): boolean {
    return this.payload() !== null;
  }

  protected addLine(): void {
    this.lines.update((lines) => [...lines, blankLine()]);
  }

  protected removeLine(index: number): void {
    this.lines.update((lines) => lines.filter((_, position) => position !== index));
  }

  protected patchLine(index: number, change: Partial<MspLineDraft>): void {
    this.lines.update((lines) =>
      lines.map((line, position) => (position === index ? { ...line, ...change } : line)),
    );
  }

  /** Pasted rows replace the empty starting line and are added after the lines already typed. */
  protected importCsv(): void {
    const parsed = parseDistributorCsv(this.csv());
    if (parsed.length === 0) {
      this.feedback.set({
        type: 'error',
        key: 'MSP.UI.reconciliation.csvEmpty',
        params: {},
        text: null,
      });
      return;
    }
    this.lines.update((lines) => [...lines.filter((line) => line.sku.trim() !== ''), ...parsed]);
    this.csv.set('');
    this.feedback.set({
      type: 'success',
      key: 'MSP.UI.reconciliation.csvImported',
      params: { count: parsed.length },
      text: null,
    });
  }

  protected async saveInvoice(): Promise<void> {
    const payload = this.payload();
    if (payload === null) {
      return;
    }
    this.saving.set(true);
    const outcome = await this.store.createInvoice(payload);
    this.saving.set(false);
    this.feedback.set(feedbackOf(outcome, 'MSP.UI.reconciliation.invoiceSaved'));
    if (outcome.ok) {
      this.invoiceNumber.set('');
      this.lines.set([blankLine()]);
    }
  }

  protected openInvoice(invoice: MspDistributorInvoice): Promise<void> {
    return this.store.openInvoice(invoice.id);
  }

  protected async mapLine(lineId: string, customerId: string | null): Promise<void> {
    if (customerId === null) {
      return;
    }
    const outcome = await this.store.mapLine(lineId, customerId);
    this.feedback.set(feedbackOf(outcome, 'MSP.UI.reconciliation.lineMapped'));
  }

  protected async run(invoice: MspDistributorInvoice): Promise<void> {
    const outcome = await this.store.reconcile(invoice.id, this.minMargin());
    this.feedback.set(feedbackOf(outcome, 'MSP.UI.reconciliation.runDone'));
    if (outcome.ok) {
      this.tab.set(1);
    }
  }

  protected openRun(id: string | null): void {
    if (id !== null) {
      void this.store.openRun(id);
    }
  }

  protected currencyOf(invoiceId: string): string {
    return this.store.invoices().find((invoice) => invoice.id === invoiceId)?.currency ?? 'EUR';
  }

  protected async fixFinding(finding: MspFinding, action: MspFixAction): Promise<void> {
    const outcome = await this.store.fix(finding.id, {
      action,
      unit_price: action === 'dismiss' ? null : finding.unit_price,
    });
    this.feedback.set(feedbackOf(outcome, 'MSP.UI.reconciliation.fixed'));
  }

  protected confirmDelete(invoice: MspDistributorInvoice): void {
    this.modal.confirm({
      nzTitle: this.i18n.translate('MSP.UI.reconciliation.deleteTitle'),
      nzContent: this.i18n.translate('MSP.UI.reconciliation.deleteContent', {
        number: invoice.invoice_number,
      }),
      nzOkText: this.i18n.translate('MSP.UI.action.delete'),
      nzOkDanger: true,
      nzCancelText: this.i18n.translate('MSP.UI.action.cancel'),
      nzOnOk: async () => {
        const outcome = await this.store.deleteInvoice(invoice.id);
        this.feedback.set(feedbackOf(outcome, 'MSP.UI.reconciliation.invoiceDeleted'));
      },
    });
  }
}
