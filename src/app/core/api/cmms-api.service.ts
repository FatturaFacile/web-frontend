import { HttpClient } from '@angular/common/http';
import { inject, Service } from '@angular/core';
import { environment } from '@env';
import { Observable } from 'rxjs';
import { toHttpParams } from '../http/laravel-http.utils';
import {
  CmmsAsset,
  CmmsAssetFilters,
  CmmsAssetPayload,
  CmmsAssetSummary,
  CmmsAssetTreeNode,
  CmmsAssignPayload,
  CmmsBreakdownPayload,
  CmmsCalendarEntry,
  CmmsCosts,
  CmmsDashboard,
  CmmsEnvelope,
  CmmsEvaluateResult,
  CmmsMeterReading,
  CmmsMeterReadingPayload,
  CmmsParetoMode,
  CmmsParetoRow,
  CmmsPlan,
  CmmsPlanFilters,
  CmmsPlanPayload,
  CmmsReliabilityRow,
  CmmsReorderFilters,
  CmmsReorderRequest,
  CmmsReportFilters,
  CmmsSparePart,
  CmmsSparePartFilters,
  CmmsSparePartPayload,
  CmmsTaskResultPayload,
  CmmsTelemetryBatchResult,
  CmmsTelemetryPayload,
  CmmsTimeLogPayload,
  CmmsTransitionPayload,
  CmmsWorkOrder,
  CmmsWorkOrderFilters,
  CmmsWorkOrderPartPayload,
  CmmsWorkOrderPayload,
} from '../models';

type Envelope<T> = Observable<CmmsEnvelope<T>>;

/** Endpoints of the CMMS module (issue #202): asset hierarchy, meters and telemetry, maintenance plans, work orders, spare parts, reorders and reliability reports. */
@Service()
export class CmmsApiService {
  private readonly http = inject(HttpClient);
  private readonly base = `${environment.apiBaseUrl}/cmms`;

  // --- Assets ---

  listAssets(filters: CmmsAssetFilters = {}): Envelope<CmmsAsset[]> {
    return this.http.get<CmmsEnvelope<CmmsAsset[]>>(`${this.base}/assets`, {
      params: toHttpParams(filters),
    });
  }

  getAssetTree(rootId?: string): Envelope<CmmsAssetTreeNode[]> {
    return this.http.get<CmmsEnvelope<CmmsAssetTreeNode[]>>(`${this.base}/assets/tree`, {
      params: toHttpParams({ root_id: rootId }),
    });
  }

  getAsset(id: string): Envelope<CmmsAsset> {
    return this.http.get<CmmsEnvelope<CmmsAsset>>(`${this.base}/assets/${id}`);
  }

  saveAsset(payload: CmmsAssetPayload, id: string | null): Envelope<CmmsAsset> {
    return id === null
      ? this.http.post<CmmsEnvelope<CmmsAsset>>(`${this.base}/assets`, payload)
      : this.http.put<CmmsEnvelope<CmmsAsset>>(`${this.base}/assets/${id}`, payload);
  }

  deleteAsset(id: string): Envelope<null> {
    return this.http.delete<CmmsEnvelope<null>>(`${this.base}/assets/${id}`);
  }

  moveAsset(id: string, parentId: string | null): Envelope<CmmsAsset> {
    return this.http.post<CmmsEnvelope<CmmsAsset>>(`${this.base}/assets/${id}/move`, {
      parent_id: parentId,
    });
  }

  getAssetSummary(
    id: string,
    range: { from?: string; to?: string } = {},
  ): Envelope<CmmsAssetSummary> {
    return this.http.get<CmmsEnvelope<CmmsAssetSummary>>(`${this.base}/assets/${id}/summary`, {
      params: toHttpParams(range),
    });
  }

  listMeterReadings(assetId: string, page = 1): Envelope<CmmsMeterReading[]> {
    return this.http.get<CmmsEnvelope<CmmsMeterReading[]>>(
      `${this.base}/assets/${assetId}/meter-readings`,
      { params: toHttpParams({ page, per_page: 25 }) },
    );
  }

  addMeterReading(assetId: string, payload: CmmsMeterReadingPayload): Envelope<CmmsMeterReading> {
    return this.http.post<CmmsEnvelope<CmmsMeterReading>>(
      `${this.base}/assets/${assetId}/meter-readings`,
      payload,
    );
  }

  listAssetSpareParts(assetId: string): Envelope<CmmsSparePart[]> {
    return this.http.get<CmmsEnvelope<CmmsSparePart[]>>(
      `${this.base}/assets/${assetId}/spare-parts`,
    );
  }

  // --- Telemetry (IoT / MES) ---

