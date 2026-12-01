import { HttpClient } from '@angular/common/http';
import { inject, Service } from '@angular/core';
import { environment } from '@env';
import { Observable } from 'rxjs';
import { toHttpParams } from '../../../core/http/laravel-http.utils';
import {
  ActiveTimer,
  ApprovalInbox,
  ApprovedCount,
  Envelope,
  ExpenseItem,
  ExpenseReport,
  ExpenseReportFilters,
  ExpenseReportPayload,
  InboxScope,
  MatrixSavePayload,
  PageMeta,
  Reconciliation,
  StartTimerPayload,
  SubmitPayload,
  TimerStopResult,
  TimesheetOptions,
  TimesheetPeriod,
  WeeklyMatrix,
} from './timesheets.models';

/** HTTP access to the project timesheet, timer, approval and expense report endpoints of the projects API (Mod 080). */
@Service()
export class TimesheetsApiService {
  private readonly http = inject(HttpClient);
  private readonly base = `${environment.apiBaseUrl}/projects`;
  private readonly sheets = `${this.base}/timesheets`;
  private readonly reports = `${this.base}/expenses/reports`;

  options(): Observable<Envelope<TimesheetOptions>> {
    return this.http.get<Envelope<TimesheetOptions>>(`${this.sheets}/options`);
  }

  /* Weekly matrix. */

  matrix(week: string, employeeId?: string | null): Observable<Envelope<WeeklyMatrix>> {
    return this.http.get<Envelope<WeeklyMatrix>>(`${this.sheets}/matrix`, {
      params: toHttpParams({ week, employee_id: employeeId }),
    });
  }

  saveMatrix(payload: MatrixSavePayload): Observable<Envelope<WeeklyMatrix>> {
    return this.http.put<Envelope<WeeklyMatrix>>(`${this.sheets}/matrix`, payload);
  }

  copyPreviousWeek(weekIso: string, includeHours: boolean): Observable<Envelope<WeeklyMatrix>> {
    return this.http.post<Envelope<WeeklyMatrix>>(`${this.sheets}/matrix/copy-previous`, {
      week_iso: weekIso,
      include_hours: includeHours,
    });
  }

  submitWeek(payload: SubmitPayload): Observable<Envelope<{ period: TimesheetPeriod }>> {
    return this.http.post<Envelope<{ period: TimesheetPeriod }>>(
      `${this.sheets}/periods/submit`,
      payload,
    );
  }

  reconciliation(
    from: string,
    to: string,
    employeeId?: string | null,
  ): Observable<Envelope<Reconciliation>> {
    return this.http.get<Envelope<Reconciliation>>(`${this.sheets}/reconciliation`, {
      params: toHttpParams({ from, to, employee_id: employeeId }),
    });
  }

  /* Timer. */

  timer(): Observable<Envelope<ActiveTimer | null>> {
    return this.http.get<Envelope<ActiveTimer | null>>(`${this.sheets}/timer`);
  }

  startTimer(payload: StartTimerPayload): Observable<Envelope<ActiveTimer>> {
    return this.http.post<Envelope<ActiveTimer>>(`${this.sheets}/timer/start`, payload);
  }

  pauseTimer(): Observable<Envelope<ActiveTimer>> {
    return this.http.post<Envelope<ActiveTimer>>(`${this.sheets}/timer/pause`, {});
  }

  resumeTimer(): Observable<Envelope<ActiveTimer>> {
    return this.http.post<Envelope<ActiveTimer>>(`${this.sheets}/timer/resume`, {});
  }

  stopTimer(description?: string | null): Observable<Envelope<TimerStopResult>> {
    return this.http.post<Envelope<TimerStopResult>>(`${this.sheets}/timer/stop`, {
      description: description ?? null,
    });
  }

  discardTimer(): Observable<unknown> {
    return this.http.delete(`${this.sheets}/timer`);
  }

  /* Approvals. */

