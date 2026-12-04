import { DecimalPipe } from '@angular/common';
import {
  ChangeDetectionStrategy,
  Component,
  computed,
  effect,
  inject,
  input,
  signal,
} from '@angular/core';
import { FormsModule } from '@angular/forms';
import { NzAlertModule } from 'ng-zorro-antd/alert';
import { NzButtonModule } from 'ng-zorro-antd/button';
import { NzCardModule } from 'ng-zorro-antd/card';
import { NzCheckboxModule } from 'ng-zorro-antd/checkbox';
import { NzInputModule } from 'ng-zorro-antd/input';
import { NzInputNumberModule } from 'ng-zorro-antd/input-number';
import { NzModalModule } from 'ng-zorro-antd/modal';
import { NzProgressModule } from 'ng-zorro-antd/progress';
import { NzSelectModule } from 'ng-zorro-antd/select';
import { NzSpinModule } from 'ng-zorro-antd/spin';
import { NzStatisticModule } from 'ng-zorro-antd/statistic';
import { NzTableModule } from 'ng-zorro-antd/table';
import { NzTagModule } from 'ng-zorro-antd/tag';
import {
  SWISS_CANTONS,
  SWISS_VAT_METHODS,
  SwissAuthorityLevel,
  SwissInstallment,
  SwissInstallmentStatus,
  TaxSwissVatMethod,
  TaxPaymentIssue,
  TaxPaymentsApiService,
} from '@core';
import { TranslatePipe } from '@shared';
import { SwissTaxStore } from './tax-payments.stores';
import { balanceDirection, isoDate, openAmount, paidShare, toCents } from './tax-payments.util';

interface Feedback {
  type: 'success' | 'error';
  key: string;
  text: string | null;
}

export const INSTALLMENT_COLORS: Readonly<Record<SwissInstallmentStatus, string>> = {
  planned: 'default',
  billed: 'blue',
  partially_paid: 'orange',
  paid: 'green',
  overdue: 'red',
};

/**
 * Installment manager of one Swiss tax authority level: sync the plan of a tax year, compare the paid advances with the provisional tax accrued on the
 * year-to-date profit, read the QR-bill of each tax invoice, record payments and generate the ISO 20022 pain.001 payment order.
 */
