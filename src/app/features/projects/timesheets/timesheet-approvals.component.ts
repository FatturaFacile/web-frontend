import { Component, computed, inject, OnInit, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { NzAlertModule } from 'ng-zorro-antd/alert';
import { NzButtonModule } from 'ng-zorro-antd/button';
import { NzEmptyModule } from 'ng-zorro-antd/empty';
import { NzMessageService } from 'ng-zorro-antd/message';
import { NzSpinModule } from 'ng-zorro-antd/spin';
import { NzTableModule } from 'ng-zorro-antd/table';
import { NzTabsModule } from 'ng-zorro-antd/tabs';
import { NzTagModule } from 'ng-zorro-antd/tag';
import { firstValueFrom } from 'rxjs';
import { I18nService } from '@core';
import { MoneyPipe, PageHeaderComponent, TranslatePipe } from '@shared';
import { RejectReasonModalComponent } from './reject-reason-modal.component';
import { TimesheetsApiService } from './timesheets-api.service';
import { ApprovalInbox, ExpenseReport, LineManagerPeriod, PmInboxEntry } from './timesheets.models';
import { formatTotal, reconciliationColor, statusColor } from './timesheets.utils';

/** What a rejection in progress refers to. */
type RejectTarget =
  | { kind: 'entry'; entry: PmInboxEntry }
  | { kind: 'period'; period: LineManagerPeriod }
  | { kind: 'expense'; report: ExpenseReport };

/**
 * Approval inbox of the managers (Mod 080): project managers approve the hours of their projects entry by entry with the
 * revenue, cost and margin they bring; line managers approve the weekly timesheets, with the attendance check of
 * Mod 072, and the expense reports. Bulk and single approval, and rejection with a mandatory reason.
 */
@Component({
  selector: 'app-timesheet-approvals',
  styleUrl: './timesheet-approvals.component.scss',
  imports: [
    RouterLink,
    NzAlertModule,
    NzButtonModule,
    NzEmptyModule,
    NzSpinModule,
    NzTableModule,
    NzTabsModule,
    NzTagModule,
    MoneyPipe,
    PageHeaderComponent,
    RejectReasonModalComponent,
    TranslatePipe,
  ],
  template: `
    <app-page-header
      [title]="'PROJECT_TIMESHEETS.APPROVALS_TITLE' | translate"
      [subtitle]="'PROJECT_TIMESHEETS.APPROVALS_SUBTITLE' | translate"
    />
    <p class="ap-links">
      <a routerLink="/projects/timesheets">{{ 'PROJECT_TIMESHEETS.TITLE' | translate }}</a>
      <a routerLink="/projects/expenses">{{ 'PROJECT_TIMESHEETS.EXPENSES_LINK' | translate }}</a>
    </p>

    @if (error()) {
      <nz-alert
        class="ap-block"
        nzType="error"
        nzShowIcon
        [nzMessage]="'PROJECT_TIMESHEETS.ERROR_GENERIC' | translate"
      />
    }

    <nz-spin [nzSpinning]="loading()">
      <nz-tabs [nzSelectedIndex]="tab()" (nzSelectedIndexChange)="tab.set($event)">
        <nz-tab [nzTitle]="pmTitle">
          <ng-template #pmTitle
            >{{ 'PROJECT_TIMESHEETS.TAB_PM' | translate }} ({{ pm().entries.length }})</ng-template
          >

          <div class="ap-summary" data-testid="ap-pm-summary">
            <span>{{
              'PROJECT_TIMESHEETS.APPROVALS_SELECTED' | translate: { count: selectedEntries().size }
            }}</span>
            <span
              >{{ 'PROJECT_TIMESHEETS.REVENUE' | translate }}:
              <strong>{{ selectedSummary().revenue | money }}</strong></span
            >
            <span
              >{{ 'PROJECT_TIMESHEETS.COST' | translate }}:
              <strong>{{ selectedSummary().cost | money }}</strong></span
            >
            <span
              >{{ 'PROJECT_TIMESHEETS.MARGIN' | translate }}:
              <strong>{{ selectedSummary().margin | money }}</strong></span
            >
            <span class="ap-spacer"></span>
            <button
              nz-button
              nzType="primary"
              type="button"
              data-testid="ap-pm-bulk"
              [disabled]="selectedEntries().size === 0 || busy()"
              (click)="bulkApproveEntries()"
            >
              {{ 'PROJECT_TIMESHEETS.APPROVE_SELECTED' | translate }}
            </button>
          </div>

          <nz-table
            #pmTable
            nzSize="small"
            [nzData]="pm().entries"
            [nzShowPagination]="false"
            [nzNoResult]="emptyPm"
          >
            <thead>
              <tr>
                <th
                  scope="col"
                  nzWidth="48px"
                  nzShowCheckbox
                  [nzChecked]="allEntriesSelected()"
                  [nzIndeterminate]="someEntriesSelected()"
                  [attr.aria-label]="'PROJECT_TIMESHEETS.SELECT_ALL' | translate"
                  (nzCheckedChange)="toggleAllEntries($event)"
                ></th>
                <th scope="col">{{ 'PROJECT_TIMESHEETS.EMPLOYEE' | translate }}</th>
                <th scope="col">{{ 'PROJECT_TIMESHEETS.PROJECT' | translate }}</th>
                <th scope="col">{{ 'PROJECT_TIMESHEETS.DATE' | translate }}</th>
                <th scope="col" class="ap-num">{{ 'PROJECT_TIMESHEETS.HOURS' | translate }}</th>
                <th scope="col">{{ 'PROJECT_TIMESHEETS.BILLABLE' | translate }}</th>
                <th scope="col" class="ap-num">{{ 'PROJECT_TIMESHEETS.REVENUE' | translate }}</th>
                <th scope="col" class="ap-num">{{ 'PROJECT_TIMESHEETS.COST' | translate }}</th>
                <th scope="col" class="ap-num">{{ 'PROJECT_TIMESHEETS.MARGIN' | translate }}</th>
                <th scope="col">{{ 'PROJECT_TIMESHEETS.ACTIONS' | translate }}</th>
              </tr>
            </thead>
            <tbody>
              @for (entry of pmTable.data; track entry.entry_id) {
                <tr [attr.data-testid]="'ap-entry-' + entry.entry_id">
                  <td
                    nzShowCheckbox
                    [nzChecked]="selectedEntries().has(entry.entry_id)"
                    [attr.aria-label]="'PROJECT_TIMESHEETS.SELECT_ROW' | translate"
                    (nzCheckedChange)="toggleEntry(entry.entry_id, $event)"
                  ></td>
                  <td>{{ entry.employee_name }}</td>
                  <td>
                    {{ entry.project_name }}
                    @if (entry.wbs_name) {
                      · {{ entry.wbs_name }}
                    }
                  </td>
                  <td>{{ entry.work_date }}</td>
                  <td class="ap-num">{{ hours(entry.hours) }}</td>
                  <td>
                    {{
                      (entry.is_billable
                        ? 'PROJECT_TIMESHEETS.BILLABLE'
                        : 'PROJECT_TIMESHEETS.NON_BILLABLE'
                      ) | translate
                    }}
                  </td>
                  <td class="ap-num">{{ entry.revenue | money }}</td>
                  <td class="ap-num">{{ entry.cost | money }}</td>
                  <td class="ap-num" [class.ap-negative]="isNegative(entry.margin)">
                    {{ entry.margin | money }}
                  </td>
                  <td class="ap-actions">
                    <button
                      nz-button
                      nzSize="small"
                      nzType="primary"
                      type="button"
                      data-testid="ap-entry-approve"
                      [disabled]="busy()"
                      (click)="approveEntry(entry)"
                    >
                      {{ 'PROJECT_TIMESHEETS.APPROVE' | translate }}
                    </button>
                    <button
                      nz-button
                      nzSize="small"
                      nzDanger
                      type="button"
                      data-testid="ap-entry-reject"
                      [disabled]="busy()"
                      (click)="askReject({ kind: 'entry', entry })"
                    >
                      {{ 'PROJECT_TIMESHEETS.REJECT' | translate }}
                    </button>
                  </td>
                </tr>
              }
            </tbody>
          </nz-table>
          <ng-template #emptyPm>
            <nz-empty
              data-testid="ap-pm-empty"
              [nzNotFoundContent]="'PROJECT_TIMESHEETS.APPROVALS_EMPTY' | translate"
            />
          </ng-template>
        </nz-tab>

        <nz-tab [nzTitle]="lmTitle">
          <ng-template #lmTitle>
            {{ 'PROJECT_TIMESHEETS.TAB_LINE_MANAGER' | translate }} ({{
              lineManager().periods.length + lineManager().expense_reports.length
            }})
          </ng-template>

          <h3 class="ap-heading">{{ 'PROJECT_TIMESHEETS.WEEKLY_TIMESHEETS' | translate }}</h3>
          <div class="ap-summary">
            <span>{{
              'PROJECT_TIMESHEETS.APPROVALS_SELECTED' | translate: { count: selectedPeriods().size }
            }}</span>
            <span class="ap-spacer"></span>
            <button
              nz-button
              nzType="primary"
              type="button"
              data-testid="ap-lm-bulk"
              [disabled]="selectedPeriods().size === 0 || busy()"
              (click)="bulkApprovePeriods()"
            >
              {{ 'PROJECT_TIMESHEETS.APPROVE_SELECTED' | translate }}
            </button>
          </div>
          <nz-table
            #lmTable
            nzSize="small"
            [nzData]="lineManager().periods"
            [nzShowPagination]="false"
            [nzNoResult]="emptyLm"
          >
            <thead>
              <tr>
                <th
                  scope="col"
                  nzWidth="48px"
                  nzShowCheckbox
                  [nzChecked]="allPeriodsSelected()"
                  [nzIndeterminate]="somePeriodsSelected()"
                  [attr.aria-label]="'PROJECT_TIMESHEETS.SELECT_ALL' | translate"
                  (nzCheckedChange)="toggleAllPeriods($event)"
                ></th>
                <th scope="col">{{ 'PROJECT_TIMESHEETS.EMPLOYEE' | translate }}</th>
                <th scope="col">{{ 'PROJECT_TIMESHEETS.WEEK' | translate }}</th>
                <th scope="col" class="ap-num">
                  {{ 'PROJECT_TIMESHEETS.FOOT_LOGGED' | translate }}
                </th>
                <th scope="col" class="ap-num">
                  {{ 'PROJECT_TIMESHEETS.FOOT_BILLABLE' | translate }}
                </th>
                <th scope="col" class="ap-num">
                  {{ 'PROJECT_TIMESHEETS.FOOT_NON_BILLABLE' | translate }}
                </th>
                <th scope="col">{{ 'PROJECT_TIMESHEETS.ATTENDANCE_CHECK' | translate }}</th>
                <th scope="col">{{ 'PROJECT_TIMESHEETS.ACTIONS' | translate }}</th>
              </tr>
            </thead>
            <tbody>
              @for (period of lmTable.data; track period.id) {
                <tr [attr.data-testid]="'ap-period-' + period.id">
                  <td
                    nzShowCheckbox
                    [nzChecked]="selectedPeriods().has(period.id)"
                    [attr.aria-label]="'PROJECT_TIMESHEETS.SELECT_ROW' | translate"
                    (nzCheckedChange)="togglePeriod(period.id, $event)"
                  ></td>
                  <td>{{ period.employee_name }}</td>
                  <td>{{ period.week_iso }}</td>
                  <td class="ap-num">{{ hours(period.total_logged_hours) }}</td>
                  <td class="ap-num">{{ hours(period.billable_hours) }}</td>
                  <td class="ap-num">{{ hours(period.non_billable_hours) }}</td>
                  <td>
                    @if (period.attendance_status) {
                      <nz-tag
                        [nzColor]="reconciliationColor(period.attendance_status)"
                        [attr.data-status]="period.attendance_status"
                      >
                        @if (period.attendance_status === 'Matched') {
                          {{ 'PROJECT_TIMESHEETS.RECON_MATCHED' | translate }}
                        } @else {
                          Δ {{ hours(period.attendance_delta ?? '0') }}h
                        }
                      </nz-tag>
                    } @else {
                      <nz-tag>{{ 'PROJECT_TIMESHEETS.RECON_UNKNOWN' | translate }}</nz-tag>
                    }
                  </td>
                  <td class="ap-actions">
                    <button
                      nz-button
                      nzSize="small"
                      nzType="primary"
                      type="button"
                      data-testid="ap-period-approve"
                      [disabled]="busy()"
                      (click)="approvePeriod(period)"
                    >
                      {{ 'PROJECT_TIMESHEETS.APPROVE' | translate }}
                    </button>
                    <button
                      nz-button
                      nzSize="small"
                      nzDanger
                      type="button"
                      data-testid="ap-period-reject"
                      [disabled]="busy()"
                      (click)="askReject({ kind: 'period', period })"
                    >
                      {{ 'PROJECT_TIMESHEETS.REJECT' | translate }}
                    </button>
                  </td>
                </tr>
              }
            </tbody>
          </nz-table>
          <ng-template #emptyLm>
            <nz-empty
              data-testid="ap-lm-empty"
              [nzNotFoundContent]="'PROJECT_TIMESHEETS.APPROVALS_EMPTY' | translate"
            />
          </ng-template>

          <h3 class="ap-heading">{{ 'PROJECT_TIMESHEETS.EXPENSES_TITLE' | translate }}</h3>
          <nz-table
            #exTable
            nzSize="small"
            [nzData]="lineManager().expense_reports"
            [nzShowPagination]="false"
            [nzNoResult]="emptyEx"
          >
            <thead>
              <tr>
                <th scope="col">{{ 'PROJECT_TIMESHEETS.EXP_TITLE' | translate }}</th>
                <th scope="col">{{ 'PROJECT_TIMESHEETS.EMPLOYEE' | translate }}</th>
                <th scope="col">{{ 'PROJECT_TIMESHEETS.EXP_PERIOD' | translate }}</th>
                <th scope="col" class="ap-num">{{ 'PROJECT_TIMESHEETS.EXP_TOTAL' | translate }}</th>
                <th scope="col" class="ap-num">
                  {{ 'PROJECT_TIMESHEETS.EXP_REIMBURSABLE_AMOUNT' | translate }}
                </th>
                <th scope="col">{{ 'PROJECT_TIMESHEETS.EXP_STATUS' | translate }}</th>
                <th scope="col">{{ 'PROJECT_TIMESHEETS.ACTIONS' | translate }}</th>
              </tr>
            </thead>
            <tbody>
              @for (report of exTable.data; track report.id) {
                <tr [attr.data-testid]="'ap-expense-' + report.id">
                  <td>{{ report.title }}</td>
                  <td>{{ report.employee_name }}</td>
                  <td>{{ report.period_start }} – {{ report.period_end }}</td>
                  <td class="ap-num">{{ report.total_amount | money: report.currency }}</td>
                  <td class="ap-num">{{ report.reimbursable_amount | money: report.currency }}</td>
                  <td>
                    <nz-tag [nzColor]="statusColor(report.status)">{{
                      'PROJECT_TIMESHEETS.EXP_STATUS_' + report.status.toUpperCase() | translate
                    }}</nz-tag>
                  </td>
                  <td class="ap-actions">
                    <button
                      nz-button
                      nzSize="small"
                      nzType="primary"
                      type="button"
                      data-testid="ap-expense-approve"
                      [disabled]="busy()"
                      (click)="approveExpense(report)"
                    >
                      {{ 'PROJECT_TIMESHEETS.APPROVE' | translate }}
                    </button>
                    <button
                      nz-button
                      nzSize="small"
                      nzDanger
                      type="button"
                      data-testid="ap-expense-reject"
                      [disabled]="busy()"
                      (click)="askReject({ kind: 'expense', report })"
                    >
                      {{ 'PROJECT_TIMESHEETS.REJECT' | translate }}
                    </button>
                  </td>
                </tr>
              }
            </tbody>
          </nz-table>
          <ng-template #emptyEx>
            <nz-empty [nzNotFoundContent]="'PROJECT_TIMESHEETS.APPROVALS_EMPTY' | translate" />
          </ng-template>
        </nz-tab>
      </nz-tabs>
    </nz-spin>

    <app-reject-reason-modal
      [(visible)]="rejectOpen"
      [subject]="rejectSubject()"
      [busy]="busy()"
      (confirmed)="reject($event)"
    />
  `,
})
export class TimesheetApprovalsComponent implements OnInit {
  private readonly api = inject(TimesheetsApiService);
  private readonly message = inject(NzMessageService);
  private readonly i18n = inject(I18nService);

  readonly statusColor = statusColor;
  readonly reconciliationColor = reconciliationColor;

  readonly inbox = signal<ApprovalInbox | null>(null);
  readonly loading = signal(false);
  readonly busy = signal(false);
  readonly error = signal(false);
  readonly tab = signal(0);
  readonly selectedEntries = signal<ReadonlySet<string>>(new Set());
  readonly selectedPeriods = signal<ReadonlySet<string>>(new Set());
  readonly rejectOpen = signal(false);
  readonly rejectTarget = signal<RejectTarget | null>(null);

  readonly pm = computed(
    () => this.inbox()?.pm ?? { entries: [], summary: { revenue: '0', cost: '0', margin: '0' } },
  );
  readonly lineManager = computed(
    () => this.inbox()?.line_manager ?? { periods: [], expense_reports: [] },
  );

  readonly allEntriesSelected = computed(
    () => this.pm().entries.length > 0 && this.selectedEntries().size === this.pm().entries.length,
  );
  readonly someEntriesSelected = computed(
    () => this.selectedEntries().size > 0 && !this.allEntriesSelected(),
  );
  readonly allPeriodsSelected = computed(
    () =>
      this.lineManager().periods.length > 0 &&
      this.selectedPeriods().size === this.lineManager().periods.length,
  );
  readonly somePeriodsSelected = computed(
    () => this.selectedPeriods().size > 0 && !this.allPeriodsSelected(),
  );

  /** Revenue, cost and margin of the selected entries, so the manager sees what the approval is worth. */
  readonly selectedSummary = computed(() => {
    const selected = this.pm().entries.filter((entry) =>
      this.selectedEntries().has(entry.entry_id),
    );
    const sum = (pick: (entry: PmInboxEntry) => string): string =>
      selected.reduce((total, entry) => total + Number(pick(entry)), 0).toFixed(2);

    return selected.length === 0
      ? this.pm().summary
      : {
          revenue: sum((entry) => entry.revenue),
          cost: sum((entry) => entry.cost),
          margin: sum((entry) => entry.margin),
        };
  });

  readonly rejectSubject = computed(() => {
    const target = this.rejectTarget();

    switch (target?.kind) {
      case 'entry':
        return `${target.entry.employee_name} · ${target.entry.project_name} · ${target.entry.work_date}`;
      case 'period':
        return `${target.period.employee_name} · ${target.period.week_iso}`;
      case 'expense':
        return `${target.report.employee_name} · ${target.report.title}`;
      default:
        return null;
    }
  });

  async ngOnInit(): Promise<void> {
    await this.load();
  }

  hours(value: string): string {
    return formatTotal(value);
  }

  isNegative(value: string): boolean {
    return Number(value) < 0;
  }

  async load(): Promise<void> {
    this.loading.set(true);
    this.error.set(false);

    try {
      this.inbox.set((await firstValueFrom(this.api.inbox('all'))).data);
      this.selectedEntries.set(new Set());
      this.selectedPeriods.set(new Set());
    } catch {
      this.error.set(true);
    } finally {
      this.loading.set(false);
    }
  }

  toggleEntry(id: string, checked: boolean): void {
    this.selectedEntries.update((current) => this.toggled(current, id, checked));
  }

  toggleAllEntries(checked: boolean): void {
    this.selectedEntries.set(
      new Set(checked ? this.pm().entries.map((entry) => entry.entry_id) : []),
    );
  }

  togglePeriod(id: string, checked: boolean): void {
    this.selectedPeriods.update((current) => this.toggled(current, id, checked));
  }

  toggleAllPeriods(checked: boolean): void {
    this.selectedPeriods.set(
      new Set(checked ? this.lineManager().periods.map((period) => period.id) : []),
    );
  }

  async bulkApproveEntries(): Promise<void> {
    await this.run(async () => {
      const { data } = await firstValueFrom(this.api.pmApproveEntries([...this.selectedEntries()]));

      this.message.success(
        this.i18n.translate('PROJECT_TIMESHEETS.APPROVED_COUNT', { count: data.approved }),
      );
    });
  }

  async bulkApprovePeriods(): Promise<void> {
    await this.run(async () => {
      const { data } = await firstValueFrom(this.api.approvePeriods([...this.selectedPeriods()]));

      this.message.success(
        this.i18n.translate('PROJECT_TIMESHEETS.APPROVED_COUNT', { count: data.approved }),
      );
    });
  }

  async approveEntry(entry: PmInboxEntry): Promise<void> {
    await this.run(async () => {
      await firstValueFrom(this.api.pmApproveEntry(entry.entry_id));
      this.message.success(this.i18n.translate('PROJECT_TIMESHEETS.APPROVED'));
    });
  }

  async approvePeriod(period: LineManagerPeriod): Promise<void> {
    await this.run(async () => {
      await firstValueFrom(this.api.approvePeriod(period.id));
      this.message.success(this.i18n.translate('PROJECT_TIMESHEETS.APPROVED'));
    });
  }

  async approveExpense(report: ExpenseReport): Promise<void> {
    await this.run(async () => {
      await firstValueFrom(this.api.approveExpenseReport(report.id));
      this.message.success(this.i18n.translate('PROJECT_TIMESHEETS.APPROVED'));
    });
  }

  askReject(target: RejectTarget): void {
    this.rejectTarget.set(target);
    this.rejectOpen.set(true);
  }

  async reject(reason: string): Promise<void> {
    const target = this.rejectTarget();

    if (target === null || reason.trim() === '') {
      return;
    }

    await this.run(async () => {
      switch (target.kind) {
        case 'entry':
          await firstValueFrom(this.api.pmRejectEntry(target.entry.entry_id, reason));
          break;
        case 'period':
          await firstValueFrom(this.api.rejectPeriod(target.period.id, reason));
          break;
        case 'expense':
          await firstValueFrom(this.api.rejectExpenseReport(target.report.id, reason));
          break;
      }

      this.rejectOpen.set(false);
      this.message.success(this.i18n.translate('PROJECT_TIMESHEETS.REJECTED'));
    });
  }

  private toggled(current: ReadonlySet<string>, id: string, checked: boolean): ReadonlySet<string> {
    const next = new Set(current);

    if (checked) {
      next.add(id);
    } else {
      next.delete(id);
    }

    return next;
  }

  private async run(action: () => Promise<void>): Promise<void> {
    this.busy.set(true);

    try {
      await action();
      await this.load();
    } catch {
      this.message.error(this.i18n.translate('PROJECT_TIMESHEETS.ERROR_GENERIC'));
    } finally {
      this.busy.set(false);
    }
  }
}
