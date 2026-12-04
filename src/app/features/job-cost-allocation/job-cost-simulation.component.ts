import { DecimalPipe } from '@angular/common';
import { Component, inject, OnInit, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { NzAlertModule } from 'ng-zorro-antd/alert';
import { NzButtonModule } from 'ng-zorro-antd/button';
import { NzCardModule } from 'ng-zorro-antd/card';
import { NzDatePickerModule } from 'ng-zorro-antd/date-picker';
import { NzDrawerModule } from 'ng-zorro-antd/drawer';
import { NzInputModule } from 'ng-zorro-antd/input';
import { NzModalModule } from 'ng-zorro-antd/modal';
import { NzSpinModule } from 'ng-zorro-antd/spin';
import { NzStatisticModule } from 'ng-zorro-antd/statistic';
import { NzTableModule } from 'ng-zorro-antd/table';
import { NzTagModule } from 'ng-zorro-antd/tag';
import { NzTooltipModule } from 'ng-zorro-antd/tooltip';
import { JobCostRun } from '@core';
import { PageHeaderComponent, TranslatePipe } from '@shared';
import { JobCostReconciliationComponent } from './job-cost-reconciliation.component';
import { JobCostSankeyComponent } from './job-cost-sankey.component';
import { JobCostSimulationStore } from './job-cost.stores';
import { periodKey, runStatusColor, tierColor } from './job-cost.util';

interface Feedback {
  type: 'success' | 'error';
  key: string;
  text: string | null;
}

/**
 * What-if simulation workbench: runs the monthly allocation as a draft, shows the pool x job matrix, the Sankey of the flows and the indirect hours
 * reconciliation, and consolidates the draft into immutable postings (or reverses a consolidated run with a reason).
 */
@Component({
  selector: 'app-job-cost-simulation',
  imports: [
    DecimalPipe,
    FormsModule,
    JobCostReconciliationComponent,
    JobCostSankeyComponent,
    NzAlertModule,
    NzButtonModule,
    NzCardModule,
    NzDatePickerModule,
    NzDrawerModule,
    NzInputModule,
    NzModalModule,
    NzSpinModule,
    NzStatisticModule,
    NzTableModule,
    NzTagModule,
    NzTooltipModule,
    PageHeaderComponent,
    TranslatePipe,
  ],
  providers: [JobCostSimulationStore],
  styleUrl: './job-cost-allocation.scss',
  template: `
    <app-page-header
      [title]="'PAGE_TITLE.JOBCOST_SIMULATION' | translate"
      [subtitle]="'JOBCOST.UI.simulation_hint' | translate"
    ></app-page-header>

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
        nzCloseable
        [nzMessage]="error.detail ?? ('JOBCOST.UI.load_error' | translate)"
        (nzOnClose)="store.clearError()"
      ></nz-alert>
    }

    <div class="toolbar">
      <div class="field">
        <label for="jobcost-sim-period">{{ 'JOBCOST.UI.period' | translate }}</label>
        <nz-date-picker
          nzMode="month"
          nzId="jobcost-sim-period"
          data-test="sim-period"
          [nzAllowClear]="false"
          [ngModel]="period()"
          (ngModelChange)="changePeriod($event)"
        ></nz-date-picker>
      </div>
      <div class="field grow">
        <label for="jobcost-sim-notes">{{ 'JOBCOST.UI.notes' | translate }}</label>
        <input
          nz-input
          id="jobcost-sim-notes"
          maxlength="2000"
          data-test="sim-notes"
          [ngModel]="notes()"
          (ngModelChange)="notes.set($event)"
        />
      </div>
      <button
        nz-button
        nzType="primary"
        type="button"
        data-test="run-simulation"
        [disabled]="store.busy()"
        [nzLoading]="store.simulating()"
        (click)="simulate()"
      >
        {{ 'JOBCOST.UI.run_simulation' | translate }}
      </button>
    </div>

    <nz-spin [nzSpinning]="store.loadingRun() || store.simulating()">
      @if (store.current(); as run) {
        <div class="actions" data-test="run-header">
          <nz-tag [nzColor]="statusColor(run)" data-test="run-status">
            {{ 'JOBCOST.V.STATUS.' + run.status | translate }}
          </nz-tag>
          <span>{{ periodLabel(run) }}</span>
          @if (run.journal_reference) {
            <span class="hint"
              >{{ 'JOBCOST.UI.journal' | translate }}: {{ run.journal_reference }}</span
            >
          }
          @if (run.reversal_reference) {
            <span class="hint">
              {{ 'JOBCOST.UI.reversal' | translate }}: {{ run.reversal_reference }}
            </span>
          }
          <button
            nz-button
            nzType="primary"
            type="button"
            data-test="consolidate"
            [disabled]="!store.canConsolidate()"
            (click)="consolidateOpen.set(true)"
          >
            {{ 'JOBCOST.UI.consolidate' | translate }}
          </button>
          <button
            nz-button
            nzDanger
            type="button"
            data-test="reverse"
            [disabled]="!store.canReverse()"
            (click)="openReverse()"
          >
            {{ 'JOBCOST.UI.reverse' | translate }}
          </button>
          <button
            nz-button
            type="button"
            data-test="open-reconciliation"
            [disabled]="store.preview() === null"
            (click)="reconciliationOpen.set(true)"
          >
            {{ 'JOBCOST.UI.reconciliation' | translate }}
            @if (store.overbookedCount() > 0) {
              <nz-tag nzColor="red">{{ store.overbookedCount() }}</nz-tag>
            }
          </button>
        </div>
        @if (run.status === 'reversed' && run.reversal_reason) {
          <p class="hint" data-test="reversal-reason">
            {{ 'JOBCOST.UI.reversal_reason' | translate }}: {{ run.reversal_reason }}
          </p>
        }

        @if (store.preview(); as preview) {
          <div class="kpi-grid" data-test="run-totals">
            <nz-card nzSize="small">
              <nz-statistic
                [nzTitle]="'JOBCOST.UI.total_pools' | translate"
                [nzValue]="(preview.totals.pool_amount | number: '1.2-2') ?? ''"
              ></nz-statistic>
            </nz-card>
            <nz-card nzSize="small">
              <nz-statistic
                [nzTitle]="'JOBCOST.UI.total_indirect_labor' | translate"
                [nzValue]="(preview.totals.indirect_labor_amount | number: '1.2-2') ?? ''"
              ></nz-statistic>
            </nz-card>
            <nz-card nzSize="small">
              <nz-statistic
                [nzTitle]="'JOBCOST.UI.total_allocated' | translate"
                [nzValue]="(preview.totals.allocated_amount | number: '1.2-2') ?? ''"
              ></nz-statistic>
            </nz-card>
            <nz-card nzSize="small">
              <nz-statistic
                [nzTitle]="'JOBCOST.UI.total_indirect_hours' | translate"
                [nzValue]="(preview.totals.indirect_hours | number: '1.2-2') ?? ''"
              ></nz-statistic>
            </nz-card>
            <nz-card nzSize="small">
              <nz-statistic
                [nzTitle]="'JOBCOST.UI.jobs_count' | translate"
                [nzValue]="preview.totals.jobs"
              ></nz-statistic>
            </nz-card>
          </div>

          @for (key of store.warningKeys(); track key) {
            <nz-alert
              class="feedback"
              data-test="preview-warning"
              nzType="warning"
              nzShowIcon
              [nzMessage]="key | translate"
            ></nz-alert>
          }

          <h3 class="section-title">{{ 'JOBCOST.UI.matrix_title' | translate }}</h3>
          <div class="matrix-wrapper">
            <nz-table
              nzSize="small"
              data-test="matrix"
              [nzData]="store.matrix()"
              [nzShowPagination]="false"
              [nzNoResult]="'JOBCOST.UI.empty' | translate"
            >
              <thead>
                <tr>
                  <th>{{ 'JOBCOST.UI.col_pool' | translate }}</th>
                  <th>{{ 'JOBCOST.UI.col_driver' | translate }}</th>
                  <th class="num">{{ 'JOBCOST.UI.col_pool_amount' | translate }}</th>
                  <th class="num">{{ 'JOBCOST.UI.col_allocated' | translate }}</th>
                  @for (job of preview.jobs; track job.id) {
                    <th class="num" [attr.title]="job.name">{{ job.number }}</th>
                  }
                </tr>
              </thead>
              <tbody>
                @for (row of store.matrix(); track row.pool.code) {
                  <tr [class.indirect-row]="row.indirectLabor" data-test="matrix-row">
                    <td>
                      @if (row.indirectLabor) {
                        {{ 'JOBCOST.V.POOL.INDIRECT_LABOR' | translate }}
                      } @else {
                        {{ row.pool.code }} · {{ row.pool.name }}
                        @if (row.pool.cost_tier; as tier) {
                          <nz-tag [nzColor]="tierColor(tier)">
                            {{ 'JOBCOST.V.TIER.' + tier | translate }}
                          </nz-tag>
                        }
                      }
                      @for (key of row.warningKeys; track key) {
                        <nz-tag nzColor="orange" data-test="pool-warning">{{
                          key | translate
                        }}</nz-tag>
                      }
                    </td>
                    <td>
                      {{ 'JOBCOST.V.DRIVER.' + row.pool.driver_type | translate }}
                      @if (row.pool.used_fallback_driver) {
                        <nz-tag nzColor="gold">{{ 'JOBCOST.UI.fallback_used' | translate }}</nz-tag>
                      }
                    </td>
                    <td class="num">{{ row.pool.pool_amount | number: '1.2-2' }}</td>
                    <td class="num">{{ row.pool.allocated_amount | number: '1.2-2' }}</td>
                    @for (job of preview.jobs; track job.id) {
                      <td
                        class="num"
                        nz-tooltip
                        data-test="matrix-cell"
                        [nzTooltipTitle]="
                          'JOBCOST.UI.cell_tooltip'
                            | translate
                              : {
                                  base: row.pool.bases[job.id] ?? '0',
                                  weight: row.pool.weights[job.id] ?? '0',
                                }
                        "
                      >
                        {{ row.pool.amounts[job.id] ?? '0' | number: '1.2-2' }}
                      </td>
                    }
                  </tr>
                }
              </tbody>
            </nz-table>
          </div>

          <h3 class="section-title">{{ 'JOBCOST.UI.sankey_heading' | translate }}</h3>
          <nz-card nzSize="small">
            <app-job-cost-sankey [sankey]="preview.sankey" />
          </nz-card>
        } @else {
          <p class="hint" data-test="no-preview">{{ 'JOBCOST.UI.no_preview' | translate }}</p>
        }
      } @else {
        <p class="hint" data-test="no-run">{{ 'JOBCOST.UI.no_run' | translate }}</p>
      }
    </nz-spin>

    <h3 class="section-title">{{ 'JOBCOST.UI.history_title' | translate }}</h3>
    <nz-spin [nzSpinning]="store.loadingRuns()">
      <nz-table
        nzSize="small"
        data-test="history"
        [nzData]="store.runs()"
        [nzShowPagination]="false"
        [nzNoResult]="'JOBCOST.UI.empty' | translate"
      >
        <thead>
          <tr>
            <th>{{ 'JOBCOST.UI.period' | translate }}</th>
            <th>{{ 'JOBCOST.UI.col_status' | translate }}</th>
            <th class="num">{{ 'JOBCOST.UI.total_pools' | translate }}</th>
            <th class="num">{{ 'JOBCOST.UI.total_indirect_labor' | translate }}</th>
            <th class="num">{{ 'JOBCOST.UI.total_allocated' | translate }}</th>
            <th class="num">{{ 'JOBCOST.UI.jobs_count' | translate }}</th>
            <th>{{ 'JOBCOST.UI.col_actions' | translate }}</th>
          </tr>
        </thead>
        <tbody>
          @for (run of store.runs(); track run.id) {
            <tr>
              <td>{{ periodLabel(run) }}</td>
              <td>
                <nz-tag [nzColor]="statusColor(run)">
                  {{ 'JOBCOST.V.STATUS.' + run.status | translate }}
                </nz-tag>
              </td>
              <td class="num">{{ run.total_pool_amount | number: '1.2-2' }}</td>
              <td class="num">{{ run.total_indirect_labor_amount | number: '1.2-2' }}</td>
              <td class="num">{{ run.total_allocated_amount | number: '1.2-2' }}</td>
              <td class="num">{{ run.jobs_count }}</td>
              <td>
                <button
                  nz-button
                  nzSize="small"
                  type="button"
                  data-test="open-run"
                  (click)="store.select(run.id)"
                >
                  {{ 'JOBCOST.UI.open' | translate }}
                </button>
              </td>
            </tr>
          }
        </tbody>
      </nz-table>
    </nz-spin>

    <nz-modal
      data-test="consolidate-modal"
      [nzVisible]="consolidateOpen()"
      [nzTitle]="'JOBCOST.UI.consolidate_title' | translate"
      [nzOkText]="'JOBCOST.UI.consolidate_confirm' | translate"
      [nzCancelText]="'JOBCOST.UI.cancel' | translate"
      [nzOkLoading]="store.consolidating()"
      (nzOnOk)="consolidate()"
      (nzOnCancel)="consolidateOpen.set(false)"
    >
      <ng-container *nzModalContent>
        @if (store.preview(); as preview) {
          <p>{{ 'JOBCOST.UI.consolidate_intro' | translate }}</p>
          <dl data-test="impact">
            <dt>{{ 'JOBCOST.UI.period' | translate }}</dt>
            <dd>{{ preview.period.year }}-{{ pad(preview.period.month) }}</dd>
            <dt>{{ 'JOBCOST.UI.total_pools' | translate }}</dt>
            <dd>{{ preview.totals.pool_amount | number: '1.2-2' }}</dd>
            <dt>{{ 'JOBCOST.UI.total_indirect_labor' | translate }}</dt>
            <dd>{{ preview.totals.indirect_labor_amount | number: '1.2-2' }}</dd>
            <dt>{{ 'JOBCOST.UI.total_allocated' | translate }}</dt>
            <dd>{{ preview.totals.allocated_amount | number: '1.2-2' }}</dd>
            <dt>{{ 'JOBCOST.UI.jobs_count' | translate }}</dt>
            <dd>{{ preview.totals.jobs }}</dd>
          </dl>
          <nz-alert
            nzType="warning"
            nzShowIcon
            data-test="immutable-warning"
            [nzMessage]="'JOBCOST.UI.postings_immutable' | translate"
          ></nz-alert>
        }
      </ng-container>
    </nz-modal>

    <nz-modal
      data-test="reverse-modal"
      [nzVisible]="reverseOpen()"
      [nzTitle]="'JOBCOST.UI.reverse_title' | translate"
      [nzOkText]="'JOBCOST.UI.reverse_confirm' | translate"
      [nzCancelText]="'JOBCOST.UI.cancel' | translate"
      [nzOkDanger]="true"
      [nzOkDisabled]="reason().trim().length < 3"
      [nzOkLoading]="store.reversing()"
      (nzOnOk)="reverse()"
      (nzOnCancel)="reverseOpen.set(false)"
    >
      <ng-container *nzModalContent>
        <p>{{ 'JOBCOST.UI.reverse_intro' | translate }}</p>
        <label for="jobcost-reverse-reason">{{ 'JOBCOST.UI.reverse_reason' | translate }}</label>
        <textarea
          nz-input
          id="jobcost-reverse-reason"
          rows="3"
          maxlength="1000"
          data-test="reverse-reason"
          [ngModel]="reason()"
          (ngModelChange)="reason.set($event)"
        ></textarea>
        @if (reason().trim().length < 3) {
          <span class="error-text" data-test="reason-required">
            {{ 'JOBCOST.UI.reason_required' | translate }}
          </span>
        }
      </ng-container>
    </nz-modal>

    <nz-drawer
      nzPlacement="right"
      [nzWidth]="860"
      [nzVisible]="reconciliationOpen()"
      [nzTitle]="'JOBCOST.UI.reconciliation_title' | translate"
      (nzOnClose)="reconciliationOpen.set(false)"
    >
      <ng-container *nzDrawerContent>
        @if (store.preview(); as preview) {
          <app-job-cost-reconciliation
            [lines]="preview.reconciliation"
            [jobs]="preview.jobs"
            [indirectPool]="store.indirectLaborPool()"
          />
        }
      </ng-container>
    </nz-drawer>
  `,
})
export class JobCostSimulationComponent implements OnInit {
  protected readonly store = inject(JobCostSimulationStore);

  protected readonly period = signal<Date>(new Date());
  protected readonly notes = signal('');
  protected readonly reason = signal('');
  protected readonly feedback = signal<Feedback | null>(null);
  protected readonly consolidateOpen = signal(false);
  protected readonly reverseOpen = signal(false);
  protected readonly reconciliationOpen = signal(false);

  protected readonly tierColor = tierColor;

  ngOnInit(): void {
    const date = this.period();
    this.store.setPeriod(date.getFullYear(), date.getMonth() + 1);
    void this.store.loadRuns();
  }

  protected statusColor(run: JobCostRun): string {
    return runStatusColor(run.status);
  }

  protected periodLabel(run: JobCostRun): string {
    return periodKey(run.period_year, run.period_month);
  }

  protected pad(value: number): string {
    return String(value).padStart(2, '0');
  }

  protected changePeriod(date: Date | null): void {
    if (date === null) {
      return;
    }
    this.period.set(date);
    this.store.setPeriod(date.getFullYear(), date.getMonth() + 1);
  }

  protected async simulate(): Promise<void> {
    const text = this.notes().trim();
    const outcome = await this.store.simulate(text === '' ? null : text);
    this.notify(outcome.ok, 'JOBCOST.UI.simulation_done', outcome.problem?.detail ?? null);
  }

  protected async consolidate(): Promise<void> {
    const outcome = await this.store.consolidate();
    this.consolidateOpen.set(false);
    this.notify(outcome.ok, 'JOBCOST.UI.consolidated', outcome.problem?.detail ?? null);
  }

  protected openReverse(): void {
    this.reason.set('');
    this.reverseOpen.set(true);
  }

  protected async reverse(): Promise<void> {
    const outcome = await this.store.reverse(this.reason());
    if (outcome.ok) {
      this.reverseOpen.set(false);
    }
    this.notify(outcome.ok, 'JOBCOST.UI.reversed', outcome.problem?.detail ?? null);
  }

  private notify(ok: boolean, successKey: string, detail: string | null): void {
    this.feedback.set({
      type: ok ? 'success' : 'error',
      key: ok ? successKey : 'JOBCOST.UI.save_error',
      text: ok ? null : detail,
    });
  }
}
