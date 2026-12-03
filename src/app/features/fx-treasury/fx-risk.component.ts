import { DecimalPipe } from '@angular/common';
import { Component, computed, inject, OnDestroy, OnInit } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { NzAlertModule } from 'ng-zorro-antd/alert';
import { NzButtonModule } from 'ng-zorro-antd/button';
import { NzCardModule } from 'ng-zorro-antd/card';
import { NzInputNumberModule } from 'ng-zorro-antd/input-number';
import { NzProgressModule } from 'ng-zorro-antd/progress';
import { NzSliderModule } from 'ng-zorro-antd/slider';
import { NzSpinModule } from 'ng-zorro-antd/spin';
import { NzStatisticModule } from 'ng-zorro-antd/statistic';
import { NzTableModule } from 'ng-zorro-antd/table';
import { NzTabsModule } from 'ng-zorro-antd/tabs';
import { NzTagModule } from 'ng-zorro-antd/tag';
import { TranslatePipe } from '@shared';
import {
  enumKey,
  FX_DEFAULT_PRESETS,
  FX_SHOCK_CURRENCIES,
  hedgeProgressStatus,
  hedgeStatusColor,
  isNegative,
  progressPercent,
  SENSITIVITY_DEBOUNCE_MS,
} from './fx-treasury.util';
import { FxTreasuryStore } from './fx-treasury.store';

