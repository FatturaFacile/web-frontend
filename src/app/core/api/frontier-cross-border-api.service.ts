import { HttpClient } from '@angular/common/http';
import { inject, Service } from '@angular/core';
import { environment } from '@env';
import { Observable } from 'rxjs';
import { toHttpParams } from '../http/http-params.utils';
import {
  ApiResponse,
  Art165Query,
  Art165SimulationPayload,
  Art165Statement,
  CrossBorderBreakdown,
  FrontierAttendanceAttestation,
  FrontierMunicipality,
  FrontierMunicipalityPayload,
  FrontierProfile,
  FrontierProfilePayload,
  FrontierSalaryCertificate,
  MunicipalCompensation,
  TeleworkDashboard,
  TeleworkImportResult,
  TeleworkLogInput,
  TeleworkLogs,
  TeleworkNoticeResult,
  TeleworkRequestPayload,
  TeleworkRequestValidation,
} from '../models';

/** Cross-border frontier workers IT-CH: fiscal profile, telework ledger, Art. 165 TUIR statement and certificates. */
@Service()
export class FrontierCrossBorderApiService {
  private readonly http = inject(HttpClient);
  private readonly base = environment.apiBaseUrl;
  private readonly workers = `${environment.apiBaseUrl}/frontier-workers`;

  // --- Employee fiscal profile ---

  getProfile(employeeId: string, year?: number): Observable<ApiResponse<FrontierProfile>> {
    return this.http.get<ApiResponse<FrontierProfile>>(`${this.base}/employees/${employeeId}/frontier-profile`, {
      params: toHttpParams({ year }),
    });
  }

  saveProfile(employeeId: string, payload: FrontierProfilePayload): Observable<ApiResponse<FrontierProfile>> {
    return this.http.put<ApiResponse<FrontierProfile>>(`${this.base}/employees/${employeeId}/frontier-profile`, payload);
  }

  // --- Border municipalities ---

  getMunicipalities(search?: string): Observable<ApiResponse<FrontierMunicipality[]>> {
    return this.http.get<ApiResponse<FrontierMunicipality[]>>(`${this.workers}/border-municipalities`, {
      params: toHttpParams({ search }),
    });
  }

  createMunicipality(payload: FrontierMunicipalityPayload): Observable<ApiResponse<FrontierMunicipality>> {
    return this.http.post<ApiResponse<FrontierMunicipality>>(`${this.workers}/border-municipalities`, payload);
  }

  // --- Telework ---

  getTeleworkDashboard(year: number): Observable<ApiResponse<TeleworkDashboard>> {
    return this.http.get<ApiResponse<TeleworkDashboard>>(`${this.workers}/telework-dashboard`, {
      params: toHttpParams({ year }),
    });
  }

  getTeleworkLogs(employeeId: string, year: number): Observable<ApiResponse<TeleworkLogs>> {
    return this.http.get<ApiResponse<TeleworkLogs>>(`${this.workers}/${employeeId}/telework-logs`, {
      params: toHttpParams({ year }),
    });
  }

  saveTeleworkLogs(employeeId: string, year: number, logs: TeleworkLogInput[]): Observable<ApiResponse<TeleworkLogs>> {
    return this.http.put<ApiResponse<TeleworkLogs>>(`${this.workers}/${employeeId}/telework-logs`, { year, logs });
  }

  /** Fills the ledger of the year with the attendance and remote days; the year travels in the query string. */
  importAttendance(employeeId: string, year: number): Observable<ApiResponse<TeleworkImportResult>> {
    return this.http.post<ApiResponse<TeleworkImportResult>>(
      `${this.workers}/${employeeId}/telework-logs/import-attendance`,
      {},
      { params: toHttpParams({ year }) },
    );
  }

  validateTeleworkRequest(
    employeeId: string,
    payload: TeleworkRequestPayload,
  ): Observable<ApiResponse<TeleworkRequestValidation>> {
    return this.http.post<ApiResponse<TeleworkRequestValidation>>(
      `${this.workers}/${employeeId}/telework-requests/validate`,
      payload,
    );
  }

  sendTeleworkNotice(employeeId: string, year: number, message?: string): Observable<ApiResponse<TeleworkNoticeResult>> {
    return this.http.post<ApiResponse<TeleworkNoticeResult>>(`${this.workers}/${employeeId}/telework-notices`, {
      year,
      message,
    });
  }

  // --- Payslip breakdown ---

  getBreakdown(
    employeeId: string,
    payslipId: string,
    exchangeRate?: number | string | null,
  ): Observable<ApiResponse<CrossBorderBreakdown>> {
    return this.http.get<ApiResponse<CrossBorderBreakdown>>(
      `${this.workers}/${employeeId}/payslips/${payslipId}/cross-border-breakdown`,
      { params: toHttpParams({ exchange_rate: exchangeRate }) },
    );
  }

  // --- Art. 165 TUIR ---

  getStatement(employeeId: string, query: Art165Query): Observable<ApiResponse<Art165Statement>> {
    return this.http.get<ApiResponse<Art165Statement>>(`${this.workers}/${employeeId}/tax-statement-art165`, {
      params: toHttpParams(query),
    });
  }

  saveStatement(employeeId: string, query: Art165Query): Observable<ApiResponse<Art165Statement>> {
    return this.http.post<ApiResponse<Art165Statement>>(`${this.workers}/${employeeId}/tax-statement-art165`, query);
  }

  statementPdf(employeeId: string, query: Art165Query): Observable<Blob> {
    return this.http.get(`${this.workers}/${employeeId}/tax-statement-art165/pdf`, {
      params: toHttpParams(query),
      responseType: 'blob',
    });
  }

  simulateArt165(payload: Art165SimulationPayload): Observable<ApiResponse<Art165Statement>> {
    return this.http.post<ApiResponse<Art165Statement>>(`${this.workers}/tax-simulations/art165`, payload);
  }

  // --- Certificates and exports ---

  getSalaryCertificate(employeeId: string, year: number): Observable<ApiResponse<FrontierSalaryCertificate>> {
    return this.http.get<ApiResponse<FrontierSalaryCertificate>>(`${this.workers}/${employeeId}/salary-certificate`, {
      params: toHttpParams({ year }),
    });
  }

  salaryCertificatePdf(employeeId: string, year: number): Observable<Blob> {
    return this.http.get(`${this.workers}/${employeeId}/salary-certificate/pdf`, {
      params: toHttpParams({ year }),
      responseType: 'blob',
    });
  }

  getAttendanceAttestation(employeeId: string, year: number): Observable<ApiResponse<FrontierAttendanceAttestation>> {
    return this.http.get<ApiResponse<FrontierAttendanceAttestation>>(
      `${this.workers}/${employeeId}/attendance-attestation`,
      { params: toHttpParams({ year }) },
    );
  }

  attendanceAttestationPdf(employeeId: string, year: number): Observable<Blob> {
    return this.http.get(`${this.workers}/${employeeId}/attendance-attestation/pdf`, {
      params: toHttpParams({ year }),
      responseType: 'blob',
    });
  }

  getMunicipalCompensation(year: number): Observable<ApiResponse<MunicipalCompensation>> {
    return this.http.get<ApiResponse<MunicipalCompensation>>(`${this.workers}/municipal-compensation`, {
      params: toHttpParams({ year }),
    });
  }

  municipalCompensationExport(year: number): Observable<Blob> {
    return this.http.get(`${this.workers}/municipal-compensation-export`, {
      params: toHttpParams({ year }),
      responseType: 'blob',
    });
  }
}