@Component({
  selector: 'app-swiss-schedule-panel',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    DecimalPipe,
    FormsModule,
    NzAlertModule,
    NzButtonModule,
    NzCardModule,
    NzCheckboxModule,
    NzInputModule,
    NzInputNumberModule,
    NzModalModule,
    NzProgressModule,
    NzSelectModule,
    NzSpinModule,
    NzStatisticModule,
    NzTableModule,
    NzTagModule,
    TranslatePipe,
  ],
  providers: [SwissTaxStore],
  styleUrl: './tax-payments.scss',
  template: `
    @if (feedback(); as notice) {
      <nz-alert
        class="feedback"
        data-test="feedback"
        nzShowIcon
        nzCloseable
        [nzType]="notice.type"
        [nzMessage]="notice.text ?? (notice.key | translate)"
        (nzOnClose)="feedback.set(null)"
      ></nz-alert>
    }
    @if (store.error(); as error) {
      <nz-alert
        class="feedback"
        data-test="load-error"
        nzType="error"
        nzShowIcon
        [nzMessage]="error.detail ?? ('TAXPAY.UI.load_error' | translate)"
      ></nz-alert>
    }

    <div class="toolbar" data-test="schedule-toolbar">
      <label class="field">
        <span>{{ 'TAXPAY.UI.f_tax_year' | translate }}</span>
        <nz-input-number
          data-test="tax-year"
          [nzMin]="2000"
          [nzMax]="2100"
          [ngModel]="year()"
          (ngModelChange)="year.set($event)"
        />
      </label>
      @if (authority() !== 'estv_mwst' && authority() !== 'withholding_tax_verrechnungssteuer_35') {
        <label class="field">
          <span>{{ 'TAXPAY.UI.f_canton' | translate }}</span>
          <nz-select data-test="canton" [ngModel]="canton()" (ngModelChange)="canton.set($event)">
            @for (value of cantons; track value) {
              <nz-option [nzValue]="value" [nzLabel]="value"></nz-option>
            }
          </nz-select>
        </label>
      }
      @if (authority() === 'estv_mwst') {
        <label class="field">
          <span>{{ 'TAXPAY.UI.f_vat_method' | translate }}</span>
          <nz-select
            data-test="vat-method"
            [ngModel]="vatMethod()"
            (ngModelChange)="vatMethod.set($event)"
          >
            @for (value of vatMethods; track value) {
              <nz-option
                [nzValue]="value"
                [nzLabel]="'TAXPAY.V.vat.' + value | translate"
              ></nz-option>
            }
          </nz-select>
        </label>
      }
      @if (authority() === 'withholding_tax_verrechnungssteuer_35') {
        <label class="field">
          <span>{{ 'TAXPAY.UI.f_estimated_amount' | translate }}</span>
          <input
            nz-input
            type="number"
            min="0"
            step="0.01"
            data-test="estimated-amount"
            [ngModel]="estimated()"
            (ngModelChange)="estimated.set($event)"
          />
        </label>
      }
      <button
        nz-button
        nzType="primary"
        type="button"
        data-test="sync"
        [nzLoading]="store.busy()"
        (click)="sync()"
      >
        {{ 'TAXPAY.UI.sync_schedule' | translate }}
      </button>
    </div>

    <nz-spin [nzSpinning]="store.loading()">
      @if (schedule(); as current) {
        <div class="kpi-grid" data-test="kpis">
          <nz-card nzSize="small"
            ><nz-statistic
              [nzTitle]="'TAXPAY.UI.kpi_paid_advances' | translate"
              [nzValue]="(current.paid_advances_total | number: '1.2-2') ?? ''"
              nzSuffix="CHF"
            ></nz-statistic
          ></nz-card>
          <nz-card nzSize="small"
            ><nz-statistic
              [nzTitle]="'TAXPAY.UI.kpi_estimate' | translate"
              [nzValue]="(current.estimated_final_tax_liability | number: '1.2-2') ?? ''"
              nzSuffix="CHF"
            ></nz-statistic
          ></nz-card>
          <nz-card
            nzSize="small"
            [class.warn]="direction() === 'payable'"
            [class.good]="direction() === 'receivable'"
            data-test="kpi-balance"
          >
            <nz-statistic
              [nzTitle]="'TAXPAY.UI.kpi_balance' | translate"
              [nzValue]="(current.estimated_balance_delta | number: '1.2-2') ?? ''"
              nzSuffix="CHF"
            ></nz-statistic>
            <p class="hint" data-test="balance-direction">
              {{ 'TAXPAY.UI.balance_' + direction() | translate }}
            </p>
          </nz-card>
          <nz-card nzSize="small">
            <nz-statistic
              [nzTitle]="'TAXPAY.UI.kpi_remunerative' | translate"
              [nzValue]="(current.remunerative_interest | number: '1.2-2') ?? ''"
              nzSuffix="CHF"
            ></nz-statistic>
            <p class="hint">{{ current.compensatory_interest_rate | number: '1.2-4' }}%</p>
          </nz-card>
          <nz-card nzSize="small" [class.danger]="toCents(current.default_interest) > 0">
            <nz-statistic
              [nzTitle]="'TAXPAY.UI.kpi_default' | translate"
              [nzValue]="(current.default_interest | number: '1.2-2') ?? ''"
              nzSuffix="CHF"
            ></nz-statistic>
            <p class="hint">{{ current.default_interest_rate | number: '1.2-4' }}%</p>
          </nz-card>
        </div>

        @if (
          authority() === 'federal_direct_tax_ifd' || authority() === 'cantonal_and_municipal_tax'
        ) {
          <div class="compare" data-test="comparison">
            <h4>{{ 'TAXPAY.UI.comparison_title' | translate }}</h4>
            <div class="row">
              <span>{{ 'TAXPAY.UI.comparison_paid' | translate }}</span>
              <nz-progress [nzPercent]="share()" nzStatus="active"></nz-progress>
              <strong>{{ current.paid_advances_total | number: '1.2-2' }}</strong>
            </div>
            <div class="row">
              <span>{{ 'TAXPAY.UI.comparison_accrual' | translate }}</span>
              <nz-progress [nzPercent]="100" nzStatus="normal"></nz-progress>
              <strong>{{ current.estimated_final_tax_liability | number: '1.2-2' }}</strong>
            </div>
            <p class="hint">
              {{ 'TAXPAY.UI.ytd_profit' | translate }}: {{ current.ytd_profit | number: '1.2-2' }} ·
              {{ 'TAXPAY.UI.ytd_capital' | translate }}: {{ current.ytd_capital | number: '1.2-2' }}
            </p>
          </div>
        }

        @if (issues().length > 0) {
          <nz-alert
            class="feedback"
            data-test="schedule-issues"
            nzType="warning"
            nzShowIcon
            [nzMessage]="'TAXPAY.UI.issues_title' | translate"
            [nzDescription]="issueList"
          ></nz-alert>
          <ng-template #issueList>
            <ul class="issue-list">
              @for (issue of issues(); track $index) {
                <li>{{ 'TAXPAY.ISSUE.' + issue.code | translate: issue.params }}</li>
              }
            </ul>
          </ng-template>
        }

        <nz-table
          nzSize="small"
          data-test="installments"
          [nzData]="current.installments"
          [nzShowPagination]="false"
        >
          <thead>
            <tr>
              <th></th>
              <th>{{ 'TAXPAY.UI.col_installment_no' | translate }}</th>
              <th>{{ 'TAXPAY.UI.col_due' | translate }}</th>
              <th class="num">{{ 'TAXPAY.UI.col_billed' | translate }}</th>
              <th class="num">{{ 'TAXPAY.UI.col_paid' | translate }}</th>
              <th class="num">{{ 'TAXPAY.UI.col_open' | translate }}</th>
              <th>{{ 'TAXPAY.UI.col_status' | translate }}</th>
              <th>{{ 'TAXPAY.UI.col_qr' | translate }}</th>
              <th>{{ 'TAXPAY.UI.col_actions' | translate }}</th>
            </tr>
          </thead>
          <tbody>
            @for (item of current.installments; track item.id) {
              <tr [attr.data-test]="'installment-' + item.installment_number">
                <td>
                  <!-- eslint-disable-next-line @angular-eslint/template/label-has-associated-control -->
                  <label
                    nz-checkbox
                    data-test="select"
                    [ngModel]="selected().includes(item.id)"
                    [nzDisabled]="!item.has_qr_bill || item.status === 'paid'"
                    (ngModelChange)="select(item.id, $event)"
                  ></label>
                </td>
                <td>{{ item.installment_number }}</td>
                <td>{{ item.due_date }}</td>
                <td class="num">{{ item.billed_amount | number: '1.2-2' }}</td>
                <td class="num">{{ item.paid_amount | number: '1.2-2' }}</td>
                <td class="num">{{ open(item) / 100 | number: '1.2-2' }}</td>
                <td>
                  <nz-tag [nzColor]="colors[item.status]">{{
                    'TAXPAY.V.installment.' + item.status | translate
                  }}</nz-tag>
                </td>
                <td>
                  @if (item.has_qr_bill) {
                    <nz-tag nzColor="green" [title]="item.qr_bill_iban ?? ''">{{
                      item.qr_bill_creditor ?? ('TAXPAY.UI.qr_attached' | translate)
                    }}</nz-tag>
                  } @else {
                    <span class="hint">—</span>
                  }
                </td>
                <td>
                  <button
                    type="button"
                    nz-button
                    nzType="link"
                    nzSize="small"
                    data-test="qr"
                    (click)="openQr(item)"
                  >
                    {{ 'TAXPAY.UI.qr_scan_title' | translate }}
                  </button>
                  @if (item.status !== 'paid') {
                    <button
                      type="button"
                      nz-button
                      nzType="link"
                      nzSize="small"
                      data-test="pay"
                      (click)="openPay(item)"
                    >
                      {{ 'TAXPAY.UI.record_payment' | translate }}
                    </button>
                  }
                </td>
              </tr>
            }
          </tbody>
        </nz-table>

        <div class="toolbar" style="margin-top: 12px" data-test="pain-toolbar">
          <label class="field">
            <span>{{ 'TAXPAY.UI.pain_version' | translate }}</span>
            <nz-select
              data-test="pain-version"
              [ngModel]="painVersion()"
              (ngModelChange)="painVersion.set($event)"
            >
              <nz-option nzValue="09" nzLabel="pain.001.001.09"></nz-option>
              <nz-option nzValue="03" nzLabel="pain.001.001.03 (ch.02)"></nz-option>
            </nz-select>
          </label>
          <label class="field">
            <span>{{ 'TAXPAY.UI.pain_execution_date' | translate }}</span>
            <input
              nz-input
              type="date"
              data-test="pain-date"
              [ngModel]="painDate()"
              (ngModelChange)="painDate.set($event)"
            />
          </label>
          <button
            nz-button
            nzType="primary"
            type="button"
            data-test="generate-pain"
            [nzLoading]="store.busy()"
            (click)="generatePain(current.id)"
          >
            {{ 'TAXPAY.UI.generate_pain001' | translate }}
          </button>
        </div>
      } @else if (!store.loading()) {
        <nz-alert
          data-test="no-schedule"
          nzType="info"
          nzShowIcon
          [nzMessage]="'TAXPAY.UI.no_schedule' | translate"
        ></nz-alert>
      }
    </nz-spin>

    <nz-modal
      [nzVisible]="qrTarget() !== null"
      [nzTitle]="'TAXPAY.UI.qr_scan_title' | translate"
      [nzOkText]="'TAXPAY.UI.qr_attach' | translate"
      [nzCancelText]="'TAXPAY.UI.cancel' | translate"
      (nzOnOk)="attachQr()"
      (nzOnCancel)="qrTarget.set(null)"
    >
      <ng-container *nzModalContent>
        <p class="hint">{{ 'TAXPAY.UI.qr_scan_hint' | translate }}</p>
        <textarea
          nz-input
          class="qr-box"
          data-test="qr-payload"
          [placeholder]="'TAXPAY.UI.qr_paste' | translate"
          [(ngModel)]="qrPayload"
        ></textarea>
      </ng-container>
    </nz-modal>

    <nz-modal
      [nzVisible]="payTarget() !== null"
      [nzTitle]="'TAXPAY.UI.record_payment' | translate"
      [nzOkText]="'TAXPAY.UI.save' | translate"
      [nzCancelText]="'TAXPAY.UI.cancel' | translate"
      (nzOnOk)="pay()"
      (nzOnCancel)="payTarget.set(null)"
    >
      <ng-container *nzModalContent>
        <div class="form-grid" data-test="pay-form">
          <label class="field">
            <span>{{ 'TAXPAY.UI.f_payment_amount' | translate }}</span>
            <input
              nz-input
              type="number"
              min="0"
              step="0.01"
              data-test="pay-amount"
              [(ngModel)]="payAmount"
            />
          </label>
          <label class="field">
            <span>{{ 'TAXPAY.UI.f_payment_date' | translate }}</span>
            <input nz-input type="date" data-test="pay-date" [(ngModel)]="payDate" />
          </label>
        </div>
      </ng-container>
    </nz-modal>
  `,
})
export class SwissSchedulePanelComponent {
  readonly authority = input.required<SwissAuthorityLevel>();