/** FX risk dashboard: monthly exposure against the hedge coverage and the EUR/CHF, USD/CHF margin sensitivity simulator. */
@Component({
  selector: 'app-fx-risk',
  imports: [
    DecimalPipe,
    FormsModule,
    TranslatePipe,
    NzAlertModule,
    NzButtonModule,
    NzCardModule,
    NzInputNumberModule,
    NzProgressModule,
    NzSliderModule,
    NzSpinModule,
    NzStatisticModule,
    NzTableModule,
    NzTabsModule,
    NzTagModule,
  ],
  styleUrl: './fx-treasury.scss',
  template: `
    <div class="fx-toolbar">
      @if (store.exposure(); as exposure) {
        <span data-testid="fx-risk-asof">
          {{ 'FXH.RISK.AS_OF' | translate: { date: exposure.as_of } }} ·
          {{ 'FXH.RISK.REPORTING_CURRENCY' | translate: { currency: exposure.reporting_currency } }}
        </span>
      }
      <span class="fx-spacer"></span>
      <button
        nz-button
        [nzLoading]="store.isBusy()('exposure')"
        data-testid="fx-risk-refresh"
        (click)="refresh()"
      >
        {{ 'FXH.COMMON.REFRESH' | translate }}
      </button>
    </div>

    <nz-spin [nzSpinning]="store.isBusy()('exposure')">
      @if (store.exposure(); as exposure) {
        <div class="fx-grid">
          <nz-card>
            <nz-statistic
              [nzTitle]="'FXH.RISK.NET_EXPOSURE' | translate"
              [nzValue]="(exposure.summary.net_exposure_reporting | number: '1.2-2') ?? ''"
              [nzSuffix]="exposure.reporting_currency"
            />
          </nz-card>
          <nz-card>
            <nz-statistic
              [nzTitle]="'FXH.RISK.FORWARD_COVERAGE' | translate"
              [nzValue]="(exposure.summary.forward_coverage_reporting | number: '1.2-2') ?? ''"
              [nzSuffix]="exposure.reporting_currency"
            />
          </nz-card>
          <nz-card>
            <nz-statistic
              [nzTitle]="'FXH.RISK.UNCOVERED' | translate"
              [nzValue]="(exposure.summary.uncovered_exposure_reporting | number: '1.2-2') ?? ''"
              [nzSuffix]="exposure.reporting_currency"
            />
          </nz-card>
          <nz-card>
            <nz-statistic
              [nzTitle]="'FXH.RISK.OVERALL_RATIO' | translate"
              [nzValue]="exposure.summary.hedge_ratio_overall ?? '—'"
              nzSuffix="%"
              data-testid="fx-overall-ratio"
            />
            <small>
              {{
                'FXH.RISK.POLICY'
                  | translate: { min: exposure.policy.min_ratio, max: exposure.policy.max_ratio }
              }}
            </small>
          </nz-card>
        </div>

        @for (currency of exposure.summary.currencies_without_rate; track currency) {
          <nz-alert
            class="fx-section"
            nzType="warning"
            nzShowIcon
            [nzMessage]="'FXH.RISK.RATE_MISSING' | translate: { currency }"
          />
        }

        @if (exposure.alerts.length > 0) {
          <nz-card
            class="fx-section"
            [nzTitle]="'FXH.RISK.ALERTS' | translate"
            data-testid="fx-alerts"
          >
            @for (alert of exposure.alerts; track alert.currency + alert.month) {
              <nz-alert
                class="fx-section"
                [nzType]="alert.status === 'under_hedged' ? 'error' : 'warning'"
                nzShowIcon
                [nzMessage]="
                  'FXH.RISK.ALERT_LINE'
                    | translate
                      : {
                          currency: alert.currency,
                          month: alert.month,
                          status: ('FXH.ENUM.HEDGE_RATIO_STATUS.' + alert.status | translate),
                          ratio: alert.hedge_ratio ?? '0',
                        }
                "
              />
            }
          </nz-card>
        }

        <nz-card class="fx-section" [nzTitle]="'FXH.RISK.MATRIX' | translate">
          <nz-tabs>
            @for (currency of currencies(); track currency) {
              <nz-tab [nzTitle]="currency">
                <nz-table
                  #matrix
                  nzSize="small"
                  [nzData]="rowsOf(currency)"
                  [nzShowPagination]="false"
                  [nzScroll]="{ x: '1100px' }"
                  [attr.data-testid]="'fx-matrix-' + currency"
                >
                  <thead>
                    <tr>
                      <th>{{ 'FXH.RISK.MONTH' | translate }}</th>
                      <th class="fx-num">{{ 'FXH.RISK.BANK' | translate }}</th>
                      <th class="fx-num">{{ 'FXH.RISK.RECEIVABLES' | translate }}</th>
                      <th class="fx-num">{{ 'FXH.RISK.PAYABLES' | translate }}</th>
                      <th class="fx-num">{{ 'FXH.RISK.NET' | translate }}</th>
                      <th class="fx-num">{{ 'FXH.RISK.COVERAGE' | translate }}</th>
                      <th class="fx-num">{{ 'FXH.RISK.UNCOVERED_COL' | translate }}</th>
                      <th>{{ 'FXH.RISK.HEDGE_RATIO' | translate }}</th>
                      <th>{{ 'FXH.RISK.STATUS' | translate }}</th>
                    </tr>
                  </thead>
                  <tbody>
                    @for (row of matrix.data; track row.month) {
                      <tr>
                        <td>{{ row.month }}</td>
                        <td class="fx-num">{{ row.bank_balance | number: '1.2-2' }}</td>
                        <td class="fx-num">
                          {{ sum(row.receivables, row.sales_orders) | number: '1.2-2' }}
                        </td>
                        <td class="fx-num">
                          {{ sum(row.payables, row.purchase_orders) | number: '1.2-2' }}
                        </td>
                        <td class="fx-num" [class.fx-negative]="negative(row.net_exposure)">
                          {{ row.net_exposure | number: '1.2-2' }}
                        </td>
                        <td class="fx-num">{{ row.forward_coverage | number: '1.2-2' }}</td>
                        <td class="fx-num" [class.fx-negative]="negative(row.uncovered_exposure)">
                          {{ row.uncovered_exposure | number: '1.2-2' }}
                        </td>
                        <td>
                          @if (row.hedge_ratio !== null) {
                            <nz-progress
                              nzSize="small"
                              [nzPercent]="percent(row.hedge_ratio)"
                              [nzStatus]="progressStatus(row.status)"
                            />
                          }
                        </td>
                        <td>
                          <nz-tag [nzColor]="statusColor(row.status)">
                            {{ 'FXH.ENUM.HEDGE_RATIO_STATUS.' + row.status | translate }}
                          </nz-tag>
                        </td>
                      </tr>
                    }
                    <tr>
                      <td>
                        <strong>{{ 'FXH.RISK.TOTAL' | translate }}</strong>
                      </td>
                      <td class="fx-num">
                        {{ totalsOf(currency).bank_balance | number: '1.2-2' }}
                      </td>
                      <td class="fx-num">
                        {{
                          sum(totalsOf(currency).receivables, totalsOf(currency).sales_orders)
                            | number: '1.2-2'
                        }}
                      </td>
                      <td class="fx-num">
                        {{
                          sum(totalsOf(currency).payables, totalsOf(currency).purchase_orders)
                            | number: '1.2-2'
                        }}
                      </td>
                      <td class="fx-num">
                        {{ totalsOf(currency).net_exposure | number: '1.2-2' }}
                      </td>
                      <td class="fx-num">
                        {{ totalsOf(currency).forward_coverage | number: '1.2-2' }}
                      </td>
                      <td class="fx-num">
                        {{ totalsOf(currency).uncovered_exposure | number: '1.2-2' }}
                      </td>
                      <td>{{ totalsOf(currency).hedge_ratio ?? '—' }}</td>
                      <td>
                        <nz-tag [nzColor]="statusColor(totalsOf(currency).status)">
                          {{
                            'FXH.ENUM.HEDGE_RATIO_STATUS.' + totalsOf(currency).status | translate
                          }}
                        </nz-tag>
                      </td>
                    </tr>
                  </tbody>
                </nz-table>
              </nz-tab>
            }
          </nz-tabs>
        </nz-card>
      }
    </nz-spin>

    <nz-card [nzTitle]="'FXH.SENS.TITLE' | translate" data-testid="fx-sensitivity">
      <p>{{ 'FXH.SENS.INTRO' | translate }}</p>
      @for (currency of shockCurrencies; track currency) {
        <div class="fx-slider-row">
          <strong>{{ currency }}/{{ reporting() }}</strong>
          <nz-slider
            [nzMin]="-20"
            [nzMax]="20"
            [nzStep]="0.5"
            [ngModel]="shock(currency)"
            (ngModelChange)="onShock(currency, $event)"
            [attr.data-testid]="'fx-slider-' + currency"
          />
          <nz-input-number
            [nzStep]="0.5"
            [ngModel]="shock(currency)"
            (ngModelChange)="onShock(currency, $event)"
            [attr.data-testid]="'fx-shock-input-' + currency"
          />
        </div>
        <div class="fx-toolbar">
          @for (preset of presets(); track preset) {
            <button
              nz-button
              nzSize="small"
              [attr.data-testid]="'fx-preset-' + currency + '-' + preset"
              (click)="onShock(currency, +preset)"
            >
              {{ +preset > 0 ? '+' : '' }}{{ preset }}%
            </button>
          }
        </div>
      }
      <button nz-button data-testid="fx-shock-reset" (click)="reset()">
        {{ 'FXH.SENS.RESET' | translate }}
      </button>

      <nz-spin [nzSpinning]="store.isBusy()('sensitivity')">
        @if (store.sensitivity(); as result) {
          <nz-table
            class="fx-section"
            nzSize="small"
            [nzData]="sensitivityRows()"
            [nzShowPagination]="false"
            data-testid="fx-sensitivity-result"
          >
            <thead>
              <tr>
                <th>{{ 'FXH.SENS.CURRENCY' | translate }}</th>
                <th class="fx-num">{{ 'FXH.SENS.SHOCK' | translate }}</th>
                <th class="fx-num">{{ 'FXH.SENS.UNHEDGED_PNL' | translate }}</th>
                <th class="fx-num">{{ 'FXH.SENS.HEDGED_PNL' | translate }}</th>
                <th class="fx-num">{{ 'FXH.SENS.HEDGE_EFFECT' | translate }}</th>
                <th class="fx-num">{{ 'FXH.SENS.MARGIN_UNHEDGED' | translate }}</th>
                <th class="fx-num">{{ 'FXH.SENS.MARGIN_HEDGED' | translate }}</th>
              </tr>
            </thead>
            <tbody>
              @for (row of sensitivityRows(); track row.currency) {
                <tr>
                  <td>{{ row.currency }}</td>
                  <td class="fx-num">{{ row.shock_percent }}%</td>
                  <td class="fx-num" [class.fx-negative]="negative(row.unhedged_pnl)">
                    {{ row.unhedged_pnl | number: '1.2-2' }}
                  </td>
                  <td class="fx-num" [class.fx-negative]="negative(row.hedged_pnl)">
                    {{ row.hedged_pnl | number: '1.2-2' }}
                  </td>
                  <td class="fx-num">{{ row.hedge_effect | number: '1.2-2' }}</td>
                  <td class="fx-num">{{ row.margin_impact_unhedged | number: '1.2-2' }}</td>
                  <td class="fx-num">{{ row.margin_impact_hedged | number: '1.2-2' }}</td>
                </tr>
              }
            </tbody>
          </nz-table>
          <div class="fx-grid">
            <nz-statistic
              [nzTitle]="'FXH.SENS.GROSS_MARGIN' | translate"
              [nzValue]="(result.totals.gross_margin_base | number: '1.2-2') ?? ''"
              [nzSuffix]="result.reporting_currency"
            />
            <nz-statistic
              [nzTitle]="'FXH.SENS.MARGIN_PCT_UNHEDGED' | translate"
              [nzValue]="result.totals.margin_percent_unhedged ?? '—'"
              nzSuffix="%"
            />
            <nz-statistic
              [nzTitle]="'FXH.SENS.MARGIN_PCT_HEDGED' | translate"
              [nzValue]="result.totals.margin_percent_hedged ?? '—'"
              nzSuffix="%"
            />
            <nz-statistic
              [nzTitle]="'FXH.SENS.VARIANCE' | translate"
              [nzValue]="(result.totals.variance_hedged_vs_unhedged | number: '1.2-2') ?? ''"
              [nzSuffix]="result.reporting_currency"
              data-testid="fx-variance"
            />
          </div>
        } @else {
          <p>{{ 'FXH.SENS.EMPTY' | translate }}</p>
        }
      </nz-spin>
    </nz-card>
  `,
})
export class FxRiskComponent implements OnInit, OnDestroy {
  protected readonly store = inject(FxTreasuryStore);
  protected readonly shockCurrencies = FX_SHOCK_CURRENCIES;

