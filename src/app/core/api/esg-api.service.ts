import { HttpClient, HttpParams } from '@angular/common/http';
import { inject, Service } from '@angular/core';
import { environment } from '@env';
import { Observable } from 'rxjs';
import {
  EsgDisclosureReport,
  EsgEmissionEntry,
  EsgEntryFilters,
  EsgEntryRequest,
  EsgFootprint,
  EsgLegalEntity,
  EsgLibraryFactor,
  EsgLibraryFilters,
  EsgReportRequest,
  EsgReportingPeriod,
  EsgResponse,
  EsgSocialGovernance,
  EsgSocialGovernanceOverride,
  EsgSyncResult,
  EsgUtilityBillRequest,
} from '../models';

/** ESG and carbon cockpit (Mod 100): footprint, emission ledger, utility bill import, social and governance, reports. */
@Service()
export class EsgApiService {
  private readonly http = inject(HttpClient);
  private readonly base = `${environment.apiBaseUrl}/sustainability`;

  getFootprint(periodId: string): Observable<EsgResponse<EsgFootprint>> {
    return this.http.get<EsgResponse<EsgFootprint>>(`${this.base}/periods/${periodId}/footprint`);
  }

  autoCalculate(periodId: string): Observable<EsgResponse<EsgSyncResult>> {
    return this.http.post<EsgResponse<EsgSyncResult>>(`${this.base}/periods/${periodId}/auto-calculate`, {});
  }

  verifyPeriod(periodId: string): Observable<EsgResponse<EsgReportingPeriod>> {
    return this.http.post<EsgResponse<EsgReportingPeriod>>(`${this.base}/periods/${periodId}/verify`, {});
  }

  publishPeriod(periodId: string): Observable<EsgResponse<EsgReportingPeriod>> {
    return this.http.post<EsgResponse<EsgReportingPeriod>>(`${this.base}/periods/${periodId}/publish`, {});
  }

  /** Reporting periods, newest first, optionally of one legal entity. */
  getPeriods(legalEntityId?: string | null): Observable<EsgResponse<EsgReportingPeriod[]>> {
    return this.http.get<EsgResponse<EsgReportingPeriod[]>>(`${this.base}/periods`, {
      params: this.params({ per_page: 100, legal_entity_id: legalEntityId }),
    });
  }

  /** Legal entities (companies of the corporate group) of the active tenant. */
  getLegalEntities(): Observable<EsgResponse<EsgLegalEntity[]>> {
    return this.http.get<EsgResponse<EsgLegalEntity[]>>(`${environment.apiBaseUrl}/corporate-group/companies`);
  }

  importUtilityBill(periodId: string, payload: EsgUtilityBillRequest): Observable<EsgResponse<EsgEmissionEntry[]>> {
    return this.http.post<EsgResponse<EsgEmissionEntry[]>>(`${this.base}/periods/${periodId}/utility-bills`, payload);
  }

  installOfficialLibrary(): Observable<{ created: number }> {
    return this.http.post<{ created: number }>(`${this.base}/factors/install-library`, {});
  }

  // Emission ledger
  getEntries(periodId: string, filters?: EsgEntryFilters): Observable<EsgResponse<EsgEmissionEntry[]>> {
    return this.http.get<EsgResponse<EsgEmissionEntry[]>>(`${this.base}/periods/${periodId}/emission-entries`, {
      params: this.params(filters),
    });
  }

  getEntry(id: string): Observable<EsgResponse<EsgEmissionEntry>> {
    return this.http.get<EsgResponse<EsgEmissionEntry>>(`${this.base}/emission-entries/${id}`);
  }

  createEntry(periodId: string, payload: EsgEntryRequest): Observable<EsgResponse<EsgEmissionEntry>> {
    return this.http.post<EsgResponse<EsgEmissionEntry>>(`${this.base}/periods/${periodId}/emission-entries`, payload);
  }

  setEntryVerified(id: string, verified: boolean): Observable<EsgResponse<EsgEmissionEntry>> {
    return this.http.post<EsgResponse<EsgEmissionEntry>>(`${this.base}/emission-entries/${id}/${verified ? 'verify' : 'unverify'}`, {});
  }

  // Social and governance
  getSocialGovernance(periodId: string): Observable<EsgResponse<EsgSocialGovernance | null>> {
    return this.http.get<EsgResponse<EsgSocialGovernance | null>>(`${this.base}/periods/${periodId}/social-governance`);
  }

  syncSocialGovernance(periodId: string): Observable<EsgResponse<EsgSocialGovernance>> {
    return this.http.post<EsgResponse<EsgSocialGovernance>>(`${this.base}/periods/${periodId}/social-governance/sync`, {});
  }

  overrideSocialGovernance(periodId: string, payload: EsgSocialGovernanceOverride): Observable<EsgResponse<EsgSocialGovernance>> {
    return this.http.post<EsgResponse<EsgSocialGovernance>>(`${this.base}/periods/${periodId}/social-governance/override`, payload);
  }

  // Factor library explorer
  getLibrary(filters?: EsgLibraryFilters): Observable<EsgResponse<EsgLibraryFactor[]>> {
    return this.http.get<EsgResponse<EsgLibraryFactor[]>>(`${this.base}/factors`, {
      params: this.params({ latest_only: true, is_active: true, ...filters }),
    });
  }

  // Disclosure reports
  getReports(periodId: string): Observable<EsgResponse<EsgDisclosureReport[]>> {
    return this.http.get<EsgResponse<EsgDisclosureReport[]>>(`${this.base}/periods/${periodId}/reports`);
  }

  generateReport(periodId: string, payload: EsgReportRequest): Observable<EsgResponse<EsgDisclosureReport>> {
    return this.http.post<EsgResponse<EsgDisclosureReport>>(`${this.base}/periods/${periodId}/reports`, payload);
  }

  downloadReport(report: EsgDisclosureReport): Observable<Blob> {
    return this.http.get(`${this.base}/reports/${report.id}/download`, { responseType: 'blob' });
  }

  private params(values?: object): HttpParams {
    let params = new HttpParams();
    for (const [key, value] of Object.entries(values ?? {})) {
      if (value !== undefined && value !== null && value !== '') {
        params = params.set(key, typeof value === 'boolean' ? (value ? '1' : '0') : String(value));
      }
    }
    return params;
  }
}
