import { DecimalPipe } from '@angular/common';
import {
  ChangeDetectionStrategy,
  Component,
  computed,
  effect,
  inject,
  untracked,
} from '@angular/core';
import { FormsModule } from '@angular/forms';
import { NzAlertModule } from 'ng-zorro-antd/alert';
import { NzButtonModule } from 'ng-zorro-antd/button';
import { NzInputNumberModule } from 'ng-zorro-antd/input-number';
import { NzSelectModule } from 'ng-zorro-antd/select';
import { NzSpinModule } from 'ng-zorro-antd/spin';
import { NzTableModule } from 'ng-zorro-antd/table';
import { NzTagModule } from 'ng-zorro-antd/tag';
import { ActiveBranchStore, AuthStore, SettlementPeriodType } from '@core';
import { PageHeaderComponent, TranslatePipe } from '@shared';
import { Art36Store } from './multi-branch.stores';
import { periodOptions } from './multi-branch.util';

/**
 * Periodic VAT settlement and consolidation dashboard of the separate activities (Art. 36 DPR 633/72): the ledger of every activity (VAT on sales, VAT on
 * purchases at the pro-rata of the activity, balance), the consolidated LIPE Quadro VP and the F24 payload of the payment.
 */
@Component({
  selector: 'app-multi-branch-art36-settlement',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    DecimalPipe,
    FormsModule,
    NzAlertModule,
    NzButtonModule,
    NzInputNumberModule,
    NzSelectModule,
    NzSpinModule,
    NzTableModule,
    NzTagModule,
    PageHeaderComponent,
    TranslatePipe,
  ],
  providers: [Art36Store],
  styleUrl: './multi-branch.scss',
  template: `
    <app-page-header
      [title]="'PAGE_TITLE.MULTI_BRANCH_ART36_SETTLEMENT' | translate"
      [subtitle]="'BRANCH.UI.settlement_hint' | translate"
    ></app-page-header>

    @if (!isIt()) {
      <nz-alert
        data-test="not-applicable"
        nzType="info"
        nzShowIcon
        [nzMessage]="'BRANCH.UI.art36_not_applicable' | translate"
      ></nz-alert>
    } @else {
      <div class="toolbar">
        <label class="field">
          <span>{{ 'BRANCH.UI.f_fiscal_year' | translate }}</span>
          <nz-input-number
            data-test="f-year"
            [(ngModel)]="year"
            [nzMin]="2000"
            [nzMax]="2100"
          ></nz-input-number>
        </label>
        <label class="field">
          <span>{{ 'BRANCH.UI.f_period_type' | translate }}</span>
          <nz-select
            data-test="f-period-type"
            [(ngModel)]="periodType"
            (ngModelChange)="onTypeChange()"
          >
            <nz-option
              nzValue="monthly"
              [nzLabel]="'BRANCH.V.PERIOD_TYPE.monthly' | translate"
            ></nz-option>
            <nz-option
              nzValue="quarterly"
              [nzLabel]="'BRANCH.V.PERIOD_TYPE.quarterly' | translate"
            ></nz-option>
          </nz-select>
        </label>
        <label class="field">
          <span>{{ 'BRANCH.UI.f_period' | translate }}</span>
          <nz-select data-test="f-period" [(ngModel)]="period">
            @for (value of periods(); track value) {
              <nz-option [nzValue]="value" [nzLabel]="'' + value"></nz-option>
            }
          </nz-select>
        </label>
        <label class="field">
          <span>{{ 'BRANCH.UI.f_opening_credit' | translate }}</span>
          <nz-input-number
            data-test="f-opening-credit"
            [(ngModel)]="openingCredit"
            [nzMin]="0"
          ></nz-input-number>
        </label>
        <button
          nz-button
          nzType="primary"
          type="button"
          data-test="calculate"
          (click)="calculate()"
        >
          {{ 'BRANCH.UI.calculate' | translate }}
        </button>
      </div>

      @if (store.error(); as error) {
        <nz-alert
          class="feedback"
          data-test="load-error"
          nzType="error"
          nzShowIcon
          [nzMessage]="error.detail ?? ('BRANCH.UI.load_error' | translate)"
        ></nz-alert>
      }

      <nz-spin [nzSpinning]="store.loading()">
        @if (store.settlement(); as settlement) {
          <p class="hint" data-test="period-range">
            {{ settlement.period_from }} → {{ settlement.period_to }}
          </p>

          <h3>{{ 'BRANCH.UI.activity_ledgers' | translate }}</h3>
          <nz-table
            #ledger
            [nzData]="settlement.activities"
            [nzShowPagination]="false"
            nzSize="small"
            data-test="ledger-table"
          >
            <thead>
              <tr>
                <th>{{ 'BRANCH.UI.c_activity' | translate }}</th>
                <th class="num">{{ 'BRANCH.UI.c_sales_taxable' | translate }}</th>
                <th class="num">{{ 'BRANCH.UI.c_output_vat' | translate }}</th>
                <th class="num">{{ 'BRANCH.UI.c_input_vat' | translate }}</th>
                <th class="num">{{ 'BRANCH.UI.c_pro_rata' | translate }}</th>
                <th class="num">{{ 'BRANCH.UI.c_input_vat_deducted' | translate }}</th>
                <th class="num">{{ 'BRANCH.UI.c_balance' | translate }}</th>
              </tr>
            </thead>
            <tbody>
              @for (row of ledger.data; track row.activity_id) {
                <tr [attr.data-test]="'ledger-row-' + row.activity_code">
                  <td>
                    <strong>{{ row.activity_code }}</strong> <small>{{ row.description }}</small>
                  </td>
                  <td class="num">{{ row.settlement.vp2_sales_taxable | number: '1.2-2' }}</td>
                  <td class="num">{{ row.settlement.vp4_output_vat | number: '1.2-2' }}</td>
                  <td class="num">
                    {{ row.settlement.vp5_input_vat_registered | number: '1.2-2' }}
                  </td>
                  <td class="num">{{ row.settlement.pro_rata_pct | number: '1.0-2' }} %</td>
                  <td class="num">{{ row.settlement.vp5_input_vat_deducted | number: '1.2-2' }}</td>
                  <td
                    class="num"
                    [class.debit]="row.settlement.balance > 0"
                    [class.credit]="row.settlement.balance < 0"
                  >
                    {{ row.settlement.balance | number: '1.2-2' }}
                  </td>
                </tr>
              }
            </tbody>
          </nz-table>

          <div class="two-columns">
            <section data-test="lipe-vp">
              <h3>{{ 'BRANCH.UI.lipe_vp' | translate }}</h3>
              <dl class="result">
                @for (line of vpLines(); track line.key) {
                  <dt>{{ 'BRANCH.UI.vp_' + line.key | translate }}</dt>
                  <dd [attr.data-test]="'vp-' + line.key">{{ line.value | number: '1.2-2' }}</dd>
                }
              </dl>
            </section>
            <section data-test="f24">
              <h3>{{ 'BRANCH.UI.f24_payload' | translate }}</h3>
              <dl class="result">
                <dt>{{ 'BRANCH.UI.f24_tax_code' | translate }}</dt>
                <dd data-test="f24-tax-code">{{ settlement.consolidated.f24.tax_code }}</dd>
                <dt>{{ 'BRANCH.UI.f24_amount_due' | translate }}</dt>
                <dd data-test="f24-amount-due">
                  {{ settlement.consolidated.f24.amount_due | number: '1.2-2' }}
                </dd>
                <dt>{{ 'BRANCH.UI.f24_amount_credit' | translate }}</dt>
                <dd data-test="f24-amount-credit">
                  {{ settlement.consolidated.f24.amount_credit | number: '1.2-2' }}
                </dd>
                <dt>{{ 'BRANCH.UI.f24_carried_debit' | translate }}</dt>
                <dd>{{ settlement.consolidated.f24.carried_forward_debit | number: '1.2-2' }}</dd>
              </dl>
              <nz-tag
                [nzColor]="settlement.consolidated.f24.payable ? 'red' : 'green'"
                data-test="f24-status"
              >
                {{
                  (settlement.consolidated.f24.payable
                    ? 'BRANCH.UI.f24_to_pay'
                    : 'BRANCH.UI.f24_nothing_to_pay'
                  ) | translate
                }}
              </nz-tag>
            </section>
          </div>
        }
      </nz-spin>
    }
  `,
})
export class MultiBranchArt36SettlementComponent {
  protected readonly store = inject(Art36Store);
  private readonly auth = inject(AuthStore);
  private readonly active = inject(ActiveBranchStore);

  protected readonly isIt = computed(() => this.auth.activeJurisdiction() !== 'CH');
  protected year = new Date().getFullYear();
  protected periodType: SettlementPeriodType = 'quarterly';
  protected period = Math.floor(new Date().getMonth() / 3) + 1;
  protected openingCredit = 0;

  /** The lines of the consolidated Quadro VP in the order of the form; the label key is BRANCH.UI.vp_<key>. */
  protected readonly vpLines = computed(() => {
    const vp = this.store.settlement()?.consolidated.vp;
    return vp ? Object.entries(vp).map(([key, value]) => ({ key, value })) : [];
  });

  constructor() {
    effect(() => {
      this.active.revision();
      if (this.isIt() && untracked(() => this.store.settlement()) !== null) {
        untracked(() => void this.calculate());
      }
    });
  }

  protected periods(): number[] {
    return periodOptions(this.periodType);
  }

  protected onTypeChange(): void {
    this.period = Math.min(this.period, this.periodType === 'monthly' ? 12 : 4);
  }

  protected calculate(): Promise<void> {
    return this.store.loadSettlement({
      year: this.year,
      period_type: this.periodType,
      period: this.period,
      opening_credit: this.openingCredit,
    });
  }
}
