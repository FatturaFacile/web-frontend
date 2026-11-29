import { HttpClient } from '@angular/common/http';
import { inject, Service } from '@angular/core';
import { environment } from '@env';
import { Observable } from 'rxjs';
import { toHttpParams } from '../http/laravel-http.utils';
import {
  SsAttendanceEntry,
  SsAvailability,
  SsAvailabilityPayload,
  SsBoard,
  SsBoardFilters,
  SsBookLessonPayload,
  SsCourse,
  SsCourseFilters,
  SsCoursePayload,
  SsCourseStatus,
  SsEnrollment,
  SsEnrollPayload,
  SsEnvelope,
  SsGenerateResult,
  SsInstructor,
  SsInstructorFilters,
  SsInstructorPayload,
  SsInvoiceResult,
  SsItemStatus,
  SsLesson,
  SsLessonFilters,
  SsLevelBoard,
  SsPackageItem,
  SsPackageItemPayload,
  SsPayoutStatement,
  SsPayoutSummary,
  SsPublicAvailability,
  SsPublicAvailabilityQuery,
  SsPublicCatalogue,
  SsPublicConfirmation,
  SsPublicCourse,
  SsPublicCourseFilters,
  SsPublicEnrollPayload,
  SsPublicLessonPayload,
  SsReference,
  SsReschedulePayload,
  SsRotationQuery,
  SsRotationRow,
  SsSettings,
  SsSettingsPayload,
  SsStats,
  SsTransferMove,
} from '../models';

type Envelope<T> = Observable<SsEnvelope<T>>;

/** Endpoints of the ski school, alpine guide and outdoor centre module (Mod 286). */
@Service()
export class SkiSchoolApiService {
  private readonly http = inject(HttpClient);
  private readonly base = `${environment.apiBaseUrl}/ski-school`;

  getStats(): Envelope<SsStats> {
    return this.http.get<SsEnvelope<SsStats>>(`${this.base}/dashboard/stats`);
  }

  getReference(): Envelope<SsReference> {
    return this.http.get<SsEnvelope<SsReference>>(`${this.base}/reference`);
  }

  saveSettings(payload: SsSettingsPayload): Envelope<SsSettings> {
    return this.http.put<SsEnvelope<SsSettings>>(`${this.base}/settings`, payload);
  }

  // --- Instructors ---

  listInstructors(filters: SsInstructorFilters = {}): Envelope<SsInstructor[]> {
    return this.http.get<SsEnvelope<SsInstructor[]>>(`${this.base}/instructors`, {
      params: toHttpParams({ ...filters }),
    });
  }

  getInstructor(id: string): Envelope<SsInstructor> {
    return this.http.get<SsEnvelope<SsInstructor>>(`${this.base}/instructors/${id}`);
  }

  saveInstructor(payload: SsInstructorPayload, id: string | null = null): Envelope<SsInstructor> {
    return id === null
      ? this.http.post<SsEnvelope<SsInstructor>>(`${this.base}/instructors`, payload)
      : this.http.put<SsEnvelope<SsInstructor>>(`${this.base}/instructors/${id}`, payload);
  }

  deleteInstructor(id: string): Envelope<null> {
    return this.http.delete<SsEnvelope<null>>(`${this.base}/instructors/${id}`);
  }

  addAvailability(instructorId: string, payload: SsAvailabilityPayload): Envelope<SsAvailability> {
    return this.http.post<SsEnvelope<SsAvailability>>(
      `${this.base}/instructors/${instructorId}/availability`,
      payload,
    );
  }

  removeAvailability(id: string): Envelope<null> {
    return this.http.delete<SsEnvelope<null>>(`${this.base}/availability/${id}`);
  }

  // --- Planning board ---

  getBoard(filters: SsBoardFilters = {}): Envelope<SsBoard> {
    return this.http.get<SsEnvelope<SsBoard>>(`${this.base}/planning/board`, {
      params: toHttpParams({ ...filters }),
    });
  }

  getRotation(query: SsRotationQuery): Envelope<SsRotationRow[]> {
    return this.http.get<SsEnvelope<SsRotationRow[]>>(`${this.base}/planning/rotation`, {
      params: toHttpParams({ ...query }),
    });
  }

  // --- Lessons ---

  listLessons(filters: SsLessonFilters = {}): Envelope<SsLesson[]> {
    return this.http.get<SsEnvelope<SsLesson[]>>(`${this.base}/lessons`, {
      params: toHttpParams({ ...filters }),
    });
  }

