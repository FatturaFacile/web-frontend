import { HttpClient } from '@angular/common/http';
import { inject, Service } from '@angular/core';
import { environment } from '@env';
import { Observable } from 'rxjs';
import { toHttpParams } from '../http/laravel-http.utils';
import {
  JobCostDriverBasePayload,
  JobCostDriverWeight,
  JobCostEnvelope,
  JobCostJob,
  JobCostLookups,
  JobCostPool,
  JobCostPoolFilters,
  JobCostPoolPayload,
  JobCostReconciliationLine,
  JobCostRun,
  JobCostRunFilters,
  JobCostRunPreviewResponse,
  JobCostSimulatePayload,
  JobCostStatement,
  JobCostStatementFilters,
  JobCostWeightsResult,
  JobCostWipFormat,
  JobCostWipValuation,
} from '../models';

type Envelope<T> = Observable<JobCostEnvelope<T>>;

/** Endpoints of the job cost allocation module (Mod 204): pools, manual driver bases, what-if runs, consolidation and the three level reports. */
@Service()
export class JobCostAllocationApiService {
  private readonly http = inject(HttpClient);
  private readonly base = `${environment.apiBaseUrl}/job-cost-allocation`;

  getLookups(): Envelope<JobCostLookups> {
    return this.http.get<JobCostEnvelope<JobCostLookups>>(`${this.base}/lookups`);
  }

  listJobs(year: number, month: number): Envelope<JobCostJob[]> {
    return this.http.get<JobCostEnvelope<JobCostJob[]>>(`${this.base}/jobs`, {
      params: toHttpParams({ year, month }),
    });
  }

  // --- Pools ---

  listPools(filters: JobCostPoolFilters = {}): Envelope<JobCostPool[]> {
    return this.http.get<JobCostEnvelope<JobCostPool[]>>(`${this.base}/pools`, {
      params: toHttpParams(filters),
    });
  }

  getPool(id: string): Envelope<JobCostPool> {
    return this.http.get<JobCostEnvelope<JobCostPool>>(`${this.base}/pools/${id}`);
  }

  savePool(payload: Partial<JobCostPoolPayload>, id: string | null): Envelope<JobCostPool> {
    return id === null
      ? this.http.post<JobCostEnvelope<JobCostPool>>(`${this.base}/pools`, payload)
      : this.http.put<JobCostEnvelope<JobCostPool>>(`${this.base}/pools/${id}`, payload);
  }

  deletePool(id: string): Envelope<null> {
    return this.http.delete<JobCostEnvelope<null>>(`${this.base}/pools/${id}`);
  }

  listDriverWeights(poolId: string, year: number, month: number): Envelope<JobCostDriverWeight[]> {
    return this.http.get<JobCostEnvelope<JobCostDriverWeight[]>>(
      `${this.base}/pools/${poolId}/driver-weights`,
      { params: toHttpParams({ year, month }) },
    );
  }

  saveDriverWeights(
    poolId: string,
    year: number,
    month: number,
    bases: JobCostDriverBasePayload[],
  ): Envelope<JobCostWeightsResult> {
    return this.http.put<JobCostEnvelope<JobCostWeightsResult>>(
      `${this.base}/pools/${poolId}/driver-weights`,
      { year, month, bases },
    );
  }

  // --- Runs ---

  listRuns(filters: JobCostRunFilters = {}): Envelope<JobCostRun[]> {
    return this.http.get<JobCostEnvelope<JobCostRun[]>>(`${this.base}/runs`, {
      params: toHttpParams(filters),
    });
  }

  simulate(payload: JobCostSimulatePayload): Envelope<JobCostRun> {
    return this.http.post<JobCostEnvelope<JobCostRun>>(`${this.base}/runs/simulate`, payload);
  }

  getRun(id: string): Envelope<JobCostRun> {
    return this.http.get<JobCostEnvelope<JobCostRun>>(`${this.base}/runs/${id}`);
  }

  getRunPreview(id: string): Envelope<JobCostRunPreviewResponse> {
    return this.http.get<JobCostEnvelope<JobCostRunPreviewResponse>>(
      `${this.base}/runs/${id}/preview`,
    );
  }

  getReconciliation(id: string): Envelope<JobCostReconciliationLine[]> {
    return this.http.get<JobCostEnvelope<JobCostReconciliationLine[]>>(
      `${this.base}/runs/${id}/reconciliation`,
    );
  }

  consolidate(id: string): Envelope<JobCostRun> {
    return this.http.post<JobCostEnvelope<JobCostRun>>(`${this.base}/runs/${id}/consolidate`, {});
  }

  reverse(id: string, reason: string): Envelope<JobCostRun> {
    return this.http.post<JobCostEnvelope<JobCostRun>>(`${this.base}/runs/${id}/reverse`, {
      reason,
    });
  }

  // --- Reports ---

  getStatement(filters: JobCostStatementFilters = {}): Envelope<JobCostStatement> {
    return this.http.get<JobCostEnvelope<JobCostStatement>>(
      `${this.base}/reports/three-level-margins`,
      { params: toHttpParams(filters) },
    );
  }

  getWipValuation(year: number): Envelope<JobCostWipValuation> {
    return this.http.get<JobCostEnvelope<JobCostWipValuation>>(
      `${this.base}/reports/wip-valuation`,
      { params: toHttpParams({ year, format: 'json' }) },
    );
  }

  /** The year-end WIP valuation as a file (csv / xlsx, or json forced to a download). */
  exportWipValuation(year: number, format: JobCostWipFormat): Observable<Blob> {
    return this.http.get(`${this.base}/reports/wip-valuation`, {
      params: toHttpParams({ year, format, download: format === 'json' ? 1 : undefined }),
      responseType: 'blob',
    });
  }
}
