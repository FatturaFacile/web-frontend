import { HttpClient, HttpParams, HttpResponse } from '@angular/common/http';
import { inject, Service } from '@angular/core';
import { environment } from '@env';
import { map, Observable } from 'rxjs';
import {
  AttendanceApprovals,
  AttendanceAuditQuery,
  AttendanceClockPayload,
  AttendanceClockResult,
  AttendanceCorrection,
  AttendanceCorrectionPayload,
  AttendanceCorrectionStatus,
  AttendanceDownload,
  AttendanceGeofenceSite,
  AttendanceGeofenceSitePayload,
  AttendanceKioskTokenResult,
  AttendanceMonthlyClosePayload,
  AttendanceMonthlyCloseResult,
  AttendanceMonthlyTimesheet,
  AttendancePagedResponse,
  AttendanceProfile,
  AttendanceProfilePayload,
  AttendanceResponse,
  AttendanceSimplifiedPayload,
  AttendanceStatus,
  AttendanceTimeBankStatus,
  AttendanceTimesheet,
} from '../models';

/** Pulls the file name out of a `Content-Disposition: attachment; filename="..."` header. */
export function filenameOfDisposition(header: string | null, fallback: string): string {
  if (!header) {
    return fallback;
  }
  const encoded = /filename\*=UTF-8''([^;]+)/i.exec(header);
  if (encoded) {
    try {
      return decodeURIComponent(encoded[1].trim());
    } catch {
      // Fall through to the plain filename.
    }
  }
  const plain = /filename="?([^";]+)"?/i.exec(header);
  return plain ? plain[1].trim() : fallback;
}

/** Employee and personnel office endpoints of the attendance and time tracking module (Mod 072). */
@Service()
export class AttendanceApiService {
  private readonly http = inject(HttpClient);
  private readonly base = `${environment.apiBaseUrl}/attendance`;

  // --- Clock (every employee) ---

  getStatus(employeeId?: string): Observable<AttendanceResponse<AttendanceStatus>> {
    return this.http.get<AttendanceResponse<AttendanceStatus>>(`${this.base}/status`, {
      params: this.params({ employee_id: employeeId }),
    });
  }

  getActiveSites(): Observable<AttendanceResponse<AttendanceGeofenceSite[]>> {
    return this.http.get<AttendanceResponse<AttendanceGeofenceSite[]>>(`${this.base}/sites`);
  }

  clock(payload: AttendanceClockPayload): Observable<AttendanceResponse<AttendanceClockResult>> {
    return this.http.post<AttendanceResponse<AttendanceClockResult>>(`${this.base}/clock`, payload);
  }

  simplifiedDaily(
    payload: AttendanceSimplifiedPayload,
  ): Observable<AttendanceResponse<AttendanceClockResult>> {
    return this.http.post<AttendanceResponse<AttendanceClockResult>>(
      `${this.base}/simplified-daily`,
      payload,
    );
  }

  // --- Timesheets, time bank and corrections ---

  getMonthlyTimesheet(
    year: number,
    month: number,
    employeeId?: string,
  ): Observable<AttendanceResponse<AttendanceMonthlyTimesheet>> {
    return this.http.get<AttendanceResponse<AttendanceMonthlyTimesheet>>(
      `${this.base}/timesheets/monthly`,
      { params: this.params({ year, month, employee_id: employeeId }) },
    );
  }

  /** `me` is the signed-in employee. */
  getTimeBank(employeeId = 'me'): Observable<AttendanceResponse<AttendanceTimeBankStatus>> {
    return this.http.get<AttendanceResponse<AttendanceTimeBankStatus>>(
      `${this.base}/time-bank/${employeeId}`,
    );
  }

  getCorrections(filters?: {
    status?: AttendanceCorrectionStatus;
    employee_id?: string;
    page?: number;
  }): Observable<AttendancePagedResponse<AttendanceCorrection>> {
    return this.http.get<AttendancePagedResponse<AttendanceCorrection>>(
      `${this.base}/corrections`,
      {
        params: this.params({ ...filters }),
      },
    );
  }

  requestCorrection(
    payload: AttendanceCorrectionPayload,
  ): Observable<AttendanceResponse<AttendanceCorrection>> {
    return this.http.post<AttendanceResponse<AttendanceCorrection>>(
      `${this.base}/corrections`,
      payload,
    );
  }

  // --- Personnel office ---

  getApprovals(
    year: number,
    month: number,
    jurisdiction?: string,
  ): Observable<AttendanceResponse<AttendanceApprovals>> {
    return this.http.get<AttendanceResponse<AttendanceApprovals>>(`${this.base}/approvals`, {
      params: this.params({ year, month, jurisdiction }),
    });
  }

  approveCorrection(id: string): Observable<AttendanceResponse<AttendanceCorrection>> {
    return this.http.post<AttendanceResponse<AttendanceCorrection>>(
      `${this.base}/corrections/${id}/approve`,
      {},
    );
  }

