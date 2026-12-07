import { CurrencyPipe, DecimalPipe } from '@angular/common';
import {
  ChangeDetectionStrategy,
  Component,
  computed,
  inject,
  OnInit,
  signal,
} from '@angular/core';
import {
  FormsModule,
  NonNullableFormBuilder,
  ReactiveFormsModule,
  Validators,
} from '@angular/forms';
import { NzButtonModule } from 'ng-zorro-antd/button';
import { NzCardModule } from 'ng-zorro-antd/card';
import { NzInputModule } from 'ng-zorro-antd/input';
import { NzInputNumberModule } from 'ng-zorro-antd/input-number';
import { NzModalModule } from 'ng-zorro-antd/modal';
import { NzPopconfirmModule } from 'ng-zorro-antd/popconfirm';
import { NzProgressModule } from 'ng-zorro-antd/progress';
import { NzSelectModule } from 'ng-zorro-antd/select';
import { NzTableModule } from 'ng-zorro-antd/table';
import { NzTagModule } from 'ng-zorro-antd/tag';
import { GrContributionType, GrMatrixRow, GrProject, I18nService } from '@core';
import { PageHeaderComponent, TranslatePipe } from '@shared';
import { GrantsFeedbackComponent } from './grants-shared.components';
import { GrantsLookupStore, GrantsProjectsStore, GrantsTimesheetStore } from './grants.stores';
import {
  attendancePercent,
  blankToNull,
  budgetPercent,
  currentPeriod,
  enumKey,
  errorText,
  feedbackOf,
  GrFeedback,
  GrOutcome,
  numberOrNull,
  progressStatus,
  timesheetColor,
  todayIso,
} from './grants.util';

/**
 * R&D and Innosuisse timesheet matrix: the month of a project with the real hourly cost from the payroll, the Innosuisse cap, the attendance bar that
 * stops at 100 percent of the worked hours over all the projects (anti double funding), the dual digital signature and, for the Swiss projects, the
 * cash (academic partners) versus in-kind (personnel) tracker with the Innolink milestones.
 */
