import { HttpClient, HttpParams } from '@angular/common/http';
import { inject, Service } from '@angular/core';
import { environment } from '@env';
import { map, Observable } from 'rxjs';
import {
  QmcAssetHistory,
  QmcAssetProfilePayload,
  QmcCloseEightDPayload,
  QmcCompleteActionPayload,
  QmcCompleteInspectionPayload,
  QmcCompleteWorkOrderPayload,
  QmcConditionReading,
  QmcConditionRule,
  QmcConditionRulePayload,
  QmcConsumePartPayload,
  QmcContainmentPayload,
  QmcDisciplinePayload,
  QmcEightD,
  QmcEightDAction,
  QmcEightDActionPayload,
  QmcEightDPayload,
  QmcEnvelope,
  QmcFilters,
  QmcInspection,
  QmcInspectionPlan,
  QmcInspectionPlanPayload,
  QmcInstrumentStatus,
  QmcMaintenancePlan,
  QmcMaintenancePlanPayload,
  QmcMeterPayload,
  QmcNcr,
  QmcNcrPayload,
  QmcOverview,
  QmcPage,
  QmcPlantAsset,
  QmcQmsKpis,
  QmcCmmsKpis,
  QmcReadingInput,
  QmcRecordResultsPayload,
  QmcResult,
  QmcStartInspectionPayload,
  QmcVerifyEffectivenessPayload,
  QmcWorkOrder,
  QmcWorkOrderBoard,
  QmcWorkOrderPayload,
} from '../models';

/** Query parameters of a list: empty values are dropped and booleans are sent as 1 / 0 (the API validates them as booleans). */
export function qmcParams(source: object): HttpParams {
  let params = new HttpParams();
  for (const [key, value] of Object.entries(source)) {
    if (value === undefined || value === null || value === '') {
      continue;
    }
    params = params.set(key, typeof value === 'boolean' ? (value ? '1' : '0') : String(value));
  }
  return params;
}

/** Endpoints of the integrated QMS + CMMS module (Mod 066): the envelope is unwrapped here, the API message is kept for the writes. */
@Service()
export class QmcApiService {
  private readonly http = inject(HttpClient);
  private readonly base = `${environment.apiBaseUrl}/qmc`;

  private data<T>(source: Observable<QmcEnvelope<T>>): Observable<T> {
    return source.pipe(map((envelope) => envelope.data));
  }

  private result<T>(source: Observable<QmcEnvelope<T>>): Observable<QmcResult<T>> {
    return source.pipe(map((envelope) => ({ data: envelope.data, message: envelope.message })));
  }

  private page<T>(source: Observable<QmcEnvelope<T[]>>): Observable<QmcPage<T>> {
    return source.pipe(map((envelope) => ({ items: envelope.data, meta: envelope.meta ?? null })));
  }

  private list<T>(path: string, filters: QmcFilters = {}): Observable<QmcPage<T>> {
    return this.page(
      this.http.get<QmcEnvelope<T[]>>(`${this.base}/${path}`, { params: qmcParams(filters) }),
    );
  }

  // --- Inspection plans ---

  listInspectionPlans(filters?: QmcFilters): Observable<QmcPage<QmcInspectionPlan>> {
    return this.list('inspection-plans', filters);
  }

  getInspectionPlan(id: string): Observable<QmcInspectionPlan> {
    return this.data(
      this.http.get<QmcEnvelope<QmcInspectionPlan>>(`${this.base}/inspection-plans/${id}`),
    );
  }

  createInspectionPlan(
    payload: QmcInspectionPlanPayload,
  ): Observable<QmcResult<QmcInspectionPlan>> {
    return this.result(
      this.http.post<QmcEnvelope<QmcInspectionPlan>>(`${this.base}/inspection-plans`, payload),
    );
  }

  updateInspectionPlan(
    id: string,
    payload: QmcInspectionPlanPayload,
  ): Observable<QmcResult<QmcInspectionPlan>> {
    return this.result(
      this.http.put<QmcEnvelope<QmcInspectionPlan>>(`${this.base}/inspection-plans/${id}`, payload),
    );
  }

  deleteInspectionPlan(id: string): Observable<string> {
    return this.http
      .delete<QmcEnvelope<null>>(`${this.base}/inspection-plans/${id}`)
      .pipe(map((envelope) => envelope.message));
  }

