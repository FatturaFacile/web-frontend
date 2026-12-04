import { HttpClient } from '@angular/common/http';
import { inject, Service } from '@angular/core';
import { environment } from '@env';
import { map, Observable } from 'rxjs';
import { toHttpParams } from '../http/laravel-http.utils';
import {
  UniAssessPayload,
  UniBoardRow,
  UniBooking,
  UniCareer,
  UniCareerDetail,
  UniCareerEvent,
  UniCareerFees,
  UniCareerGraduation,
  UniCareerCatalog,
  UniCareerPayload,
  UniCourse,
  UniCoursePayload,
  UniDashboard,
  UniDiplomaSupplement,
  UniEligibility,
  UniEnvelope,
  UniExportKind,
  UniExportParams,
  UniExportResult,
  UniFee,
  UniFilters,
  UniGraduatePayload,
  UniGraduationResult,
  UniMe,
  UniMobility,
  UniMobilityPayload,
  UniPage,
  UniPlanPreview,
  UniPrerequisite,
  UniPrerequisitePayload,
  UniProgram,
  UniProgramCatalog,
  UniProgramPayload,
  UniExamSession,
  UniRecognitionResult,
  UniSealCheck,
  UniSessionPayload,
  UniSignPayload,
  UniSimulation,
  UniSimulationExam,
  UniStudyPlan,
  UniThesis,
  UniThesisPayload,
  UniTor,
  UniTranscript,
  UniTransferInItem,
  UniGradeEntry,
  UniEnrollmentStatus,
} from '../models';

/** Endpoints of the university student information system (Mod 400): the envelope is unwrapped here. */
@Service()
export class UniversitySisApiService {
  private readonly http = inject(HttpClient);
  private readonly base = `${environment.apiBaseUrl}/university`;

  private data<T>(source: Observable<UniEnvelope<T>>): Observable<T> {
    return source.pipe(map((envelope) => envelope.data));
  }

  private page<T>(source: Observable<UniEnvelope<T[]>>): Observable<UniPage<T>> {
    return source.pipe(map((envelope) => ({ items: envelope.data, meta: envelope.meta ?? null })));
  }

  private list<T>(path: string, filters: UniFilters = {}): Observable<UniPage<T>> {
    return this.page(
      this.http.get<UniEnvelope<T[]>>(`${this.base}/${path}`, {
        params: toHttpParams({ ...filters }),
      }),
    );
  }

  private post<T>(path: string, body: object = {}): Observable<T> {
    return this.data(this.http.post<UniEnvelope<T>>(`${this.base}/${path}`, body));
  }

  private get<T>(path: string): Observable<T> {
    return this.data(this.http.get<UniEnvelope<T>>(`${this.base}/${path}`));
  }

  // --- Persona and dashboard ---

  getMe(): Observable<UniMe> {
    return this.get('me');
  }

  getDashboard(): Observable<UniDashboard> {
    return this.get('dashboard');
  }

  // --- Programs, courses and prerequisites ---

  listPrograms(filters: UniFilters = {}): Observable<UniPage<UniProgram>> {
    return this.list('programs', filters);
  }

  createProgram(payload: UniProgramPayload): Observable<UniProgram> {
    return this.post('programs', payload);
  }

  updateProgram(id: string, payload: Partial<UniProgramPayload>): Observable<UniProgram> {
    return this.data(
      this.http.put<UniEnvelope<UniProgram>>(`${this.base}/programs/${id}`, payload),
    );
  }

  deleteProgram(id: string): Observable<unknown> {
    return this.data(this.http.delete<UniEnvelope<unknown>>(`${this.base}/programs/${id}`));
  }

  getProgramCatalog(id: string): Observable<UniProgramCatalog> {
    return this.get(`programs/${id}/catalog`);
  }

  listCourses(filters: UniFilters = {}): Observable<UniPage<UniCourse>> {
    return this.list('courses', filters);
  }

  createCourse(payload: UniCoursePayload): Observable<UniCourse> {
    return this.post('courses', payload);
  }