  protected readonly store = inject(SwissTaxStore);
  private readonly api = inject(TaxPaymentsApiService);

  protected readonly cantons = SWISS_CANTONS;
  protected readonly vatMethods = SWISS_VAT_METHODS.filter((method) => method !== 'not_applicable');
  protected readonly colors = INSTALLMENT_COLORS;
  protected readonly toCents = toCents;
  protected readonly year = signal(new Date().getFullYear());
  protected readonly canton = signal('TI');
  protected readonly vatMethod = signal<TaxSwissVatMethod>('effective_quarterly');
  protected readonly estimated = signal('');
  protected readonly feedback = signal<Feedback | null>(null);
  protected readonly issues = signal<TaxPaymentIssue[]>([]);
  protected readonly selected = signal<string[]>([]);
  protected readonly painVersion = signal<'03' | '09'>('09');
  protected readonly painDate = signal(isoDate(new Date(Date.now() + 86_400_000)));
  protected readonly qrTarget = signal<SwissInstallment | null>(null);
  protected readonly payTarget = signal<SwissInstallment | null>(null);

  protected qrPayload = '';
  protected payAmount = '';
  protected payDate = isoDate(new Date());

  protected readonly schedule = computed(
    () =>
      this.store
        .schedules()
        .find(
          (item) =>
            item.authority_level === this.authority() &&
            item.tax_year === this.year() &&
            (this.authority() === 'estv_mwst' ? item.vat_method === this.vatMethod() : true),
        ) ?? null,
  );
  protected readonly direction = computed(() =>
    balanceDirection(this.schedule()?.estimated_balance_delta ?? '0'),
  );
  protected readonly share = computed(() =>
    paidShare(
      this.schedule()?.paid_advances_total ?? '0',
      this.schedule()?.estimated_final_tax_liability ?? '0',
    ),
  );