  activateInspectionPlan(id: string): Observable<QmcResult<QmcInspectionPlan>> {
    return this.result(
      this.http.post<QmcEnvelope<QmcInspectionPlan>>(
        `${this.base}/inspection-plans/${id}/activate`,
        {},
      ),
    );
  }

  reviseInspectionPlan(
    id: string,
    payload: QmcInspectionPlanPayload = {},
  ): Observable<QmcResult<QmcInspectionPlan>> {
    return this.result(
      this.http.post<QmcEnvelope<QmcInspectionPlan>>(
        `${this.base}/inspection-plans/${id}/revisions`,
        payload,
      ),
    );
  }

  // --- Inspections ---

  listInspections(filters?: QmcFilters): Observable<QmcPage<QmcInspection>> {
    return this.list('inspections', filters);
  }

  getInspection(id: string): Observable<QmcInspection> {
    return this.data(this.http.get<QmcEnvelope<QmcInspection>>(`${this.base}/inspections/${id}`));
  }

  startInspection(payload: QmcStartInspectionPayload): Observable<QmcResult<QmcInspection>> {
    return this.result(
      this.http.post<QmcEnvelope<QmcInspection>>(`${this.base}/inspections`, payload),
    );
  }

  recordInspectionResults(
    id: string,
    payload: QmcRecordResultsPayload,
  ): Observable<QmcResult<QmcInspection>> {
    return this.result(
      this.http.put<QmcEnvelope<QmcInspection>>(`${this.base}/inspections/${id}/results`, payload),
    );
  }

  completeInspection(
    id: string,
    payload: QmcCompleteInspectionPayload = {},
  ): Observable<QmcResult<QmcInspection>> {
    return this.result(
      this.http.post<QmcEnvelope<QmcInspection>>(
        `${this.base}/inspections/${id}/complete`,
        payload,
      ),
    );
  }

  raiseNcrFromInspection(id: string, notes?: string | null): Observable<QmcResult<QmcNcr>> {
    return this.result(
      this.http.post<QmcEnvelope<QmcNcr>>(
        `${this.base}/inspections/${id}/ncr`,
        notes ? { notes } : {},
      ),
    );
  }

  // --- Non-conformities ---

  listNcrs(filters?: QmcFilters): Observable<QmcPage<QmcNcr>> {
    return this.list('ncrs', filters);
  }

  getNcr(id: string): Observable<QmcNcr> {
    return this.data(this.http.get<QmcEnvelope<QmcNcr>>(`${this.base}/ncrs/${id}`));
  }

  createNcr(payload: QmcNcrPayload): Observable<QmcResult<QmcNcr>> {
    return this.result(this.http.post<QmcEnvelope<QmcNcr>>(`${this.base}/ncrs`, payload));
  }

  updateNcrDetails(id: string, payload: QmcNcrPayload): Observable<QmcResult<QmcNcr>> {
    return this.result(
      this.http.put<QmcEnvelope<QmcNcr>>(`${this.base}/ncrs/${id}/details`, payload),
    );
  }

  applyContainment(id: string, payload: QmcContainmentPayload): Observable<QmcResult<QmcNcr>> {
    return this.result(
      this.http.post<QmcEnvelope<QmcNcr>>(`${this.base}/ncrs/${id}/containment`, payload),
    );
  }

  escalateNcrToEightD(
    id: string,
    payload: QmcEightDPayload = {},
  ): Observable<QmcResult<QmcEightD>> {
    return this.result(
      this.http.post<QmcEnvelope<QmcEightD>>(`${this.base}/ncrs/${id}/escalate-to-8d`, payload),
    );
  }

  // --- 8D / CAPA ---

  listEightD(filters?: QmcFilters): Observable<QmcPage<QmcEightD>> {
    return this.list('eight-d', filters);
  }

  getEightD(id: string): Observable<QmcEightD> {
    return this.data(this.http.get<QmcEnvelope<QmcEightD>>(`${this.base}/eight-d/${id}`));
  }

  createEightD(payload: QmcEightDPayload): Observable<QmcResult<QmcEightD>> {
    return this.result(this.http.post<QmcEnvelope<QmcEightD>>(`${this.base}/eight-d`, payload));
  }