  updateCourse(id: string, payload: Partial<UniCoursePayload>): Observable<UniCourse> {
    return this.data(this.http.put<UniEnvelope<UniCourse>>(`${this.base}/courses/${id}`, payload));
  }

  deleteCourse(id: string): Observable<unknown> {
    return this.data(this.http.delete<UniEnvelope<unknown>>(`${this.base}/courses/${id}`));
  }

  savePrerequisite(payload: UniPrerequisitePayload): Observable<UniPrerequisite> {
    return this.post('prerequisites', payload);
  }

  deletePrerequisite(id: string): Observable<unknown> {
    return this.data(this.http.delete<UniEnvelope<unknown>>(`${this.base}/prerequisites/${id}`));
  }

  // --- Careers ---

  listCareers(filters: UniFilters = {}): Observable<UniPage<UniCareer>> {
    return this.list('careers', filters);
  }

  getCareer(id: string): Observable<UniCareerDetail> {
    return this.get(`careers/${id}`);
  }

  createCareer(payload: UniCareerPayload): Observable<UniCareer> {
    return this.post('careers', payload);
  }

  updateCareer(id: string, payload: Partial<UniCareerPayload>): Observable<UniCareer> {
    return this.data(this.http.put<UniEnvelope<UniCareer>>(`${this.base}/careers/${id}`, payload));
  }

  rankAdmissions(payload: {
    degree_program_id: string;
    cohort_year: number;
    seats: number;
  }): Observable<UniCareer[]> {
    return this.post('careers/rank-admissions', payload);
  }

  matriculate(id: string): Observable<UniCareer> {
    return this.post(`careers/${id}/matriculate`);
  }

  changeStatus(
    id: string,
    status: UniEnrollmentStatus,
    notes: string | null,
  ): Observable<UniCareer> {
    return this.post(`careers/${id}/status`, { status, notes });
  }

  renew(id: string, academicYear: string): Observable<UniCareer> {
    return this.post(`careers/${id}/renew`, { academic_year: academicYear });
  }

  switchProgram(
    id: string,
    degreeProgramId: string,
    recognitions: { from_course_id: string; to_course_id: string }[],
  ): Observable<UniCareer> {
    return this.post(`careers/${id}/switch-program`, {
      degree_program_id: degreeProgramId,
      recognitions,
    });
  }

  transferIn(
    id: string,
    institution: string,
    items: UniTransferInItem[],
    notes: string | null,
  ): Observable<UniCareer> {
    return this.post(`careers/${id}/transfer-in`, { institution, items, notes });
  }

  transferOut(id: string, institution: string, notes: string | null): Observable<UniCareer> {
    return this.post(`careers/${id}/transfer-out`, { institution, notes });
  }

  getEvents(id: string): Observable<UniCareerEvent[]> {
    return this.get(`careers/${id}/events`);
  }

  getTranscript(id: string): Observable<UniTranscript> {
    return this.get(`careers/${id}/transcript`);
  }

  getCareerCatalog(id: string): Observable<UniCareerCatalog> {
    return this.get(`careers/${id}/catalog`);
  }

  simulate(id: string, exams: UniSimulationExam[]): Observable<UniSimulation> {
    return this.post(`careers/${id}/simulate-gpa`, { exams });
  }

  // --- Study plans ---

  listPlans(filters: UniFilters = {}): Observable<UniPage<UniStudyPlan>> {
    return this.list('study-plans', filters);
  }

  getCareerPlans(careerId: string): Observable<UniStudyPlan[]> {
    return this.get(`careers/${careerId}/study-plans`);
  }

  previewPlan(careerId: string, courseIds: string[]): Observable<UniPlanPreview> {
    return this.post(`careers/${careerId}/study-plans/preview`, { course_ids: courseIds });
  }

  createPlan(
    careerId: string,
    payload: { academic_year: string; curriculum?: string | null; course_ids: string[] },
  ): Observable<UniStudyPlan> {
    return this.post(`careers/${careerId}/study-plans`, payload);
  }

