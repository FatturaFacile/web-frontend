import { DecimalPipe } from '@angular/common';
import { Component, computed, inject, OnInit, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { NzButtonModule } from 'ng-zorro-antd/button';
import { NzCardModule } from 'ng-zorro-antd/card';
import { NzCheckboxModule } from 'ng-zorro-antd/checkbox';
import { NzDescriptionsModule } from 'ng-zorro-antd/descriptions';
import { NzDrawerModule } from 'ng-zorro-antd/drawer';
import { NzInputModule } from 'ng-zorro-antd/input';
import { NzMessageService } from 'ng-zorro-antd/message';
import { NzModalModule } from 'ng-zorro-antd/modal';
import { NzSelectModule } from 'ng-zorro-antd/select';
import { NzStatisticModule } from 'ng-zorro-antd/statistic';
import { NzTableModule } from 'ng-zorro-antd/table';
import { NzTagModule } from 'ng-zorro-antd/tag';
import {
  FxAssetClass,
  FxHolding,
  FxHoldingPayload,
  FxSecurityTransactionType,
  PermissionsService,
  TranslateService,
} from '@core';
import { TranslatePipe } from '@shared';
import { FxTreasuryStore } from './fx-treasury.store';
import { FX_ENUMS, FX_MODULE, isNegative, nullable, today } from './fx-treasury.util';

interface HoldingForm {
  isin_code: string;
  security_name: string;
  issuer_name: string;
  currency: string;
  asset_class: FxAssetClass;
  coupon_rate: string;
  coupon_frequency: string;
  purchase_date: string;
  maturity_date: string;
}

interface TransactionForm {
  transaction_type: FxSecurityTransactionType;
  trade_date: string;
  quantity: string;
  price: string;
  amount: string;
  fees: string;
  accrued_interest: string;
  notes: string;
}

const emptyHolding = (): HoldingForm => ({
  isin_code: '',
  security_name: '',
  issuer_name: '',
  currency: 'EUR',
  asset_class: 'government_bond',
  coupon_rate: '',
  coupon_frequency: 'annual',
  purchase_date: '',
  maturity_date: '',
});

const emptyTransaction = (): TransactionForm => ({
  transaction_type: 'buy',
  trade_date: today(),
  quantity: '',
  price: '',
  amount: '',
  fees: '',
  accrued_interest: '',
  notes: '',
});

/** Securities and liquidity investment portfolio (dossier titoli): KPIs, positions by asset class, ledger and revaluation. */
@Component({
  selector: 'app-fx-securities',
  imports: [
    DecimalPipe,
    FormsModule,
    TranslatePipe,
    NzButtonModule,
    NzCardModule,
    NzCheckboxModule,
    NzDescriptionsModule,
    NzDrawerModule,
    NzInputModule,
    NzModalModule,
    NzSelectModule,
    NzStatisticModule,
    NzTableModule,
    NzTagModule,
  ],
  styleUrl: './fx-treasury.scss',
  template: `
    <div class="fx-toolbar">
      <span class="fx-spacer"></span>
      @if (canWrite) {
        <label nz-checkbox for="fx-year-end" nzId="fx-year-end" [(ngModel)]="yearEnd">{{
          'FXH.SEC.RECORD_YEAR_END' | translate
        }}</label>
        <button
          nz-button
          [nzLoading]="store.isBusy()('revalue')"
          data-testid="fx-sec-revalue"
          (click)="revalue()"
        >
          {{ 'FXH.SEC.REVALUE' | translate }}
        </button>
        <button nz-button nzType="primary" data-testid="fx-sec-new" (click)="openHolding(null)">
          {{ 'FXH.SEC.NEW' | translate }}
        </button>
      }
    </div>

    @if (store.overview(); as overview) {
      <div class="fx-grid" data-testid="fx-sec-kpis">
        <nz-card>
          <nz-statistic
            [nzTitle]="'FXH.SEC.MARKET_VALUE' | translate"
            [nzValue]="(overview.totals.market_value | number: '1.2-2') ?? ''"
            [nzSuffix]="overview.reporting_currency"
          />
        </nz-card>
        <nz-card>
          <nz-statistic
            [nzTitle]="'FXH.SEC.ACCRUED' | translate"
            [nzValue]="(overview.totals.accrued_rateo | number: '1.2-2') ?? ''"
            [nzSuffix]="overview.reporting_currency"
          />
        </nz-card>
        <nz-card>
          <nz-statistic
            [nzTitle]="'FXH.SEC.UNREALIZED' | translate"
            [nzValue]="(overview.totals.unrealized_pnl | number: '1.2-2') ?? ''"
            [nzSuffix]="overview.reporting_currency"
          />
        </nz-card>
        <nz-card>
          <nz-statistic
            [nzTitle]="'FXH.SEC.YIELD' | translate"
            [nzValue]="overview.totals.yield_percent ?? '—'"
            nzSuffix="%"
          />
        </nz-card>
      </div>
      @for (currency of overview.currencies_without_rate; track currency) {
        <nz-tag nzColor="orange">{{ 'FXH.SEC.RATE_MISSING' | translate: { currency } }}</nz-tag>
      }
    }

    @for (assetClass of classes(); track assetClass) {
      <nz-card class="fx-section" [nzTitle]="'FXH.ENUM.ASSET_CLASS.' + assetClass | translate">
        <nz-table
          nzSize="small"
          [nzData]="holdingsOf(assetClass)"
          [nzShowPagination]="false"
          [attr.data-testid]="'fx-holdings-' + assetClass"
        >
          <thead>
            <tr>
              <th>{{ 'FXH.SEC.ISIN' | translate }}</th>
              <th>{{ 'FXH.SEC.NAME' | translate }}</th>
              <th>{{ 'FXH.SEC.CURRENCY' | translate }}</th>
              <th class="fx-num">{{ 'FXH.SEC.QUANTITY' | translate }}</th>
              <th class="fx-num">{{ 'FXH.SEC.AVG_PRICE' | translate }}</th>
              <th class="fx-num">{{ 'FXH.SEC.PRICE' | translate }}</th>
              <th class="fx-num">{{ 'FXH.SEC.MARKET_VALUE' | translate }}</th>
              <th class="fx-num">{{ 'FXH.SEC.ACCRUED' | translate }}</th>
              <th class="fx-num">{{ 'FXH.SEC.UNREALIZED' | translate }}</th>
              <th>{{ 'FXH.SEC.STATUS' | translate }}</th>
              <th></th>
            </tr>
          </thead>
          <tbody>
            @for (holding of holdingsOf(assetClass); track holding.id) {
              <tr>
                <td>{{ holding.isin_code }}</td>
                <td>{{ holding.security_name }}</td>
                <td>{{ holding.currency }}</td>
                <td class="fx-num">{{ holding.quantity_nominal | number: '1.0-4' }}</td>
                <td class="fx-num">{{ holding.average_purchase_price }}</td>
                <td class="fx-num">{{ holding.current_market_price }}</td>
                <td class="fx-num">{{ holding.market_value | number: '1.2-2' }}</td>
                <td class="fx-num">{{ holding.accrued_coupon_rateo | number: '1.2-2' }}</td>
                <td class="fx-num" [class.fx-negative]="negative(holding.unrealized_pnl)">
                  {{ holding.unrealized_pnl | number: '1.2-2' }}
                </td>
                <td>{{ 'FXH.SEC.STATUS_' + holding.status.toUpperCase() | translate }}</td>
                <td>
                  <button
                    nz-button
                    nzSize="small"
                    [attr.data-testid]="'fx-holding-open-' + holding.isin_code"
                    (click)="openDetail(holding)"
                  >
                    {{ 'FXH.COMMON.OPEN' | translate }}
                  </button>
                </td>
              </tr>
            }
          </tbody>
        </nz-table>
      </nz-card>
    } @empty {
      <nz-card>{{ 'FXH.SEC.EMPTY' | translate }}</nz-card>
    }

    <nz-modal
      [nzVisible]="holdingOpen()"
      [nzTitle]="(editingId() ? 'FXH.SEC.EDIT' : 'FXH.SEC.NEW') | translate"
      [nzOkLoading]="store.isBusy()('saveHolding')"
      [nzOkText]="'FXH.COMMON.SAVE' | translate"
      [nzCancelText]="'FXH.COMMON.CANCEL' | translate"
      (nzOnOk)="saveHolding()"
      (nzOnCancel)="holdingOpen.set(false)"
    >
      <ng-container *nzModalContent>
        <div class="fx-form-grid" data-testid="fx-holding-form">
          <div>
            <label for="fx-f-securities-1">{{ 'FXH.SEC.ISIN' | translate }}</label>
            <input
              id="fx-f-securities-1"
              nz-input
              maxlength="12"
              [(ngModel)]="holdingForm.isin_code"
              data-testid="fx-holding-isin"
            />
          </div>
          <div>
            <label for="fx-f-securities-2">{{ 'FXH.SEC.NAME' | translate }}</label>
            <input id="fx-f-securities-2" nz-input [(ngModel)]="holdingForm.security_name" />
          </div>
          <div>
            <label for="fx-f-securities-3">{{ 'FXH.SEC.ISSUER' | translate }}</label>
            <input id="fx-f-securities-3" nz-input [(ngModel)]="holdingForm.issuer_name" />
          </div>
          <div>
            <label for="fx-f-securities-4">{{ 'FXH.SEC.CURRENCY' | translate }}</label>
            <input
              id="fx-f-securities-4"
              nz-input
              maxlength="3"
              [(ngModel)]="holdingForm.currency"
            />
          </div>
          <div>
            <label for="fx-f-securities-5">{{ 'FXH.SEC.ASSET_CLASS' | translate }}</label>
            <nz-select id="fx-f-securities-5" [(ngModel)]="holdingForm.asset_class">
              @for (value of enums.ASSET_CLASS; track value) {
                <nz-option
                  [nzValue]="value"
                  [nzLabel]="'FXH.ENUM.ASSET_CLASS.' + value | translate"
                />
              }
            </nz-select>
          </div>
          <div>
            <label for="fx-f-securities-6">{{ 'FXH.SEC.COUPON_RATE' | translate }}</label>
            <input
              id="fx-f-securities-6"
              nz-input
              inputmode="decimal"
              [(ngModel)]="holdingForm.coupon_rate"
            />
          </div>
          <div>
            <label for="fx-f-securities-7">{{ 'FXH.SEC.COUPON_FREQUENCY' | translate }}</label>
            <nz-select id="fx-f-securities-7" [(ngModel)]="holdingForm.coupon_frequency">
              @for (value of enums.COUPON_FREQUENCY; track value) {
                <nz-option
                  [nzValue]="value"
                  [nzLabel]="'FXH.ENUM.COUPON_FREQUENCY.' + value | translate"
                />
              }
            </nz-select>
          </div>
          <div>
            <label for="fx-f-securities-8">{{ 'FXH.SEC.PURCHASE_DATE' | translate }}</label>
            <input
              id="fx-f-securities-8"
              nz-input
              type="date"
              [(ngModel)]="holdingForm.purchase_date"
            />
          </div>
          <div>
            <label for="fx-f-securities-9">{{ 'FXH.SEC.MATURITY' | translate }}</label>
            <input
              id="fx-f-securities-9"
              nz-input
              type="date"
              [(ngModel)]="holdingForm.maturity_date"
            />
          </div>
        </div>
      </ng-container>
    </nz-modal>

    <nz-drawer
      [nzVisible]="detailOpen()"
      [nzWidth]="820"
      [nzTitle]="detail()?.security_name ?? ''"
      (nzOnClose)="detailOpen.set(false)"
    >
      <ng-container *nzDrawerContent>
        @if (detail(); as holding) {
          <nz-descriptions nzBordered nzSize="small" [nzColumn]="2" data-testid="fx-holding-detail">
            <nz-descriptions-item [nzTitle]="'FXH.SEC.ISIN' | translate">{{
              holding.isin_code
            }}</nz-descriptions-item>
            <nz-descriptions-item [nzTitle]="'FXH.SEC.ISSUER' | translate">{{
              holding.issuer_name ?? '—'
            }}</nz-descriptions-item>
            <nz-descriptions-item [nzTitle]="'FXH.SEC.COUPON_RATE' | translate">{{
              holding.coupon_rate ?? '—'
            }}</nz-descriptions-item>
            <nz-descriptions-item [nzTitle]="'FXH.SEC.COUPON_FREQUENCY' | translate">
              {{ 'FXH.ENUM.COUPON_FREQUENCY.' + holding.coupon_frequency | translate }}
            </nz-descriptions-item>
            <nz-descriptions-item [nzTitle]="'FXH.SEC.MATURITY' | translate">{{
              holding.maturity_date ?? '—'
            }}</nz-descriptions-item>
            <nz-descriptions-item [nzTitle]="'FXH.SEC.PRICE_DATE' | translate">{{
              holding.price_date ?? '—'
            }}</nz-descriptions-item>
            <nz-descriptions-item [nzTitle]="'FXH.SEC.REALIZED' | translate">{{
              holding.realized_pnl | number: '1.2-2'
            }}</nz-descriptions-item>
            <nz-descriptions-item [nzTitle]="'FXH.SEC.INCOME' | translate">{{
              holding.income_received | number: '1.2-2'
            }}</nz-descriptions-item>
          </nz-descriptions>

          @if (canWrite) {
            <nz-card
              nzSize="small"
              class="fx-section"
              [nzTitle]="'FXH.SEC.RECORD_TRANSACTION' | translate"
            >
              <div class="fx-form-grid" data-testid="fx-tx-form">
                <div>
                  <label for="fx-f-securities-10">{{ 'FXH.SEC.TX_TYPE' | translate }}</label>
                  <nz-select
                    id="fx-f-securities-10"
                    [(ngModel)]="tx.transaction_type"
                    data-testid="fx-tx-type"
                  >
                    @for (value of enums.SECURITY_TRANSACTION; track value) {
                      <nz-option
                        [nzValue]="value"
                        [nzLabel]="'FXH.ENUM.SECURITY_TRANSACTION.' + value | translate"
                      />
                    }
                  </nz-select>
                </div>
                <div>
                  <label for="fx-f-securities-11">{{ 'FXH.SEC.TRADE_DATE' | translate }}</label>
                  <input id="fx-f-securities-11" nz-input type="date" [(ngModel)]="tx.trade_date" />
                </div>
                <div>
                  <label for="fx-f-securities-12">{{ 'FXH.SEC.QUANTITY' | translate }}</label>
                  <input
                    id="fx-f-securities-12"
                    nz-input
                    inputmode="decimal"
                    [(ngModel)]="tx.quantity"
                    data-testid="fx-tx-quantity"
                  />
                </div>
                <div>
                  <label for="fx-f-securities-13">{{ 'FXH.SEC.PRICE' | translate }}</label>
                  <input
                    id="fx-f-securities-13"
                    nz-input
                    inputmode="decimal"
                    [(ngModel)]="tx.price"
                    data-testid="fx-tx-price"
                  />
                </div>
                <div>
                  <label for="fx-f-securities-14">{{ 'FXH.SEC.COUPON_AMOUNT' | translate }}</label>
                  <input
                    id="fx-f-securities-14"
                    nz-input
                    inputmode="decimal"
                    [(ngModel)]="tx.amount"
                  />
                </div>
                <div>
                  <label for="fx-f-securities-15">{{ 'FXH.SEC.FEES' | translate }}</label>
                  <input
                    id="fx-f-securities-15"
                    nz-input
                    inputmode="decimal"
                    [(ngModel)]="tx.fees"
                  />
                </div>
                <div>
                  <label for="fx-f-securities-16">{{ 'FXH.SEC.ACCRUED_PAID' | translate }}</label>
                  <input
                    id="fx-f-securities-16"
                    nz-input
                    inputmode="decimal"
                    [(ngModel)]="tx.accrued_interest"
                  />
                </div>
                <div>
                  <label for="fx-f-securities-17">{{ 'FXH.SEC.NOTES' | translate }}</label>
                  <input id="fx-f-securities-17" nz-input [(ngModel)]="tx.notes" />
                </div>
              </div>
              <button
                nz-button
                nzType="primary"
                [nzLoading]="store.isBusy()('recordTransaction')"
                data-testid="fx-tx-save"
                (click)="recordTransaction(holding)"
              >
                {{ 'FXH.SEC.RECORD_TRANSACTION' | translate }}
              </button>
            </nz-card>
          }

          <nz-table
            nzSize="small"
            [nzData]="store.holdingTransactions()"
            [nzShowPagination]="false"
            data-testid="fx-transactions"
          >
            <thead>
              <tr>
                <th>{{ 'FXH.SEC.TRADE_DATE' | translate }}</th>
                <th>{{ 'FXH.SEC.TX_TYPE' | translate }}</th>
                <th class="fx-num">{{ 'FXH.SEC.QUANTITY' | translate }}</th>
                <th class="fx-num">{{ 'FXH.SEC.PRICE' | translate }}</th>
                <th class="fx-num">{{ 'FXH.SEC.GROSS' | translate }}</th>
                <th class="fx-num">{{ 'FXH.SEC.WITHHOLDING' | translate }}</th>
                <th class="fx-num">{{ 'FXH.SEC.NET' | translate }}</th>
                <th class="fx-num">{{ 'FXH.SEC.REALIZED' | translate }}</th>
              </tr>
            </thead>
            <tbody>
              @for (row of store.holdingTransactions(); track row.id) {
                <tr>
                  <td>{{ row.trade_date }}</td>
                  <td>{{ 'FXH.ENUM.SECURITY_TRANSACTION.' + row.transaction_type | translate }}</td>
                  <td class="fx-num">{{ row.quantity }}</td>
                  <td class="fx-num">{{ row.price }}</td>
                  <td class="fx-num">{{ row.gross_amount | number: '1.2-2' }}</td>
                  <td class="fx-num">{{ row.withholding_tax | number: '1.2-2' }}</td>
                  <td class="fx-num">{{ row.net_amount | number: '1.2-2' }}</td>
                  <td class="fx-num">{{ row.realized_pnl | number: '1.2-2' }}</td>
                </tr>
              }
            </tbody>
          </nz-table>
        }
      </ng-container>
    </nz-drawer>
  `,
})
export class FxSecuritiesComponent implements OnInit {
  protected readonly store = inject(FxTreasuryStore);
  private readonly message = inject(NzMessageService);
  private readonly i18n = inject(TranslateService);

  protected readonly canWrite = inject(PermissionsService).canWrite(FX_MODULE);
  protected readonly enums = FX_ENUMS;

  protected readonly holdingOpen = signal(false);
  protected readonly detailOpen = signal(false);
  protected readonly editingId = signal<string | null>(null);
  protected readonly detail = signal<FxHolding | null>(null);
  protected readonly classes = computed(() => [
    ...new Set(this.store.holdings().map((holding) => holding.asset_class)),
  ]);

  protected holdingForm: HoldingForm = emptyHolding();
  protected tx: TransactionForm = emptyTransaction();
  protected yearEnd = false;

  ngOnInit(): void {
    void this.store.loadSecurities();
  }

  protected holdingsOf(assetClass: FxAssetClass): FxHolding[] {
    return this.store.holdings().filter((holding) => holding.asset_class === assetClass);
  }

  protected negative(value: string): boolean {
    return isNegative(value);
  }

  protected openHolding(holding: FxHolding | null): void {
    this.editingId.set(holding?.id ?? null);
    this.holdingForm = holding
      ? {
          isin_code: holding.isin_code,
          security_name: holding.security_name,
          issuer_name: holding.issuer_name ?? '',
          currency: holding.currency,
          asset_class: holding.asset_class,
          coupon_rate: holding.coupon_rate ?? '',
          coupon_frequency: holding.coupon_frequency,
          purchase_date: holding.purchase_date ?? '',
          maturity_date: holding.maturity_date ?? '',
        }
      : emptyHolding();
    this.holdingOpen.set(true);
  }

  protected async saveHolding(): Promise<void> {
    const form = this.holdingForm;
    const payload: FxHoldingPayload = {
      isin_code: form.isin_code.trim().toUpperCase(),
      security_name: form.security_name.trim(),
      issuer_name: nullable(form.issuer_name),
      currency: form.currency.trim().toUpperCase(),
      asset_class: form.asset_class,
      coupon_rate: nullable(form.coupon_rate),
      coupon_frequency: form.coupon_frequency,
      purchase_date: nullable(form.purchase_date),
      maturity_date: nullable(form.maturity_date),
    };
    const outcome = await this.store.saveHolding(payload, this.editingId() ?? undefined);
    this.report(outcome.ok, outcome.error, 'FXH.MSG.HOLDING_SAVED');
    if (outcome.ok) {
      this.holdingOpen.set(false);
    }
  }

  protected async openDetail(holding: FxHolding): Promise<void> {
    this.detail.set(holding);
    this.tx = emptyTransaction();
    this.detailOpen.set(true);
    await this.store.loadHoldingTransactions(holding.id);
  }

  protected async recordTransaction(holding: FxHolding): Promise<void> {
    const outcome = await this.store.recordTransaction(holding.id, {
      transaction_type: this.tx.transaction_type,
      trade_date: this.tx.trade_date,
      quantity: nullable(this.tx.quantity),
      price: nullable(this.tx.price),
      amount: nullable(this.tx.amount),
      fees: nullable(this.tx.fees),
      accrued_interest: nullable(this.tx.accrued_interest),
      notes: nullable(this.tx.notes),
    });
    this.report(outcome.ok, outcome.error, 'FXH.MSG.TRANSACTION_RECORDED');
    if (outcome.ok && outcome.data) {
      this.detail.set(outcome.data.holding);
      this.tx = emptyTransaction();
    }
  }

  protected async revalue(): Promise<void> {
    const outcome = await this.store.revalue(this.yearEnd, {});
    this.report(outcome.ok, outcome.error, 'FXH.MSG.PORTFOLIO_REVALUED');
  }

  private report(ok: boolean, error: string | null, successKey: string): void {
    if (ok) {
      this.message.success(this.i18n.instant(successKey));
    } else {
      this.message.error(this.i18n.instant(error ?? 'FXH.ERR.generic'));
    }
  }
}