  updateEightD(id: string, payload: QmcEightDPayload): Observable<QmcResult<QmcEightD>> {
    return this.result(
      this.http.put<QmcEnvelope<QmcEightD>>(`${this.base}/eight-d/${id}`, payload),
    );
  }

  saveEightDDiscipline(
    id: string,
    discipline: number,
    payload: QmcDisciplinePayload,
  ): Observable<QmcResult<QmcEightD>> {
    return this.result(
      this.http.put<QmcEnvelope<QmcEightD>>(
        `${this.base}/eight-d/${id}/disciplines/${discipline}`,
        payload,
      ),
    );
  }

  advanceEightD(id: string, notes?: string | null): Observable<QmcResult<QmcEightD>> {
    return this.result(
      this.http.post<QmcEnvelope<QmcEightD>>(
        `${this.base}/eight-d/${id}/advance`,
        notes ? { notes } : {},
      ),
    );
  }

  addEightDAction(
    id: string,
    payload: QmcEightDActionPayload,
  ): Observable<QmcResult<QmcEightDAction>> {
    return this.result(
      this.http.post<QmcEnvelope<QmcEightDAction>>(`${this.base}/eight-d/${id}/actions`, payload),
    );
  }

  updateEightDAction(
    id: string,
    actionId: string,
    payload: QmcEightDActionPayload,
  ): Observable<QmcResult<QmcEightDAction>> {
    return this.result(
      this.http.put<QmcEnvelope<QmcEightDAction>>(
        `${this.base}/eight-d/${id}/actions/${actionId}`,
        payload,
      ),
    );
  }

  completeEightDAction(
    id: string,
    actionId: string,
    payload: QmcCompleteActionPayload = {},
  ): Observable<QmcResult<QmcEightDAction>> {
    return this.result(
      this.http.post<QmcEnvelope<QmcEightDAction>>(
        `${this.base}/eight-d/${id}/actions/${actionId}/complete`,
        payload,
      ),
    );
  }

  verifyEightDEffectiveness(
    id: string,
    payload: QmcVerifyEffectivenessPayload,
  ): Observable<QmcResult<QmcEightD>> {
    return this.result(
      this.http.post<QmcEnvelope<QmcEightD>>(
        `${this.base}/eight-d/${id}/verify-effectiveness`,
        payload,
      ),
    );
  }

  closeEightD(id: string, payload: QmcCloseEightDPayload = {}): Observable<QmcResult<QmcEightD>> {
    return this.result(
      this.http.post<QmcEnvelope<QmcEightD>>(`${this.base}/eight-d/${id}/close`, payload),
    );
  }

  cancelEightD(id: string, reason?: string | null): Observable<QmcResult<QmcEightD>> {
    return this.result(
      this.http.post<QmcEnvelope<QmcEightD>>(
        `${this.base}/eight-d/${id}/cancel`,
        reason ? { reason } : {},
      ),
    );
  }

  // --- Instruments ---

  listInstrumentStatus(filters?: QmcFilters): Observable<QmcPage<QmcInstrumentStatus>> {
    return this.list('instruments/calibration-status', filters);
  }

  // --- Plant assets ---

  listAssets(filters?: QmcFilters): Observable<QmcPage<QmcPlantAsset>> {
    return this.list('assets', filters);
  }

  /** The asset hierarchy (`tree=1`): the roots with their `children`. */
  getAssetTree(filters: QmcFilters = {}): Observable<QmcPlantAsset[]> {
    return this.data(
      this.http.get<QmcEnvelope<QmcPlantAsset[]>>(`${this.base}/assets`, {
        params: qmcParams({ ...filters, tree: true }),
      }),
    );
  }

  getAssetProfile(assetId: string): Observable<QmcPlantAsset> {
    return this.data(
      this.http.get<QmcEnvelope<QmcPlantAsset>>(`${this.base}/assets/${assetId}/profile`),
    );
  }

  saveAssetProfile(
    assetId: string,
    payload: QmcAssetProfilePayload,
  ): Observable<QmcResult<QmcPlantAsset>> {
    return this.result(
      this.http.put<QmcEnvelope<QmcPlantAsset>>(`${this.base}/assets/${assetId}/profile`, payload),
    );
  }