  updatePlan(
    id: string,
    payload: { curriculum?: string | null; course_ids: string[] },
  ): Observable<UniStudyPlan> {
    return this.data(
      this.http.put<UniEnvelope<UniStudyPlan>>(`${this.base}/study-plans/${id}`, payload),
    );
  }

  submitPlan(id: string): Observable<UniStudyPlan> {
    return this.post(`study-plans/${id}/submit`);
  }

  approvePlan(id: string): Observable<UniStudyPlan> {
    return this.post(`study-plans/${id}/approve`);
  }

  rejectPlan(id: string, reason: string): Observable<UniStudyPlan> {
    return this.post(`study-plans/${id}/reject`, { reason });
  }

  // --- Tuition and exports ---

  listFees(filters: UniFilters = {}): Observable<UniPage<UniFee>> {
    return this.list('tuition', filters);
  }

  getCareerFees(careerId: string): Observable<UniCareerFees> {
    return this.get(`careers/${careerId}/tuition`);
  }

  assess(careerId: string, payload: UniAssessPayload): Observable<UniFee[]> {
    return this.post(`careers/${careerId}/tuition/assess`, payload);
  }

  markPaid(id: string, paidAt: string | null = null): Observable<UniFee> {
    return this.post(`tuition/${id}/mark-paid`, paidAt === null ? {} : { paid_at: paidAt });
  }

  sweepOverdue(): Observable<{ flagged: number }> {
    return this.post('tuition/sweep-overdue');
  }

  runExport(kind: UniExportKind, params: UniExportParams): Observable<UniExportResult> {
    return this.post(`exports/${kind}`, params);
  }

  // --- Exams ---

  listSessions(filters: UniFilters = {}): Observable<UniPage<UniExamSession>> {
    return this.list('exam-sessions', filters);
  }

  createSession(payload: UniSessionPayload): Observable<UniExamSession> {
    return this.post('exam-sessions', payload);
  }

  updateSession(id: string, payload: Partial<UniSessionPayload>): Observable<UniExamSession> {
    return this.data(
      this.http.put<UniEnvelope<UniExamSession>>(`${this.base}/exam-sessions/${id}`, payload),
    );
  }

  deleteSession(id: string): Observable<unknown> {
    return this.data(this.http.delete<UniEnvelope<unknown>>(`${this.base}/exam-sessions/${id}`));
  }

  closeBooking(id: string): Observable<UniExamSession> {
    return this.post(`exam-sessions/${id}/close-booking`);
  }

  getSessionBookings(id: string): Observable<UniBooking[]> {
    return this.get(`exam-sessions/${id}/bookings`);
  }

  enterGrades(id: string, grades: UniGradeEntry[]): Observable<UniBooking[]> {
    return this.data(
      this.http.put<UniEnvelope<UniBooking[]>>(`${this.base}/exam-sessions/${id}/grades`, {
        grades,
      }),
    );
  }

  publishGrades(id: string): Observable<UniExamSession> {
    return this.post(`exam-sessions/${id}/publish-grades`);
  }

  applySilentConsent(id: string): Observable<{ accepted: number }> {
    return this.post(`exam-sessions/${id}/apply-silent-consent`);
  }

  closeMinutes(id: string, payload: UniSignPayload): Observable<UniExamSession> {
    return this.post(`exam-sessions/${id}/close-minutes`, payload);
  }

  verifySeal(id: string): Observable<UniSealCheck> {
    return this.get(`exam-sessions/${id}/verify-seal`);
  }

  getExamBoard(careerId: string): Observable<UniBoardRow[]> {
    return this.get(`careers/${careerId}/exam-board`);
  }

  getCareerBookings(careerId: string): Observable<UniBooking[]> {
    return this.get(`careers/${careerId}/bookings`);
  }

  getEligibility(sessionId: string, careerId: string): Observable<UniEligibility> {
    return this.data(
      this.http.get<UniEnvelope<UniEligibility>>(
        `${this.base}/exam-sessions/${sessionId}/eligibility`,
        {
          params: toHttpParams({ career_id: careerId }),
        },
      ),
    );
  }

