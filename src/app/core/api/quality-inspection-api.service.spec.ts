import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { beforeEach, describe, expect, it } from 'vitest';
import { environment } from '@env';
import { QualityInspectionApiService } from './quality-inspection-api.service';

describe('QualityInspectionApiService', () => {
  let api: QualityInspectionApiService;
  let http: HttpTestingController;
  const base = `${environment.apiBaseUrl}/quality`;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting()],
    });
    api = TestBed.inject(QualityInspectionApiService);
    http = TestBed.inject(HttpTestingController);
  });

  function expectCall(method: string, path: string, body?: unknown) {
    const req = http.expectOne((r) => r.url === `${base}${path}`);
    expect(req.request.method).toBe(method);
    if (body !== undefined) {
      expect(req.request.body).toEqual(body);
    }
    req.flush(req.request.responseType === 'blob' ? new Blob(['pdf']) : { data: {} });
    return req;
  }

  it('reads the lookups and previews the ISO 2859 plan with the lot size, AQL and level as query parameters', () => {
    api.getLookups().subscribe();
    expectCall('GET', '/inspection-lookups');

    api.previewAql({ lot_size: 500, aql: 1.5, level: 'II' }).subscribe();
    const req = expectCall('GET', '/control-plans-aql');

    expect(req.request.params.get('lot_size')).toBe('500');
    expect(req.request.params.get('aql')).toBe('1.5');
    expect(req.request.params.get('level')).toBe('II');
  });

  it('lists, saves, versions and deletes control plans with the stage and active filters', () => {
    api.listControlPlans({ stage: 'pre_shipment', active: false, q: '' }).subscribe();
    const list = expectCall('GET', '/control-plans');
    expect(list.request.params.get('stage')).toBe('pre_shipment');
    expect(list.request.params.get('active')).toBe('false');
    expect(list.request.params.has('q')).toBe(false);

    api.getControlPlan('p1').subscribe();
    expectCall('GET', '/control-plans/p1');
    api.updateControlPlan('p1', { name: 'X' }).subscribe();
    expectCall('PUT', '/control-plans/p1', { name: 'X' });
    api.newControlPlanVersion('p1').subscribe();
    expectCall('POST', '/control-plans/p1/new-version', {});
    api.deleteControlPlan('p1').subscribe();
    expectCall('DELETE', '/control-plans/p1');
  });

  it('records the measurements of an inspection and completes it', () => {
    const payload = {
      measurements: [{ parameter_id: 'a', sample_index: 1, measured_value: 10.2 }],
      complete: true,
    };
    api.recordMeasurements('i1', payload).subscribe();

    expectCall('POST', '/inspections/i1/measurements', payload);
  });

  it('uploads the evidence of a parameter as multipart form data', () => {
    const file = new File(['x'], 'photo.png', { type: 'image/png' });
    api
      .attachEvidence('i1', { parameter_id: 'a', sample_index: 2, file, note: 'scratch' })
      .subscribe();

    const req = expectCall('POST', '/inspections/i1/evidence');
    const body = req.request.body as FormData;

    expect(body.get('parameter_id')).toBe('a');
    expect(body.get('sample_index')).toBe('2');
    expect(body.get('note')).toBe('scratch');
    expect((body.get('file') as File).name).toBe('photo.png');
  });

  it('concedes, cancels and checks the release of an inspection', () => {
    api.concedeInspection('i1', 'Customer agreed').subscribe();
    expectCall('POST', '/inspections/i1/concede', { concession_notes: 'Customer agreed' });
    api.cancelInspection('i1').subscribe();
    expectCall('POST', '/inspections/i1/cancel', {});

    api.getReleaseCheck('shipment', 's1').subscribe();
    const req = expectCall('GET', '/release-check');
    expect(req.request.params.get('source_type')).toBe('shipment');
    expect(req.request.params.get('source_id')).toBe('s1');
  });

  it('generates a certificate and downloads its PDF as a blob', () => {
    api.generateCertificate('i1', { certificate_type: '3.1', locale: 'de' }).subscribe();
    expectCall('POST', '/inspections/i1/certificates', { certificate_type: '3.1', locale: 'de' });
    api.listCertificates('i1').subscribe();
    expectCall('GET', '/inspections/i1/certificates');

    api.downloadCertificate('c1').subscribe();
    const req = http.expectOne(`${base}/certificates/c1/download`);
    expect(req.request.responseType).toBe('blob');
    req.flush(new Blob(['pdf']));
  });

  it('opens, dispositions and closes an NCR', () => {
    api.listNcrs({ status: 'open', severity: 'critical' }).subscribe();
    const list = expectCall('GET', '/ncrs');
    expect(list.request.params.get('status')).toBe('open');

    api.dispositionNcr('n1', { disposition: 'scrap', scrap_cost: 12 }).subscribe();
    expectCall('POST', '/ncrs/n1/disposition', { disposition: 'scrap', scrap_cost: 12 });
    api.updateNcr('n1', { admin_cost: 4 }).subscribe();
    expectCall('PUT', '/ncrs/n1', { admin_cost: 4 });
    api.closeNcr('n1').subscribe();
    expectCall('POST', '/ncrs/n1/close', {});
  });

  it('drives an 8D investigation: tasks, advance and the D8 verification', () => {
    api.createEightD({ title: 'Crack', ncr_ids: ['n1'] }).subscribe();
    expectCall('POST', '/eight-d', { title: 'Crack', ncr_ids: ['n1'] });
    api.linkEightDNcr('e1', 'n2').subscribe();
    expectCall('POST', '/eight-d/e1/ncrs', { ncr_id: 'n2' });
    api
      .addEightDAction('e1', {
        kind: 'containment',
        description: 'Sort',
        assignee_id: null,
        due_date: null,
      })
      .subscribe();
    expectCall('POST', '/eight-d/e1/actions');
    api.updateEightDAction('e1', 'a1', { status: 'completed' }).subscribe();
    expectCall('PUT', '/eight-d/e1/actions/a1', { status: 'completed' });
    api.removeEightDAction('e1', 'a1').subscribe();
    expectCall('DELETE', '/eight-d/e1/actions/a1');
    api.advanceEightD('e1').subscribe();
    expectCall('POST', '/eight-d/e1/advance', {});
    api.verifyEightD('e1', { outcome: 'effective', notes: 'ok' }).subscribe();
    expectCall('POST', '/eight-d/e1/verify', { outcome: 'effective', notes: 'ok' });
  });

  it('reads the SPC chart of a parameter and the COPQ analytics of a period', () => {
    api.getSpcChart({ parameter_id: 'a', from: '2026-01-01', limit: 50 }).subscribe();
    const spc = expectCall('GET', '/spc-charts');
    expect(spc.request.params.get('parameter_id')).toBe('a');
    expect(spc.request.params.get('limit')).toBe('50');

    api.getCopqAnalytics({ from: '2026-01-01', to: '2026-03-31' }).subscribe();
    const copq = expectCall('GET', '/copq-analytics');
    expect(copq.request.params.get('to')).toBe('2026-03-31');
  });
});