@Component({
  selector: 'app-grants-timesheets',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    CurrencyPipe,
    DecimalPipe,
    FormsModule,
    GrantsFeedbackComponent,
    NzButtonModule,
    NzCardModule,
    NzInputModule,
    NzInputNumberModule,
    NzModalModule,
    NzPopconfirmModule,
    NzProgressModule,
    NzSelectModule,
    NzTableModule,
    NzTagModule,
    PageHeaderComponent,
    ReactiveFormsModule,
    TranslatePipe,
  ],
  providers: [GrantsTimesheetStore, GrantsProjectsStore],
  styleUrl: './grants.scss',
  template: `
    <app-page-header
      [title]="'PAGE_TITLE.GRANTS_TIMESHEETS' | translate"
      [subtitle]="'GRANTS.TS.subtitle' | translate"
    ></app-page-header>

    <app-grants-feedback [feedback]="feedback()"></app-grants-feedback>

    <div class="toolbar">
      <div class="field grow">
        <label for="gt-project">{{ 'GRANTS.FIELD.project_id' | translate }}</label>
        <nz-select
          id="gt-project"
          data-test="project"
          [ngModel]="projectId()"
          (ngModelChange)="selectProject($event)"
        >
          @for (project of projects.items(); track project.id) {
            <nz-option
              [nzValue]="project.id"
              [nzLabel]="project.code + ' · ' + project.title"
            ></nz-option>
          }
        </nz-select>
      </div>
      <div class="field">
        <label for="gt-year">{{ 'GRANTS.FIELD.year' | translate }}</label>
        <nz-input-number
          id="gt-year"
          data-test="year"
          [ngModel]="year()"
          (ngModelChange)="changePeriod($event, month())"
          [nzMin]="2000"
          [nzMax]="2100"
        ></nz-input-number>
      </div>
      <div class="field">
        <label for="gt-month">{{ 'GRANTS.FIELD.month' | translate }}</label>
        <nz-input-number
          id="gt-month"
          data-test="month"
          [ngModel]="month()"
          (ngModelChange)="changePeriod(year(), $event)"
          [nzMin]="1"
          [nzMax]="12"
        ></nz-input-number>
      </div>
      <span class="spacer"></span>
      <button
        nz-button
        nzType="primary"
        data-test="add-hours"
        [disabled]="!project()"
        (click)="openForm()"
      >
        {{ 'GRANTS.TS.addHours' | translate }}
      </button>
    </div>

    @if (store.blockedCount() > 0) {
      <p>
        <nz-tag nzColor="error" data-test="blocked">{{
          'GRANTS.TS.blocked' | translate: { count: store.blockedCount() }
        }}</nz-tag>
      </p>
    }

    <nz-table
      #table
      nzSize="small"
      [nzData]="store.rows()"
      [nzLoading]="store.loading()"
      [nzShowPagination]="false"
      [nzNoResult]="'GRANTS.TS.empty' | translate"
    >
      <thead>
        <tr>
          <th>{{ 'GRANTS.FIELD.employee_id' | translate }}</th>
          <th>{{ 'GRANTS.FIELD.contribution_type' | translate }}</th>
          <th class="numeric">{{ 'GRANTS.FIELD.hours_logged' | translate }}</th>
          <th style="min-width: 180px">{{ 'GRANTS.TS.attendance' | translate }}</th>
          <th class="numeric">{{ 'GRANTS.TS.realCost' | translate }}</th>
          <th class="numeric">{{ 'GRANTS.TS.cap' | translate }}</th>
          <th class="numeric">{{ 'GRANTS.TS.appliedRate' | translate }}</th>
          <th class="numeric">{{ 'GRANTS.TS.eligibleCost' | translate }}</th>
          <th>{{ 'GRANTS.COL.status' | translate }}</th>
          <th>{{ 'GRANTS.COL.actions' | translate }}</th>
        </tr>
      </thead>
      <tbody>
        @for (row of table.data; track row.id) {
          <tr [attr.data-test]="'row-' + row.id">
            <td title="{{ row.employee_id }}">{{ row.employee_id.slice(0, 8) }}</td>
            <td>{{ typeKey(row.contribution_type) | translate }}</td>
            <td class="numeric">{{ row.hours_logged | number: '1.0-2' }}</td>
            <td>
              <nz-progress
                nzSize="small"
                [nzPercent]="percentOf(row)"
                [nzStatus]="statusOf(row)"
                [attr.data-test]="'attendance-' + row.id"
              ></nz-progress>
              <span class="hint"
                >{{ row.hours_all_projects | number: '1.0-2' }} /
                {{ row.worked_hours | number: '1.0-2' }} h ·
                {{ 'GRANTS.TS.remaining' | translate }}:
                {{ row.remaining_hours | number: '1.0-2' }} h</span
              >
              @if (!row.double_dipping_verified) {
                <nz-tag nzColor="error">{{ 'GRANTS.TS.notVerified' | translate }}</nz-tag>
              }
            </td>
            <td class="numeric">{{ row.actual_hourly_employer_cost | number: '1.2-2' }}</td>
            <td class="numeric">
              @if (row.innosuisse_max_hourly_cap !== null) {
                {{ row.innosuisse_max_hourly_cap | number: '1.2-2' }}
                @if (row.cap_applied) {
                  <nz-tag nzColor="warning" data-test="cap-applied">{{
                    'GRANTS.TS.capApplied' | translate
                  }}</nz-tag>
                }
              } @else {
                —
              }
            </td>
            <td class="numeric">{{ row.applied_hourly_rate | number: '1.2-2' }}</td>
            <td class="numeric">
              {{ row.total_eligible_cost | currency: currency() : 'symbol' : '1.2-2' }}
            </td>
            <td>
              <nz-tag [nzColor]="color(row)">{{ statusKey(row.status) | translate }}</nz-tag>
            </td>
            <td>
              @if (row.status === 'draft') {
                <button
                  type="button"
                  nz-button
                  nzType="link"
                  nzSize="small"
                  data-test="submit"
                  (click)="run(store.submit(row.id), 'GRANTS.MSG.timesheet_submitted')"
                  >{{ 'GRANTS.ACTION.submit' | translate }}</button
                >
                ·
                <a
                  nz-popconfirm
                  [nzPopconfirmTitle]="'GRANTS.TS.confirmDelete' | translate"
                  (nzOnConfirm)="run(store.remove(row.id), 'GRANTS.MSG.timesheet_deleted')"
                  >{{ 'GRANTS.ACTION.delete' | translate }}</a
                >
              }
              @if (row.status === 'submitted') {
                @if (!row.researcher_signed) {
                  <button
                    type="button"
                    nz-button
                    nzType="link"
                    nzSize="small"
                    data-test="sign-researcher"
                    (click)="run(store.sign(row.id, 'researcher'), 'GRANTS.MSG.timesheet_signed')"
                    >{{ 'GRANTS.TS.signResearcher' | translate }}</button
                  >
                } @else if (!row.pm_signed) {
                  <button
                    type="button"
                    nz-button
                    nzType="link"
                    nzSize="small"
                    data-test="sign-pm"
                    (click)="run(store.sign(row.id, 'pm'), 'GRANTS.MSG.timesheet_signed')"
                    >{{ 'GRANTS.TS.signPm' | translate }}</button
                  >
                }
              }
              @if (row.status === 'signed') {
                <button
                  type="button"
                  nz-button
                  nzType="link"
                  nzSize="small"
                  data-test="certify"
                  (click)="run(store.certify(row.id), 'GRANTS.MSG.timesheet_certified')"
                  >{{ 'GRANTS.ACTION.certify' | translate }}</button
                >
              }
            </td>
          </tr>
        }
      </tbody>
    </nz-table>
    <p class="hint">
      {{ 'GRANTS.TS.total' | translate }}:
      <strong>{{ store.totalEligibleCost() | currency: currency() : 'symbol' : '1.2-2' }}</strong>
    </p>

    @if (isSwiss() && store.balance(); as balance) {
      <h3 class="section-title">{{ 'GRANTS.TS.swissTitle' | translate }}</h3>
      <div class="kpi-grid" data-test="swiss-tracker">
        <nz-card [nzTitle]="'GRANTS.KPI.inKind' | translate">
          <nz-progress
            [nzPercent]="pct(balance.in_kind_booked, balance.in_kind_budget)"
          ></nz-progress>
          <div class="hint">
            {{ balance.in_kind_booked | number: '1.0-0' }} /
            {{ balance.in_kind_budget | number: '1.0-0' }} CHF ·
            {{ 'GRANTS.TS.balance' | translate }}: {{ balance.in_kind_balance | number: '1.0-0' }}
          </div>
        </nz-card>
        <nz-card [nzTitle]="'GRANTS.KPI.cash' | translate">
          <nz-progress [nzPercent]="pct(balance.cash_paid, balance.cash_budget)"></nz-progress>
          <div class="hint">
            {{ balance.cash_paid | number: '1.0-0' }} /
            {{ balance.cash_budget | number: '1.0-0' }} CHF · {{ 'GRANTS.TS.balance' | translate }}:
            {{ balance.cash_balance | number: '1.0-0' }}
          </div>
        </nz-card>
      </div>

      <nz-table
        #milestones
        nzSize="small"
        [nzData]="store.milestones()"
        [nzShowPagination]="false"
        [nzNoResult]="'GRANTS.TS.noMilestones' | translate"
      >
        <thead>
          <tr>
            <th>{{ 'GRANTS.FIELD.code' | translate }}</th>
            <th>{{ 'GRANTS.FIELD.title' | translate }}</th>
            <th>{{ 'GRANTS.FIELD.due_date' | translate }}</th>
            <th class="numeric">{{ 'GRANTS.FIELD.cash_budget' | translate }}</th>
            <th class="numeric">{{ 'GRANTS.TS.cashPaid' | translate }}</th>
            <th class="numeric">{{ 'GRANTS.FIELD.in_kind_budget' | translate }}</th>
          </tr>
        </thead>
        <tbody>
          @for (milestone of milestones.data; track milestone.id) {
            <tr>
              <td>{{ milestone.code }}</td>
              <td>{{ milestone.title }}</td>
              <td>{{ milestone.due_date ?? '—' }}</td>
              <td class="numeric">{{ milestone.cash_budget | number: '1.0-0' }}</td>
              <td class="numeric">{{ milestone.cash_paid | number: '1.0-0' }}</td>
              <td class="numeric">{{ milestone.in_kind_budget | number: '1.0-0' }}</td>
            </tr>
          }
        </tbody>
      </nz-table>

      <div class="toolbar section-title">
        <h4>{{ 'GRANTS.TS.partnerPayments' | translate }}</h4>
        <span class="spacer"></span>
        <button nz-button data-test="add-payment" (click)="paymentOpen.set(true)">
          {{ 'GRANTS.TS.addPayment' | translate }}
        </button>
      </div>
      <nz-table
        #payments
        nzSize="small"
        [nzData]="store.payments()"
        [nzShowPagination]="false"
        [nzNoResult]="'GRANTS.TS.noPayments' | translate"
      >
        <thead>
          <tr>
            <th>{{ 'GRANTS.FIELD.partner_code' | translate }}</th>
            <th>{{ 'GRANTS.FIELD.invoice_ref' | translate }}</th>
            <th>{{ 'GRANTS.FIELD.paid_at' | translate }}</th>
            <th class="numeric">{{ 'GRANTS.FIELD.amount' | translate }}</th>
          </tr>
        </thead>
        <tbody>
          @for (payment of payments.data; track payment.id) {
            <tr>
              <td>{{ partnerKey(payment.partner_code) | translate }}</td>
              <td>{{ payment.invoice_ref ?? '—' }}</td>
              <td>{{ payment.paid_at ?? '—' }}</td>
              <td class="numeric">{{ payment.amount | number: '1.2-2' }}</td>
            </tr>
          }
        </tbody>
      </nz-table>
    }

    <nz-modal
      [nzVisible]="formOpen()"
      [nzTitle]="'GRANTS.TS.addHours' | translate"
      [nzOkText]="'GRANTS.ACTION.save' | translate"
      [nzCancelText]="'GRANTS.ACTION.cancel' | translate"
      [nzOkDisabled]="form.invalid"
      (nzOnOk)="saveHours()"
      (nzOnCancel)="formOpen.set(false)"
      nzWidth="680"
    >
      <ng-container *nzModalContent>
        @if (dialogError(); as message) {
          <p class="hint" data-test="dialog-error">{{ message }}</p>
        }
        <form [formGroup]="form" class="form-grid">
          <div class="field">
            <label for="th-employee">{{ 'GRANTS.FIELD.employee_id' | translate }}</label>
            <input nz-input id="th-employee" formControlName="employee_id" />
          </div>
          <div class="field">
            <label for="th-type">{{ 'GRANTS.FIELD.contribution_type' | translate }}</label>
            <nz-select id="th-type" formControlName="contribution_type">
              @for (type of allowedTypes(); track type) {
                <nz-option [nzValue]="type" [nzLabel]="typeKey(type) | translate"></nz-option>
              }
            </nz-select>
          </div>
          <div class="field">
            <label for="th-role">{{ 'GRANTS.FIELD.role_category' | translate }}</label>
            <nz-select nzAllowClear id="th-role" formControlName="role_category">
              @for (cap of caps(); track cap.code) {
                <nz-option [nzValue]="cap.code" [nzLabel]="cap.label_key | translate"></nz-option>
              }
            </nz-select>
          </div>
          <div class="field">
            <label for="th-hours">{{ 'GRANTS.FIELD.hours_logged' | translate }}</label>
            <nz-input-number
              id="th-hours"
              formControlName="hours_logged"
              [nzMin]="0"
              [nzMax]="744"
              [nzStep]="0.5"
            ></nz-input-number>
          </div>
          <div class="field">
            <label for="th-worked">{{ 'GRANTS.FIELD.worked_hours' | translate }}</label>
            <nz-input-number
              id="th-worked"
              formControlName="worked_hours"
              [nzMin]="0"
            ></nz-input-number>
            <span class="hint">{{ 'GRANTS.TS.workedHint' | translate }}</span>
          </div>
          <div class="field">
            <label for="th-gross">{{ 'GRANTS.FIELD.gross_salary' | translate }}</label>
            <nz-input-number
              id="th-gross"
              formControlName="gross_salary"
              [nzMin]="0"
            ></nz-input-number>
            <span class="hint">{{ 'GRANTS.TS.payrollHint' | translate }}</span>
          </div>
          <div class="field">
            <label for="th-contrib">{{ 'GRANTS.FIELD.social_contributions' | translate }}</label>
            <nz-input-number
              id="th-contrib"
              formControlName="social_contributions"
              [nzMin]="0"
            ></nz-input-number>
          </div>
        </form>
      </ng-container>
    </nz-modal>

    <nz-modal
      [nzVisible]="paymentOpen()"
      [nzTitle]="'GRANTS.TS.addPayment' | translate"
      [nzOkText]="'GRANTS.ACTION.save' | translate"
      [nzCancelText]="'GRANTS.ACTION.cancel' | translate"
      [nzOkDisabled]="paymentForm.invalid"
      (nzOnOk)="savePayment()"
      (nzOnCancel)="paymentOpen.set(false)"
    >
      <ng-container *nzModalContent>
        <form [formGroup]="paymentForm" class="form-grid">
          <div class="field">
            <label for="pp-partner">{{ 'GRANTS.FIELD.partner_code' | translate }}</label>
            <nz-select id="pp-partner" formControlName="partner_code">
              @for (partner of partners(); track partner.code) {
                <nz-option
                  [nzValue]="partner.code"
                  [nzLabel]="partner.label_key | translate"
                ></nz-option>
              }
            </nz-select>
          </div>
          <div class="field">
            <label for="pp-amount">{{ 'GRANTS.FIELD.amount' | translate }}</label>
            <nz-input-number
              id="pp-amount"
              formControlName="amount"
              [nzMin]="0.01"
            ></nz-input-number>
          </div>
          <div class="field">
            <label for="pp-ref">{{ 'GRANTS.FIELD.invoice_ref' | translate }}</label>
            <input nz-input id="pp-ref" formControlName="invoice_ref" />
          </div>
          <div class="field">
            <label for="pp-date">{{ 'GRANTS.FIELD.paid_at' | translate }}</label>
            <input nz-input id="pp-date" type="date" formControlName="paid_at" />
          </div>
        </form>
      </ng-container>
    </nz-modal>
  `,
})
export class GrantsTimesheetsComponent implements OnInit {
  protected readonly store = inject(GrantsTimesheetStore);
  protected readonly projects = inject(GrantsProjectsStore);
  private readonly lookup = inject(GrantsLookupStore);
  private readonly i18n = inject(I18nService);
  private readonly fb = inject(NonNullableFormBuilder);