  ingestReading(payload: CmmsTelemetryPayload): Envelope<CmmsMeterReading> {
    return this.http.post<CmmsEnvelope<CmmsMeterReading>>(
      `${this.base}/telemetry/readings`,
      payload,
    );
  }

  ingestReadings(readings: CmmsTelemetryPayload[]): Envelope<CmmsTelemetryBatchResult> {
    return this.http.post<CmmsEnvelope<CmmsTelemetryBatchResult>>(
      `${this.base}/telemetry/readings/batch`,
      { readings },
    );
  }

  // --- Maintenance plans ---

  listPlans(filters: CmmsPlanFilters = {}): Envelope<CmmsPlan[]> {
    return this.http.get<CmmsEnvelope<CmmsPlan[]>>(`${this.base}/plans`, {
      params: toHttpParams(filters),
    });
  }

  getPlan(id: string): Envelope<CmmsPlan> {
    return this.http.get<CmmsEnvelope<CmmsPlan>>(`${this.base}/plans/${id}`);
  }

  savePlan(payload: CmmsPlanPayload, id: string | null): Envelope<CmmsPlan> {
    return id === null
      ? this.http.post<CmmsEnvelope<CmmsPlan>>(`${this.base}/plans`, payload)
      : this.http.put<CmmsEnvelope<CmmsPlan>>(`${this.base}/plans/${id}`, payload);
  }

  deletePlan(id: string): Envelope<null> {
    return this.http.delete<CmmsEnvelope<null>>(`${this.base}/plans/${id}`);
  }

  generateFromPlan(id: string): Envelope<CmmsWorkOrder> {
    return this.http.post<CmmsEnvelope<CmmsWorkOrder>>(`${this.base}/plans/${id}/generate`, {});
  }

  evaluatePlans(): Envelope<CmmsEvaluateResult> {
    return this.http.post<CmmsEnvelope<CmmsEvaluateResult>>(`${this.base}/plans/evaluate`, {});
  }

  getPlanCalendar(range: { from?: string; to?: string } = {}): Envelope<CmmsCalendarEntry[]> {
    return this.http.get<CmmsEnvelope<CmmsCalendarEntry[]>>(`${this.base}/plans/calendar`, {
      params: toHttpParams(range),
    });
  }

  // --- Work orders ---

  listWorkOrders(filters: CmmsWorkOrderFilters = {}): Envelope<CmmsWorkOrder[]> {
    return this.http.get<CmmsEnvelope<CmmsWorkOrder[]>>(`${this.base}/work-orders`, {
      params: toHttpParams(filters),
    });
  }

  getWorkOrder(id: string): Envelope<CmmsWorkOrder> {
    return this.http.get<CmmsEnvelope<CmmsWorkOrder>>(`${this.base}/work-orders/${id}`);
  }

  saveWorkOrder(payload: CmmsWorkOrderPayload, id: string | null): Envelope<CmmsWorkOrder> {
    return id === null
      ? this.http.post<CmmsEnvelope<CmmsWorkOrder>>(`${this.base}/work-orders`, payload)
      : this.http.put<CmmsEnvelope<CmmsWorkOrder>>(`${this.base}/work-orders/${id}`, payload);
  }

  deleteWorkOrder(id: string): Envelope<null> {
    return this.http.delete<CmmsEnvelope<null>>(`${this.base}/work-orders/${id}`);
  }

  reportBreakdown(payload: CmmsBreakdownPayload): Envelope<CmmsWorkOrder> {
    return this.http.post<CmmsEnvelope<CmmsWorkOrder>>(
      `${this.base}/work-orders/breakdown`,
      payload,
    );
  }

  transitionWorkOrder(id: string, payload: CmmsTransitionPayload): Envelope<CmmsWorkOrder> {
    return this.http.post<CmmsEnvelope<CmmsWorkOrder>>(
      `${this.base}/work-orders/${id}/transition`,
      payload,
    );
  }

  assignWorkOrder(id: string, payload: CmmsAssignPayload): Envelope<CmmsWorkOrder> {
    return this.http.post<CmmsEnvelope<CmmsWorkOrder>>(
      `${this.base}/work-orders/${id}/assign`,
      payload,
    );
  }

  saveTaskResult(
    id: string,
    taskId: string,
    payload: CmmsTaskResultPayload,
  ): Envelope<CmmsWorkOrder> {
    return this.http.post<CmmsEnvelope<CmmsWorkOrder>>(
      `${this.base}/work-orders/${id}/tasks/${taskId}/result`,
      payload,
    );
  }

  startTimer(id: string): Envelope<CmmsWorkOrder> {
    return this.http.post<CmmsEnvelope<CmmsWorkOrder>>(
      `${this.base}/work-orders/${id}/timer/start`,
      {},
    );
  }

