import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { environment } from '@env';
import { FrontierCrossBorderApiService } from '@core';

const ok = { success: true, message: '', data: {} };

describe('FrontierCrossBorderApiService', () => {
  let service: FrontierCrossBorderApiService;
  let httpMock: HttpTestingController;
  const base = environment.apiBaseUrl;
  const workers = `${base}/frontier-workers`;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [FrontierCrossBorderApiService, provideHttpClient(), provideHttpClientTesting()],
    });
    service = TestBed.inject(FrontierCrossBorderApiService);
    httpMock = TestBed.inject(HttpTestingController);
  });

  afterEach(() => httpMock.verify());

  it('reads and saves the frontier profile of an employee', () => {
    service.getProfile('e1', 2026).subscribe();
    const get = httpMock.expectOne((r) => r.url === `${base}/employees/e1/frontier-profile`);
    expect(get.request.method).toBe('GET');
    expect(get.request.params.get('year')).toBe('2026');
    get.flush(ok);

    service.saveProfile('e1', { regime: 'new', returns_daily: true }).subscribe();
    const put = httpMock.expectOne(`${base}/employees/e1/frontier-profile`);
    expect(put.request.method).toBe('PUT');
    expect(put.request.body).toEqual({ regime: 'new', returns_daily: true });
    put.flush(ok);
  });

  it('lists and creates border municipalities', () => {
    service.getMunicipalities('como').subscribe();
    const list = httpMock.expectOne((r) => r.url === `${workers}/border-municipalities`);
    expect(list.request.params.get('search')).toBe('como');
    list.flush({ ...ok, data: [] });

    service.createMunicipality({ istat_code: '013075', name: 'Como', province: 'CO', in_border_zone: true }).subscribe();
    const post = httpMock.expectOne(`${workers}/border-municipalities`);
    expect(post.request.method).toBe('POST');
    post.flush(ok);
  });

  it('loads the telework dashboard and the logs of an employee', () => {
    service.getTeleworkDashboard(2026).subscribe();
    const dashboard = httpMock.expectOne((r) => r.url === `${workers}/telework-dashboard`);
    expect(dashboard.request.params.get('year')).toBe('2026');
    dashboard.flush(ok);

    service.getTeleworkLogs('e1', 2026).subscribe();
    httpMock.expectOne((r) => r.url === `${workers}/e1/telework-logs`).flush(ok);

    service.saveTeleworkLogs('e1', 2026, [{ work_date: '2026-03-02', location: 'italy_remote' }]).subscribe();
    const put = httpMock.expectOne(`${workers}/e1/telework-logs`);
    expect(put.request.method).toBe('PUT');
    expect(put.request.body).toEqual({ year: 2026, logs: [{ work_date: '2026-03-02', location: 'italy_remote' }] });
    put.flush(ok);
  });

  it('validates telework requests and sends HR notices', () => {
    service.validateTeleworkRequest('e1', { start_date: '2026-03-02', end_date: '2026-03-06' }).subscribe();
    const validate = httpMock.expectOne(`${workers}/e1/telework-requests/validate`);
    expect(validate.request.method).toBe('POST');
    validate.flush(ok);

    service.importAttendance('e1', 2026).subscribe();
    const attendance = httpMock.expectOne((r) => r.url === `${workers}/e1/telework-logs/import-attendance`);
    expect(attendance.request.method).toBe('POST');
    expect(attendance.request.params.get('year')).toBe('2026');
    attendance.flush(ok);

    service.sendTeleworkNotice('e1', 2026, 'hello').subscribe();
    const notice = httpMock.expectOne(`${workers}/e1/telework-notices`);
    expect(notice.request.body).toEqual({ year: 2026, message: 'hello' });
    notice.flush(ok);
  });

  it('reads the cross-border breakdown of a payslip', () => {
    service.getBreakdown('e1', 'p1', 0.95).subscribe();
    const req = httpMock.expectOne((r) => r.url === `${workers}/e1/payslips/p1/cross-border-breakdown`);
    expect(req.request.params.get('exchange_rate')).toBe('0.95');
    req.flush(ok);
  });

  it('reads, freezes, downloads and simulates the Art. 165 statement', () => {
    service.getStatement('e1', { year: 2026, exchange_rate: 0.95 }).subscribe();
    const get = httpMock.expectOne((r) => r.url === `${workers}/e1/tax-statement-art165`);
    expect(get.request.params.get('exchange_rate')).toBe('0.95');
    get.flush(ok);

    service.saveStatement('e1', { year: 2026 }).subscribe();
    const post = httpMock.expectOne(`${workers}/e1/tax-statement-art165`);
    expect(post.request.method).toBe('POST');
    post.flush(ok);

    service.statementPdf('e1', { year: 2026 }).subscribe();
    const pdf = httpMock.expectOne((r) => r.url === `${workers}/e1/tax-statement-art165/pdf`);
    expect(pdf.request.responseType).toBe('blob');
    pdf.flush(new Blob(['pdf']));

    const payload = { year: 2026, gross_income_chf: 80000, social_contributions_chf: 6000, swiss_tax_paid_chf: 5000, exchange_rate: 0.95 };
    service.simulateArt165(payload).subscribe();
    const sim = httpMock.expectOne(`${workers}/tax-simulations/art165`);
    expect(sim.request.body).toEqual(payload);
    sim.flush(ok);
  });

  it('reads the certificates and exports', () => {
    service.getSalaryCertificate('e1', 2026).subscribe();
    httpMock.expectOne((r) => r.url === `${workers}/e1/salary-certificate`).flush(ok);

    service.salaryCertificatePdf('e1', 2026).subscribe();
    const certPdf = httpMock.expectOne((r) => r.url === `${workers}/e1/salary-certificate/pdf`);
    expect(certPdf.request.responseType).toBe('blob');
    certPdf.flush(new Blob());

    service.getAttendanceAttestation('e1', 2026).subscribe();
    httpMock.expectOne((r) => r.url === `${workers}/e1/attendance-attestation`).flush(ok);

    service.attendanceAttestationPdf('e1', 2026).subscribe();
    httpMock.expectOne((r) => r.url === `${workers}/e1/attendance-attestation/pdf`).flush(new Blob());

    service.getMunicipalCompensation(2026).subscribe();
    httpMock.expectOne((r) => r.url === `${workers}/municipal-compensation`).flush(ok);

    service.municipalCompensationExport(2026).subscribe();
    const csv = httpMock.expectOne((r) => r.url === `${workers}/municipal-compensation-export`);
    expect(csv.request.responseType).toBe('blob');
    csv.flush(new Blob());
  });
});
