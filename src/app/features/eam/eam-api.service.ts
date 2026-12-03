import { HttpClient, HttpResponse } from '@angular/common/http';
import { inject, Service } from '@angular/core';
import { toHttpParams } from '@core';
import { environment } from '@env';
import { Observable } from 'rxjs';
import {
  EamAsset,
  EamAssetFilters,
  EamAssetKpis,
  EamAssetNode,
  EamAssetPayload,
  EamAssignPayload,
  EamBreakdownPayload,
  EamCalendar,
  EamCatalogs,
  EamCompletePayload,
  EamConsumePartsPayload,
  EamCounterPayload,
  EamCriticalSpare,
  EamDashboard,
  EamDictionary,
  EamEnvelope,
  EamEvaluateResult,
  EamInspectionPayload,
  EamInspectionSchedule,
  EamItemLookup,
  EamJurisdiction,
  EamLookup,
  EamLotoSignPayload,
  EamPlan,
  EamPlanFilters,
  EamPlanPayload,
  EamRegisterEntry,
  EamRegisterFilters,
  EamSchedulePayload,
  EamSpareFilters,
  EamSparePayload,
  EamWorkOrder,
  EamWorkOrderFilters,
  EamWorkOrderPayload,
} from './eam.models';

type Envelope<T> = Observable<EamEnvelope<T>>;

/** Endpoints of the Industrial EAM / CMMS module (Mod 149): assets, preventive plans, work orders, critical MRO spares, calendar and the regulatory safety register. */
@Service()
export class EamApiService {
  private readonly http = inject(HttpClient);
  private readonly base = `${environment.apiBaseUrl}/eam`;

  // --- Dictionary, catalogs, lookups ---

  getDictionary(): Envelope<EamDictionary> {
    return this.http.get<EamEnvelope<EamDictionary>>(`${this.base}/dictionary`);
  }

  getCatalogs(): Envelope<EamCatalogs> {
    return this.http.get<EamEnvelope<EamCatalogs>>(`${this.base}/catalogs`);
  }

  lookupWorkCenters(): Envelope<EamLookup[]> {
    return this.http.get<EamEnvelope<EamLookup[]>>(`${this.base}/lookups/work-centers`);
  }

  lookupWarehouses(): Envelope<EamLookup[]> {
    return this.http.get<EamEnvelope<EamLookup[]>>(`${this.base}/lookups/warehouses`);
  }

  lookupSuppliers(q = ''): Envelope<EamLookup[]> {
    return this.http.get<EamEnvelope<EamLookup[]>>(`${this.base}/lookups/suppliers`, {
      params: toHttpParams({ q }),
    });
  }

  lookupItems(q = ''): Envelope<EamItemLookup[]> {
    return this.http.get<EamEnvelope<EamItemLookup[]>>(`${this.base}/lookups/items`, {
      params: toHttpParams({ q }),
    });
  }

  lookupUsers(): Envelope<EamLookup[]> {
    return this.http.get<EamEnvelope<EamLookup[]>>(`${this.base}/lookups/users`);
  }

  // --- Dashboard ---

  getDashboard(): Envelope<EamDashboard> {
    return this.http.get<EamEnvelope<EamDashboard>>(`${this.base}/dashboard`);
  }

  // --- Assets ---

  listAssets(filters: EamAssetFilters = {}): Envelope<EamAsset[]> {
    return this.http.get<EamEnvelope<EamAsset[]>>(`${this.base}/assets`, {
      params: toHttpParams(filters),
    });
  }

  getAssetTree(): Envelope<EamAssetNode[]> {
    return this.http.get<EamEnvelope<EamAssetNode[]>>(`${this.base}/assets/tree`);
  }

  getAsset(id: string): Envelope<EamAsset> {
    return this.http.get<EamEnvelope<EamAsset>>(`${this.base}/assets/${id}`);
  }

  getAssetByQr(tag: string): Envelope<EamAsset> {
    return this.http.get<EamEnvelope<EamAsset>>(
      `${this.base}/assets/by-qr/${encodeURIComponent(tag)}`,
    );
  }

  saveAsset(payload: EamAssetPayload, id: string | null): Envelope<EamAsset> {
    return id === null
      ? this.http.post<EamEnvelope<EamAsset>>(`${this.base}/assets`, payload)
      : this.http.put<EamEnvelope<EamAsset>>(`${this.base}/assets/${id}`, payload);
  }

