import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { environment } from '@env';
import { TimesheetsApiService } from './timesheets-api.service';

describe('TimesheetsApiService', () => {
  let service: TimesheetsApiService;
  let http: HttpTestingController;
  const base = `${environment.apiBaseUrl}/projects`;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting()],
    });
    service = TestBed.inject(TimesheetsApiService);
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => http.verify());

  it('reads the matrix of a week, with the employee only when given', () => {
    service.matrix('2026-W49').subscribe();
    service.matrix('2026-W49', 'u1').subscribe();
    const requests = http.match((request) => request.url === `${base}/timesheets/matrix`);

    expect(requests[0].request.params.get('week')).toBe('2026-W49');
    expect(requests[0].request.params.has('employee_id')).toBe(false);
    expect(requests[1].request.params.get('employee_id')).toBe('u1');
    requests.forEach((request) => request.flush({ data: {} }));
  });

  it('saves the grid, copies the previous week and submits the week', () => {
    service.saveMatrix({ week_iso: '2026-W49', rows: [] }).subscribe();
    service.copyPreviousWeek('2026-W49', true).subscribe();
    service
      .submitWeek({
        week_iso: '2026-W49',
        acknowledge_discrepancy: true,
        discrepancy_note: 'client onsite',
      })
      .subscribe();

    const save = http.expectOne(`${base}/timesheets/matrix`);
    expect(save.request.method).toBe('PUT');
    expect(save.request.body).toEqual({ week_iso: '2026-W49', rows: [] });
    save.flush({ data: {} });

    const copy = http.expectOne(`${base}/timesheets/matrix/copy-previous`);
    expect(copy.request.body).toEqual({ week_iso: '2026-W49', include_hours: true });
    copy.flush({ data: {} });

    const submit = http.expectOne(`${base}/timesheets/periods/submit`);
    expect(submit.request.body).toEqual({
      week_iso: '2026-W49',
      acknowledge_discrepancy: true,
      discrepancy_note: 'client onsite',
    });
    submit.flush({ data: {} });
  });

  it('drives the timer', () => {
    service.timer().subscribe();
    service
      .startTimer({ project_id: 'p1', activity_type_code: 'DEV', is_billable: true })
      .subscribe();
    service.pauseTimer().subscribe();
    service.resumeTimer().subscribe();
    service.stopTimer('done').subscribe();
    service.discardTimer().subscribe();

    http.expectOne({ method: 'GET', url: `${base}/timesheets/timer` }).flush({ data: null });
    http.expectOne(`${base}/timesheets/timer/start`).flush({ data: {} });
    http.expectOne(`${base}/timesheets/timer/pause`).flush({ data: {} });
    http.expectOne(`${base}/timesheets/timer/resume`).flush({ data: {} });
    const stop = http.expectOne(`${base}/timesheets/timer/stop`);
    expect(stop.request.body).toEqual({ description: 'done' });
    stop.flush({ data: {} });
    http.expectOne({ method: 'DELETE', url: `${base}/timesheets/timer` }).flush(null);
  });

  it('approves and rejects periods and entries', () => {
    service.approvePeriods(['a', 'b']).subscribe();
    service.rejectPeriod('a', 'wrong project').subscribe();
    service.pmApproveEntries(['e1']).subscribe();
    service.pmRejectEntry('e1', 'not billable').subscribe();

    expect(http.expectOne(`${base}/timesheets/periods/approve`).request.body).toEqual({
      period_ids: ['a', 'b'],
    });
    expect(http.expectOne(`${base}/timesheets/periods/a/reject`).request.body).toEqual({
      reason: 'wrong project',
    });
    expect(http.expectOne(`${base}/timesheets/entries/pm-approve`).request.body).toEqual({
      entry_ids: ['e1'],
    });
    expect(http.expectOne(`${base}/timesheets/entries/e1/pm-reject`).request.body).toEqual({
      reason: 'not billable',
    });
    http.match(() => true).forEach((request) => request.flush({ data: {} }));
  });

  it('asks the inbox for a scope', () => {
    service.inbox('pm').subscribe();
    const request = http.expectOne(
      (candidate) => candidate.url === `${base}/timesheets/approvals/inbox`,
    );

    expect(request.request.params.get('scope')).toBe('pm');
    request.flush({ data: {} });
  });

  it('lists the expense reports with the filters', () => {
    service.expenseReports({ status: 'Submitted', mine: true }).subscribe();
    const request = http.expectOne((candidate) => candidate.url === `${base}/expenses/reports`);

    expect(request.request.params.get('status')).toBe('Submitted');
    expect(request.request.params.get('mine')).toBe('1');
    request.flush({ data: [] });
  });

  it('uploads a receipt as multipart and downloads it as a blob', () => {
    const file = new File(['x'], 'receipt.png', { type: 'image/png' });

    service.uploadReceipt('r1', 'i1', file).subscribe();
    service.receipt('r1', 'i1').subscribe();

    const upload = http.expectOne({
      method: 'POST',
      url: `${base}/expenses/reports/r1/items/i1/receipt`,
    });
    expect(upload.request.method).toBe('POST');
    expect(upload.request.body instanceof FormData).toBe(true);
    expect((upload.request.body as FormData).get('receipt')).toBeInstanceOf(File);
    upload.flush({ data: {} });

    const download = http.expectOne({
      method: 'GET',
      url: `${base}/expenses/reports/r1/items/i1/receipt`,
    });
    expect(download.request.responseType).toBe('blob');
    download.flush(new Blob(['x']));
  });

  it('runs the expense workflow', () => {
    service.submitExpenseReport('r1').subscribe();
    service.approveExpenseReport('r1').subscribe();
    service.rejectExpenseReport('r1', 'no receipt').subscribe();
    service.markExpenseReportPaid('r1').subscribe();

    http.expectOne(`${base}/expenses/reports/r1/submit`).flush({ data: {} });
    http.expectOne(`${base}/expenses/reports/r1/approve`).flush({ data: {} });
    expect(http.expectOne(`${base}/expenses/reports/r1/reject`).request.body).toEqual({
      reason: 'no receipt',
    });
    http.expectOne(`${base}/expenses/reports/r1/mark-paid`).flush({ data: {} });
  });
});
