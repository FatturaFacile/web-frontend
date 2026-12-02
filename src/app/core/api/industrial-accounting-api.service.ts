import { HttpClient } from '@angular/common/http';
import { inject, Service } from '@angular/core';
import { environment } from '@env';
import { Observable } from 'rxjs';
import { toHttpParams } from '../http/laravel-http.utils';
import {
  IaAbcItem,
  IaAbcResult,
  IaAccountingStandard,
  IaActivityPool,
  IaBabMatrix,
  IaCostCenter,
  IaCostCenterPayload,
  IaDriver,
  IaEnvelope,
  IaExportFormat,
  IaJournalEntry,
  IaMarginGroupBy,
  IaMarginRow,
  IaMatrixCell,
  IaProductCalculation,
  IaRun,
  IaRunRequest,
  IaSankey,
  IaVariances,
  IaWipLine,
  IaWipValuation,
} from '../models';

/** Advanced industrial cost accounting endpoints (Mod 148). */
@Service()
export class IndustrialAccountingApiService {
  private readonly http = inject(HttpClient);
  private readonly base = `${environment.apiBaseUrl}/industrial-accounting`;

  listCostCenters(): Observable<IaEnvelope<IaCostCenter[]>> {
    return this.http.get<IaEnvelope<IaCostCenter[]>>(`${this.base}/cost-centers`);
  }

  saveCostCenter(payload: IaCostCenterPayload, id?: string): Observable<IaEnvelope<IaCostCenter>> {
    return id === undefined
      ? this.http.post<IaEnvelope<IaCostCenter>>(`${this.base}/cost-centers`, payload)
      : this.http.put<IaEnvelope<IaCostCenter>>(`${this.base}/cost-centers/${id}`, payload);
  }

  deleteCostCenter(id: string): Observable<IaEnvelope<null>> {
    return this.http.delete<IaEnvelope<null>>(`${this.base}/cost-centers/${id}`);
  }

  listDrivers(): Observable<IaEnvelope<IaDriver[]>> {
    return this.http.get<IaEnvelope<IaDriver[]>>(`${this.base}/drivers`);
  }

  getDriverMatrix(year: number, month: number): Observable<IaEnvelope<IaMatrixCell[]>> {
    return this.http.get<IaEnvelope<IaMatrixCell[]>>(`${this.base}/driver-matrix`, {
      params: toHttpParams({ period_year: year, period_month: month }),
    });
  }

  saveDriverMatrix(
    year: number,
    month: number,
    cells: IaMatrixCell[],
  ): Observable<IaEnvelope<IaMatrixCell[]>> {
    return this.http.put<IaEnvelope<IaMatrixCell[]>>(`${this.base}/driver-matrix`, {
      period_year: year,
      period_month: month,
      cells,
    });
  }

  syncDrivers(year: number, month: number): Observable<IaEnvelope<{ synced_pools: number }>> {
    return this.http.post<IaEnvelope<{ synced_pools: number }>>(`${this.base}/driver-matrix/sync`, {
      period_year: year,
      period_month: month,
    });
  }

  listRuns(
    params: { period_year?: number; period_month?: number } = {},
  ): Observable<IaEnvelope<IaRun[]>> {
    return this.http.get<IaEnvelope<IaRun[]>>(`${this.base}/allocation-runs`, {
      params: toHttpParams(params),
    });
  }

  simulate(request: IaRunRequest): Observable<IaEnvelope<IaRun>> {
    return this.http.post<IaEnvelope<IaRun>>(`${this.base}/allocation-runs/simulate`, request);
  }

  closePeriod(request: IaRunRequest): Observable<IaEnvelope<IaRun>> {
    return this.http.post<IaEnvelope<IaRun>>(`${this.base}/allocation-runs/close`, request);
  }

  getMatrix(runId: string): Observable<IaEnvelope<IaBabMatrix>> {
    return this.http.get<IaEnvelope<IaBabMatrix>>(`${this.base}/allocation-runs/${runId}/matrix`);
  }

