import { DecimalPipe } from '@angular/common';
import {
  Component,
  effect,
  inject,
  input,
  OnDestroy,
  output,
  signal,
  untracked,
} from '@angular/core';
import { FormsModule } from '@angular/forms';
import { NzAlertModule } from 'ng-zorro-antd/alert';
import { NzButtonModule } from 'ng-zorro-antd/button';
import { NzDatePickerModule } from 'ng-zorro-antd/date-picker';
import { NzInputModule } from 'ng-zorro-antd/input';
import { NzSpinModule } from 'ng-zorro-antd/spin';
import { NzTableModule } from 'ng-zorro-antd/table';
import { NzTagModule } from 'ng-zorro-antd/tag';
import { JobCostPool } from '@core';
import { TranslatePipe } from '@shared';
import { JobCostWeightsStore } from './job-cost.stores';
import { isValidBase } from './job-cost.util';

/**
 * Period scoped weights editor of a manual allocation key (machine hours, workshop square metres, custom weights): the controller types the raw base of
 * every job of the month, the percentages are normalised live (largest remainder, six decimals, exactly 100) and the weights are saved only when they
 * add up to 100%.
 */
@Component({
  selector: 'app-job-cost-weights-editor',
  imports: [
    DecimalPipe,
    FormsModule,
    NzAlertModule,
    NzButtonModule,
    NzDatePickerModule,
    NzInputModule,
    NzSpinModule,
    NzTableModule,
    NzTagModule,
    TranslatePipe,
  ],
  providers: [JobCostWeightsStore],
  styleUrl: './job-cost-allocation.scss',
  template: `
    <div class="toolbar">
      <div class="field">
        <label for="jobcost-weights-period">{{ 'JOBCOST.UI.period' | translate }}</label>
        <nz-date-picker
          nzMode="month"
          nzId="jobcost-weights-period"
          data-test="weights-period"
          [nzAllowClear]="false"
          [ngModel]="period()"
          (ngModelChange)="changePeriod($event)"
        ></nz-date-picker>
      </div>
    </div>

    @if (store.error(); as error) {
      <nz-alert
        class="feedback"
        data-test="weights-error"
        nzType="error"
        nzShowIcon
        [nzMessage]="error.detail ?? ('JOBCOST.UI.save_error' | translate)"
      ></nz-alert>
    }
    @if (store.saved()) {
      <nz-alert
        class="feedback"
        data-test="weights-saved"
        nzType="success"
        nzShowIcon
        [nzMessage]="'JOBCOST.UI.weights_saved' | translate"
      ></nz-alert>
    }

    <div
      class="weights-total"
      data-test="weights-total"
      role="status"
      [class.valid]="store.valid()"
      [class.invalid]="!store.valid()"
    >
      <span>{{ 'JOBCOST.UI.weights_total' | translate }}:</span>
      <span data-test="weights-total-value">
        {{ store.normalised().total_percentage | number: '1.2-6' }}%
      </span>
      @if (store.valid()) {
        <nz-tag nzColor="green" data-test="weights-valid">
          {{ 'JOBCOST.UI.weights_valid' | translate }}
        </nz-tag>
      } @else {
        <nz-tag nzColor="red" data-test="weights-invalid">
          {{ 'JOBCOST.UI.weights_invalid' | translate }}
        </nz-tag>
      }
    </div>

    <nz-spin [nzSpinning]="store.loading()">
      <nz-table
        nzSize="small"
        data-test="weights-table"
        [nzData]="store.jobs()"
        [nzShowPagination]="false"
        [nzNoResult]="'JOBCOST.UI.no_jobs' | translate"
      >
        <thead>
          <tr>
            <th>{{ 'JOBCOST.UI.col_job' | translate }}</th>
            <th>{{ 'JOBCOST.UI.col_raw_base' | translate }}</th>
            <th class="num">{{ 'JOBCOST.UI.col_weight' | translate }}</th>
          </tr>
        </thead>
        <tbody>
          @for (job of store.jobs(); track job.id; let index = $index) {
            <tr>
              <td>{{ job.number }} · {{ job.name }}</td>
              <td>
                <input
                  nz-input
                  nzSize="small"
                  inputmode="decimal"
                  autocomplete="off"
                  data-test="weight-base"
                  [attr.aria-label]="'JOBCOST.UI.col_raw_base' | translate"
                  [ngModel]="store.inputs()[index]?.raw_base_value ?? ''"
                  (ngModelChange)="store.setBase(job.id, $event)"
                />
                @if (!isValid(store.inputs()[index]?.raw_base_value ?? '')) {
                  <span class="error-text" data-test="base-invalid">
                    {{ 'JOBCOST.UI.base_invalid' | translate }}
                  </span>
                }
              </td>
              <td class="num" data-test="weight-percentage">
                {{ store.weightOf().get(job.id) ?? '0.000000' | number: '1.2-6' }}%
              </td>
            </tr>
          }
        </tbody>
      </nz-table>
    </nz-spin>

    <div class="actions">
      <button
        nz-button
        nzType="primary"
        type="button"
        data-test="save-weights"
        [disabled]="!store.canSave()"
        [nzLoading]="store.saving()"
        (click)="save()"
      >
        {{ 'JOBCOST.UI.save_weights' | translate }}
      </button>
      <button nz-button type="button" data-test="close-weights" (click)="closed.emit()">
        {{ 'JOBCOST.UI.close' | translate }}
      </button>
    </div>
  `,
})
export class JobCostWeightsEditorComponent implements OnDestroy {
  protected readonly store = inject(JobCostWeightsStore);

  readonly pool = input.required<JobCostPool>();
  readonly closed = output<void>();
  readonly weightsSaved = output<void>();

  protected readonly period = signal<Date>(new Date());

  constructor() {
    effect(() => {
      const pool = this.pool();
      untracked(() => {
        const date = this.period();
        void this.store.open(pool, date.getFullYear(), date.getMonth() + 1);
      });
    });
  }

  ngOnDestroy(): void {
    this.store.reset();
  }

  protected isValid(raw: string): boolean {
    return isValidBase(raw);
  }

  protected changePeriod(date: Date | null): void {
    if (date === null) {
      return;
    }
    this.period.set(date);
    void this.store.setPeriod(date.getFullYear(), date.getMonth() + 1);
  }

  protected async save(): Promise<void> {
    const outcome = await this.store.save();
    if (outcome.ok) {
      this.weightsSaved.emit();
    }
  }
}
