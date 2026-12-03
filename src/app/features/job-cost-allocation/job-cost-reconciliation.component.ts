import { DecimalPipe } from '@angular/common';
import { Component, computed, input } from '@angular/core';
import { NzTableModule } from 'ng-zorro-antd/table';
import { NzTagModule } from 'ng-zorro-antd/tag';
import { JobCostPreviewJob, JobCostPreviewPool, JobCostReconciliationLine } from '@core';
import { TranslatePipe } from '@shared';
import { ratioOf, signOf, sumDecimals } from './job-cost.util';

/**
 * Indirect hours reconciliation of a run: payroll hours against the hours booked on jobs per employee, the indirect hours (payroll minus job hours),
 * the overbooked warning, the cost rate and the cost of the indirect hours, and the pro rata distribution of the indirect labour across the jobs.
 */
@Component({
  selector: 'app-job-cost-reconciliation',
  imports: [DecimalPipe, NzTableModule, NzTagModule, TranslatePipe],
  styleUrl: './job-cost-allocation.scss',
  template: `
    <div class="kpi-grid" data-test="reconciliation-totals">
      <div>
        <span class="hint">{{ 'JOBCOST.UI.col_payroll_hours' | translate }}</span>
        <div>
          <strong data-test="total-payroll">{{ totals().payroll | number: '1.2-2' }}</strong>
        </div>
      </div>
      <div>
        <span class="hint">{{ 'JOBCOST.UI.col_direct_hours' | translate }}</span>
        <div>
          <strong data-test="total-direct">{{ totals().direct | number: '1.2-2' }}</strong>
        </div>
      </div>
      <div>
        <span class="hint">{{ 'JOBCOST.UI.col_indirect_hours' | translate }}</span>
        <div>
          <strong data-test="total-indirect">{{ totals().indirect | number: '1.2-2' }}</strong>
        </div>
      </div>
      <div>
        <span class="hint">{{ 'JOBCOST.UI.blended_rate' | translate }}</span>
        <div>
          <strong data-test="blended-rate">{{ totals().rate ?? '0.00' | number: '1.2-2' }}</strong>
        </div>
      </div>
      <div>
        <span class="hint">{{ 'JOBCOST.UI.col_indirect_cost' | translate }}</span>
        <div>
          <strong data-test="total-cost">{{ totals().cost | number: '1.2-2' }}</strong>
        </div>
      </div>
    </div>

    <nz-table
      nzSize="small"
      data-test="reconciliation-table"
      [nzData]="lines()"
      [nzShowPagination]="false"
      [nzNoResult]="'JOBCOST.UI.empty' | translate"
    >
      <thead>
        <tr>
          <th>{{ 'JOBCOST.UI.col_employee' | translate }}</th>
          <th class="num">{{ 'JOBCOST.UI.col_payroll_hours' | translate }}</th>
          <th class="num">{{ 'JOBCOST.UI.col_direct_hours' | translate }}</th>
          <th class="num">{{ 'JOBCOST.UI.col_indirect_hours' | translate }}</th>
          <th>{{ 'JOBCOST.UI.col_overbooked' | translate }}</th>
          <th class="num">{{ 'JOBCOST.UI.col_cost_rate' | translate }}</th>
          <th class="num">{{ 'JOBCOST.UI.col_indirect_cost' | translate }}</th>
        </tr>
      </thead>
      <tbody>
        @for (line of lines(); track line.employee_id) {
          <tr>
            <td>{{ line.employee_id }}</td>
            <td class="num">{{ line.payroll_hours | number: '1.2-2' }}</td>
            <td class="num">{{ line.direct_hours | number: '1.2-2' }}</td>
            <td class="num">{{ line.indirect_hours | number: '1.2-2' }}</td>
            <td>
              @if (isOverbooked(line)) {
                <nz-tag nzColor="red" data-test="overbooked-tag">
                  {{ 'JOBCOST.UI.overbooked' | translate }}
                  {{ line.overbooked_hours | number: '1.2-2' }}
                </nz-tag>
              }
            </td>
            <td class="num">{{ line.hourly_cost_rate | number: '1.2-2' }}</td>
            <td class="num">{{ line.indirect_cost | number: '1.2-2' }}</td>
          </tr>
        }
      </tbody>
    </nz-table>

    <h3 class="section-title">{{ 'JOBCOST.UI.indirect_distribution' | translate }}</h3>
    <nz-table
      nzSize="small"
      data-test="distribution-table"
      [nzData]="jobs()"
      [nzShowPagination]="false"
      [nzNoResult]="'JOBCOST.UI.empty' | translate"
    >
      <thead>
        <tr>
          <th>{{ 'JOBCOST.UI.col_job' | translate }}</th>
          <th class="num">{{ 'JOBCOST.UI.col_base' | translate }}</th>
          <th class="num">{{ 'JOBCOST.UI.col_weight' | translate }}</th>
          <th class="num">{{ 'JOBCOST.UI.col_amount' | translate }}</th>
        </tr>
      </thead>
      <tbody>
        @for (job of jobs(); track job.id) {
          <tr>
            <td>{{ job.number }} · {{ job.name }}</td>
            <td class="num">{{ indirectPool()?.bases?.[job.id] ?? '0' | number: '1.2-2' }}</td>
            <td class="num">{{ indirectPool()?.weights?.[job.id] ?? '0' | number: '1.2-4' }}%</td>
            <td class="num">{{ indirectPool()?.amounts?.[job.id] ?? '0' | number: '1.2-2' }}</td>
          </tr>
        }
      </tbody>
    </nz-table>
  `,
})
export class JobCostReconciliationComponent {
  readonly lines = input.required<JobCostReconciliationLine[]>();
  readonly jobs = input<JobCostPreviewJob[]>([]);
  readonly indirectPool = input<JobCostPreviewPool | null>(null);

  protected readonly totals = computed(() => {
    const lines = this.lines();
    const cost = sumDecimals(lines.map((line) => line.indirect_cost));
    const indirect = sumDecimals(
      lines.map((line) => line.indirect_hours),
      4,
    );
    return {
      payroll: sumDecimals(
        lines.map((line) => line.payroll_hours),
        4,
      ),
      direct: sumDecimals(
        lines.map((line) => line.direct_hours),
        4,
      ),
      indirect,
      cost,
      /** Blended cost rate of the indirect hours: indirect cost / indirect hours. */
      rate: ratioOf(cost, indirect, 2, 4),
    };
  });

  protected isOverbooked(line: JobCostReconciliationLine): boolean {
    return signOf(line.overbooked_hours) > 0;
  }
}