  protected readonly feedback = signal<GrFeedback | null>(null);
  protected readonly projectId = signal<string | null>(null);
  protected readonly year = signal(currentPeriod().year);
  protected readonly month = signal(currentPeriod().month);
  protected readonly formOpen = signal(false);
  protected readonly paymentOpen = signal(false);
  protected readonly dialogError = signal<string | null>(null);

  protected readonly pct = budgetPercent;

  protected readonly project = computed<GrProject | null>(
    () => this.projects.items().find((item) => item.id === this.projectId()) ?? null,
  );
  protected readonly isSwiss = computed(
    () =>
      this.project()?.project_type === 'Innosuisse_CH' ||
      this.project()?.project_type === 'SefriHorizon_CH',
  );
  protected readonly currency = computed(() => this.project()?.currency ?? 'EUR');
  protected readonly caps = computed(() => this.lookup.catalogs()?.innosuisse_caps ?? []);
  protected readonly partners = computed(() => this.lookup.catalogs()?.academic_partners ?? []);
  protected readonly allowedTypes = computed<GrContributionType[]>(() => {
    switch (this.project()?.project_type) {
      case 'Innosuisse_CH':
        return ['Innosuisse_InKind_CH'];
      case 'SefriHorizon_CH':
        return ['SefriHorizon_CH'];
      default:
        return ['RD_IT'];
    }
  });