  recordMeter(assetId: string, payload: QmcMeterPayload): Observable<QmcResult<QmcPlantAsset>> {
    return this.result(
      this.http.post<QmcEnvelope<QmcPlantAsset>>(`${this.base}/assets/${assetId}/meter`, payload),
    );
  }

  getAssetHistory(assetId: string): Observable<QmcAssetHistory> {
    return this.data(
      this.http.get<QmcEnvelope<QmcAssetHistory>>(`${this.base}/assets/${assetId}/history`),
    );
  }

  listAssetReadings(
    assetId: string,
    filters?: QmcFilters,
  ): Observable<QmcPage<QmcConditionReading>> {
    return this.list(`assets/${assetId}/readings`, filters);
  }

  // --- Maintenance plans ---

  listPlans(filters?: QmcFilters): Observable<QmcPage<QmcMaintenancePlan>> {
    return this.list('plans', filters);
  }

  getPlan(id: string): Observable<QmcMaintenancePlan> {
    return this.data(this.http.get<QmcEnvelope<QmcMaintenancePlan>>(`${this.base}/plans/${id}`));
  }

  createPlan(payload: QmcMaintenancePlanPayload): Observable<QmcResult<QmcMaintenancePlan>> {
    return this.result(
      this.http.post<QmcEnvelope<QmcMaintenancePlan>>(`${this.base}/plans`, payload),
    );
  }

  updatePlan(
    id: string,
    payload: QmcMaintenancePlanPayload,
  ): Observable<QmcResult<QmcMaintenancePlan>> {
    return this.result(
      this.http.put<QmcEnvelope<QmcMaintenancePlan>>(`${this.base}/plans/${id}`, payload),
    );
  }

  generateWorkOrder(
    id: string,
    scheduledDate?: string | null,
  ): Observable<QmcResult<QmcWorkOrder>> {
    return this.result(
      this.http.post<QmcEnvelope<QmcWorkOrder>>(
        `${this.base}/plans/${id}/generate-work-order`,
        scheduledDate ? { scheduled_date: scheduledDate } : {},
      ),
    );
  }

  // --- Condition monitoring ---

  listConditionRules(filters?: QmcFilters): Observable<QmcPage<QmcConditionRule>> {
    return this.list('condition-rules', filters);
  }

  getConditionRule(id: string): Observable<QmcConditionRule> {
    return this.data(
      this.http.get<QmcEnvelope<QmcConditionRule>>(`${this.base}/condition-rules/${id}`),
    );
  }

  createConditionRule(payload: QmcConditionRulePayload): Observable<QmcResult<QmcConditionRule>> {
    return this.result(
      this.http.post<QmcEnvelope<QmcConditionRule>>(`${this.base}/condition-rules`, payload),
    );
  }

  updateConditionRule(
    id: string,
    payload: QmcConditionRulePayload,
  ): Observable<QmcResult<QmcConditionRule>> {
    return this.result(
      this.http.put<QmcEnvelope<QmcConditionRule>>(`${this.base}/condition-rules/${id}`, payload),
    );
  }

  deleteConditionRule(id: string): Observable<string> {
    return this.http
      .delete<QmcEnvelope<null>>(`${this.base}/condition-rules/${id}`)
      .pipe(map((envelope) => envelope.message));
  }

  listConditionReadings(filters?: QmcFilters): Observable<QmcPage<QmcConditionReading>> {
    return this.list('readings', filters);
  }

  recordConditionReadings(
    readings: QmcReadingInput[],
  ): Observable<QmcResult<QmcConditionReading[]>> {
    return this.result(
      this.http.post<QmcEnvelope<QmcConditionReading[]>>(`${this.base}/readings`, { readings }),
    );
  }

  // --- Work orders ---

  listWorkOrders(filters?: QmcFilters): Observable<QmcPage<QmcWorkOrder>> {
    return this.list('work-orders', filters);
  }

  /** The Kanban board: the work orders grouped by extended status (`group_by=status`). */
  getWorkOrderBoard(filters: QmcFilters = {}): Observable<QmcWorkOrderBoard> {
    return this.data(
      this.http.get<QmcEnvelope<QmcWorkOrderBoard>>(`${this.base}/work-orders`, {
        params: qmcParams({ ...filters, group_by: 'status' }),
      }),
    );
  }

