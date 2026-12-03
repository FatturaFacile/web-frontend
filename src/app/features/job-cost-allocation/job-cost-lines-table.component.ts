import { DecimalPipe } from '@angular/common';
import { Component, computed, inject, input, LOCALE_ID } from '@angular/core';
import { NzTableModule } from 'ng-zorro-antd/table';
import { JobCostStatementLines } from '@core';
import { TranslatePipe } from '@shared';
import {
  buildStatementLines,
  StatementDisplayLine,
  varianceClass,
  varianceTone,
} from './job-cost-statement.util';

/**
 * Hierarchical comparison of one job order (or of the totals): revenue, direct costs, 1st margin (contribution), indirect labour and industrial
 * overhead, 2nd margin (industrial), general and administrative overhead, 3rd margin (net) with the margin percentages, standard against actual and the variance.
 */
@Component({
  selector: 'app-job-cost-lines-table',
  imports: [DecimalPipe, NzTableModule, TranslatePipe],
  styleUrl: './job-cost-allocation.scss',
  template: `
    <nz-table nzSize="small" data-test="lines-table" [nzData]="rows()" [nzShowPagination]="false">
      <thead>
        <tr>
          <th>{{ 'JOBCOST.UI.col_line' | translate }}</th>
          <th class="num">{{ 'JOBCOST.UI.col_standard' | translate }}</th>
          <th class="num">{{ 'JOBCOST.UI.col_actual' | translate }}</th>
          <th class="num">{{ 'JOBCOST.UI.col_variance' | translate }}</th>
          <th class="num">{{ 'JOBCOST.UI.col_variance_pct' | translate }}</th>
        </tr>
      </thead>
      <tbody>
        @for (line of rows(); track line.key) {
          <tr
            data-test="statement-line"
            [attr.data-line]="line.key"
            [class.line-child]="line.level === 1"
            [class.line-margin]="line.kind === 'margin'"
            [class.line-ratio]="line.kind === 'ratio'"
          >
            <td>{{ line.labelKey | translate }}</td>
            <td class="num">{{ format(line, line.figures.standard) }}</td>
            <td class="num">{{ format(line, line.figures.actual) }}</td>
            <td class="num" [class]="tone(line)" data-test="variance">
              {{ format(line, line.figures.variance) }}
            </td>
            <td class="num" [class]="tone(line)" data-test="variance-pct">
              @if (line.kind !== 'ratio' && line.figures.variance_pct !== null) {
                {{ line.figures.variance_pct | number: '1.2-2' }}%
              }
            </td>
          </tr>
        }
      </tbody>
    </nz-table>
  `,
})
export class JobCostLinesTableComponent {
  private readonly decimal = new DecimalPipe(inject(LOCALE_ID));

  readonly lines = input.required<JobCostStatementLines>();

  protected readonly rows = computed<StatementDisplayLine[]>(() =>
    buildStatementLines(this.lines()),
  );

  protected tone(line: StatementDisplayLine): string {
    return varianceClass(varianceTone(line.kind, line.figures.variance));
  }

  /** Display only: the API strings are formatted, never summed with floats. */
  protected format(line: StatementDisplayLine, value: string): string {
    if (value === '') {
      return '';
    }
    const formatted = this.decimal.transform(value, '1.2-2') ?? value;
    return line.kind === 'ratio' ? `${formatted}%` : formatted;
  }
}