  deleteAsset(id: string): Envelope<null> {
    return this.http.delete<EamEnvelope<null>>(`${this.base}/assets/${id}`);
  }

  recordCounters(id: string, payload: EamCounterPayload): Envelope<EamAsset> {
    return this.http.post<EamEnvelope<EamAsset>>(`${this.base}/assets/${id}/counters`, payload);
  }

  getAssetKpis(id: string): Envelope<EamAssetKpis> {
    return this.http.get<EamEnvelope<EamAssetKpis>>(`${this.base}/assets/${id}/kpis`);
  }

  // --- Preventive plans ---

  listPlans(filters: EamPlanFilters = {}): Envelope<EamPlan[]> {
    return this.http.get<EamEnvelope<EamPlan[]>>(`${this.base}/preventive-plans`, {
      params: toHttpParams(filters),
    });
  }

  getPlan(id: string): Envelope<EamPlan> {
    return this.http.get<EamEnvelope<EamPlan>>(`${this.base}/preventive-plans/${id}`);
  }

  savePlan(payload: EamPlanPayload, id: string | null): Envelope<EamPlan> {
    return id === null
      ? this.http.post<EamEnvelope<EamPlan>>(`${this.base}/preventive-plans`, payload)
      : this.http.put<EamEnvelope<EamPlan>>(`${this.base}/preventive-plans/${id}`, payload);
  }

  deletePlan(id: string): Envelope<null> {
    return this.http.delete<EamEnvelope<null>>(`${this.base}/preventive-plans/${id}`);
  }

  evaluatePlans(): Envelope<EamEvaluateResult> {
    return this.http.post<EamEnvelope<EamEvaluateResult>>(
      `${this.base}/preventive-plans/evaluate`,
      {},
    );
  }

  // --- Work orders ---

  listWorkOrders(filters: EamWorkOrderFilters = {}): Envelope<EamWorkOrder[]> {
    return this.http.get<EamEnvelope<EamWorkOrder[]>>(`${this.base}/work-orders`, {
      params: toHttpParams(filters),
    });
  }

  getWorkOrder(id: string): Envelope<EamWorkOrder> {
    return this.http.get<EamEnvelope<EamWorkOrder>>(`${this.base}/work-orders/${id}`);
  }

  saveWorkOrder(payload: EamWorkOrderPayload, id: string | null): Envelope<EamWorkOrder> {
    return id === null
      ? this.http.post<EamEnvelope<EamWorkOrder>>(`${this.base}/work-orders`, payload)
      : this.http.put<EamEnvelope<EamWorkOrder>>(`${this.base}/work-orders/${id}`, payload);
  }

  reportBreakdown(payload: EamBreakdownPayload): Envelope<EamWorkOrder> {
    return this.http.post<EamEnvelope<EamWorkOrder>>(`${this.base}/work-orders/breakdown`, payload);
  }

  assignWorkOrder(id: string, payload: EamAssignPayload): Envelope<EamWorkOrder> {
    return this.workOrderAction(id, 'assign', payload);
  }

  signLoto(id: string, payload: EamLotoSignPayload): Envelope<EamWorkOrder> {
    return this.workOrderAction(id, 'sign-loto', payload);
  }

  startWorkOrder(id: string): Envelope<EamWorkOrder> {
    return this.workOrderAction(id, 'start', {});
  }

  markPendingParts(id: string): Envelope<EamWorkOrder> {
    return this.workOrderAction(id, 'pending-parts', {});
  }

  consumeParts(id: string, payload: EamConsumePartsPayload): Envelope<EamWorkOrder> {
    return this.workOrderAction(id, 'consume-parts', payload);
  }

  completeWorkOrder(id: string, payload: EamCompletePayload): Envelope<EamWorkOrder> {
    return this.workOrderAction(id, 'complete', payload);
  }

  verifyClose(id: string): Envelope<EamWorkOrder> {
    return this.workOrderAction(id, 'verify-close', {});
  }

  cancelWorkOrder(id: string, reason?: string): Envelope<EamWorkOrder> {
    return this.workOrderAction(id, 'cancel', reason ? { reason } : {});
  }

