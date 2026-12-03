import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { environment } from '@env';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { Employee360ApiService } from './employee-360-api.service';
import { StatusAction } from './employee-360.models';

const HR = `${environment.apiBaseUrl}/hr`;
const HSE = `${environment.apiBaseUrl}/hse`;

describe('Employee360ApiService', () => {
  let api: Employee360ApiService;
  let http: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({ providers: [provideHttpClient(), provideHttpClientTesting()] });
    api = TestBed.inject(Employee360ApiService);
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => http.verify());

  it('lists, creates, updates and deletes emergency contacts', () => {
    api.listContacts('e1').subscribe();
    http.expectOne({ method: 'GET', url: `${HR}/employees/e1/emergency-contacts` }).flush({ data: [] });

    api.createContact('e1', { name: 'Anna Rossi', phone: '+41 79 111 22 33' }).subscribe();
    expect(http.expectOne({ method: 'POST', url: `${HR}/employees/e1/emergency-contacts` }).request.body).toEqual({
      name: 'Anna Rossi',
      phone: '+41 79 111 22 33',
    });

    api.updateContact('e1', 'c1', { name: 'Anna', phone: '+41 79 111 22 33', priority: 2 }).subscribe();
    expect(http.expectOne({ method: 'PUT', url: `${HR}/employees/e1/emergency-contacts/c1` }).request.body).toMatchObject({ priority: 2 });

    api.deleteContact('e1', 'c1').subscribe();
    http.expectOne({ method: 'DELETE', url: `${HR}/employees/e1/emergency-contacts/c1` }).flush(null);
  });

  it('manages residence permits', () => {
    api.listPermits('e1').subscribe();
    http.expectOne({ method: 'GET', url: `${HR}/employees/e1/residence-permits` }).flush({ data: [] });

    api.createPermit('e1', { permit_type: 'eu_blue_card', issued_on: '2025-01-10', expires_on: '2027-01-09' }).subscribe();
    expect(http.expectOne({ method: 'POST', url: `${HR}/employees/e1/residence-permits` }).request.body).toMatchObject({ permit_type: 'eu_blue_card' });

    api.updatePermit('e1', 'p1', { permit_type: 'employment', renewal_requested: true, renewal_requested_on: '2026-11-01' }).subscribe();
    http.expectOne({ method: 'PUT', url: `${HR}/employees/e1/residence-permits/p1` });

    api.deletePermit('e1', 'p1').subscribe();
    http.expectOne({ method: 'DELETE', url: `${HR}/employees/e1/residence-permits/p1` });
  });

  it.each<[StatusAction, string]>([
    ['suspend', 'suspend'],
    ['reinstate', 'reinstate'],
    ['parental_start', 'parental-leave/start'],
    ['parental_end', 'parental-leave/end'],
  ])('posts the %s status action to %s', (action, path) => {
    api.changeStatus('e1', action, { effective_date: '2026-11-02', reason: 'Why' }).subscribe();

    const request = http.expectOne({ method: 'POST', url: `${HR}/employees/e1/${path}` });

    expect(request.request.body).toEqual({ effective_date: '2026-11-02', reason: 'Why' });
  });

  it('reads the versions of a document and uploads a new one as multipart without empty fields', () => {
    api.listDocumentVersions('d1').subscribe();
    http.expectOne({ method: 'GET', url: `${HR}/employee-documents/d1/versions` }).flush({ data: [] });

    const file = new File(['%PDF'], 'contract-v2.pdf', { type: 'application/pdf' });

    api.uploadDocumentVersion('d1', { file, title: 'Contract v2', issue_date: null, expiry_date: '2027-12-31' }).subscribe();

    const body = http.expectOne({ method: 'POST', url: `${HR}/employee-documents/d1/versions` }).request.body as FormData;

    expect(body.get('file')).toBeInstanceOf(File);
    expect(body.get('title')).toBe('Contract v2');
    expect(body.get('expiry_date')).toBe('2027-12-31');
    expect(body.has('issue_date')).toBe(false);
  });

  it('reads the time bank of a user and books adjustments and conversions', () => {
    api.timeBankBalance('u1').subscribe();
    expect(http.expectOne((r) => r.url === `${HR}/time-bank/balance`).request.params.get('employee_id')).toBe('u1');

    api.timeBankLedger('u1', { from: '2026-01-01', to: '2026-12-31' }).subscribe();
    const ledger = http.expectOne((r) => r.url === `${HR}/time-bank/ledger`);

    expect(ledger.request.params.get('employee_id')).toBe('u1');
    expect(ledger.request.params.get('from')).toBe('2026-01-01');
    expect(ledger.request.params.get('to')).toBe('2026-12-31');

    api.adjustTimeBank({ employee_id: 'u1', minutes: -30, reason: 'Correction' }).subscribe();
    expect(http.expectOne({ method: 'POST', url: `${HR}/time-bank/adjustments` }).request.body).toEqual({
      employee_id: 'u1',
      minutes: -30,
      reason: 'Correction',
    });

    api.convertOvertime('u1', '2026-11').subscribe();
    expect(http.expectOne({ method: 'POST', url: `${HR}/time-bank/conversions` }).request.body).toEqual({ employee_id: 'u1', month: '2026-11' });
  });

  it('reads the safety data of an employee', () => {
    api.appointments('e1').subscribe();
    api.certificates('e1').subscribe();
    api.medicalVisits('e1').subscribe();

    for (const path of ['appointments', 'certificates', 'medical-visits']) {
      expect(http.expectOne((r) => r.url === `${HSE}/${path}`).request.params.get('employee_id')).toBe('e1');
    }
  });
});
