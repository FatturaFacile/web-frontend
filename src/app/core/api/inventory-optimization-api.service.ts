import { HttpClient } from '@angular/common/http';
import { inject, Service } from '@angular/core';
import { environment } from '@env';
import { map, Observable } from 'rxjs';
import { toHttpParams } from '../http/http-params.utils';
import {
  IoAnalytics,
  IoBulkApproveResult,
  IoClassification,
  IoEnvelope,
  IoMatrix,
  IoMatrixItemFilters,
  IoMatrixWire,
  IoPage,
  IoParameter,
  IoParameterDetail,
  IoParameterDetailWire,
  IoParameterFilters,
  IoPolicies,
  IoPolicy,
  IoPolicyPayload,
  IoRecalculationResult,
  IoSeasonalIndex,
  IoSimulation,
  IoSimulationRequest,
  IoTransfer,
  IoTransferFilters,
} from '../models/inventory-optimization.models';

type Envelope<T> = Observable<IoEnvelope<T>>;
type Page<T> = Observable<IoPage<T>>;

/** Endpoints of the multi-echelon inventory optimization (Mod 235): ABC/XYZ matrix, dynamic safety stock, branch balancing, analytics. */
@Service()
export class InventoryOptimizationApiService {
  private readonly http = inject(HttpClient);
  private readonly base = `${environment.apiBaseUrl}/inventory-optimization`;

  getPolicies(): Envelope<IoPolicies> {
    return this.http.get<IoEnvelope<IoPolicies>>(`${this.base}/policies`);
  }

  savePolicy(policy: IoPolicyPayload): Envelope<IoPolicy> {
    return this.http.put<IoEnvelope<IoPolicy>>(`${this.base}/policies`, policy);
  }

  recalculate(warehouseId?: string | null): Envelope<IoRecalculationResult> {
    return this.http.post<IoEnvelope<IoRecalculationResult>>(
      `${this.base}/recalculate`,
      warehouseId ? { warehouse_id: warehouseId } : {},
    );
  }

  getMatrix(warehouseId?: string | null): Envelope<IoMatrix> {
    return this.http
      .get<IoEnvelope<IoMatrixWire>>(`${this.base}/matrix`, {
        params: toHttpParams({ warehouse_id: warehouseId }),
      })
      .pipe(
        map((response) => {
          const { items, stock_value, intermittent_count, ...matrix } = response.data;
          return {
            ...response,
            data: { ...matrix, totals: { items, stock_value, intermittent_count } },
          };
        }),
      );
  }

  listMatrixItems(filters: IoMatrixItemFilters = {}): Page<IoClassification> {
    return this.http.get<IoPage<IoClassification>>(`${this.base}/matrix/items`, {
      params: toHttpParams(filters),
    });
  }

  getSeasonalIndices(params: {
    stock_item_id?: string;
    warehouse_id?: string | null;
  }): Envelope<IoSeasonalIndex[]> {
    return this.http.get<IoEnvelope<IoSeasonalIndex[]>>(`${this.base}/seasonal-indices`, {
      params: toHttpParams(params),
    });
  }

  listParameters(filters: IoParameterFilters = {}): Page<IoParameter> {
    return this.http.get<IoPage<IoParameter>>(`${this.base}/parameters`, {
      params: toHttpParams(filters),
    });
  }

  getParameter(id: string): Envelope<IoParameterDetail> {
    return this.http.get<IoEnvelope<IoParameterDetailWire>>(`${this.base}/parameters/${id}`).pipe(
      map((response) => {
        const { calculation, seasonality, lead_time } = response.data;
        return { ...response, data: { ...calculation, seasonality, lead_time } };
      }),
    );
  }

  listTransfers(filters: IoTransferFilters = {}): Page<IoTransfer> {
    return this.http.get<IoPage<IoTransfer>>(`${this.base}/transfers`, {
      params: toHttpParams(filters),
    });
  }

  approveTransfer(id: string): Envelope<IoTransfer> {
    return this.http.post<IoEnvelope<IoTransfer>>(`${this.base}/transfers/${id}/approve`, {});
  }

  rejectTransfer(id: string, reason?: string): Envelope<IoTransfer> {
    return this.http.post<IoEnvelope<IoTransfer>>(
      `${this.base}/transfers/${id}/reject`,
      reason ? { reason } : {},
    );
  }

  bulkApproveTransfers(ids: string[]): Envelope<IoBulkApproveResult> {
    return this.http.post<IoEnvelope<IoBulkApproveResult>>(`${this.base}/transfers/bulk-approve`, {
      ids,
    });
  }

  getAnalytics(warehouseId?: string | null): Envelope<IoAnalytics> {
    return this.http.get<IoEnvelope<IoAnalytics>>(`${this.base}/analytics`, {
      params: toHttpParams({ warehouse_id: warehouseId }),
    });
  }

  simulate(request: IoSimulationRequest): Envelope<IoSimulation> {
    return this.http.post<IoEnvelope<IoSimulation>>(`${this.base}/simulate`, request);
  }

  applySimulation(request: IoSimulationRequest): Envelope<IoPolicy> {
    return this.http.post<IoEnvelope<IoPolicy>>(`${this.base}/simulate/apply`, request);
  }
}
