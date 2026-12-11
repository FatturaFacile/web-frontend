import { Component, computed, inject, OnInit } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { NzAlertModule } from 'ng-zorro-antd/alert';
import { NzEmptyModule } from 'ng-zorro-antd/empty';
import { NzInputModule } from 'ng-zorro-antd/input';
import { NzProgressModule } from 'ng-zorro-antd/progress';
import { NzSelectModule } from 'ng-zorro-antd/select';
import { NzSpinModule } from 'ng-zorro-antd/spin';
import { NzStatisticModule } from 'ng-zorro-antd/statistic';
import { NzTableModule } from 'ng-zorro-antd/table';
import { AppMoneyPipe, PageHeaderComponent, TranslatePipe } from '@shared';
import { PfnStore } from './pfn.store';

/**
 * Net financial position (PFN): gross debt split short term (< 12 months) and long term, cash, the weighted average cost of debt, the
 * fixed / floating split, the OIC 12 lease commitments and the guarantees off balance sheet, the maturity ladder and the breakdowns.
 */
@Component({
  selector: 'app-dl-pfn-dashboard',
  imports: [
    AppMoneyPipe,
    FormsModule,
    NzAlertModule,
    NzEmptyModule,
    NzInputModule,
    NzProgressModule,
    NzSelectModule,
    NzSpinModule,
    NzStatisticModule,
    NzTableModule,
    PageHeaderComponent,
    RouterLink,
    TranslatePipe,
  ],
  providers: [PfnStore],
  styleUrl: './debt-leasing.scss',
  template: `
    <app-page-header
      [title]="'PAGE_TITLE.DEBT_LEASING_PFN' | translate"
      [subtitle]="'debtLeasing.pfn.subtitle' | translate"
    ></app-page-header>

    <div class="toolbar">
      <label class="field" for="dl-pfn-asof">
        <span>{{ 'debtLeasing.field.asOf' | translate }}</span>
        <input
          nz-input
          id="dl-pfn-asof"
          type="date"
          data-test="as-of"
          [ngModel]="asOf"
          (ngModelChange)="asOf = $event; reload()"
        />
      </label>
      <label class="field" for="dl-pfn-currency">
        <span>{{ 'debtLeasing.field.reportingCurrency' | translate }}</span>
        <nz-select
          nzId="dl-pfn-currency"
          nzAllowClear
          data-test="currency"
          [ngModel]="currency"
          (ngModelChange)="currency = $event; reload()"
        >
          @for (code of currencies(); track code) {
            <nz-option [nzValue]="code" [nzLabel]="code"></nz-option>
          }
        </nz-select>
      </label>
    </div>

    @if (store.error(); as error) {
      <nz-alert
        class="feedback"
        nzType="error"
        nzShowIcon
        [nzMessage]="error | translate"
      ></nz-alert>
    }

    @if (store.alerts().length > 0) {
      <nz-alert
        class="feedback"
        data-test="guarantee-alerts"
        [nzType]="store.criticalAlerts().length > 0 ? 'error' : 'warning'"
        nzShowIcon
        [nzMessage]="
          'debtLeasing.pfn.guaranteeAlerts' | translate: { count: store.alerts().length }
        "
        [nzDescription]="alertLink"
      ></nz-alert>
      <ng-template #alertLink>
        <a routerLink="../guarantees" data-test="alerts-link">{{
          'debtLeasing.action.openGuarantees' | translate
        }}</a>
      </ng-template>
    }

    @if (store.hasUnconverted()) {
      <nz-alert
        class="feedback"
        nzType="warning"
        nzShowIcon
        data-test="unconverted"
        [nzMessage]="
          'debtLeasing.pfn.unconverted'
            | translate
              : {
                  currencies: store.pfn()?.unconverted_currencies?.join(', ') ?? '',
                  currency: store.pfn()?.reporting_currency ?? '',
                }
        "
      ></nz-alert>
    }

    <nz-spin [nzSpinning]="store.loading()">
      @if (store.pfn(); as pfn) {
        <div class="kpi-grid" data-test="kpis">
          <div class="kpi">
            <nz-statistic
              [nzTitle]="'debtLeasing.pfn.grossDebt' | translate"
              [nzValue]="pfn.totals.gross_debt | appMoney: pfn.reporting_currency"
            ></nz-statistic>
          </div>
          <div class="kpi">
            <nz-statistic
              [nzTitle]="'debtLeasing.pfn.shortTerm' | translate"
              [nzValue]="pfn.totals.short_term_debt | appMoney: pfn.reporting_currency"
            ></nz-statistic>
          </div>
          <div class="kpi">
            <nz-statistic
              [nzTitle]="'debtLeasing.pfn.longTerm' | translate"
              [nzValue]="pfn.totals.long_term_debt | appMoney: pfn.reporting_currency"
            ></nz-statistic>
            <small class="kpi-sub">{{
              'debtLeasing.pfn.leaseLiabilities'
                | translate
                  : { amount: (pfn.totals.lease_liabilities | appMoney: pfn.reporting_currency) }
            }}</small>
          </div>
          <div class="kpi">
            <nz-statistic
              [nzTitle]="'debtLeasing.pfn.cash' | translate"
              [nzValue]="pfn.totals.cash_and_equivalents | appMoney: pfn.reporting_currency"
            ></nz-statistic>
          </div>
          <div class="kpi" data-test="pfn-kpi">
            <nz-statistic
              [nzTitle]="'debtLeasing.pfn.netPosition' | translate"
              [nzValue]="pfn.totals.net_financial_position | appMoney: pfn.reporting_currency"
            ></nz-statistic>
          </div>
          <div class="kpi">
            <nz-statistic
              [nzTitle]="'debtLeasing.pfn.costOfDebt' | translate"
              [nzValue]="pfn.totals.weighted_average_cost_of_debt_percent + ' %'"
            ></nz-statistic>
          </div>
          <div class="kpi">
            <nz-statistic
              [nzTitle]="'debtLeasing.pfn.fixedFloating' | translate"
              [nzValueTemplate]="fixedFloatingTpl"
            ></nz-statistic>
            <ng-template #fixedFloatingTpl>
              {{ pfn.totals.fixed_share_percent }} / {{ pfn.totals.floating_share_percent }} %
            </ng-template>
            <small class="kpi-sub">{{ 'debtLeasing.pfn.fixedFloatingHint' | translate }}</small>
          </div>
          <div class="kpi">
            <nz-statistic
              [nzTitle]="'debtLeasing.pfn.guarantees' | translate"
              [nzValue]="pfn.totals.off_balance_sheet_guarantees | appMoney: pfn.reporting_currency"
            ></nz-statistic>
          </div>
          <div class="kpi">
            <nz-statistic
              [nzTitle]="'debtLeasing.pfn.leaseCommitments' | translate"
              [nzValue]="
                pfn.totals.off_balance_sheet_lease_commitments | appMoney: pfn.reporting_currency
              "
            ></nz-statistic>
            <small class="kpi-sub">{{ 'debtLeasing.pfn.leaseCommitmentsHint' | translate }}</small>
          </div>
        </div>

        <div class="two-columns">
          <section class="kpi" [attr.aria-label]="'debtLeasing.pfn.ladder' | translate">
            <h3 class="section-title">{{ 'debtLeasing.pfn.ladder' | translate }}</h3>
            <ul class="ladder" data-test="ladder">
              @for (bar of store.ladder(); track bar.bucket) {
                <li [attr.data-test]="'bucket-' + bar.bucket">
                  <div
                    class="bar"
                    role="img"
                    [style.height.%]="bar.percent"
                    [attr.aria-label]="
                      ('debtLeasing.enum.bucket.' + bar.bucket | translate) +
                      ': ' +
                      (bar.amount | appMoney: pfn.reporting_currency)
                    "
                  ></div>
                  <span class="bar-label">{{
                    'debtLeasing.enum.bucket.' + bar.bucket | translate
                  }}</span>
                  <strong>{{ bar.amount | appMoney: pfn.reporting_currency }}</strong>
                </li>
              }
            </ul>
          </section>

          <section class="kpi" [attr.aria-label]="'debtLeasing.pfn.composition' | translate">
            <h3 class="section-title">{{ 'debtLeasing.pfn.composition' | translate }}</h3>
            @for (share of store.composition(); track share.key) {
              <div [attr.data-test]="'composition-' + share.key">
                <span>{{ 'debtLeasing.enum.composition.' + share.key | translate }}</span>
                <strong>
                  {{ share.amount | appMoney: pfn.reporting_currency }}
                </strong>
                <nz-progress [nzPercent]="share.percent" nzSize="small"></nz-progress>
              </div>
            }
          </section>
        </div>

        <h3 class="section-title">{{ 'debtLeasing.pfn.byCurrency' | translate }}</h3>
        <nz-table
          #currencyTable
          nzSize="small"
          data-test="by-currency"
          [nzData]="pfn.by_currency"
          [nzShowPagination]="false"
          [nzScroll]="{ x: '900px' }"
        >
          <thead>
            <tr>
              <th scope="col">{{ 'debtLeasing.field.currency' | translate }}</th>
              <th scope="col" class="num">{{ 'debtLeasing.pfn.shortTerm' | translate }}</th>
              <th scope="col" class="num">{{ 'debtLeasing.pfn.longTerm' | translate }}</th>
              <th scope="col" class="num">
                {{ 'debtLeasing.pfn.leaseLiabilitiesShort' | translate }}
              </th>
              <th scope="col" class="num">{{ 'debtLeasing.pfn.cash' | translate }}</th>
              <th scope="col" class="num">{{ 'debtLeasing.pfn.netPosition' | translate }}</th>
              <th scope="col" class="num">{{ 'debtLeasing.pfn.rate' | translate }}</th>
            </tr>
          </thead>
          <tbody>
            @for (row of currencyTable.data; track row.currency) {
              <tr>
                <th scope="row">{{ row.currency }}</th>
                <td class="num">{{ row.short_term_debt | appMoney: row.currency }}</td>
                <td class="num">{{ row.long_term_debt | appMoney: row.currency }}</td>
                <td class="num">{{ row.lease_liabilities | appMoney: row.currency }}</td>
                <td class="num">
                  {{ row.cash | appMoney: row.currency }}
                </td>
                <td class="num">{{ row.pfn | appMoney: row.currency }}</td>
                <td class="num">{{ row.rate_to_reporting ?? '—' }}</td>
              </tr>
            }
          </tbody>
        </nz-table>

        <h3 class="section-title">{{ 'debtLeasing.pfn.byInstitution' | translate }}</h3>
        <nz-table
          #institutionTable
          nzSize="small"
          data-test="by-institution"
          [nzData]="pfn.by_institution"
          [nzShowPagination]="false"
        >
          <thead>
            <tr>
              <th scope="col">{{ 'debtLeasing.field.institution' | translate }}</th>
              <th scope="col" class="num">{{ 'debtLeasing.field.outstanding' | translate }}</th>
            </tr>
          </thead>
          <tbody>
            @for (row of institutionTable.data; track row.institution_id) {
              <tr>
                <th scope="row">{{ row.institution ?? row.institution_id }}</th>
                <td class="num">{{ row.amount | appMoney: pfn.reporting_currency }}</td>
              </tr>
            }
          </tbody>
        </nz-table>
        @if (pfn.by_institution.length === 0) {
          <nz-empty [nzNotFoundContent]="'debtLeasing.empty.debt' | translate"></nz-empty>
        }
      }
    </nz-spin>
  `,
})
export class PfnDashboardComponent implements OnInit {
  protected readonly store = inject(PfnStore);

  protected asOf = '';
  protected currency: string | null = null;

  /** Reporting currencies on offer: the ones of the position plus the two of the market. */
  protected readonly currencies = computed(() => {
    const known = (this.store.pfn()?.by_currency ?? []).map((row) => row.currency);
    return [...new Set(['EUR', 'CHF', ...known])];
  });

  ngOnInit(): void {
    void this.store.load();
  }

  protected reload(): void {
    void this.store.load({
      ...(this.asOf ? { as_of: this.asOf } : {}),
      ...(this.currency ? { currency: this.currency } : {}),
    });
  }
}