  private workOrderAction(id: string, action: string, body: object): Envelope<EamWorkOrder> {
    return this.http.post<EamEnvelope<EamWorkOrder>>(
      `${this.base}/work-orders/${id}/${action}`,
      body,
    );
  }

  // --- Critical MRO spares ---

  listSpares(filters: EamSpareFilters = {}): Envelope<EamCriticalSpare[]> {
    return this.http.get<EamEnvelope<EamCriticalSpare[]>>(`${this.base}/mro-spares`, {
      params: toHttpParams(filters),
    });
  }

  listSpareAlerts(): Envelope<EamCriticalSpare[]> {
    return this.http.get<EamEnvelope<EamCriticalSpare[]>>(`${this.base}/mro-spares/alerts`);
  }

  saveSpare(payload: EamSparePayload, id: string | null): Envelope<EamCriticalSpare> {
    return id === null
      ? this.http.post<EamEnvelope<EamCriticalSpare>>(`${this.base}/mro-spares`, payload)
      : this.http.put<EamEnvelope<EamCriticalSpare>>(`${this.base}/mro-spares/${id}`, payload);
  }

  deleteSpare(id: string): Envelope<null> {
    return this.http.delete<EamEnvelope<null>>(`${this.base}/mro-spares/${id}`);
  }

  // --- Calendar ---

  getCalendar(from: string, to: string, workCenterId?: string): Envelope<EamCalendar> {
    return this.http.get<EamEnvelope<EamCalendar>>(`${this.base}/schedule-calendar`, {
      params: toHttpParams({ from, to, work_center_id: workCenterId }),
    });
  }

  // --- Regulatory safety register ---

  listRegister(filters: EamRegisterFilters = {}): Envelope<EamRegisterEntry[]> {
    return this.http.get<EamEnvelope<EamRegisterEntry[]>>(`${this.base}/safety-register`, {
      params: toHttpParams(filters),
    });
  }

  listDueInspections(
    jurisdiction: EamJurisdiction | undefined,
    days = 60,
  ): Envelope<EamInspectionSchedule[]> {
    return this.http.get<EamEnvelope<EamInspectionSchedule[]>>(`${this.base}/safety-register/due`, {
      params: toHttpParams({ jurisdiction, days }),
    });
  }

  recordInspection(payload: EamInspectionPayload): Envelope<EamRegisterEntry> {
    return this.http.post<EamEnvelope<EamRegisterEntry>>(
      `${this.base}/safety-register/inspections`,
      payload,
    );
  }

  listSchedules(
    filters: { jurisdiction?: EamJurisdiction; asset_id?: string } = {},
  ): Envelope<EamInspectionSchedule[]> {
    return this.http.get<EamEnvelope<EamInspectionSchedule[]>>(
      `${this.base}/safety-register/schedules`,
      { params: toHttpParams(filters) },
    );
  }

  saveSchedule(payload: EamSchedulePayload, id: string | null): Envelope<EamInspectionSchedule> {
    return id === null
      ? this.http.post<EamEnvelope<EamInspectionSchedule>>(
          `${this.base}/safety-register/schedules`,
          payload,
        )
      : this.http.put<EamEnvelope<EamInspectionSchedule>>(
          `${this.base}/safety-register/schedules/${id}`,
          payload,
        );
  }

  deleteSchedule(id: string): Envelope<null> {
    return this.http.delete<EamEnvelope<null>>(`${this.base}/safety-register/schedules/${id}`);
  }

  /** The signed register as a PDF: the response keeps the headers for the `Content-Disposition` file name. */
  exportRegisterPdf(jurisdiction?: EamJurisdiction): Observable<HttpResponse<Blob>> {
    return this.http.get(`${this.base}/safety-register/export`, {
      params: toHttpParams({ jurisdiction, format: 'pdf' }),
      responseType: 'blob',
      observe: 'response',
    });
  }

  exportRegisterJson(jurisdiction?: EamJurisdiction): Envelope<{ entries: EamRegisterEntry[] }> {
    return this.http.get<EamEnvelope<{ entries: EamRegisterEntry[] }>>(
      `${this.base}/safety-register/export`,
      {
        params: toHttpParams({ jurisdiction, format: 'json' }),
      },
    );
  }
}
