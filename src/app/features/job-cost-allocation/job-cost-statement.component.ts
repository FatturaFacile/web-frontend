import { DecimalPipe } from '@angular/common';
import { Component, computed, inject, OnInit, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { NzAlertModule } from 'ng-zorro-antd/alert';
import { NzButtonModule } from 'ng-zorro-antd/button';
import { NzCardModule } from 'ng-zorro-antd/card';
import { NzCollapseModule } from 'ng-zorro-antd/collapse';
import { NzDatePickerModule } from 'ng-zorro-antd/date-picker';
import { NzInputModule } from 'ng-zorro-antd/input';
import { NzInputNumberModule } from 'ng-zorro-antd/input-number';
import { NzSelectModule } from 'ng-zorro-antd/select';
import { NzSpinModule } from 'ng-zorro-antd/spin';
import { NzTagModule } from 'ng-zorro-antd/tag';
import { JOBCOST_WIP_FORMATS, JobCostStatementFilters, JobCostWipFormat } from '@core';
import { downloadBlob, PageHeaderComponent, TranslatePipe } from '@shared';
import { JobCostCustomerSelectComponent } from './job-cost-customer-select.component';
import { JobCostLinesTableComponent } from './job-cost-lines-table.component';
import { JobCostStatementStore } from './job-cost.stores';
import { activeFilters, monthKey } from './job-cost.util';

const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/**
 * Three level job income statement: standard against actual of the consolidated months with the variance, revenue to the 1st margin (contribution), 2nd
 * margin (industrial) and 3rd margin (net job margin), filtered by job order, customer, project manager, month range and status, plus the one click
 * year-end WIP valuation export (OIC 23 / Swiss GAAP FER 22).
 */
@Component({
  selector: 'app-job-cost-statement',
  imports: [
    DecimalPipe,
    FormsModule,
    JobCostCustomerSelectComponent,
    JobCostLinesTableComponent,
    NzAlertModule,
    NzButtonModule,
    NzCardModule,
    NzCollapseModule,
    NzDatePickerModule,
    NzInputModule,
    NzInputNumberModule,
    NzSelectModule,
    NzSpinModule,
    NzTagModule,
    PageHeaderComponent,
    TranslatePipe,
  ],
  providers: [JobCostStatementStore],
  styleUrl: './job-cost-allocation.scss',
  template: `
    <app-page-header
      [title]="'PAGE_TITLE.JOBCOST_STATEMENT' | translate"
      [subtitle]="'JOBCOST.UI.statement_hint' | translate"
    ></app-page-header>

    @if (exportError(); as failure) {
      <nz-alert
        class="feedback"
        data-test="export-error"
        nzType="error"
        nzShowIcon
        nzCloseable
        [nzMessage]="failure.text ?? ('JOBCOST.UI.export_error' | translate)"
        (nzOnClose)="exportError.set(null)"
      ></nz-alert>
    }
    @if (store.error(); as error) {
      <nz-alert
        class="feedback"
        data-test="load-error"
        nzType="error"
        nzShowIcon
        [nzMessage]="error.detail ?? ('JOBCOST.UI.load_error' | translate)"
      ></nz-alert>
    }

    <div class="toolbar">
      <div class="field">
        <label for="jobcost-st-period">{{ 'JOBCOST.UI.period_range' | translate }}</label>
        <nz-range-picker
          nzMode="month"
          nzId="jobcost-st-period"
          data-test="filter-period"
          [ngModel]="range()"
          (ngModelChange)="range.set($event)"
        ></nz-range-picker>
      </div>
      <div class="field">
        <label for="jobcost-st-job">{{ 'JOBCOST.UI.col_job' | translate }}</label>
        <nz-select
          nzAllowClear
          nzShowSearch
          nzId="jobcost-st-job"
          data-test="filter-job"
          [ngModel]="projectId()"
          (ngModelChange)="projectId.set($event ?? null)"
        >
          @for (job of store.knownJobs(); track job.project_id) {
            <nz-option
              [nzValue]="job.project_id"
              [nzLabel]="job.project_number + ' · ' + job.project_name"
            ></nz-option>
          }
        </nz-select>
      </div>
      <div class="field">
        <label for="jobcost-st-customer">{{ 'JOBCOST.UI.customer' | translate }}</label>
        <app-job-cost-customer-select
          inputId="jobcost-st-customer"
          testId="filter-customer"
          [(value)]="customerId"
        />
      </div>
      <div class="field">
        <label for="jobcost-st-manager">{{ 'JOBCOST.UI.project_manager' | translate }}</label>
        <input
          nz-input
          id="jobcost-st-manager"
          data-test="filter-manager"
          autocomplete="off"
          [placeholder]="'JOBCOST.UI.project_manager_placeholder' | translate"
          [ngModel]="managerId()"
          (ngModelChange)="managerId.set($event)"
        />
        @if (!managerValid()) {
          <span class="error-text" data-test="manager-invalid">
            {{ 'JOBCOST.UI.uuid_invalid' | translate }}
          </span>
        }
      </div>
      <div class="field">
        <label for="jobcost-st-status">{{ 'JOBCOST.UI.col_status' | translate }}</label>
        <nz-select
          nzAllowClear
          nzId="jobcost-st-status"
          data-test="filter-status"
          [ngModel]="status()"
          (ngModelChange)="status.set($event ?? null)"
        >
          @for (value of store.statuses(); track value) {
            <nz-option [nzValue]="value" [nzLabel]="value"></nz-option>
          }
        </nz-select>
      </div>
      <button
        nz-button
        nzType="primary"
        type="button"
        data-test="apply"
        [disabled]="!managerValid()"
        (click)="reload()"
      >
        {{ 'JOBCOST.UI.search' | translate }}
      </button>
    </div>

    <nz-card nzSize="small" class="feedback" data-test="wip-export">
      <div class="toolbar">
        <div class="field">
          <label for="jobcost-wip-year">{{ 'JOBCOST.UI.wip_year' | translate }}</label>
          <nz-input-number
            nzId="jobcost-wip-year"
            data-test="wip-year"
            [nzMin]="2000"
            [nzMax]="2100"
            [nzStep]="1"
            [ngModel]="store.wipYear()"
            (ngModelChange)="store.setWipYear($event ?? currentYear)"
          ></nz-input-number>
        </div>
        <div class="field">
          <label for="jobcost-wip-format">{{ 'JOBCOST.UI.wip_format' | translate }}</label>
          <nz-select
            nzId="jobcost-wip-format"
            data-test="wip-format"
            [ngModel]="format()"
            (ngModelChange)="format.set($event)"
          >
            @for (value of formats; track value) {
              <nz-option [nzValue]="value" [nzLabel]="value.toUpperCase()"></nz-option>
            }
          </nz-select>
        </div>
        <button
          nz-button
          type="button"
          data-test="wip-preview"
          [nzLoading]="store.exporting()"
          (click)="store.loadWip()"
        >
          {{ 'JOBCOST.UI.wip_preview' | translate }}
        </button>
        <button
          nz-button
          nzType="primary"
          type="button"
          data-test="wip-export-button"
          [nzLoading]="store.exporting()"
          (click)="exportWip()"
        >
          {{ 'JOBCOST.UI.wip_export' | translate }}
        </button>
      </div>
      @if (store.wip(); as wip) {
        <p data-test="wip-summary">
          @if (wip.framework; as framework) {
            <nz-tag nzColor="blue">{{ 'JOBCOST.V.FRAMEWORK.' + framework | translate }}</nz-tag>
          }
          {{ 'JOBCOST.UI.wip_total' | translate }}:
          <strong>{{ wip.totals.wip_valuation | number: '1.2-2' }}</strong>
          · {{ 'JOBCOST.UI.wip_jobs' | translate }}: {{ wip.rows.length }}
        </p>
      }
    </nz-card>

    <nz-spin [nzSpinning]="store.loading()">
      @if (store.totals(); as totals) {
        <h3 class="section-title">{{ 'JOBCOST.UI.totals' | translate }}</h3>
        <app-job-cost-lines-table data-test="totals-table" [lines]="totals" />

        <h3 class="section-title">{{ 'JOBCOST.UI.by_job' | translate }}</h3>
        @if (store.rows().length === 0) {
          <p class="hint" data-test="no-rows">{{ 'JOBCOST.UI.statement_empty' | translate }}</p>
        }
        <nz-collapse data-test="jobs-collapse">
          @for (row of store.rows(); track row.project_id) {
            <nz-collapse-panel
              [nzHeader]="
                row.project_number +
                ' · ' +
                row.project_name +
                (row.status ? ' (' + row.status + ')' : '')
              "
            >
              <app-job-cost-lines-table [lines]="row.lines" />
            </nz-collapse-panel>
          }
        </nz-collapse>
      } @else if (!store.loading()) {
        <p class="hint" data-test="no-statement">{{ 'JOBCOST.UI.statement_empty' | translate }}</p>
      }
    </nz-spin>
  `,
})
export class JobCostStatementComponent implements OnInit {
  protected readonly store = inject(JobCostStatementStore);

  protected readonly formats = JOBCOST_WIP_FORMATS;
  protected readonly currentYear = new Date().getFullYear();

  protected readonly range = signal<Date[]>([new Date(this.currentYear, 0, 1), new Date()]);
  protected readonly projectId = signal<string | null>(null);
  protected readonly customerId = signal<string | null>(null);
  protected readonly managerId = signal('');
  protected readonly status = signal<string | null>(null);
  protected readonly format = signal<JobCostWipFormat>('xlsx');
  protected readonly exportError = signal<{ text: string | null } | null>(null);

  protected readonly managerValid = computed(
    () => this.managerId().trim() === '' || UUID_PATTERN.test(this.managerId().trim()),
  );

  ngOnInit(): void {
    void this.reload();
  }

  protected reload(): Promise<void> {
    const [from, to] = this.range();
    const filters: JobCostStatementFilters = activeFilters({
      period_from: from ? monthKey(from) : undefined,
      period_to: to ? monthKey(to) : undefined,
      project_id: this.projectId() ?? undefined,
      customer_id: this.customerId() ?? undefined,
      project_manager_id: this.managerId().trim() === '' ? undefined : this.managerId().trim(),
      status: this.status() ?? undefined,
    });
    return this.store.load(filters);
  }

  protected async exportWip(): Promise<void> {
    const format = this.format();
    const outcome = await this.store.exportWip(format);
    if (outcome.value !== null) {
      downloadBlob(outcome.value, `wip-valuation-${this.store.wipYear()}.${format}`);
      this.exportError.set(null);
    } else {
      this.exportError.set({ text: outcome.problem?.detail ?? null });
    }
  }
}