  private timer: ReturnType<typeof setTimeout> | null = null;

  protected readonly currencies = computed(() =>
    Object.entries(this.store.exposure()?.currencies ?? {})
      .filter(([, block]) => !block.is_reporting)
      .map(([currency]) => currency),
  );
  protected readonly reporting = computed(() => this.store.exposure()?.reporting_currency ?? '');
  protected readonly presets = computed(
    () => this.store.options()?.sensitivity_presets ?? [...FX_DEFAULT_PRESETS],
  );
  protected readonly sensitivityRows = computed(() =>
    Object.entries(this.store.sensitivity()?.currencies ?? {}).map(([currency, row]) => ({
      currency,
      ...row,
    })),
  );

  protected readonly statusColor = hedgeStatusColor;
  protected readonly progressStatus = hedgeProgressStatus;
  protected readonly percent = progressPercent;
  protected readonly enumKey = enumKey;

  ngOnInit(): void {
    void this.store.loadExposure();
  }

  ngOnDestroy(): void {
    if (this.timer !== null) {
      clearTimeout(this.timer);
    }
  }

  protected refresh(): void {
    void this.store.loadExposure();
    void this.store.loadSensitivity();
  }

  protected rowsOf(currency: string) {
    return this.store.exposure()?.currencies[currency]?.rows ?? [];
  }

  protected totalsOf(currency: string) {
    const totals = this.store.exposure()?.currencies[currency]?.totals;
    if (!totals) {
      throw new Error(`No exposure totals for ${currency}`);
    }

    return totals;
  }

  protected sum(left: string, right: string): string {
    return String(Number(left) + Number(right));
  }

  protected negative(value: string): boolean {
    return isNegative(value);
  }

  protected shock(currency: string): number {
    return this.store.shocks()[currency] ?? 0;
  }

  protected onShock(currency: string, value: number | null): void {
    this.store.setShock(currency, value ?? 0);
    if (this.timer !== null) {
      clearTimeout(this.timer);
    }
    this.timer = setTimeout(() => void this.store.loadSensitivity(), SENSITIVITY_DEBOUNCE_MS);
  }

  protected reset(): void {
    this.store.resetShocks();
  }
}