  getWorkOrder(id: string): Observable<QmcWorkOrder> {
    return this.data(this.http.get<QmcEnvelope<QmcWorkOrder>>(`${this.base}/work-orders/${id}`));
  }

  createWorkOrder(payload: QmcWorkOrderPayload): Observable<QmcResult<QmcWorkOrder>> {
    return this.result(
      this.http.post<QmcEnvelope<QmcWorkOrder>>(`${this.base}/work-orders`, payload),
    );
  }

  updateWorkOrderDetails(
    id: string,
    payload: QmcWorkOrderPayload,
  ): Observable<QmcResult<QmcWorkOrder>> {
    return this.result(
      this.http.put<QmcEnvelope<QmcWorkOrder>>(`${this.base}/work-orders/${id}/details`, payload),
    );
  }

  startWorkOrder(id: string, stopsAsset?: boolean): Observable<QmcResult<QmcWorkOrder>> {
    return this.result(
      this.http.post<QmcEnvelope<QmcWorkOrder>>(
        `${this.base}/work-orders/${id}/start`,
        stopsAsset === undefined ? {} : { stops_asset: stopsAsset },
      ),
    );
  }

  toggleWorkOrderTask(
    id: string,
    taskId: string,
    notes?: string | null,
  ): Observable<QmcResult<QmcWorkOrder>> {
    return this.result(
      this.http.post<QmcEnvelope<QmcWorkOrder>>(
        `${this.base}/work-orders/${id}/tasks/${taskId}/toggle`,
        notes ? { notes } : {},
      ),
    );
  }

  consumeWorkOrderPart(
    id: string,
    payload: QmcConsumePartPayload,
  ): Observable<QmcResult<QmcWorkOrder>> {
    return this.result(
      this.http.post<QmcEnvelope<QmcWorkOrder>>(`${this.base}/work-orders/${id}/parts`, payload),
    );
  }

  logWorkOrderDowntime(id: string, minutes: number): Observable<QmcResult<QmcWorkOrder>> {
    return this.result(
      this.http.post<QmcEnvelope<QmcWorkOrder>>(`${this.base}/work-orders/${id}/downtime`, {
        minutes,
      }),
    );
  }

  waitForParts(id: string): Observable<QmcResult<QmcWorkOrder>> {
    return this.result(
      this.http.post<QmcEnvelope<QmcWorkOrder>>(`${this.base}/work-orders/${id}/wait-parts`, {}),
    );
  }

  completeWorkOrder(
    id: string,
    payload: QmcCompleteWorkOrderPayload = {},
  ): Observable<QmcResult<QmcWorkOrder>> {
    return this.result(
      this.http.post<QmcEnvelope<QmcWorkOrder>>(`${this.base}/work-orders/${id}/complete`, payload),
    );
  }

  verifyWorkOrder(id: string): Observable<QmcResult<QmcWorkOrder>> {
    return this.result(
      this.http.post<QmcEnvelope<QmcWorkOrder>>(`${this.base}/work-orders/${id}/verify`, {}),
    );
  }

  cancelWorkOrder(id: string, reason?: string | null): Observable<QmcResult<QmcWorkOrder>> {
    return this.result(
      this.http.post<QmcEnvelope<QmcWorkOrder>>(
        `${this.base}/work-orders/${id}/cancel`,
        reason ? { reason } : {},
      ),
    );
  }

  // --- KPIs ---

  getQmsKpis(from?: string | null, to?: string | null): Observable<QmcQmsKpis> {
    return this.data(
      this.http.get<QmcEnvelope<QmcQmsKpis>>(`${this.base}/kpis/qms`, {
        params: qmcParams({ from, to }),
      }),
    );
  }

  getCmmsKpis(from?: string | null, to?: string | null): Observable<QmcCmmsKpis> {
    return this.data(
      this.http.get<QmcEnvelope<QmcCmmsKpis>>(`${this.base}/kpis/cmms`, {
        params: qmcParams({ from, to }),
      }),
    );
  }

  getOverview(from?: string | null, to?: string | null): Observable<QmcOverview> {
    return this.data(
      this.http.get<QmcEnvelope<QmcOverview>>(`${this.base}/kpis/overview`, {
        params: qmcParams({ from, to }),
      }),
    );
  }
}
