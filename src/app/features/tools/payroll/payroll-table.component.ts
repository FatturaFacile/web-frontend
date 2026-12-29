import { Component, input } from '@angular/core';
import { PayrollAmount, PayrollLine } from '@core/models/tool-payroll.model';
import { AppMoneyPipe } from '@shared/pipes/app-money.pipe';
import { TranslatePipe } from '@shared/pipes/translate.pipe';

/** A row of the table: the gross salary, a deduction or contribution, or a total. */
export interface PayrollRow extends PayrollAmount {
  labelKey: string;
  rate: number | null;
  total?: boolean;
}

/** A line of the API as a row; deductions are shown as negative amounts. */
export function lineRow(line: PayrollLine, sign: 1 | -1 = 1): PayrollRow {
  return {
    labelKey: `TOOLS.PAYROLL.LINE_${line.code.toUpperCase()}`,
    rate: line.rate_percent,
    month: sign * line.month,
    year: sign * line.year,
  };
}

@Component({
  selector: 'app-payroll-table',
  imports: [AppMoneyPipe, TranslatePipe],
  template: `
    <div class="table-scroll">
      <table>
        <thead>
          <tr>
            <th scope="col">{{ 'TOOLS.PAYROLL.ITEM' | translate }}</th>
            <th scope="col" class="number">{{ 'TOOLS.PAYROLL.RATE' | translate }}</th>
            <th scope="col" class="number">{{ 'TOOLS.PAYROLL.PER_INSTALMENT' | translate }}</th>
            <th scope="col" class="number">{{ 'TOOLS.PAYROLL.PER_YEAR' | translate }}</th>
          </tr>
        </thead>
        <tbody>
          @for (row of rows(); track row.labelKey) {
            <tr [class.total]="row.total">
              <th scope="row">{{ row.labelKey | translate }}</th>
              <td class="number">{{ row.rate === null ? '' : row.rate + ' %' }}</td>
              <td class="number">{{ row.month | appMoney: 'CHF' }}</td>
              <td class="number">{{ row.year | appMoney: 'CHF' }}</td>
            </tr>
          }
        </tbody>
      </table>
    </div>
  `,
  styleUrl: '../tool-page.scss',
  styles: `
    .total {
      font-weight: 600;
    }
  `,
})
export class PayrollTableComponent {
  readonly rows = input.required<readonly PayrollRow[]>();
}