  rejectCorrection(
    id: string,
    rejectionReason: string,
  ): Observable<AttendanceResponse<AttendanceCorrection>> {
    return this.http.post<AttendanceResponse<AttendanceCorrection>>(
      `${this.base}/corrections/${id}/reject`,
      { rejection_reason: rejectionReason },
    );
  }

  validateDay(id: string, note?: string): Observable<AttendanceResponse<AttendanceTimesheet>> {
    return this.http.post<AttendanceResponse<AttendanceTimesheet>>(
      `${this.base}/timesheets/${id}/validate`,
      note ? { note } : {},
    );
  }

  closeMonth(
    payload: AttendanceMonthlyClosePayload,
  ): Observable<AttendanceResponse<AttendanceMonthlyCloseResult>> {
    return this.http.post<AttendanceResponse<AttendanceMonthlyCloseResult>>(
      `${this.base}/timesheets/monthly-close`,
      payload,
    );
  }

  // --- Geofence sites and kiosk tokens ---

  getSites(filters?: {
    is_active?: boolean;
    country_code?: string;
    q?: string;
    page?: number;
  }): Observable<AttendancePagedResponse<AttendanceGeofenceSite>> {
    return this.http.get<AttendancePagedResponse<AttendanceGeofenceSite>>(
      `${this.base}/geofence-sites`,
      { params: this.params({ per_page: 100, ...filters }) },
    );
  }

  createSite(
    payload: AttendanceGeofenceSitePayload,
  ): Observable<AttendanceResponse<AttendanceGeofenceSite>> {
    return this.http.post<AttendanceResponse<AttendanceGeofenceSite>>(
      `${this.base}/geofence-sites`,
      payload,
    );
  }

  updateSite(
    id: string,
    payload: AttendanceGeofenceSitePayload,
  ): Observable<AttendanceResponse<AttendanceGeofenceSite>> {
    return this.http.put<AttendanceResponse<AttendanceGeofenceSite>>(
      `${this.base}/geofence-sites/${id}`,
      payload,
    );
  }

  deleteSite(id: string): Observable<AttendanceResponse<null>> {
    return this.http.delete<AttendanceResponse<null>>(`${this.base}/geofence-sites/${id}`);
  }

  issueKioskToken(id: string): Observable<AttendanceResponse<AttendanceKioskTokenResult>> {
    return this.http.post<AttendanceResponse<AttendanceKioskTokenResult>>(
      `${this.base}/geofence-sites/${id}/kiosk-token`,
      {},
    );
  }

  revokeKioskToken(id: string): Observable<AttendanceResponse<AttendanceGeofenceSite>> {
    return this.http.delete<AttendanceResponse<AttendanceGeofenceSite>>(
      `${this.base}/geofence-sites/${id}/kiosk-token`,
    );
  }

  // --- Profiles ---

  getProfiles(filters?: {
    jurisdiction?: string;
    seco_regime?: string;
    page?: number;
  }): Observable<AttendancePagedResponse<AttendanceProfile>> {
    return this.http.get<AttendancePagedResponse<AttendanceProfile>>(`${this.base}/profiles`, {
      params: this.params({ per_page: 100, ...filters }),
    });
  }

  getProfile(employeeId: string): Observable<AttendanceResponse<AttendanceProfile>> {
    return this.http.get<AttendanceResponse<AttendanceProfile>>(
      `${this.base}/profiles/${employeeId}`,
    );
  }

  saveProfile(
    employeeId: string,
    payload: AttendanceProfilePayload,
  ): Observable<AttendanceResponse<AttendanceProfile>> {
    return this.http.put<AttendanceResponse<AttendanceProfile>>(
      `${this.base}/profiles/${employeeId}`,
      payload,
    );
  }

  // --- Audit export ---

  /** The inspection audit as a file (CSV, JSON or PDF) for an authenticated download. */
  downloadAudit(query: AttendanceAuditQuery): Observable<AttendanceDownload> {
    return this.http
      .get(`${this.base}/audit-export`, {
        params: this.params({ ...query }),
        observe: 'response',
        responseType: 'blob',
      })
      .pipe(
        map((response: HttpResponse<Blob>) => ({
          blob: response.body ?? new Blob(),
          filename: filenameOfDisposition(
            response.headers.get('Content-Disposition'),
            `attendance-audit-${query.jurisdiction}-${query.from}_${query.to}.${query.format}`,
          ),
        })),
      );
  }

  private params(values: Record<string, string | number | boolean | undefined | null>): HttpParams {
    let params = new HttpParams();
    for (const [key, value] of Object.entries(values)) {
      if (value !== undefined && value !== null && value !== '') {
        params = params.set(key, String(value));
      }
    }
    return params;
  }
}
