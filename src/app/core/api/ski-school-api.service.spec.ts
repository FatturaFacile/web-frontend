import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { environment } from '@env';
import { Observable } from 'rxjs';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { SkiSchoolApiService } from './ski-school-api.service';

describe('SkiSchoolApiService', () => {
  let service: SkiSchoolApiService;
  let httpTesting: HttpTestingController;
  const base = `${environment.apiBaseUrl}/ski-school`;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [SkiSchoolApiService, provideHttpClient(), provideHttpClientTesting()],
    });
    service = TestBed.inject(SkiSchoolApiService);
    httpTesting = TestBed.inject(HttpTestingController);
  });

  afterEach(() => {
    httpTesting.verify();
  });

  const instructor = {
    first_name: 'Anna',
    last_name: 'Rossi',
    license_type: 'AMSI_FISI' as const,
    hourly_rate: 40,
    languages: [{ code: 'IT', proficiency: 'NATIVE' as const }],
    disciplines: ['alpine_ski' as const],
  };
  const lesson = {
    discipline: 'alpine_ski' as const,
    language_code: 'DE',
    lesson_date: '2028-02-01',
    start_time: '09:00',
    slot_minutes: 55,
    customer_name: 'Hans',
  };
  const course = {
    discipline: 'snowboard' as const,
    level_id: 'l1',
    language_code: 'EN',
    week_start: '2028-02-05',
    daily_start_time: '10:00',
    capacity: 8,
  };

  const cases: [string, string, string, () => Observable<unknown>, boolean][] = [
    ['getStats', 'GET', 'dashboard/stats', () => service.getStats(), false],
    ['getReference', 'GET', 'reference', () => service.getReference(), false],
    [
      'saveSettings',
      'PUT',
      'settings',
      () => service.saveSettings({ booking_enabled: true }),
      false,
    ],
    [
      'listInstructors',
      'GET',
      'instructors',
      () => service.listInstructors({ language: 'DE' }),
      false,
    ],
    ['getInstructor', 'GET', 'instructors/i1', () => service.getInstructor('i1'), false],
    ['createInstructor', 'POST', 'instructors', () => service.saveInstructor(instructor), false],
    [
      'updateInstructor',
      'PUT',
      'instructors/i1',
      () => service.saveInstructor(instructor, 'i1'),
      false,
    ],
    ['deleteInstructor', 'DELETE', 'instructors/i1', () => service.deleteInstructor('i1'), false],
    [
      'addAvailability',
      'POST',
      'instructors/i1/availability',
      () =>
        service.addAvailability('i1', {
          slot_date: '2028-02-01',
          start_time: '08:00',
          end_time: '12:00',
        }),
      false,
    ],
    [
      'removeAvailability',
      'DELETE',
      'availability/a1',
      () => service.removeAvailability('a1'),
      false,
    ],
    ['getBoard', 'GET', 'planning/board', () => service.getBoard({ date: '2028-02-01' }), false],
    [
      'getRotation',
      'GET',
      'planning/rotation',
      () =>
        service.getRotation({
          date: '2028-02-01',
          start_time: '09:00',
          slot_minutes: 55,
          discipline: 'alpine_ski',
          language: 'DE',
        }),
      false,
    ],
    ['listLessons', 'GET', 'lessons', () => service.listLessons({ unassigned: true }), false],
    ['getLesson', 'GET', 'lessons/l1', () => service.getLesson('l1'), false],
    ['bookLesson', 'POST', 'lessons', () => service.bookLesson(lesson), false],
    ['assignLesson', 'POST', 'lessons/l1/assign', () => service.assignLesson('l1', null), false],
    [
      'rescheduleLesson',
      'PUT',
      'lessons/l1/reschedule',
      () => service.rescheduleLesson('l1', { start_time: '10:00' }),
      false,
    ],
    ['cancelLesson', 'POST', 'lessons/l1/cancel', () => service.cancelLesson('l1', true), false],
    ['completeLesson', 'POST', 'lessons/l1/complete', () => service.completeLesson('l1'), false],
    [
      'saveLessonPackage',
      'PUT',
      'lessons/l1/package',
      () => service.saveLessonPackage('l1', [{ item_type: 'SKIPASS' }]),
      false,
    ],
    ['invoiceLesson', 'POST', 'lessons/l1/invoice', () => service.invoiceLesson('l1', 'c1'), false],
    [
      'setPackageItemStatus',
      'PUT',
      'package-items/p1',
      () => service.setPackageItemStatus('p1', 'DELIVERED'),
      false,
    ],
    [
      'listCourses',
      'GET',
      'courses',
      () => service.listCourses({ week_start: '2028-02-05' }),
      false,
    ],
    ['getCourse', 'GET', 'courses/c1', () => service.getCourse('c1'), false],
    ['createCourse', 'POST', 'courses', () => service.saveCourse(course), false],
    ['updateCourse', 'PUT', 'courses/c1', () => service.saveCourse(course, 'c1'), false],
    [
      'setCourseStatus',
      'POST',
      'courses/c1/status',
      () => service.setCourseStatus('c1', 'RUNNING'),
      false,
    ],
    ['getLevelBoard', 'GET', 'level-board', () => service.getLevelBoard('2028-02-05'), false],
    [
      'enroll',
      'POST',
      'courses/c1/enrollments',
      () =>
        service.enroll('c1', {
          student_name: 'Mia',
          emergency_contact_name: 'Mum',
          emergency_contact_phone: '+41',
        }),
      false,
    ],
    ['withdraw', 'DELETE', 'enrollments/e1', () => service.withdraw('e1'), false],
    [
      'transferStudents',
      'POST',
      'students/transfer',
      () => service.transferStudents([{ enrollment_id: 'e1', to_class_id: 'c2' }], 'evaluation'),
      false,
    ],
    [
      'recordAttendance',
      'POST',
      'courses/c1/attendance',
      () => service.recordAttendance('c1', '2028-02-06', [{ enrollment_id: 'e1', present: true }]),
      false,
    ],
    ['downloadBibs', 'GET', 'courses/c1/bibs', () => service.downloadBibs('c1'), true],
    [
      'saveEnrollmentPackage',
      'PUT',
      'enrollments/e1/package',
      () => service.saveEnrollmentPackage('e1', []),
      false,
    ],
    [
      'invoiceEnrollment',
      'POST',
      'enrollments/e1/invoice',
      () => service.invoiceEnrollment('e1', null),
      false,
    ],
    [
      'getPayoutSummary',
      'GET',
      'payouts/summary',
      () => service.getPayoutSummary('2028-02'),
      false,
    ],
    ['listStatements', 'GET', 'payout-statements', () => service.listStatements('2028-02'), false],
    ['getStatement', 'GET', 'payout-statements/s1', () => service.getStatement('s1'), false],
    [
      'generateStatements',
      'POST',
      'payout-statements/generate',
      () => service.generateStatements('2028-02'),
      false,
    ],
    [
      'issueStatement',
      'POST',
      'payout-statements/s1/issue',
      () => service.issueStatement('s1'),
      false,
    ],
    ['payStatement', 'POST', 'payout-statements/s1/pay', () => service.payStatement('s1'), false],
    [
      'discardStatement',
      'DELETE',
      'payout-statements/s1',
      () => service.discardStatement('s1'),
      false,
    ],
    [
      'downloadStatementPdf',
      'GET',
      'payout-statements/s1/pdf',
      () => service.downloadStatementPdf('s1'),
      true,
    ],
    [
      'getPublicCatalogue',
      'GET',
      'public/alp/catalogue',
      () => service.getPublicCatalogue('alp'),
      false,
    ],
    [
      'getPublicAvailability',
      'GET',
      'public/alp/availability',
      () =>
        service.getPublicAvailability('alp', {
          date: '2028-02-01',
          discipline: 'alpine_ski',
          language: 'EN',
          slot_minutes: 30,
        }),
      false,
    ],
    ['getPublicCourses', 'GET', 'public/alp/courses', () => service.getPublicCourses('alp'), false],
    [
      'bookPublicLesson',
      'POST',
      'public/alp/lessons',
      () =>
        service.bookPublicLesson('alp', {
          discipline: 'alpine_ski',
          language_code: 'EN',
          lesson_date: '2028-02-01',
          start_time: '09:00',
          slot_minutes: 30,
          customer_name: 'Tom',
          customer_email: 't@example.com',
        }),
      false,
    ],
    [
      'enrollPublic',
      'POST',
      'public/alp/courses/c1/enrollments',
      () =>
        service.enrollPublic('alp', 'c1', {
          student_name: 'Eva',
          guardian_email: 'g@example.com',
          emergency_contact_name: 'G',
          emergency_contact_phone: '+41',
        }),
      false,
    ],
  ];

  it.each(cases)('%s calls %s %s', (_name, method, path, call, blob) => {
    call().subscribe();

    const request = httpTesting.expectOne((req) => req.url === `${base}/${path}`);
    expect(request.request.method).toBe(method);
    expect(request.request.responseType).toBe(blob ? 'blob' : 'json');
    request.flush(blob ? new Blob(['x']) : {});
  });

  it('sends the filters as query parameters and drops the empty ones', () => {
    service.listLessons({ status: 'CONFIRMED', search: '', discipline: 'snowboard' }).subscribe();

    const request = httpTesting.expectOne((req) => req.url === `${base}/lessons`);
    expect(request.request.params.get('status')).toBe('CONFIRMED');
    expect(request.request.params.get('discipline')).toBe('snowboard');
    expect(request.request.params.has('search')).toBe(false);
    request.flush({});
  });

  it('assigns by fair rotation when no instructor is given', () => {
    service.assignLesson('l1', null).subscribe();

    const request = httpTesting.expectOne(`${base}/lessons/l1/assign`);
    expect(request.request.body).toEqual({ instructor_id: null });
    request.flush({});
  });
});
