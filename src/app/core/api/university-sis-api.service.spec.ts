import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { Observable } from 'rxjs';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { environment } from '@env';
import { UniversitySisApiService } from '@core';

interface UniCase {
  name: string;
  call: (s: UniversitySisApiService) => Observable<unknown>;
  method: string;
  path: string;
  params?: Record<string, string>;
  body?: unknown;
}

const CASES: UniCase[] = [
  { name: 'getDashboard', call: (s) => s.getDashboard(), method: 'GET', path: '/dashboard' },
  { name: 'createProgram', call: (s) => s.createProgram({ code: 'CS' } as never), method: 'POST', path: '/programs', body: { code: 'CS' } },
  { name: 'updateProgram', call: (s) => s.updateProgram('p1', { code: 'CS2' }), method: 'PUT', path: '/programs/p1', body: { code: 'CS2' } },
  { name: 'deleteProgram', call: (s) => s.deleteProgram('p1'), method: 'DELETE', path: '/programs/p1' },
  { name: 'getProgramCatalog', call: (s) => s.getProgramCatalog('p1'), method: 'GET', path: '/programs/p1/catalog' },
  { name: 'listCourses', call: (s) => s.listCourses({ q: 'algo' }), method: 'GET', path: '/courses', params: { q: 'algo' } },
  { name: 'createCourse', call: (s) => s.createCourse({ code: 'C1' } as never), method: 'POST', path: '/courses', body: { code: 'C1' } },
  { name: 'updateCourse', call: (s) => s.updateCourse('c1', { code: 'C2' }), method: 'PUT', path: '/courses/c1', body: { code: 'C2' } },
  { name: 'deleteCourse', call: (s) => s.deleteCourse('c1'), method: 'DELETE', path: '/courses/c1' },
  { name: 'savePrerequisite', call: (s) => s.savePrerequisite({ course_id: 'c1' } as never), method: 'POST', path: '/prerequisites', body: { course_id: 'c1' } },
  { name: 'deletePrerequisite', call: (s) => s.deletePrerequisite('pr1'), method: 'DELETE', path: '/prerequisites/pr1' },
  { name: 'listCareers', call: (s) => s.listCareers(), method: 'GET', path: '/careers' },
  { name: 'getCareer', call: (s) => s.getCareer('car1'), method: 'GET', path: '/careers/car1' },
  { name: 'createCareer', call: (s) => s.createCareer({ student_id: 's1' } as never), method: 'POST', path: '/careers', body: { student_id: 's1' } },
  { name: 'updateCareer', call: (s) => s.updateCareer('car1', { notes: 'x' } as never), method: 'PUT', path: '/careers/car1', body: { notes: 'x' } },
  { name: 'rankAdmissions', call: (s) => s.rankAdmissions({ degree_program_id: 'p1', cohort_year: 2026, seats: 50 }), method: 'POST', path: '/careers/rank-admissions', body: { degree_program_id: 'p1', cohort_year: 2026, seats: 50 } },
  { name: 'matriculate', call: (s) => s.matriculate('car1'), method: 'POST', path: '/careers/car1/matriculate', body: {} },
  { name: 'changeStatus', call: (s) => s.changeStatus('car1', 'suspended', 'leave'), method: 'POST', path: '/careers/car1/status', body: { status: 'suspended', notes: 'leave' } },
  { name: 'renew', call: (s) => s.renew('car1', '2026/2027'), method: 'POST', path: '/careers/car1/renew', body: { academic_year: '2026/2027' } },
  { name: 'switchProgram', call: (s) => s.switchProgram('car1', 'p2', [{ from_course_id: 'c1', to_course_id: 'c2' }]), method: 'POST', path: '/careers/car1/switch-program', body: { degree_program_id: 'p2', recognitions: [{ from_course_id: 'c1', to_course_id: 'c2' }] } },
  { name: 'transferIn', call: (s) => s.transferIn('car1', 'ETH', [], null), method: 'POST', path: '/careers/car1/transfer-in', body: { institution: 'ETH', items: [], notes: null } },
  { name: 'transferOut', call: (s) => s.transferOut('car1', 'EPFL', 'done'), method: 'POST', path: '/careers/car1/transfer-out', body: { institution: 'EPFL', notes: 'done' } },
  { name: 'getEvents', call: (s) => s.getEvents('car1'), method: 'GET', path: '/careers/car1/events' },
  { name: 'getTranscript', call: (s) => s.getTranscript('car1'), method: 'GET', path: '/careers/car1/transcript' },
  { name: 'getCareerCatalog', call: (s) => s.getCareerCatalog('car1'), method: 'GET', path: '/careers/car1/catalog' },
  { name: 'listPlans', call: (s) => s.listPlans(), method: 'GET', path: '/study-plans' },
  { name: 'getCareerPlans', call: (s) => s.getCareerPlans('car1'), method: 'GET', path: '/careers/car1/study-plans' },
  { name: 'previewPlan', call: (s) => s.previewPlan('car1', ['c1']), method: 'POST', path: '/careers/car1/study-plans/preview', body: { course_ids: ['c1'] } },
  { name: 'createPlan', call: (s) => s.createPlan('car1', { academic_year: '2026/2027', course_ids: ['c1'] }), method: 'POST', path: '/careers/car1/study-plans', body: { academic_year: '2026/2027', course_ids: ['c1'] } },
  { name: 'updatePlan', call: (s) => s.updatePlan('sp1', { course_ids: ['c2'] }), method: 'PUT', path: '/study-plans/sp1', body: { course_ids: ['c2'] } },
  { name: 'submitPlan', call: (s) => s.submitPlan('sp1'), method: 'POST', path: '/study-plans/sp1/submit', body: {} },
  { name: 'approvePlan', call: (s) => s.approvePlan('sp1'), method: 'POST', path: '/study-plans/sp1/approve', body: {} },
  { name: 'rejectPlan', call: (s) => s.rejectPlan('sp1', 'bad'), method: 'POST', path: '/study-plans/sp1/reject', body: { reason: 'bad' } },
  { name: 'listFees', call: (s) => s.listFees(), method: 'GET', path: '/tuition' },
  { name: 'getCareerFees', call: (s) => s.getCareerFees('car1'), method: 'GET', path: '/careers/car1/tuition' },
  { name: 'assess', call: (s) => s.assess('car1', { academic_year: '2026/2027' } as never), method: 'POST', path: '/careers/car1/tuition/assess', body: { academic_year: '2026/2027' } },
  { name: 'runExport', call: (s) => s.runExport('ans' as never, { academic_year: '2026/2027' } as never), method: 'POST', path: '/exports/ans', body: { academic_year: '2026/2027' } },
  { name: 'listSessions', call: (s) => s.listSessions(), method: 'GET', path: '/exam-sessions' },
  { name: 'createSession', call: (s) => s.createSession({ course_id: 'c1' } as never), method: 'POST', path: '/exam-sessions', body: { course_id: 'c1' } },
  { name: 'updateSession', call: (s) => s.updateSession('es1', { room: 'A1' } as never), method: 'PUT', path: '/exam-sessions/es1', body: { room: 'A1' } },
  { name: 'deleteSession', call: (s) => s.deleteSession('es1'), method: 'DELETE', path: '/exam-sessions/es1' },
  { name: 'closeBooking', call: (s) => s.closeBooking('es1'), method: 'POST', path: '/exam-sessions/es1/close-booking', body: {} },
  { name: 'getSessionBookings', call: (s) => s.getSessionBookings('es1'), method: 'GET', path: '/exam-sessions/es1/bookings' },
  { name: 'enterGrades', call: (s) => s.enterGrades('es1', [{ booking_id: 'b1', grade: 28, cum_laude: false }]), method: 'PUT', path: '/exam-sessions/es1/grades', body: { grades: [{ booking_id: 'b1', grade: 28, cum_laude: false }] } },
  { name: 'publishGrades', call: (s) => s.publishGrades('es1'), method: 'POST', path: '/exam-sessions/es1/publish-grades', body: {} },
  { name: 'applySilentConsent', call: (s) => s.applySilentConsent('es1'), method: 'POST', path: '/exam-sessions/es1/apply-silent-consent', body: {} },
  { name: 'closeMinutes', call: (s) => s.closeMinutes('es1', { signature: 'sig' } as never), method: 'POST', path: '/exam-sessions/es1/close-minutes', body: { signature: 'sig' } },
  { name: 'verifySeal', call: (s) => s.verifySeal('es1'), method: 'GET', path: '/exam-sessions/es1/verify-seal' },
  { name: 'getExamBoard', call: (s) => s.getExamBoard('car1'), method: 'GET', path: '/careers/car1/exam-board' },
  { name: 'getCareerBookings', call: (s) => s.getCareerBookings('car1'), method: 'GET', path: '/careers/car1/bookings' },
  { name: 'getEligibility', call: (s) => s.getEligibility('es1', 'car1'), method: 'GET', path: '/exam-sessions/es1/eligibility', params: { career_id: 'car1' } },
  { name: 'book', call: (s) => s.book('es1', 'car1'), method: 'POST', path: '/exam-sessions/es1/bookings', body: { career_id: 'car1' } },
  { name: 'cancelBooking', call: (s) => s.cancelBooking('b1'), method: 'DELETE', path: '/bookings/b1' },
  { name: 'decide', call: (s) => s.decide('b1', 'accepted'), method: 'POST', path: '/bookings/b1/decision', body: { decision: 'accepted' } },
  { name: 'completeSurvey', call: (s) => s.completeSurvey('car1', { course_module_id: 'm1', academic_year: '2026/2027', answers: { q1: 5 } }), method: 'POST', path: '/careers/car1/anvur-surveys', body: { course_module_id: 'm1', academic_year: '2026/2027', answers: { q1: 5 } } },
  { name: 'listMobility', call: (s) => s.listMobility(), method: 'GET', path: '/mobility' },
  { name: 'getCareerMobility', call: (s) => s.getCareerMobility('car1'), method: 'GET', path: '/careers/car1/mobility' },
  { name: 'proposeMobility', call: (s) => s.proposeMobility('car1', { host_institution: 'ETH' } as never), method: 'POST', path: '/careers/car1/mobility', body: { host_institution: 'ETH' } },
  { name: 'submitMobility', call: (s) => s.submitMobility('mob1'), method: 'POST', path: '/mobility/mob1/submit', body: {} },
  { name: 'approveMobility', call: (s) => s.approveMobility('mob1'), method: 'POST', path: '/mobility/mob1/approve', body: {} },
  { name: 'rejectMobility', call: (s) => s.rejectMobility('mob1', 'incomplete'), method: 'POST', path: '/mobility/mob1/reject', body: { reason: 'incomplete' } },
  { name: 'ingestTor', call: (s) => s.ingestTor('mob1', { entries: [] } as never), method: 'POST', path: '/mobility/mob1/tor', body: { entries: [] } },
  { name: 'recognizeMobility', call: (s) => s.recognizeMobility('mob1'), method: 'POST', path: '/mobility/mob1/recognize', body: {} },
  { name: 'listTheses', call: (s) => s.listTheses(), method: 'GET', path: '/thesis' },
  { name: 'getCareerGraduation', call: (s) => s.getCareerGraduation('car1'), method: 'GET', path: '/careers/car1/graduation' },
  { name: 'requestThesis', call: (s) => s.requestThesis('car1', { title: 'AI' } as never), method: 'POST', path: '/careers/car1/thesis', body: { title: 'AI' } },
  { name: 'scheduleGraduation', call: (s) => s.scheduleGraduation('t1', '2026-07-15'), method: 'POST', path: '/thesis/t1/schedule', body: { graduation_session_date: '2026-07-15' } },
  { name: 'graduate', call: (s) => s.graduate('t1', { final_grade: 110 } as never), method: 'POST', path: '/thesis/t1/graduate', body: { final_grade: 110 } },
  { name: 'getSupplement', call: (s) => s.getSupplement('t1'), method: 'GET', path: '/thesis/t1/diploma-supplement' },
];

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

  it('defaults page meta to null when omitted by the envelope', () => {
    let meta: unknown = 'unset';
    service.listPrograms().subscribe((page) => (meta = page.meta));
    const req = httpMock.expectOne((c) => c.url === `${base}/programs`);
    req.flush({ success: true, message: '', data: [] });
    expect(meta).toBeNull();
  });

  it.each(CASES)('$name sends $method $path', (c) => {
    c.call(service).subscribe();
    const req = httpMock.expectOne((r) => r.url === `${base}${c.path}`);
    expect(req.request.method).toBe(c.method);
    for (const [key, value] of Object.entries(c.params ?? {})) {
      expect(req.request.params.get(key)).toBe(value);
    }
    if (c.body !== undefined) {
      expect(req.request.body).toEqual(c.body);
    }
    req.flush({ success: true, message: '', data: [] });
  });
});
