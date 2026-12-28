import { HttpClient } from '@angular/common/http';
import { inject, Service } from '@angular/core';
import { environment } from '@env';
import { Observable } from 'rxjs';
import { Envelope } from './digital-preservation-api.service';
import { SwissIntegrityReport, SwissPeriodicCheck, SwissProcedureDossier } from './swiss-integrity.models';

/** HTTP access to the Swiss GeBüV endpoints of `/api/v1/preservation` (procedure dossiers, periodic checks, audit report). */
@Service()
export class SwissIntegrityApiService {
  private readonly http = inject(HttpClient);
  private readonly base = `${environment.apiBaseUrl}/preservation`;

  integrityReport(batchId: string): Observable<Envelope<SwissIntegrityReport>> {
    return this.http.get<Envelope<SwissIntegrityReport>>(
      `${this.base}/batches/${batchId}/integrity-audit-report`,
    );
  }

  periodicChecks(batchId: string): Observable<Envelope<SwissPeriodicCheck[]>> {
    return this.http.get<Envelope<SwissPeriodicCheck[]>>(
      `${this.base}/batches/${batchId}/periodic-checks`,
    );
  }

  runPeriodicChecks(batchId: string): Observable<Envelope<SwissPeriodicCheck[]>> {
    return this.http.post<Envelope<SwissPeriodicCheck[]>>(
      `${this.base}/batches/${batchId}/periodic-checks`,
      {},
    );
  }

  /** Every version of the procedure documentation. */
  dossiers(): Observable<Envelope<SwissProcedureDossier[]>> {
    return this.http.get<Envelope<SwissProcedureDossier[]>>(`${this.base}/gebuev/dossiers`);
  }

  approveDossier(id: string): Observable<Envelope<SwissProcedureDossier>> {
    return this.http.post<Envelope<SwissProcedureDossier>>(
      `${this.base}/gebuev/dossiers/${id}/approve`,
      {},
    );
  }
}
