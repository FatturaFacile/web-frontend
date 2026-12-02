import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { beforeEach, describe, expect, it } from 'vitest';
import { environment } from '@env';
import { QualityNcrApiService } from './quality-ncr-api.service';

describe('QualityNcrApiService', () => {
  let api: QualityNcrApiService;
  let http: HttpTestingController;
  const base = `${environment.apiBaseUrl}/quality`;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting()],
    });
    api = TestBed.inject(QualityNcrApiService);
    http = TestBed.inject(HttpTestingController);
  });

  function expectCall(method: string, path: string, body?: unknown) {
    const req = http.expectOne((r) => r.url === `${base}${path}`);
    expect(req.request.method).toBe(method);
    if (body !== undefined) {
      expect(req.request.body).toEqual(body);
    }
    req.flush(req.request.responseType === 'blob' ? new Blob(['x']) : { data: {} });

    return req.request;
  }

  it('lists non-conformities with the filters as query parameters and drops the empty ones', () => {
    api.list({ page: 2, per_page: 25, status: 'open', q: '', overdue: true }).subscribe();
    const req = http.expectOne((r) => r.url === `${base}/nonconformities`);
    expect(req.request.params.get('page')).toBe('2');
    expect(req.request.params.get('status')).toBe('open');
    expect(req.request.params.get('overdue')).toBe('true');
    expect(req.request.params.has('q')).toBe(false);
    req.flush({ data: [] });
  });

  it('drives the workflow of a non-conformity', () => {
    api.get('n1').subscribe();
    expectCall('GET', '/nonconformities/n1');
    api.transition('n1', 'containment', 'isolated').subscribe();
    expectCall('POST', '/nonconformities/n1/transition', { to: 'containment', notes: 'isolated' });
    api.completeContainment('n1').subscribe();
    expectCall('POST', '/nonconformities/n1/complete-containment', {});
    api.close('n1', null).subscribe();
    expectCall('POST', '/nonconformities/n1/close', { closure_notes: null });
    api.cancel('n1', 'mistake').subscribe();
    expectCall('POST', '/nonconformities/n1/cancel', { reason: 'mistake' });
    api.timeline('n1').subscribe();
    expectCall('GET', '/nonconformities/n1/timeline');
    api.getKpis().subscribe();
    expectCall('GET', '/kpis');
  });

  it('downloads the report as a blob', () => {
    api.report('n1').subscribe();
    const request = expectCall('GET', '/nonconformities/n1/report');
    expect(request.responseType).toBe('blob');
  });

  it('uploads evidence as multipart form data with the caption', () => {
    const file = new File(['abc'], 'photo.jpg', { type: 'image/jpeg' });
    api.uploadEvidence('n1', file, 'Defect').subscribe();
    const request = expectCall('POST', '/nonconformities/n1/evidence');
    const body = request.body as FormData;
    expect((body.get('file') as File).name).toBe('photo.jpg');
    expect(body.get('caption')).toBe('Defect');

    api.uploadCapaEvidence('c1', file).subscribe();
    const capaRequest = expectCall('POST', '/capa-actions/c1/evidence');
    expect((capaRequest.body as FormData).has('caption')).toBe(false);
  });

  it('reads the evidence file with the requested disposition', () => {
    api.evidenceFile('e1', 'attachment').subscribe();
    const req = http.expectOne((r) => r.url === `${base}/evidence/e1/file`);
    expect(req.request.params.get('disposition')).toBe('attachment');
    expect(req.request.responseType).toBe('blob');
    req.flush(new Blob(['x']));

    api.updateEvidence('e1', 'Caption').subscribe();
    expectCall('PUT', '/evidence/e1', { caption: 'Caption' });
    api.deleteEvidence('e1').subscribe();
    expectCall('DELETE', '/evidence/e1');
  });

  it('manages the root cause analyses', () => {
    api.listAnalyses('n1').subscribe();
    expectCall('GET', '/nonconformities/n1/analyses');
    api
      .createAnalysis('n1', {
        method: 'five_whys',
        problem_statement: 'P',
        content: { whys: [{ question: null, answer: 'a' }] },
      })
      .subscribe();
    expectCall('POST', '/nonconformities/n1/analyses', {
      method: 'five_whys',
      problem_statement: 'P',
      content: { whys: [{ question: null, answer: 'a' }] },
    });
    api.updateAnalysis('a1', { root_cause: 'R' }).subscribe();
    expectCall('PUT', '/analyses/a1', { root_cause: 'R' });
    api.concludeAnalysis('a1', 'R').subscribe();
    expectCall('POST', '/analyses/a1/conclude', { root_cause: 'R' });
    api.deleteAnalysis('a1').subscribe();
    expectCall('DELETE', '/analyses/a1');
  });

  it('schedules and records the delayed effectiveness check', () => {
    api
      .scheduleVerification('c1', {
        effectiveness_check_due_date: null,
        verification_delay_days: 60,
        verification_criteria: 'No returns',
      })
      .subscribe();
    expectCall('POST', '/capa-actions/c1/schedule-verification', {
      effectiveness_check_due_date: null,
      verification_delay_days: 60,
      verification_criteria: 'No returns',
    });
    api
      .verifyEffectiveness('c1', {
        result: 'not_effective',
        notes: 'Two returns',
        raise_follow_up: true,
      })
      .subscribe();
    expectCall('POST', '/capa-actions/c1/verify-effectiveness', {
      result: 'not_effective',
      notes: 'Two returns',
      raise_follow_up: true,
    });
    api.completeCapa('c1', 'Done', '2027-09-01').subscribe();
    expectCall('POST', '/capa-actions/c1/complete', {
      implementation_notes: 'Done',
      effectiveness_check_due_date: '2027-09-01',
    });
    api.listCapa({ pending_verification: true }).subscribe();
    const req = http.expectOne((r) => r.url === `${base}/capa-actions`);
    expect(req.request.params.get('pending_verification')).toBe('true');
    req.flush({ data: [] });
  });
});
