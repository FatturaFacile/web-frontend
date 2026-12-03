import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { environment } from '@env';
import { UniversitySisApiService } from '@core';

describe('UniversitySisApiService', () => {
  let service: UniversitySisApiService;
  let httpMock: HttpTestingController;
  const base = `${environment.apiBaseUrl}/university`;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [UniversitySisApiService, provideHttpClient(), provideHttpClientTesting()],
    });
    service = TestBed.inject(UniversitySisApiService);
    httpMock = TestBed.inject(HttpTestingController);
  });

  afterEach(() => httpMock.verify());

  it('unwraps the envelope of the persona endpoint', () => {
    let result: unknown;
    service.getMe().subscribe((me) => (result = me));
    const request = httpMock.expectOne(`${base}/me`);
    expect(request.request.method).toBe('GET');
    request.flush({
      success: true,
      message: '',
      data: { user_id: 'u1', is_registrar: true, is_teacher: false, careers: [] },
    });
    expect(result).toEqual({ user_id: 'u1', is_registrar: true, is_teacher: false, careers: [] });
  });

  it('wraps the data and the meta of a list', () => {
    let items = 0;
    let total: number | undefined;
    service.listPrograms({ page: 2 }).subscribe((page) => {
      items = page.items.length;
      total = page.meta?.total;
    });
    const request = httpMock.expectOne((candidate) => candidate.url === `${base}/programs`);
    expect(request.request.params.get('page')).toBe('2');
    request.flush({
      success: true,
      message: '',
      data: [{ id: 'p1' }],
      meta: { current_page: 2, last_page: 3, per_page: 15, total: 40 },
    });
    expect(items).toBe(1);
    expect(total).toBe(40);
  });

  it('sends the thesis PDF/A as multipart form data', () => {
    service
      .depositThesis('t1', new File(['%PDF'], 'thesis.pdf', { type: 'application/pdf' }))
      .subscribe();
    const request = httpMock.expectOne(`${base}/thesis/t1/deposit`);
    expect(request.request.method).toBe('POST');
    expect(request.request.body).toBeInstanceOf(FormData);
    expect((request.request.body as FormData).get('file')).toBeInstanceOf(File);
    request.flush({ success: true, message: '', data: {} });
  });

  it('records the plagiarism similarity and approves the supervisor step', () => {
    service.recordPlagiarism('t1', 12.5).subscribe();
    const plagiarism = httpMock.expectOne(`${base}/thesis/t1/plagiarism`);
    expect(plagiarism.request.body).toEqual({ similarity_score: 12.5 });
    plagiarism.flush({ success: true, message: '', data: {} });

    service.approveThesis('t1').subscribe();
    const approve = httpMock.expectOne(`${base}/thesis/t1/approve-supervisor`);
    expect(approve.request.method).toBe('POST');
    approve.flush({ success: true, message: '', data: {} });
  });

  it('downloads the Diploma Supplement as HTML and the Open Badge as blobs', () => {
    service.getSupplementHtml('t1').subscribe();
    const html = httpMock.expectOne(
      (candidate) => candidate.url === `${base}/thesis/t1/diploma-supplement`,
    );
    expect(html.request.params.get('format')).toBe('html');
    expect(html.request.responseType).toBe('blob');
    html.flush(new Blob(['<html></html>']));

    service.getOpenBadge('t1').subscribe();
    const badge = httpMock.expectOne(`${base}/thesis/t1/open-badge`);
    expect(badge.request.responseType).toBe('blob');
    badge.flush(new Blob(['{}']));
  });

  it('marks an installment paid and sweeps the overdue ones', () => {
    service.markPaid('f1').subscribe();
    const paid = httpMock.expectOne(`${base}/tuition/f1/mark-paid`);
    expect(paid.request.body).toEqual({});
    paid.flush({ success: true, message: '', data: {} });

    service.markPaid('f1', '2026-05-02').subscribe();
    const dated = httpMock.expectOne(`${base}/tuition/f1/mark-paid`);
    expect(dated.request.body).toEqual({ paid_at: '2026-05-02' });
    dated.flush({ success: true, message: '', data: {} });

    service.sweepOverdue().subscribe();
    httpMock
      .expectOne(`${base}/tuition/sweep-overdue`)
      .flush({ success: true, message: '', data: { flagged: 2 } });
  });

  it('simulates the GPA of a career with the planned exams', () => {
    service.simulate('c1', [{ cfu_ects: 9, expected_grade: 28, cum_laude: false }]).subscribe();
    const request = httpMock.expectOne(`${base}/careers/c1/simulate-gpa`);
    expect(request.request.body).toEqual({
      exams: [{ cfu_ects: 9, expected_grade: 28, cum_laude: false }],
    });
    request.flush({ success: true, message: '', data: {} });
  });
});