  protected readonly form = this.fb.group({
    employee_id: ['', Validators.required],
    contribution_type: this.fb.control<GrContributionType>('RD_IT'),
    role_category: this.fb.control<string | null>(null),
    hours_logged: this.fb.control<number | null>(null, [Validators.required, Validators.min(0)]),
    worked_hours: this.fb.control<number | null>(null),
    gross_salary: this.fb.control<number | null>(null),
    social_contributions: this.fb.control<number | null>(null),
  });
  protected readonly paymentForm = this.fb.group({
    partner_code: ['', Validators.required],
    amount: this.fb.control<number | null>(null, [Validators.required, Validators.min(0.01)]),
    invoice_ref: [''],
    paid_at: [todayIso()],
  });

  ngOnInit(): void {
    void this.lookup.load();
    void this.projects.load({});
  }

  protected typeKey(type: string): string {
    return enumKey('CONTRIBUTION_TYPE', type);
  }

  protected statusKey(status: string): string {
    return enumKey('TIMESHEET_STATUS', status);
  }

  protected partnerKey(code: string): string {
    return `GRANTS.PARTNER.${code}`;
  }

  protected color(row: GrMatrixRow): 'default' | 'processing' | 'success' {
    return timesheetColor(row.status);
  }

  /** The bar shows up to 100 percent; above it the status turns red and the API refuses the booking. */
  protected percentOf(row: GrMatrixRow): number {
    return Math.min(100, attendancePercent(row.hours_all_projects, row.worked_hours));
  }