  inbox(scope: InboxScope = 'all'): Observable<Envelope<ApprovalInbox>> {
    return this.http.get<Envelope<ApprovalInbox>>(`${this.sheets}/approvals/inbox`, {
      params: toHttpParams({ scope }),
    });
  }

  approvePeriods(periodIds: string[]): Observable<Envelope<ApprovedCount>> {
    return this.http.post<Envelope<ApprovedCount>>(`${this.sheets}/periods/approve`, {
      period_ids: periodIds,
    });
  }

  approvePeriod(id: string): Observable<Envelope<{ period: TimesheetPeriod }>> {
    return this.http.post<Envelope<{ period: TimesheetPeriod }>>(
      `${this.sheets}/periods/${id}/approve`,
      {},
    );
  }

  rejectPeriod(id: string, reason: string): Observable<Envelope<{ period: TimesheetPeriod }>> {
    return this.http.post<Envelope<{ period: TimesheetPeriod }>>(
      `${this.sheets}/periods/${id}/reject`,
      { reason },
    );
  }

  pmApproveEntries(entryIds: string[]): Observable<Envelope<ApprovedCount>> {
    return this.http.post<Envelope<ApprovedCount>>(`${this.sheets}/entries/pm-approve`, {
      entry_ids: entryIds,
    });
  }

  pmApproveEntry(id: string): Observable<unknown> {
    return this.http.post(`${this.sheets}/entries/${id}/pm-approve`, {});
  }

  pmRejectEntry(id: string, reason: string): Observable<unknown> {
    return this.http.post(`${this.sheets}/entries/${id}/pm-reject`, { reason });
  }

  /* Expense reports. */

  expenseReports(
    filters: ExpenseReportFilters = {},
  ): Observable<Envelope<ExpenseReport[], PageMeta>> {
    return this.http.get<Envelope<ExpenseReport[], PageMeta>>(this.reports, {
      params: toHttpParams({
        status: filters.status,
        mine: filters.mine ? 1 : undefined,
        page: filters.page,
      }),
    });
  }

  expenseReport(id: string): Observable<Envelope<ExpenseReport>> {
    return this.http.get<Envelope<ExpenseReport>>(`${this.reports}/${id}`);
  }

  createExpenseReport(payload: ExpenseReportPayload): Observable<Envelope<ExpenseReport>> {
    return this.http.post<Envelope<ExpenseReport>>(this.reports, payload);
  }

  updateExpenseReport(
    id: string,
    payload: ExpenseReportPayload,
  ): Observable<Envelope<ExpenseReport>> {
    return this.http.put<Envelope<ExpenseReport>>(`${this.reports}/${id}`, payload);
  }

  deleteExpenseReport(id: string): Observable<unknown> {
    return this.http.delete(`${this.reports}/${id}`);
  }

  uploadReceipt(reportId: string, itemId: string, file: File): Observable<Envelope<ExpenseItem>> {
    const body = new FormData();
    body.append('receipt', file);

    return this.http.post<Envelope<ExpenseItem>>(
      `${this.reports}/${reportId}/items/${itemId}/receipt`,
      body,
    );
  }

  receipt(reportId: string, itemId: string): Observable<Blob> {
    return this.http.get(`${this.reports}/${reportId}/items/${itemId}/receipt`, {
      responseType: 'blob',
    });
  }

  submitExpenseReport(id: string): Observable<Envelope<ExpenseReport>> {
    return this.http.post<Envelope<ExpenseReport>>(`${this.reports}/${id}/submit`, {});
  }

  approveExpenseReport(id: string): Observable<Envelope<ExpenseReport>> {
    return this.http.post<Envelope<ExpenseReport>>(`${this.reports}/${id}/approve`, {});
  }

  rejectExpenseReport(id: string, reason: string): Observable<Envelope<ExpenseReport>> {
    return this.http.post<Envelope<ExpenseReport>>(`${this.reports}/${id}/reject`, { reason });
  }

  markExpenseReportPaid(id: string): Observable<Envelope<ExpenseReport>> {
    return this.http.post<Envelope<ExpenseReport>>(`${this.reports}/${id}/mark-paid`, {});
  }
}
