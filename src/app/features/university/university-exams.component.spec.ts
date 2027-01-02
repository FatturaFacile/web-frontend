import { HttpErrorResponse, provideHttpClient } from '@angular/common/http';
import { provideHttpClientTesting } from '@angular/common/http/testing';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { PermissionsService, UniversitySisApiService } from '@core';
import { of, throwError } from 'rxjs';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { UniExamsComponent } from './university-exams.component';

const refused = () =>
  throwError(() => new HttpErrorResponse({ status: 422, error: { detail: 'Refused' } }));

const settle = async (fixture: ComponentFixture<unknown>): Promise<void> => {
  for (let round = 0; round < 2; round++) {
    await new Promise<void>((resolve) => setTimeout(resolve, 0));
    fixture.detectChanges();
  }
};

const session = {
  id: 'se1',
  course_module_id: 'cm1',
  course: { code: 'MAT1', name: 'Analysis', taf_or_category: 'TAF_A' },
  academic_year: '2025/2026',
  session_name: 'Winter',
  exam_date: '2026-02-10T09:00:00',
  room: null,
  commission_president_id: null,
  commission_members_json: [{ name: 'Prof. Verdi', role: 'member' }],
  decision_window_days: 7,
  status: 'open_booking',
  feq_signature_hash: 'abc',
};

const booking = (id: string, overrides: Record<string, unknown> = {}) => ({
  id,
  student: { matricola_number: `M-${id}`, first_name: 'Ada', last_name: 'Byron' },
  booking_status: 'booked',
  raw_grade: null,
  cum_laude: false,
  grade_label: null,
  is_passed: null,
  student_decision: 'pending',
  decision_deadline_at: null,
  ...overrides,
});

describe('UniExamsComponent', () => {
  const createApi = () => ({
    listSessions: vi.fn(() => of({ items: [session], meta: null })),
    listCourses: vi.fn(() => of({ items: [{ id: 'cm1', code: 'MAT1', name: 'Analysis' }] })),
    getSessionBookings: vi.fn(() =>
      of([
        booking('b1'),
        booking('b2', {
          booking_status: 'graded',
          is_passed: true,
          decision_deadline_at: '2999-01-01T00:00:00',
        }),
        booking('b3', { booking_status: 'cancelled' }),
      ]),
    ),
    createSession: vi.fn(() => of(session)),
    updateSession: vi.fn(() => of(session)),
    deleteSession: vi.fn(() => of(undefined)),
    closeBooking: vi.fn(() => of({ ...session, status: 'closed_booking' })),
    enterGrades: vi.fn(() => of(undefined)),
    publishGrades: vi.fn(() => of({ ...session, status: 'grades_published' })),
    applySilentConsent: vi.fn(() => of(undefined)),
    closeMinutes: vi.fn(() => of({ ...session, status: 'minutes_closed_feq' })),
    verifySeal: vi.fn(() => of({ valid: true })),
  });

  let api: ReturnType<typeof createApi>;
  let fixture: ComponentFixture<UniExamsComponent>;
  let component: UniExamsComponent;

  beforeEach(async () => {
    api = createApi();
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        provideRouter([]),
        { provide: UniversitySisApiService, useValue: api },
        { provide: PermissionsService, useValue: { canWrite: () => true, canRead: () => true } },
      ],
    });
    fixture = TestBed.createComponent(UniExamsComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
    await settle(fixture);
  });

  const openConsole = async (): Promise<void> => {
    await component['open'](session as never);
    await settle(fixture);
  };

  it('lists the sessions and filters them by status', async () => {
    expect(fixture.nativeElement.textContent).toContain('Winter');

    component['onStatus']('open_booking');
    await settle(fixture);

    expect(api.listSessions).toHaveBeenLastCalledWith(
      expect.objectContaining({ status: 'open_booking', page: 1 }),
    );
  });

  it('grades the bookings of an open session on the Italian scale', async () => {
    await openConsole();
    const [first, second] = component['store'].bookings();

    expect(component['scale']()).toBe('IT_30_110');
    expect(component['gradable'](session as never)).toBe(true);
    expect(component['canSign']()).toBe(false);
    expect(component['allGraded']()).toBe(false);
    expect(component['invalid'](first)).toBe(false);

    component['setGrade'](first, 45);
    await settle(fixture);
    expect(component['invalid'](first)).toBe(true);
    expect(component['entries']()).toBeNull();
    await component['saveGrades'](session as never);
    expect(api.enterGrades).not.toHaveBeenCalled();

    component['setGrade'](first, 30);
    component['setLaude'](first, true);
    component['setAbsent'](second, true);
    await settle(fixture);
    expect(component['draftOf'](second).grade).toBeNull();
    await component['saveGrades'](session as never);

    expect(api.enterGrades).toHaveBeenCalledWith('se1', [
      { booking_id: 'b1', grade: 30, cum_laude: true },
      { booking_id: 'b2', grade: null, cum_laude: false },
    ]);
    expect(component['grades']()).toEqual({});
    expect(component['feedback']()?.key).toBe('UNI.MSG.grades_saved');
  });

  it('runs the life cycle of a session up to the sealed minutes', async () => {
    await openConsole();

    await component['closeBooking'](session as never);
    expect(component['feedback']()?.key).toBe('UNI.MSG.booking_closed');
    await component['publish'](session as never);
    await settle(fixture);
    expect(component['feedback']()?.key).toBe('UNI.MSG.grades_published');
    await component['silentConsent'](session as never);
    expect(component['feedback']()?.key).toBe('UNI.MSG.silent_consent_applied');

    await component['sign']();
    expect(api.closeMinutes).not.toHaveBeenCalled();
    component['openSign']();
    component['patchSigner']({
      signer_name: 'Rector',
      certificate_serial: '1',
      certificate_issuer: 'CA',
      confirm: true,
    });
    await settle(fixture);
    await component['sign']();
    await settle(fixture);
    expect(component['signOpen']()).toBe(false);
    expect(component['feedback']()?.key).toBe('UNI.MSG.minutes_closed');

    await component['verify'](session as never);
    await settle(fixture);
    expect(component['store'].sealValid()).toBe(true);
  });

  it('creates a session with its commission only when it is complete', async () => {
    component['openForm'](null);
    await component['saveSession']();
    expect(api.createSession).not.toHaveBeenCalled();

    component['patch']({
      course_module_id: 'cm1',
      session_name: 'Summer',
      exam_date: '2026-06-10T09:00',
    });
    component['addMember']();
    component['patchMember'](0, { name: 'Prof. Rossi' });
    component['addMember']();
    component['removeMember'](1);
    await settle(fixture);
    await component['saveSession']();

    expect(api.createSession).toHaveBeenCalledTimes(1);
    expect(component['formOpen']()).toBe(false);
    expect(component['feedback']()?.key).toBe('UNI.MSG.session_saved');
  });

  it('edits and deletes a session and keeps the form of a refused change', async () => {
    component['openForm'](session as never);
    await settle(fixture);
    api.updateSession.mockReturnValueOnce(refused());
    await component['saveSession']();

    expect(component['formOpen']()).toBe(true);
    expect(component['formFeedback']()?.type).toBe('error');

    await component['remove'](session as never);
    expect(component['feedback']()?.key).toBe('UNI.MSG.session_deleted');
    expect(component['store'].items()).toEqual([]);
  });

  it('reports the bookings that cannot be loaded', async () => {
    api.getSessionBookings.mockReturnValueOnce(refused());

    await openConsole();

    expect(component['feedback']()?.type).toBe('error');
  });
});
