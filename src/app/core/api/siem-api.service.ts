import { HttpClient, HttpParams } from '@angular/common/http';
import { inject, Service } from '@angular/core';
import { environment } from '@env';
import { Observable } from 'rxjs';
import {
  SiemAccessLog,
  SiemAccessLogFilters,
  SiemChainReport,
  SiemDashboard,
  SiemEnvelope,
  SiemExportPackage,
  SiemExportPayload,
  SiemJournalEntry,
  SiemSession,
  SiemSessionFilters,
  SiemTechnicalErrorFilters,
  SiemTechnicalErrors,
  SiemTrace,
} from '../models/siem.model';

type Envelope<T> = Observable<SiemEnvelope<T>>;

/** Drops the empty filters and sends booleans as 1 / 0 (the API validates them as boolean). */
export function siemParams(filters: object): HttpParams {
  let params = new HttpParams();
  for (const [key, value] of Object.entries(filters)) {
    if (value === undefined || value === null || value === '') {
      continue;
    }
    params = params.set(key, typeof value === 'boolean' ? (value ? '1' : '0') : String(value));
  }
  return params;
}

/** Endpoints of the SIEM module (issue #359): sessions, access audit log, technical errors, compliance packages. */
@Service()
export class SiemApiService {
  private readonly http = inject(HttpClient);
  private readonly base = `${environment.apiBaseUrl}/security`;

  dashboard(): Envelope<SiemDashboard> {
    return this.http.get<SiemEnvelope<SiemDashboard>>(`${this.base}/dashboard`);
  }

  mySessions(filters: SiemSessionFilters = {}): Envelope<SiemSession[]> {
    return this.http.get<SiemEnvelope<SiemSession[]>>(`${this.base}/me/sessions`, {
      params: siemParams(filters),
    });
  }

  revokeMySession(id: string): Envelope<SiemSession> {
    return this.http.delete<SiemEnvelope<SiemSession>>(`${this.base}/me/sessions/${id}`);
  }

  revokeMyDevices(exceptCurrent = true): Envelope<{ revoked: number }> {
    return this.http.post<SiemEnvelope<{ revoked: number }>>(
      `${this.base}/me/sessions/revoke-all`,
      {
        except_current: exceptCurrent,
      },
    );
  }

  sessions(filters: SiemSessionFilters = {}): Envelope<SiemSession[]> {
    return this.http.get<SiemEnvelope<SiemSession[]>>(`${this.base}/sessions`, {
      params: siemParams(filters),
    });
  }

  revokeSession(id: string): Envelope<SiemSession> {
    return this.http.delete<SiemEnvelope<SiemSession>>(`${this.base}/sessions/${id}`);
  }

  revokeAllSessions(userId?: string, exceptCurrent = true): Envelope<{ revoked: number }> {
    return this.http.post<SiemEnvelope<{ revoked: number }>>(`${this.base}/sessions/revoke-all`, {
      ...(userId ? { user_id: userId } : {}),
      except_current: exceptCurrent,
    });
  }

  accessLogs(filters: SiemAccessLogFilters = {}): Envelope<SiemAccessLog[]> {
    return this.http.get<SiemEnvelope<SiemAccessLog[]>>(`${this.base}/access-logs`, {
      params: siemParams(filters),
    });
  }

  verifyChain(): Envelope<SiemChainReport> {
    return this.http.get<SiemEnvelope<SiemChainReport>>(`${this.base}/access-logs/verify-chain`);
  }

  personalDataJournal(page = 1): Envelope<SiemJournalEntry[]> {
    return this.http.get<SiemEnvelope<SiemJournalEntry[]>>(`${this.base}/personal-data-journal`, {
      params: siemParams({ page }),
    });
  }

  technicalErrors(filters: SiemTechnicalErrorFilters = {}): Envelope<SiemTechnicalErrors> {
    return this.http.get<SiemEnvelope<SiemTechnicalErrors>>(`${this.base}/technical-errors`, {
      params: siemParams(filters),
    });
  }

  trace(traceId: string): Envelope<SiemTrace> {
    return this.http.get<SiemEnvelope<SiemTrace>>(`${this.base}/technical-errors/trace/${traceId}`);
  }

  exportPackage(payload: SiemExportPayload): Envelope<SiemExportPackage> {
    return this.http.post<SiemEnvelope<SiemExportPackage>>(
      `${this.base}/compliance-exports`,
      payload,
    );
  }
}
