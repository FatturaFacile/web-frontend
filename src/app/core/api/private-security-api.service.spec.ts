import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { environment } from '@env';
import { Observable } from 'rxjs';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { PrivateSecurityApiService } from './private-security-api.service';

describe('PrivateSecurityApiService', () => {
  let service: PrivateSecurityApiService;
  let httpTesting: HttpTestingController;
  const base = `${environment.apiBaseUrl}/private-security`;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [PrivateSecurityApiService, provideHttpClient(), provideHttpClientTesting()],
    });
    service = TestBed.inject(PrivateSecurityApiService);
    httpTesting = TestBed.inject(HttpTestingController);
  });

  afterEach(() => {
    httpTesting.verify();
  });

  const guard = {
    badge_number: 'G-1',
    full_name: 'Marco Rossi',
    qualification: 'armed_gpg',
    jurisdiction_profile: 'IT_DM_269_2010',
  } as never;

  const cases: [string, string, string, () => Observable<unknown>][] = [
    ['getDashboard', 'GET', 'dashboard', () => service.getDashboard()],
    ['getComplianceMatrix', 'GET', 'compliance-matrix', () => service.getComplianceMatrix()],
    ['listAlerts', 'GET', 'alerts', () => service.listAlerts()],
    [
      'acknowledgeAlert',
      'POST',
      'alerts/a1/acknowledge',
      () => service.acknowledgeAlert('a1', 'done'),
    ],
    ['listGuards', 'GET', 'security-guards', () => service.listGuards()],
    ['getGuard', 'GET', 'security-guards/g1', () => service.getGuard('g1')],
    ['createGuard', 'POST', 'security-guards', () => service.saveGuard(guard)],
    ['updateGuard', 'PUT', 'security-guards/g1', () => service.saveGuard(guard, 'g1')],
    ['deleteGuard', 'DELETE', 'security-guards/g1', () => service.deleteGuard('g1')],
    [
      'deleteLicense',
      'DELETE',
      'security-guards/g1/firearm-licenses/l1',
      () => service.deleteLicense('g1', 'l1'),
    ],
    ['listSites', 'GET', 'sites', () => service.listSites()],
    [
      'createSite',
      'POST',
      'sites',
      () => service.saveSite({ site_code: 'S1', name: 'Site' } as never),
    ],
    [
      'updateSite',
      'PUT',
      'sites/s1',
      () => service.saveSite({ site_code: 'S1', name: 'Site' } as never, 's1'),
    ],
    ['listShifts', 'GET', 'guard-shifts', () => service.listShifts()],
    ['deleteShift', 'DELETE', 'guard-shifts/h1', () => service.deleteShift('h1')],
    ['triggerManDown', 'POST', 'guard-shifts/h1/man-down', () => service.triggerManDown('h1')],
    [
      'acknowledgeManDown',
      'POST',
      'guard-shifts/h1/man-down/acknowledge',
      () => service.acknowledgeManDown('h1', null),
    ],
    [
      'getPatrolProgress',
      'GET',
      'guard-shifts/h1/patrol-progress',
      () => service.getPatrolProgress('h1'),
    ],
    ['listTours', 'GET', 'patrol-tours', () => service.listTours()],
    ['getTour', 'GET', 'patrol-tours/t1', () => service.getTour('t1')],
    ['deleteTour', 'DELETE', 'patrol-tours/t1', () => service.deleteTour('t1')],
    ['listScans', 'GET', 'patrol-scans', () => service.listScans()],
    [
      'recordScans',
      'POST',
      'patrol-scans',
      () =>
        service.recordScans([
          {
            guard_shift_schedule_id: 'h1',
            scanned_nfc_uid: 'NFC-1',
            scanned_at: '2027-01-19T22:00:00Z',
          } as never,
        ]),
    ],
    [
      'evaluateMissedCheckpoints',
      'POST',
      'patrol-tours/evaluate-missed',
      () => service.evaluateMissedCheckpoints(),
    ],
    ['listAlarms', 'GET', 'alarm-interventions', () => service.listAlarms()],
    ['getAlarm', 'GET', 'alarm-interventions/m1', () => service.getAlarm('m1')],
    ['arriveAlarm', 'POST', 'alarm-interventions/m1/arrive', () => service.arriveAlarm('m1')],
    [
      'signAlarm',
      'POST',
      'alarm-interventions/m1/sign',
      () => service.signAlarm('m1', 'data:image/png;base64,AA', 'Mario'),
    ],
    ['listContracts', 'GET', 'vigilance-contracts', () => service.listContracts()],
    ['deleteContract', 'DELETE', 'vigilance-contracts/c1', () => service.deleteContract('c1')],
    [
      'previewBilling',
      'POST',
      'billing/preview',
      () => service.previewBilling({ year: 2027, month: 1 } as never),
    ],
    [
      'generateBilling',
      'POST',
      'billing/generate',
      () => service.generateBilling({ year: 2027, month: 1 } as never),
    ],
  ];

  it.each(cases)('%s calls %s %s', (_name, method, path, call) => {
    call().subscribe();

    const request = httpTesting.expectOne((candidate) => candidate.url === `${base}/${path}`);

    expect(request.request.method).toBe(method);
    request.flush({ success: true, message: 'ok', data: null });
  });

  it('sends the filters as query parameters', () => {
    service.listGuards({ search: 'ros', is_active: true } as never).subscribe();

    const request = httpTesting.expectOne(
      (candidate) => candidate.url === `${base}/security-guards`,
    );

    expect(request.request.params.get('search')).toBe('ros');
    request.flush({ success: true, message: 'ok', data: [] });
  });

  it('sends the batch of scans in a scans envelope', () => {
    service
      .recordScans([
        { guard_shift_schedule_id: 'h1', scanned_nfc_uid: 'NFC-1', scanned_at: 'x' } as never,
      ])
      .subscribe();

    const request = httpTesting.expectOne(`${base}/patrol-scans`);

    expect((request.request.body as { scans: unknown[] }).scans).toHaveLength(1);
    request.flush({ success: true, message: 'ok', data: [] });
  });

  it('sends the signature and the name of the signer', () => {
    service.signAlarm('m1', 'data:image/png;base64,AA', 'Mario').subscribe();

    const request = httpTesting.expectOne(`${base}/alarm-interventions/m1/sign`);

    expect(request.request.body).toEqual({
      customer_signature_data: 'data:image/png;base64,AA',
      customer_signer_name: 'Mario',
    });
    request.flush({ success: true, message: 'ok', data: null });
  });
});
