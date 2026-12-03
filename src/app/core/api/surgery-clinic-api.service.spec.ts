import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { environment } from '@env';
import { Observable } from 'rxjs';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { SurgeryClinicApiService } from './surgery-clinic-api.service';

describe('SurgeryClinicApiService', () => {
  let service: SurgeryClinicApiService;
  let httpTesting: HttpTestingController;
  const base = `${environment.apiBaseUrl}/surgery-clinic`;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [SurgeryClinicApiService, provideHttpClient(), provideHttpClientTesting()],
    });
    service = TestBed.inject(SurgeryClinicApiService);
    httpTesting = TestBed.inject(HttpTestingController);
  });

  afterEach(() => {
    httpTesting.verify();
  });

  const booking = {
    operating_room_id: 'r1',
    recovery_room_id: null,
    lead_surgeon_id: 's1',
    assistant_surgeon_id: null,
    anesthesiologist_id: 's2',
    scrub_nurse_id: 's3',
    sterile_instrument_kit_id: null,
    surgery_start_at: '2028-03-01T08:00:00Z',
    duration_minutes: 60,
  };

  const cases: [string, string, string, () => Observable<unknown>][] = [
    ['getDictionary', 'GET', 'dictionary', () => service.getDictionary()],
    ['getDoctorDictionary', 'GET', 'doctor-portal/dictionary', () => service.getDoctorDictionary()],
    ['getDashboard', 'GET', 'dashboard', () => service.getDashboard()],
    ['getBoard', 'GET', 'board', () => service.getBoard('2028-03-01')],
    ['listMaster', 'GET', 'master/rooms', () => service.listMaster('rooms')],
    [
      'createMaster',
      'POST',
      'master/staff',
      () => service.saveMaster('staff', { name: 'Dr. Bianchi' }),
    ],
    [
      'updateMaster',
      'PUT',
      'master/staff/m1',
      () => service.saveMaster('staff', { name: 'Dr. Bianchi' }, 'm1'),
    ],
    ['deleteMaster', 'DELETE', 'master/kits/k1', () => service.deleteMaster('kits', 'k1')],
    [
      'sterilizeKit',
      'POST',
      'kits/k1/sterilize',
      () => service.sterilizeKit('k1', { autoclave_ref: 'AC-1' }),
    ],
    ['listKitCycles', 'GET', 'kits/k1/cycles', () => service.listKitCycles('k1')],
    [
      'listProcedures',
      'GET',
      'procedures',
      () => service.listProcedures({ status: 'scheduled', q: 'knee' }),
    ],
    ['getProcedure', 'GET', 'procedures/p1', () => service.getProcedure('p1')],
    [
      'scheduleProcedure',
      'POST',
      'procedures',
      () => service.scheduleProcedure({ ...booking, patient_name: 'A', procedure_name: 'Knee' }),
    ],
    [
      'checkAvailability',
      'POST',
      'procedures/availability',
      () => service.checkAvailability(booking),
    ],
    [
      'rescheduleProcedure',
      'PUT',
      'procedures/p1',
      () => service.rescheduleProcedure('p1', booking),
    ],
    [
      'cancelProcedure',
      'POST',
      'procedures/p1/cancel',
      () => service.cancelProcedure('p1', 'patient ill'),
    ],
    [
      'advanceProcedure',
      'POST',
      'procedures/p1/advance',
      () => service.advanceProcedure('p1', 'in_surgery'),
    ],
    [
      'recordCounts',
      'POST',
      'procedures/p1/counts',
      () => service.recordCounts('p1', { stage: 'initial', gauze_count: 10, instrument_count: 30 }),
    ],
    [
      'saveAnesthesia',
      'PUT',
      'procedures/p1/anesthesia',
      () => service.saveAnesthesia('p1', { asa_class: 2 }),
    ],
    ['getChecklists', 'GET', 'procedures/p1/checklists', () => service.getChecklists('p1')],
    [
      'completeChecklist',
      'POST',
      'procedures/p1/checklists/sign_in/complete',
      () => service.completeChecklist('p1', 'sign_in', [{ key: 'a', checked: true }]),
    ],
    ['listImplants', 'GET', 'procedures/p1/implants', () => service.listImplants('p1')],
    [
      'logImplant',
      'POST',
      'procedures/p1/implants',
      () => service.logImplant('p1', { udi_barcode: '(01)04012345678901(10)L1' }),
    ],
    ['listDrugs', 'GET', 'procedures/p1/drugs', () => service.listDrugs('p1')],
    [
      'logDrug',
      'POST',
      'procedures/p1/drugs',
      () =>
        service.logDrug('p1', {
          drug_name: 'Fentanyl',
          quantity: 0.1,
          route: 'iv',
          administered_by_id: 's2',
          is_narcotic: true,
          witness_id: 's3',
        }),
    ],
    ['getNarcoticsRegister', 'GET', 'narcotics-register', () => service.getNarcoticsRegister()],
    ['getBillingProfile', 'GET', 'billing/profile', () => service.getBillingProfile()],
    [
      'saveBillingProfile',
      'PUT',
      'billing/profile',
      () =>
        service.saveBillingProfile({
          zsr_number: 'K123456',
          gln: '7601000000000',
          canton: 'TI',
          structure_code: null,
        }),
    ],
    ['listClaims', 'GET', 'procedures/p1/claims', () => service.listClaims('p1')],
    [
      'previewBilling',
      'POST',
      'procedures/p1/billing/preview',
      () => service.previewBilling('p1', [{ convention_code: 'LAMAL' }]),
    ],
    [
      'splitBilling',
      'POST',
      'procedures/p1/billing/split',
      () => service.splitBilling('p1', [{ convention_code: 'LAMAL' }]),
    ],
    [
      'invoiceClaims',
      'POST',
      'procedures/p1/billing/invoice',
      () => service.invoiceClaims('p1', { '1': 'c1' }),
    ],
    [
      'exportFlow',
      'POST',
      'procedures/p1/billing/export',
      () => service.exportFlow('p1', 'medidata'),
    ],
    ['downloadPayload', 'GET', 'claims/cl1/payload', () => service.downloadPayload('cl1')],
    ['listFeeSplits', 'GET', 'fees/splits', () => service.listFeeSplits({ status: 'accrued' })],
    ['getFeeOverview', 'GET', 'fees/overview', () => service.getFeeOverview()],
    ['calculateFees', 'POST', 'procedures/p1/fees/calculate', () => service.calculateFees('p1')],
    ['reconcileFees', 'POST', 'fees/reconcile', () => service.reconcileFees()],
    ['settleFees', 'POST', 'fees/settle/s1', () => service.settleFees('s1')],
    ['listSettlements', 'GET', 'fees/settlements', () => service.listSettlements()],
    ['getDoctorPortal', 'GET', 'doctor-portal', () => service.getDoctorPortal()],
  ];

  it.each(cases)('%s calls %s %s', (_name, method, path, call) => {
    call().subscribe();
    const request = httpTesting.expectOne((candidate) => candidate.url === `${base}/${path}`);

    expect(request.request.method).toBe(method);
    request.flush(
      request.request.responseType === 'blob'
        ? new Blob()
        : { success: true, message: 'ok', data: [] },
    );
  });

  it('sends the filters of the procedure list as query parameters', () => {
    service.listProcedures({ status: 'scheduled', q: 'knee' }).subscribe();
    const request = httpTesting.expectOne((candidate) => candidate.url === `${base}/procedures`);

    expect(request.request.params.get('status')).toBe('scheduled');
    expect(request.request.params.get('q')).toBe('knee');
    request.flush({ success: true, message: 'ok', data: [] });
  });

  it('adds the booking to ignore when an existing booking is moved', () => {
    service.checkAvailability(booking, 'p1').subscribe();
    const request = httpTesting.expectOne(`${base}/procedures/availability`);

    expect(request.request.body).toMatchObject({
      operating_room_id: 'r1',
      ignore_procedure_id: 'p1',
    });
    request.flush({
      success: true,
      message: 'ok',
      data: { available: true, conflicts: [], timeline: {} },
    });
  });

  it('sends the flow with its options in the body of the export', () => {
    service.exportFlow('p1', 'sistema_ts', { payment_traceable: true }).subscribe();
    const request = httpTesting.expectOne(`${base}/procedures/p1/billing/export`);

    expect(request.request.body).toEqual({ payment_traceable: true, flow: 'sistema_ts' });
    request.flush({ success: true, message: 'ok', data: [] });
  });

  it('downloads a stored payload as a blob', () => {
    service.downloadPayload('cl1').subscribe();
    const request = httpTesting.expectOne(`${base}/claims/cl1/payload`);

    expect(request.request.responseType).toBe('blob');
    request.flush(new Blob(['<xml/>']));
  });
});