  getLesson(id: string): Envelope<SsLesson> {
    return this.http.get<SsEnvelope<SsLesson>>(`${this.base}/lessons/${id}`);
  }

  bookLesson(payload: SsBookLessonPayload): Envelope<SsLesson> {
    return this.http.post<SsEnvelope<SsLesson>>(`${this.base}/lessons`, payload);
  }

  /** Without an instructor id the fair rotation picks the instructor. */
  assignLesson(id: string, instructorId: string | null): Envelope<SsLesson> {
    return this.http.post<SsEnvelope<SsLesson>>(`${this.base}/lessons/${id}/assign`, {
      instructor_id: instructorId,
    });
  }

  rescheduleLesson(id: string, payload: SsReschedulePayload): Envelope<SsLesson> {
    return this.http.put<SsEnvelope<SsLesson>>(`${this.base}/lessons/${id}/reschedule`, payload);
  }

  cancelLesson(id: string, noShow = false): Envelope<SsLesson> {
    return this.http.post<SsEnvelope<SsLesson>>(`${this.base}/lessons/${id}/cancel`, {
      no_show: noShow,
    });
  }

  completeLesson(id: string): Envelope<SsLesson> {
    return this.http.post<SsEnvelope<SsLesson>>(`${this.base}/lessons/${id}/complete`, {});
  }

  saveLessonPackage(id: string, items: SsPackageItemPayload[]): Envelope<SsPackageItem[]> {
    return this.http.put<SsEnvelope<SsPackageItem[]>>(`${this.base}/lessons/${id}/package`, {
      items,
    });
  }

  invoiceLesson(id: string, contactId: string | null): Envelope<SsInvoiceResult> {
    return this.http.post<SsEnvelope<SsInvoiceResult>>(`${this.base}/lessons/${id}/invoice`, {
      contact_id: contactId,
    });
  }

  setPackageItemStatus(id: string, status: SsItemStatus): Envelope<SsPackageItem> {
    return this.http.put<SsEnvelope<SsPackageItem>>(`${this.base}/package-items/${id}`, { status });
  }

  // --- Group courses ---

  listCourses(filters: SsCourseFilters = {}): Envelope<SsCourse[]> {
    return this.http.get<SsEnvelope<SsCourse[]>>(`${this.base}/courses`, {
      params: toHttpParams({ ...filters }),
    });
  }

  getCourse(id: string): Envelope<SsCourse> {
    return this.http.get<SsEnvelope<SsCourse>>(`${this.base}/courses/${id}`);
  }

  saveCourse(payload: SsCoursePayload, id: string | null = null): Envelope<SsCourse> {
    return id === null
      ? this.http.post<SsEnvelope<SsCourse>>(`${this.base}/courses`, payload)
      : this.http.put<SsEnvelope<SsCourse>>(`${this.base}/courses/${id}`, payload);
  }

  setCourseStatus(id: string, status: SsCourseStatus): Envelope<SsCourse> {
    return this.http.post<SsEnvelope<SsCourse>>(`${this.base}/courses/${id}/status`, { status });
  }

  getLevelBoard(
    weekStart: string,
    discipline?: string | null,
    language?: string | null,
  ): Envelope<SsLevelBoard> {
    return this.http.get<SsEnvelope<SsLevelBoard>>(`${this.base}/level-board`, {
      params: toHttpParams({ week_start: weekStart, discipline, language }),
    });
  }

  enroll(courseId: string, payload: SsEnrollPayload): Envelope<SsEnrollment> {
    return this.http.post<SsEnvelope<SsEnrollment>>(
      `${this.base}/courses/${courseId}/enrollments`,
      payload,
    );
  }

  withdraw(enrollmentId: string): Envelope<SsEnrollment> {
    return this.http.delete<SsEnvelope<SsEnrollment>>(`${this.base}/enrollments/${enrollmentId}`);
  }

  transferStudents(moves: SsTransferMove[], reason: string | null): Envelope<SsEnrollment[]> {
    return this.http.post<SsEnvelope<SsEnrollment[]>>(`${this.base}/students/transfer`, {
      moves,
      reason,
    });
  }

  recordAttendance(
    courseId: string,
    attendanceDate: string,
    entries: SsAttendanceEntry[],
  ): Envelope<{ saved: number }> {
    return this.http.post<SsEnvelope<{ saved: number }>>(
      `${this.base}/courses/${courseId}/attendance`,
      { attendance_date: attendanceDate, entries },
    );
  }

