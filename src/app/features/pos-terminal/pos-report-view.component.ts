import { Component, computed, input } from '@angular/core';
import { TranslatePipe } from '@shared';
import { PosMoneyPipe } from './pos-money.pipe';
import { PosCashSummary, PosTenderTotal, PosVatBreakdownRow } from './pos-terminal.models';

/** The common figures of an X or Z report (orders, totals, tenders, VAT) in a print friendly layout. */
export interface PosReportFigures {
  orders_count: number;
  gross_total: string;
  net_total: string;
  vat_total: string;
  rounding_total: string;
  by_tender: PosTenderTotal[];
  vat_breakdown: PosVatBreakdownRow[];
  cash: Partial<PosCashSummary> & {
    counted_closing_cash?: string;
    cash_difference_amount?: string;
  };
}

@Component({
  selector: 'app-pos-report-view',
  imports: [PosMoneyPipe, TranslatePipe],
  template: `
    @if (report(); as r) {
      <div class="grid" data-testid="report-figures">
        <div class="row">
          <span>{{ 'POSTERMINAL.UI.report.orders' | translate }}</span
          ><strong>{{ r.orders_count }}</strong>
        </div>
        <div class="row">
          <span>{{ 'POSTERMINAL.UI.report.net' | translate }}</span
          ><strong>{{ r.net_total | posMoney: currency() }}</strong>
        </div>
        <div class="row">
          <span>{{ 'POSTERMINAL.UI.report.vat' | translate }}</span
          ><strong>{{ r.vat_total | posMoney: currency() }}</strong>
        </div>
        @if (r.rounding_total !== '0.00') {
          <div class="row">
            <span>{{ 'POSTERMINAL.UI.report.rounding' | translate }}</span
            ><strong>{{ r.rounding_total | posMoney: currency() }}</strong>
          </div>
        }
        <div class="row total">
          <span>{{ 'POSTERMINAL.UI.report.gross' | translate }}</span
          ><strong>{{ r.gross_total | posMoney: currency() }}</strong>
        </div>
      </div>

      <h4>{{ 'POSTERMINAL.UI.report.byTender' | translate }}</h4>
      <table>
        <tbody>
          @for (tender of r.by_tender; track tender.tender_type) {
            <tr>
              <td>{{ 'POSTERMINAL.V.tender_type.' + tender.tender_type | translate }}</td>
              <td class="num">{{ tender.count }}</td>
              <td class="num">{{ tender.amount | posMoney: currency() }}</td>
            </tr>
          } @empty {
            <tr>
              <td colspan="3" class="muted">{{ 'POSTERMINAL.UI.report.noSales' | translate }}</td>
            </tr>
          }
        </tbody>
      </table>

      <h4>{{ 'POSTERMINAL.UI.report.vatBreakdown' | translate }}</h4>
      <table>
        <thead>
          <tr>
            <th>{{ 'POSTERMINAL.UI.report.rate' | translate }}</th>
            <th class="num">{{ 'POSTERMINAL.UI.report.net' | translate }}</th>
            <th class="num">{{ 'POSTERMINAL.UI.report.vat' | translate }}</th>
            <th class="num">{{ 'POSTERMINAL.UI.report.gross' | translate }}</th>
          </tr>
        </thead>
        <tbody>
          @for (row of r.vat_breakdown; track row.rate) {
            <tr>
              <td>{{ row.rate }}%</td>
              <td class="num">{{ row.net | posMoney: currency() }}</td>
              <td class="num">{{ row.vat | posMoney: currency() }}</td>
              <td class="num">{{ row.gross | posMoney: currency() }}</td>
            </tr>
          }
        </tbody>
      </table>

      <h4>{{ 'POSTERMINAL.UI.report.cash' | translate }}</h4>
      <div class="grid" data-testid="report-cash">
        @for (item of cashRows(); track item.key) {
          <div
            class="row"
            [class.total]="
              item.key === 'expected_closing_cash' || item.key === 'cash_difference_amount'
            "
          >
            <span>{{ 'POSTERMINAL.UI.report.cash_' + item.key | translate }}</span>
            <strong>{{ item.value | posMoney: currency() }}</strong>
          </div>
        }
      </div>
    }
  `,
  styles: `
    .grid {
      display: flex;
      flex-direction: column;
      gap: 4px;
    }
    .row {
      display: flex;
      justify-content: space-between;
      font-variant-numeric: tabular-nums;
    }
    .total {
      font-size: 16px;
      border-top: 1px solid var(--ant-color-border-secondary, #f0f0f0);
      padding-top: 4px;
    }
    table {
      width: 100%;
    }
    th,
    td {
      padding: 2px 4px;
      text-align: left;
    }
    .num {
      text-align: right;
      font-variant-numeric: tabular-nums;
    }
    .muted {
      color: var(--text-muted, rgba(0, 0, 0, 0.55));
    }
    h4 {
      margin: 12px 0 4px;
    }
  `,
})
export class PosReportViewComponent {
  readonly report = input<PosReportFigures | null>(null);
  readonly currency = input('EUR');

  /** The cash lines that carry a value, in the order of a drawer reconciliation. */
  protected readonly cashRows = computed(() => {
    const cash = this.report()?.cash ?? {};
    const keys = [
      'opening_cash_float',
      'cash_sales',
      'cash_in',
      'cash_out',
      'safe_drops',
      'expected_closing_cash',
      'counted_closing_cash',
      'cash_difference_amount',
    ] as const;
    return keys
      .filter((key) => cash[key] !== undefined && cash[key] !== null)
      .map((key) => ({ key, value: cash[key] as string }));
  });
}