  protected statusOf(row: GrMatrixRow): 'success' | 'active' | 'exception' {
    return progressStatus(attendancePercent(row.hours_all_projects, row.worked_hours));
  }

  protected async selectProject(id: string | null): Promise<void> {
    this.projectId.set(id);
    if (id) {
      await this.reload();
      if (this.isSwiss()) {
        await this.store.loadSwiss(id);
      }
    }
  }

  protected async changePeriod(year: number | null, month: number | null): Promise<void> {
    this.year.set(year ?? this.year());
    this.month.set(month ?? this.month());
    await this.reload();
  }

  private async reload(): Promise<void> {
    const id = this.projectId();
    if (id) {
      await this.store.open(id, this.year(), this.month());
    }
  }

  protected openForm(): void {
    this.dialogError.set(null);
    this.form.reset({ contribution_type: this.allowedTypes()[0], role_category: null });
    this.formOpen.set(true);
  }

  protected async saveHours(): Promise<void> {
    const id = this.projectId();
    if (!id) {
      return;
    }
    const value = this.form.getRawValue();
    const outcome = await this.store.save({
      project_id: id,
      employee_id: value.employee_id.trim(),
      period_year: this.year(),
      period_month: this.month(),
      contribution_type: value.contribution_type,
      role_category: blankToNull(value.role_category),
      hours_logged: numberOrNull(value.hours_logged) ?? 0,
      worked_hours: numberOrNull(value.worked_hours),
      gross_salary: numberOrNull(value.gross_salary),
      social_contributions: numberOrNull(value.social_contributions),
    });

    if (outcome.ok) {
      this.formOpen.set(false);
      this.feedback.set(feedbackOf(outcome, 'GRANTS.MSG.timesheet_saved'));
    } else {
      this.dialogError.set(errorText(outcome, (key, params) => this.i18n.translate(key, params)));
    }
  }

  protected async savePayment(): Promise<void> {
    const id = this.projectId();
    if (!id) {
      return;
    }
    const value = this.paymentForm.getRawValue();
    const outcome = await this.store.addPayment(id, {
      milestone_id: null,
      partner_code: value.partner_code,
      invoice_ref: blankToNull(value.invoice_ref),
      amount: numberOrNull(value.amount) ?? 0,
      paid_at: blankToNull(value.paid_at),
    });
    this.feedback.set(feedbackOf(outcome, 'GRANTS.MSG.payment_saved'));
    if (outcome.ok) {
      this.paymentOpen.set(false);
    }
  }

  protected async run(pending: Promise<GrOutcome>, successKey: string): Promise<void> {
    this.feedback.set(feedbackOf(await pending, successKey));
  }
}