  stopTimer(id: string): Envelope<CmmsWorkOrder> {
    return this.http.post<CmmsEnvelope<CmmsWorkOrder>>(
      `${this.base}/work-orders/${id}/timer/stop`,
      {},
    );
  }

  addTimeLog(id: string, payload: CmmsTimeLogPayload): Envelope<CmmsWorkOrder> {
    return this.http.post<CmmsEnvelope<CmmsWorkOrder>>(
      `${this.base}/work-orders/${id}/time-logs`,
      payload,
    );
  }

  addWorkOrderPart(id: string, payload: CmmsWorkOrderPartPayload): Envelope<CmmsWorkOrder> {
    return this.http.post<CmmsEnvelope<CmmsWorkOrder>>(
      `${this.base}/work-orders/${id}/parts`,
      payload,
    );
  }

  consumeWorkOrderPart(id: string, partId: string, quantity?: number): Envelope<CmmsWorkOrder> {
    return this.http.post<CmmsEnvelope<CmmsWorkOrder>>(
      `${this.base}/work-orders/${id}/parts/${partId}/consume`,
      quantity === undefined ? {} : { quantity },
    );
  }

  // --- Spare parts and reorders ---

  listSpareParts(filters: CmmsSparePartFilters = {}): Envelope<CmmsSparePart[]> {
    return this.http.get<CmmsEnvelope<CmmsSparePart[]>>(`${this.base}/spare-parts`, {
      params: toHttpParams(filters),
    });
  }

  saveSparePart(payload: CmmsSparePartPayload, id: string | null): Envelope<CmmsSparePart> {
    return id === null
      ? this.http.post<CmmsEnvelope<CmmsSparePart>>(`${this.base}/spare-parts`, payload)
      : this.http.put<CmmsEnvelope<CmmsSparePart>>(`${this.base}/spare-parts/${id}`, payload);
  }

  deleteSparePart(id: string): Envelope<null> {
    return this.http.delete<CmmsEnvelope<null>>(`${this.base}/spare-parts/${id}`);
  }

  listReorderRequests(filters: CmmsReorderFilters = {}): Envelope<CmmsReorderRequest[]> {
    return this.http.get<CmmsEnvelope<CmmsReorderRequest[]>>(`${this.base}/reorder-requests`, {
      params: toHttpParams(filters),
    });
  }

  createReorderRequest(payload: {
    spare_part_id: string;
    quantity: number;
    notes?: string | null;
  }): Envelope<CmmsReorderRequest> {
    return this.http.post<CmmsEnvelope<CmmsReorderRequest>>(
      `${this.base}/reorder-requests`,
      payload,
    );
  }

  approveReorder(id: string, convert = true): Envelope<CmmsReorderRequest> {
    return this.http.post<CmmsEnvelope<CmmsReorderRequest>>(
      `${this.base}/reorder-requests/${id}/approve`,
      { convert },
    );
  }

  rejectReorder(id: string, reason: string): Envelope<CmmsReorderRequest> {
    return this.http.post<CmmsEnvelope<CmmsReorderRequest>>(
      `${this.base}/reorder-requests/${id}/reject`,
      { reason },
    );
  }

  evaluateReorders(): Envelope<{ created: CmmsReorderRequest[]; count: number }> {
    return this.http.post<CmmsEnvelope<{ created: CmmsReorderRequest[]; count: number }>>(
      `${this.base}/reorder-requests/evaluate`,
      {},
    );
  }

  // --- Reports ---

  getDashboard(filters: CmmsReportFilters = {}): Envelope<CmmsDashboard> {
    return this.http.get<CmmsEnvelope<CmmsDashboard>>(`${this.base}/reports/dashboard`, {
      params: toHttpParams(filters),
    });
  }

  getReliability(filters: CmmsReportFilters = {}): Envelope<CmmsReliabilityRow[]> {
    return this.http.get<CmmsEnvelope<CmmsReliabilityRow[]>>(`${this.base}/reports/reliability`, {
      params: toHttpParams(filters),
    });
  }

  getPareto(filters: CmmsReportFilters, by: CmmsParetoMode): Envelope<CmmsParetoRow[]> {
    return this.http.get<CmmsEnvelope<CmmsParetoRow[]>>(`${this.base}/reports/pareto`, {
      params: toHttpParams({ ...filters, by }),
    });
  }

  getCosts(filters: CmmsReportFilters = {}): Envelope<CmmsCosts> {
    return this.http.get<CmmsEnvelope<CmmsCosts>>(`${this.base}/reports/costs`, {
      params: toHttpParams(filters),
    });
  }
}