  /** The bibs / passes of a course as a PDF (the request is authenticated, so it is fetched as a blob). */
  downloadBibs(courseId: string): Observable<Blob> {
    return this.http.get(`${this.base}/courses/${courseId}/bibs`, { responseType: 'blob' });
  }

  saveEnrollmentPackage(id: string, items: SsPackageItemPayload[]): Envelope<SsPackageItem[]> {
    return this.http.put<SsEnvelope<SsPackageItem[]>>(`${this.base}/enrollments/${id}/package`, {
      items,
    });
  }

  invoiceEnrollment(id: string, contactId: string | null): Envelope<SsInvoiceResult> {
    return this.http.post<SsEnvelope<SsInvoiceResult>>(`${this.base}/enrollments/${id}/invoice`, {
      contact_id: contactId,
    });
  }

  // --- Payouts ---

  getPayoutSummary(month: string): Envelope<SsPayoutSummary> {
    return this.http.get<SsEnvelope<SsPayoutSummary>>(`${this.base}/payouts/summary`, {
      params: toHttpParams({ month }),
    });
  }

  listStatements(
    month?: string | null,
    instructorId?: string | null,
  ): Envelope<SsPayoutStatement[]> {
    return this.http.get<SsEnvelope<SsPayoutStatement[]>>(`${this.base}/payout-statements`, {
      params: toHttpParams({ month, instructor_id: instructorId }),
    });
  }

  getStatement(id: string): Envelope<SsPayoutStatement> {
    return this.http.get<SsEnvelope<SsPayoutStatement>>(`${this.base}/payout-statements/${id}`);
  }

  generateStatements(
    month: string,
    instructorId: string | null = null,
  ): Envelope<SsGenerateResult> {
    return this.http.post<SsEnvelope<SsGenerateResult>>(`${this.base}/payout-statements/generate`, {
      month,
      instructor_id: instructorId,
    });
  }

  issueStatement(id: string): Envelope<SsPayoutStatement> {
    return this.http.post<SsEnvelope<SsPayoutStatement>>(
      `${this.base}/payout-statements/${id}/issue`,
      {},
    );
  }

  payStatement(id: string): Envelope<SsPayoutStatement> {
    return this.http.post<SsEnvelope<SsPayoutStatement>>(
      `${this.base}/payout-statements/${id}/pay`,
      {},
    );
  }

  discardStatement(id: string): Envelope<null> {
    return this.http.delete<SsEnvelope<null>>(`${this.base}/payout-statements/${id}`);
  }

  downloadStatementPdf(id: string): Observable<Blob> {
    return this.http.get(`${this.base}/payout-statements/${id}/pdf`, { responseType: 'blob' });
  }

  // --- Public booking portal (no login: the slug of the school is the credential) ---

  private publicBase(slug: string): string {
    return `${this.base}/public/${encodeURIComponent(slug)}`;
  }

  getPublicCatalogue(slug: string): Envelope<SsPublicCatalogue> {
    return this.http.get<SsEnvelope<SsPublicCatalogue>>(`${this.publicBase(slug)}/catalogue`);
  }

  getPublicAvailability(
    slug: string,
    query: SsPublicAvailabilityQuery,
  ): Envelope<SsPublicAvailability> {
    return this.http.get<SsEnvelope<SsPublicAvailability>>(
      `${this.publicBase(slug)}/availability`,
      {
        params: toHttpParams({ ...query }),
      },
    );
  }

  getPublicCourses(slug: string, filters: SsPublicCourseFilters = {}): Envelope<SsPublicCourse[]> {
    return this.http.get<SsEnvelope<SsPublicCourse[]>>(`${this.publicBase(slug)}/courses`, {
      params: toHttpParams({ ...filters }),
    });
  }

  bookPublicLesson(slug: string, payload: SsPublicLessonPayload): Envelope<SsPublicConfirmation> {
    return this.http.post<SsEnvelope<SsPublicConfirmation>>(
      `${this.publicBase(slug)}/lessons`,
      payload,
    );
  }

  enrollPublic(
    slug: string,
    courseId: string,
    payload: SsPublicEnrollPayload,
  ): Envelope<SsPublicConfirmation> {
    return this.http.post<SsEnvelope<SsPublicConfirmation>>(
      `${this.publicBase(slug)}/courses/${courseId}/enrollments`,
      payload,
    );
  }
}