  constructor() {
    effect(() => {
      void this.store.load({ tax_year: this.year(), authority_level: this.authority() });
    });
    effect(() => {
      const current = this.schedule();
      if (current) {
        this.api
          .getSwissSchedule(current.id)
          .subscribe({ next: (response) => this.issues.set(response.data.issues) });
      } else {
        this.issues.set([]);
      }
    });
  }

  protected open(item: SwissInstallment): number {
    return openAmount(item.billed_amount, item.paid_amount);
  }

  protected select(id: string, checked: boolean): void {
    this.selected.update((current) =>
      checked ? [...new Set([...current, id])] : current.filter((value) => value !== id),
    );
  }

  protected async sync(): Promise<void> {
    const authority = this.authority();
    const outcome = await this.store.sync({
      tax_year: this.year(),
      authority_level: authority,
      canton_code:
        authority === 'estv_mwst' || authority === 'withholding_tax_verrechnungssteuer_35'
          ? null
          : this.canton(),
      vat_method: authority === 'estv_mwst' ? this.vatMethod() : null,
      estimated_amount:
        authority === 'withholding_tax_verrechnungssteuer_35' && this.estimated()
          ? this.estimated()
          : null,
    });
    this.feedback.set(
      outcome.ok
        ? { type: 'success', key: 'TAXPAY.UI.synced', text: null }
        : { type: 'error', key: 'TAXPAY.UI.sync_failed', text: outcome.problem?.detail ?? null },
    );
  }