  getJournal(runId: string): Observable<IaEnvelope<IaJournalEntry[]>> {
    return this.http.get<IaEnvelope<IaJournalEntry[]>>(
      `${this.base}/allocation-runs/${runId}/journal`,
    );
  }

  getSankey(
    params: { run_id?: string; period_year?: number; period_month?: number } = {},
  ): Observable<IaEnvelope<IaSankey>> {
    return this.http.get<IaEnvelope<IaSankey>>(`${this.base}/cost-flows`, {
      params: toHttpParams(params),
    });
  }

  getVariances(
    params: { run_id?: string; period_year?: number; period_month?: number } = {},
  ): Observable<IaEnvelope<IaVariances>> {
    return this.http.get<IaEnvelope<IaVariances>>(`${this.base}/variances`, {
      params: toHttpParams(params),
    });
  }

  listPools(): Observable<IaEnvelope<IaActivityPool[]>> {
    return this.http.get<IaEnvelope<IaActivityPool[]>>(`${this.base}/abc/pools`);
  }

  savePool(
    payload: Partial<Omit<IaActivityPool, 'id' | 'calculated_rate_per_driver_unit'>>,
    id?: string,
  ): Observable<IaEnvelope<IaActivityPool>> {
    return id === undefined
      ? this.http.post<IaEnvelope<IaActivityPool>>(`${this.base}/abc/pools`, payload)
      : this.http.put<IaEnvelope<IaActivityPool>>(`${this.base}/abc/pools/${id}`, payload);
  }

  deletePool(id: string): Observable<IaEnvelope<null>> {
    return this.http.delete<IaEnvelope<null>>(`${this.base}/abc/pools/${id}`);
  }

  computeAbc(
    standard: IaAccountingStandard,
    items: IaAbcItem[],
    persist = true,
  ): Observable<IaEnvelope<IaAbcResult[]>> {
    return this.http.post<IaEnvelope<IaAbcResult[]>>(`${this.base}/abc/calculations/compute`, {
      accounting_standard: standard,
      items,
      persist,
    });
  }

  listCalculations(
    params: { product_family?: string; eroding?: boolean } = {},
  ): Observable<IaEnvelope<IaProductCalculation[]>> {
    return this.http.get<IaEnvelope<IaProductCalculation[]>>(`${this.base}/abc/calculations`, {
      params: toHttpParams(params),
    });
  }

  getContributionMargin(
    groupBy: IaMarginGroupBy,
    range: { from?: string; to?: string } = {},
  ): Observable<IaEnvelope<IaMarginRow[]>> {
    return this.http.get<IaEnvelope<IaMarginRow[]>>(`${this.base}/abc/contribution-margin`, {
      params: toHttpParams({ group_by: groupBy, ...range }),
    });
  }

  listValuations(
    params: {
      fiscal_year?: number;
      period_month?: number;
      accounting_standard?: IaAccountingStandard;
    } = {},
  ): Observable<IaEnvelope<IaWipValuation[]>> {
    return this.http.get<IaEnvelope<IaWipValuation[]>>(`${this.base}/wip-valuations`, {
      params: toHttpParams(params),
    });
  }

  generateValuation(
    year: number,
    month: number,
    standard: IaAccountingStandard,
    lines: IaWipLine[],
  ): Observable<IaEnvelope<IaWipValuation[]>> {
    return this.http.post<IaEnvelope<IaWipValuation[]>>(`${this.base}/wip-valuations/generate`, {
      period_year: year,
      period_month: month,
      accounting_standard: standard,
      lines,
    });
  }

  exportValuation(
    year: number,
    month: number,
    standard: IaAccountingStandard,
    format: IaExportFormat,
  ): Observable<Blob> {
    return this.http.get(`${this.base}/wip-valuations/export`, {
      params: toHttpParams({
        fiscal_year: year,
        period_month: month,
        accounting_standard: standard,
        format,
      }),
      responseType: 'blob',
    });
  }
}
