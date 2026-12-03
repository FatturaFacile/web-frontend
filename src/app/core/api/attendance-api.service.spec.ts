import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { environment } from '@env';
import { AttendanceApiService, filenameOfDisposition } from './attendance-api.service';

describe('AttendanceApiService', () => {
  let service: AttendanceApiService;
  let httpTesting: HttpTestingController;
  const base = `${environment.apiBaseUrl}/attendance`;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [AttendanceApiService, provideHttpClient(), provideHttpClientTesting()],
    });
    service = TestBed.inject(AttendanceApiService);
    httpTesting = TestBed.inject(HttpTestingController);
  });

  afterEach(() => {
    httpTesting.verify();
  });

  it('reads the status of the signed-in employee, or of another one for the personnel office', () => {
    service.getStatus().subscribe();
    expect(httpTesting.expectOne(`${base}/status`).request.method).toBe('GET');

    service.getStatus('e-1').subscribe();
    expect(
      httpTesting
        .expectOne((req) => req.url === `${base}/status`)
        .request.params.get('employee_id'),
    ).toBe('e-1');
  });

  it('posts a punch with the position read at the punch moment', () => {
    const payload = {
      event_type: 'clock_in' as const,
      work_mode: 'on_site_office' as const,
      latitude: 46.0,
      longitude: 8.95,
      accuracy_meters: 12,
    };

    service.clock(payload).subscribe();
    const request = httpTesting.expectOne(`${base}/clock`);

    expect(request.request.method).toBe('POST');
    expect(request.request.body).toEqual(payload);
    request.flush({ data: {} });
  });

  it('posts the simplified daily entry', () => {
    const payload = {
      work_date: '2026-03-02',
      duration_minutes: 480,
      work_mode: 'on_site_office' as const,
    };

    service.simplifiedDaily(payload).subscribe();

    expect(httpTesting.expectOne(`${base}/simplified-daily`).request.body).toEqual(payload);
  });

  it('loads a monthly grid with the year, the month and the optional employee', () => {
    service.getMonthlyTimesheet(2026, 3, 'e-1').subscribe();
    const request = httpTesting.expectOne((req) => req.url === `${base}/timesheets/monthly`);

    expect(request.request.params.get('year')).toBe('2026');
    expect(request.request.params.get('month')).toBe('3');
    expect(request.request.params.get('employee_id')).toBe('e-1');

    service.getMonthlyTimesheet(2026, 4).subscribe();
    const own = httpTesting.expectOne((req) => req.url === `${base}/timesheets/monthly`);
    expect(own.request.params.has('employee_id')).toBe(false);
  });

  it('reads the time bank of the signed-in employee through me', () => {
    service.getTimeBank().subscribe();

    expect(httpTesting.expectOne(`${base}/time-bank/me`).request.method).toBe('GET');
  });

  it('files, lists, approves and rejects corrections', () => {
    const payload = {
      work_date: '2026-03-02',
      requested_event_type: 'clock_out' as const,
      requested_timestamp: '2026-03-02T17:30',
      requested_work_mode: 'on_site_office' as const,
      reason_code: 'forgot_to_clock' as const,
    };

    service.requestCorrection(payload).subscribe();
    expect(httpTesting.expectOne(`${base}/corrections`).request.body).toEqual(payload);

    service.getCorrections({ status: 'pending' }).subscribe();
    expect(
      httpTesting
        .expectOne((req) => req.url === `${base}/corrections`)
        .request.params.get('status'),
    ).toBe('pending');

    service.approveCorrection('c-1').subscribe();
    expect(httpTesting.expectOne(`${base}/corrections/c-1/approve`).request.method).toBe('POST');

    service.rejectCorrection('c-2', 'Not plausible').subscribe();
    expect(httpTesting.expectOne(`${base}/corrections/c-2/reject`).request.body).toEqual({
      rejection_reason: 'Not plausible',
    });
  });

  it('loads the live presence with its filters and posts a manual punch with its reason', () => {
    service.getPresence('break', 'd-1').subscribe();
    const presence = httpTesting.expectOne((req) => req.url === `${base}/presence`);
    expect(presence.request.params.get('state')).toBe('break');
    expect(presence.request.params.get('department_id')).toBe('d-1');

    service.getPresence().subscribe();
    const unfiltered = httpTesting.expectOne((req) => req.url === `${base}/presence`);
    expect(unfiltered.request.params.has('state')).toBe(false);

    const payload = {
      employee_id: 'e-1',
      event_type: 'clock_in' as const,
      occurred_at: '2026-03-02T07:00:00.000Z',
      reason: 'Terminal was offline',
    };
    service.createManualEntry(payload).subscribe();
    const manual = httpTesting.expectOne(`${base}/manual-entry`);
    expect(manual.request.method).toBe('POST');
    expect(manual.request.body).toEqual(payload);
  });

  it('loads the approvals queue of a month and acknowledges a day with an optional note', () => {
    service.getApprovals(2026, 3, 'CH').subscribe();
    const request = httpTesting.expectOne((req) => req.url === `${base}/approvals`);
    expect(request.request.params.get('jurisdiction')).toBe('CH');

    service.validateDay('t-1', 'Checked').subscribe();
    expect(httpTesting.expectOne(`${base}/timesheets/t-1/validate`).request.body).toEqual({
      note: 'Checked',
    });

    service.validateDay('t-2').subscribe();
    expect(httpTesting.expectOne(`${base}/timesheets/t-2/validate`).request.body).toEqual({});
  });

  it('closes the month with the allocations of the overtime', () => {
    const payload = {
      year: 2026,
      month: 2,
      default_mode: 'time_bank_gleitzeit' as const,
      allocations: [{ employee_id: 'e-1', mode: 'payroll_payout' as const, approved_minutes: 60 }],
    };

    service.closeMonth(payload).subscribe();
    const request = httpTesting.expectOne(`${base}/timesheets/monthly-close`);

    expect(request.request.method).toBe('POST');
    expect(request.request.body).toEqual(payload);
  });

  it('manages the geofence sites and the kiosk token', () => {
    const site = {
      name: 'HQ',
      code: 'HQ-1',
      address: null,
      country_code: 'CH' as const,
      latitude: 46.0,
      longitude: 8.95,
      radius_meters: 150,
      allowed_wifi_ssids: ['office'],
      is_active: true,
    };

    service.createSite(site).subscribe();
    expect(httpTesting.expectOne(`${base}/geofence-sites`).request.method).toBe('POST');

    service.updateSite('s-1', site).subscribe();
    expect(httpTesting.expectOne(`${base}/geofence-sites/s-1`).request.method).toBe('PUT');

    service.deleteSite('s-1').subscribe();
    expect(httpTesting.expectOne(`${base}/geofence-sites/s-1`).request.method).toBe('DELETE');

    service.issueKioskToken('s-1').subscribe();
    const issued = httpTesting.expectOne(`${base}/geofence-sites/s-1/kiosk-token`);
    expect(issued.request.method).toBe('POST');

    service.revokeKioskToken('s-1').subscribe();
    const revoked = httpTesting.expectOne(`${base}/geofence-sites/s-1/kiosk-token`);
    expect(revoked.request.method).toBe('DELETE');
  });

  it('reads and saves the profile of an employee', () => {
    service.getProfiles({ jurisdiction: 'IT' }).subscribe();
    expect(
      httpTesting
        .expectOne((req) => req.url === `${base}/profiles`)
        .request.params.get('jurisdiction'),
    ).toBe('IT');

    service.getProfile('e-1').subscribe();
    expect(httpTesting.expectOne(`${base}/profiles/e-1`).request.method).toBe('GET');

    service.saveProfile('e-1', { weekly_contractual_minutes: 2400 }).subscribe();
    const saved = httpTesting.expectOne(`${base}/profiles/e-1`);
    expect(saved.request.method).toBe('PUT');
    expect(saved.request.body).toEqual({ weekly_contractual_minutes: 2400 });
  });

  it('downloads the audit as a blob and takes the file name from the answer', () => {
    let result: { blob: Blob; filename: string } | null = null;

    service
      .downloadAudit({ jurisdiction: 'CH', from: '2026-01-01', to: '2026-01-31', format: 'csv' })
      .subscribe((download) => (result = download));
    const request = httpTesting.expectOne((req) => req.url === `${base}/audit-export`);

    expect(request.request.responseType).toBe('blob');
    expect(request.request.params.get('format')).toBe('csv');
    expect(request.request.params.has('employee_id')).toBe(false);

    request.flush(new Blob(['a;b']), {
      headers: { 'Content-Disposition': 'attachment; filename="audit-ch.csv"' },
    });

    expect(result).not.toBeNull();
    expect((result as unknown as { filename: string }).filename).toBe('audit-ch.csv');
  });

  it('supports dedicated punch endpoints, GPS consent, and company settings', () => {
    service.clockIn({ work_mode: 'on_site_office' }).subscribe();
    expect(httpTesting.expectOne(`${base}/clock-in`).request.method).toBe('POST');

    service.breakStart().subscribe();
    expect(httpTesting.expectOne(`${base}/break-start`).request.method).toBe('POST');

    service.breakEnd().subscribe();
    expect(httpTesting.expectOne(`${base}/break-end`).request.method).toBe('POST');

    service.clockOut().subscribe();
    expect(httpTesting.expectOne(`${base}/clock-out`).request.method).toBe('POST');

    service.acceptGpsConsent().subscribe();
    const consent = httpTesting.expectOne(`${base}/gps-consent`);
    expect(consent.request.method).toBe('POST');
    expect(consent.request.body).toEqual({ accepted: true });

    service.getSettings().subscribe();
    expect(httpTesting.expectOne(`${base}/settings`).request.method).toBe('GET');

    service.updateSettings({ default_country_regime: 'IT', retention_lock_years: 5 }).subscribe();
    const updated = httpTesting.expectOne(`${base}/settings`);
    expect(updated.request.method).toBe('PUT');
    expect(updated.request.body).toEqual({
      default_country_regime: 'IT',
      retention_lock_years: 5,
    });
  });

  it('loads daily details, time bank ledger, manual adjustments, audit logs, and LUL/SECO exports', () => {
    service.getDailyDetails('2026-03-02', 'e-1').subscribe();
    const daily = httpTesting.expectOne((req) => req.url === `${base}/timesheets/daily/2026-03-02`);
    expect(daily.request.params.get('employee_id')).toBe('e-1');

    service.getTimeBankLedger('me', { bucket: 'gleitzeit', page: 2 }).subscribe();
    const ledger = httpTesting.expectOne((req) => req.url === `${base}/time-bank/me/ledger`);
    expect(ledger.request.params.get('bucket')).toBe('gleitzeit');
    expect(ledger.request.params.get('page')).toBe('2');

    service
      .adjustTimeBank('e-1', {
        bucket: 'gleitzeit',
        type: 'manual_adjustment',
        minutes_delta: 60,
        reason: 'Overtime credit',
      })
      .subscribe();
    const adjust = httpTesting.expectOne(`${base}/time-bank/e-1/adjustments`);
    expect(adjust.request.method).toBe('POST');

    service.getAuditLogs({ action: 'rectified' }).subscribe();
    const logs = httpTesting.expectOne((req) => req.url === `${base}/audit-logs`);
    expect(logs.request.params.get('action')).toBe('rectified');

    service.downloadLulExport({ month: '2026-03', format: 'pdf' }).subscribe();
    const lul = httpTesting.expectOne((req) => req.url === `${base}/exports/lul`);
    expect(lul.request.params.get('month')).toBe('2026-03');
    expect(lul.request.params.get('format')).toBe('pdf');
    expect(lul.request.responseType).toBe('blob');

    service.downloadSecoExport({ from: '2026-03-01', to: '2026-03-31', format: 'csv' }).subscribe();
    const seco = httpTesting.expectOne((req) => req.url === `${base}/exports/seco`);
    expect(seco.request.params.get('from')).toBe('2026-03-01');
    expect(seco.request.params.get('to')).toBe('2026-03-31');
    expect(seco.request.responseType).toBe('blob');
  });
});

describe('filenameOfDisposition', () => {
  it('reads a quoted, an unquoted and an extended file name', () => {
    expect(filenameOfDisposition('attachment; filename="a b.csv"', 'x')).toBe('a b.csv');
    expect(filenameOfDisposition('attachment; filename=a.json', 'x')).toBe('a.json');
    expect(filenameOfDisposition("attachment; filename*=UTF-8''r%C3%A9sum%C3%A9.pdf", 'x')).toBe(
      'résumé.pdf',
    );
  });

  it('falls back when the header is missing or has no name', () => {
    expect(filenameOfDisposition(null, 'fallback.csv')).toBe('fallback.csv');
    expect(filenameOfDisposition('attachment', 'fallback.csv')).toBe('fallback.csv');
  });
});