  book(sessionId: string, careerId: string): Observable<UniBooking> {
    return this.post(`exam-sessions/${sessionId}/bookings`, { career_id: careerId });
  }

  cancelBooking(id: string): Observable<UniBooking> {
    return this.data(this.http.delete<UniEnvelope<UniBooking>>(`${this.base}/bookings/${id}`));
  }

  decide(id: string, decision: 'accepted' | 'rejected'): Observable<UniBooking> {
    return this.post(`bookings/${id}/decision`, { decision });
  }

  completeSurvey(
    careerId: string,
    payload: {
      course_module_id: string;
      academic_year: string;
      answers: Record<string, string | number>;
    },
  ): Observable<{ id: string; completed_at: string }> {
    return this.post(`careers/${careerId}/anvur-surveys`, payload);
  }

  // --- Mobility ---

  listMobility(filters: UniFilters = {}): Observable<UniPage<UniMobility>> {
    return this.list('mobility', filters);
  }

  getCareerMobility(careerId: string): Observable<UniMobility[]> {
    return this.get(`careers/${careerId}/mobility`);
  }

  proposeMobility(careerId: string, payload: UniMobilityPayload): Observable<UniMobility> {
    return this.post(`careers/${careerId}/mobility`, payload);
  }

  submitMobility(id: string): Observable<UniMobility> {
    return this.post(`mobility/${id}/submit`);
  }

  approveMobility(id: string): Observable<UniMobility> {
    return this.post(`mobility/${id}/approve`);
  }

  rejectMobility(id: string, reason: string): Observable<UniMobility> {
    return this.post(`mobility/${id}/reject`, { reason });
  }

  ingestTor(id: string, tor: UniTor): Observable<UniMobility> {
    return this.post(`mobility/${id}/tor`, tor);
  }

  recognizeMobility(id: string): Observable<UniRecognitionResult> {
    return this.post(`mobility/${id}/recognize`);
  }

  // --- Thesis and graduation ---

  listTheses(filters: UniFilters = {}): Observable<UniPage<UniThesis>> {
    return this.list('thesis', filters);
  }

  getCareerGraduation(careerId: string): Observable<UniCareerGraduation> {
    return this.get(`careers/${careerId}/graduation`);
  }

  requestThesis(careerId: string, payload: UniThesisPayload): Observable<UniThesis> {
    return this.post(`careers/${careerId}/thesis`, payload);
  }

  approveThesis(id: string): Observable<UniThesis> {
    return this.post(`thesis/${id}/approve-supervisor`);
  }

  recordPlagiarism(id: string, similarityScore: number): Observable<UniThesis> {
    return this.post(`thesis/${id}/plagiarism`, { similarity_score: similarityScore });
  }

  depositThesis(id: string, file: File): Observable<UniThesis> {
    const body = new FormData();
    body.append('file', file, file.name);
    return this.post(`thesis/${id}/deposit`, body);
  }

  scheduleGraduation(id: string, date: string): Observable<UniThesis> {
    return this.post(`thesis/${id}/schedule`, { graduation_session_date: date });
  }

  graduate(id: string, payload: UniGraduatePayload): Observable<UniGraduationResult> {
    return this.post(`thesis/${id}/graduate`, payload);
  }

  getSupplement(thesisId: string): Observable<UniDiplomaSupplement> {
    return this.get(`thesis/${thesisId}/diploma-supplement`);
  }

  /** Printable HTML of the Diploma Supplement (primary language and English side by side). */
  getSupplementHtml(thesisId: string): Observable<Blob> {
    return this.http.get(`${this.base}/thesis/${thesisId}/diploma-supplement`, {
      params: toHttpParams({ format: 'html' }),
      responseType: 'blob',
    });
  }

  /** The Open Badge / Verifiable Credential (JSON-LD) of the degree. */
  getOpenBadge(thesisId: string): Observable<Blob> {
    return this.http.get(`${this.base}/thesis/${thesisId}/open-badge`, { responseType: 'blob' });
  }
}
