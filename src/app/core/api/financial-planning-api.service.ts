import { HttpClient, HttpParams } from '@angular/common/http';
import { inject, Service } from '@angular/core';
import { environment } from '@env';
import { Observable } from 'rxjs';
import { toHttpParams } from '../http/laravel-http.utils';
import {
  SfpCompare,
  SfpEnvelope,
  SfpExportKind,
  SfpItemsKind,
  SfpMeta,
  SfpMonteCarloPayload,
  SfpMonteCarloResult,
  SfpOpeningPayload,
  SfpPage,
  SfpPlan,
  SfpPlanPayload,
  SfpPlanSummary,
  SfpPlanUpdatePayload,
  SfpScenario,
  SfpScenarioCreatePayload,
  SfpScenarioUpdatePayload,
  SfpSimulatePayload,
  SfpSimulation,
} from '../models';

type Envelope<T> = Observable<SfpEnvelope<T>>;

/** Endpoints of the strategic financial planning module (Mod 228). */
@Service()
export class FinancialPlanningApiService {
  private readonly http = inject(HttpClient);
  private readonly base = `${environment.apiBaseUrl}/financial-plans`;

  getMeta(): Envelope<SfpMeta> {
    return this.http.get<SfpEnvelope<SfpMeta>>(`${this.base}/meta`);
  }

  // --- Plans ---

  listPlans(page = 1, perPage = 100): Observable<SfpPage<SfpPlanSummary>> {
    return this.http.get<SfpPage<SfpPlanSummary>>(this.base, { params: toHttpParams({ page, per_page: perPage }) });
  }

  getPlan(id: string): Envelope<SfpPlan> {
    return this.http.get<SfpEnvelope<SfpPlan>>(`${this.base}/${id}`);
  }

  createPlan(payload: SfpPlanPayload): Envelope<SfpPlan> {
    return this.http.post<SfpEnvelope<SfpPlan>>(this.base, payload);
  }

  updatePlan(id: string, payload: SfpPlanUpdatePayload): Envelope<SfpPlan> {
    return this.http.put<SfpEnvelope<SfpPlan>>(`${this.base}/${id}`, payload);
  }

  deletePlan(id: string): Envelope<null> {
    return this.http.delete<SfpEnvelope<null>>(`${this.base}/${id}`);
  }

  setOpening(id: string, payload: SfpOpeningPayload): Envelope<SfpPlan> {
    return this.http.put<SfpEnvelope<SfpPlan>>(`${this.base}/${id}/opening`, payload);
  }

  /** Replaces the headcount, capex, debt or covenant rows of a plan; the body key follows the kind. */
  replaceItems(id: string, kind: SfpItemsKind, rows: readonly unknown[]): Envelope<SfpPlan> {
    const key = { headcount: 'lines', capex: 'items', debts: 'facilities', covenants: 'thresholds' }[kind];

    return this.http.put<SfpEnvelope<SfpPlan>>(`${this.base}/${id}/${kind}`, { [key]: rows });
  }

  // --- Scenarios ---

  listScenarios(id: string): Envelope<SfpScenario[]> {
    return this.http.get<SfpEnvelope<SfpScenario[]>>(`${this.base}/${id}/scenarios`);
  }

  createScenario(id: string, payload: SfpScenarioCreatePayload): Envelope<SfpScenario> {
    return this.http.post<SfpEnvelope<SfpScenario>>(`${this.base}/${id}/scenarios`, payload);
  }

  updateScenario(id: string, scenarioId: string, payload: SfpScenarioUpdatePayload): Envelope<SfpScenario> {
    return this.http.put<SfpEnvelope<SfpScenario>>(`${this.base}/${id}/scenarios/${scenarioId}`, payload);
  }

  deleteScenario(id: string, scenarioId: string): Envelope<null> {
    return this.http.delete<SfpEnvelope<null>>(`${this.base}/${id}/scenarios/${scenarioId}`);
  }

  // --- Simulation ---

  simulate(id: string, scenarioId: string, payload: SfpSimulatePayload): Envelope<SfpSimulation> {
    return this.http.post<SfpEnvelope<SfpSimulation>>(`${this.base}/${id}/scenarios/${scenarioId}/simulate`, payload);
  }

  monteCarlo(id: string, scenarioId: string, payload: SfpMonteCarloPayload): Envelope<SfpMonteCarloResult> {
    return this.http.post<SfpEnvelope<SfpMonteCarloResult>>(`${this.base}/${id}/scenarios/${scenarioId}/monte-carlo`, payload);
  }

  getResults(id: string, scenarioId: string): Envelope<SfpSimulation> {
    return this.http.get<SfpEnvelope<SfpSimulation>>(`${this.base}/${id}/scenarios/${scenarioId}/results`);
  }

  compare(id: string, scenarioIds: readonly string[]): Envelope<SfpCompare> {
    let params = new HttpParams();
    for (const scenarioId of scenarioIds) {
      params = params.append('scenario_ids[]', scenarioId);
    }

    return this.http.get<SfpEnvelope<SfpCompare>>(`${this.base}/${id}/compare`, { params });
  }

  // --- Exports ---

  export(id: string, scenarioId: string, kind: SfpExportKind): Observable<Blob> {
    return this.http.get(`${this.base}/${id}/scenarios/${scenarioId}/export/${kind}`, { responseType: 'blob' });
  }
}