  protected openQr(item: SwissInstallment): void {
    this.qrPayload = '';
    this.qrTarget.set(item);
  }

  protected async attachQr(): Promise<void> {
    const target = this.qrTarget();
    const current = this.schedule();
    if (!target || !current || !this.qrPayload.trim()) {
      return;
    }
    const outcome = await this.store.attachQrBill(current.id, target.id, this.qrPayload);
    this.qrTarget.set(null);
    this.feedback.set(
      outcome.ok
        ? { type: 'success', key: 'TAXPAY.UI.qr_attached', text: null }
        : { type: 'error', key: 'TAXPAY.UI.qr_failed', text: outcome.problem?.detail ?? null },
    );
  }

  protected openPay(item: SwissInstallment): void {
    this.payAmount = (this.open(item) / 100).toFixed(2);
    this.payDate = isoDate(new Date());
    this.payTarget.set(item);
  }

  protected async pay(): Promise<void> {
    const target = this.payTarget();
    const current = this.schedule();
    if (!target || !current) {
      return;
    }
    const outcome = await this.store.pay(current.id, {
      installment_id: target.id,
      paid_amount: this.payAmount,
      payment_date: this.payDate,
    });
    this.payTarget.set(null);
    this.feedback.set(
      outcome.ok
        ? { type: 'success', key: 'TAXPAY.UI.payment_saved', text: null }
        : { type: 'error', key: 'TAXPAY.UI.payment_failed', text: outcome.problem?.detail ?? null },
    );
  }

  protected async generatePain(scheduleId: string): Promise<void> {
    const ids = this.selected();
    const outcome = await this.store.generatePain001(scheduleId, {
      version: this.painVersion(),
      installment_ids: ids.length > 0 ? ids : undefined,
      execution_date: this.painDate(),
    });
    this.feedback.set(
      outcome.ok
        ? { type: 'success', key: 'TAXPAY.UI.pain_done', text: null }
        : { type: 'error', key: 'TAXPAY.UI.pain_failed', text: outcome.problem?.detail ?? null },
    );
  }
}
