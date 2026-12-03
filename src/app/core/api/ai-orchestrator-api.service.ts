import { HttpClient } from '@angular/common/http';
import { inject, Service } from '@angular/core';
import { environment } from '@env';
import { Observable } from 'rxjs';
import { toHttpParams } from '../http/laravel-http.utils';
import {
  AiBudgetPayload,
  AiCapability,
  AiConnectivityPayload,
  AiConnectivityResult,
  AiConsumption,
  AiDispatchPayload,
  AiDispatchResult,
  AiEnvelope,
  AiPolicyPayload,
  AiRagHit,
  AiResidencyMode,
  AiRoutingMeta,
  AiRoutingPolicy,
} from '../models';

/** Endpoints of the multi-AI and LLM orchestrator (Mod 119): `/ai-orchestrator/*`. */
@Service()
export class AiOrchestratorApiService {
  private readonly http = inject(HttpClient);
  private readonly base = `${environment.apiBaseUrl}/ai-orchestrator`;

  /** The routing policies of the company with the catalogue of providers, modes and currencies. */
  listPolicies(): Observable<AiEnvelope<AiRoutingPolicy[], AiRoutingMeta>> {
    return this.http.get<AiEnvelope<AiRoutingPolicy[], AiRoutingMeta>>(
      `${this.base}/routing-policies`,
    );
  }

  savePolicy(
    capability: AiCapability,
    payload: AiPolicyPayload,
  ): Observable<AiEnvelope<AiRoutingPolicy>> {
    return this.http.put<AiEnvelope<AiRoutingPolicy>>(
      `${this.base}/routing-policies/${capability}`,
      payload,
    );
  }

  /** Handshake with the provider of a capability, with the values of the form (a blank key means the stored one). */
  testConnectivity(payload: AiConnectivityPayload): Observable<AiEnvelope<AiConnectivityResult>> {
    return this.http.post<AiEnvelope<AiConnectivityResult>>(
      `${this.base}/routing-policies/test-connectivity`,
      payload,
    );
  }

  /** Data residency mode of the whole company. */
  setResidency(mode: AiResidencyMode): Observable<AiEnvelope<AiRoutingPolicy[]>> {
    return this.http.put<AiEnvelope<AiRoutingPolicy[]>>(`${this.base}/residency`, {
      data_residency_mode: mode,
    });
  }

  /** Monthly cap (null: no limit), its currency and the degrade-to-local switch. */
  setBudgetCap(payload: AiBudgetPayload): Observable<AiEnvelope<AiRoutingPolicy[]>> {
    return this.http.put<AiEnvelope<AiRoutingPolicy[]>>(`${this.base}/budget-cap`, payload);
  }

  getConsumption(
    params: { from?: string; to?: string } = {},
  ): Observable<AiEnvelope<AiConsumption>> {
    return this.http.get<AiEnvelope<AiConsumption>>(`${this.base}/telemetry/consumption`, {
      params: toHttpParams(params),
    });
  }

  /** The gateway of the copilot and of the ERP modules. */
  dispatch(payload: AiDispatchPayload): Observable<AiEnvelope<AiDispatchResult>> {
    return this.http.post<AiEnvelope<AiDispatchResult>>(`${this.base}/dispatch`, payload);
  }

  ragSearch(payload: {
    query: string;
    entity_types?: string[];
    limit?: number;
  }): Observable<AiEnvelope<AiRagHit[]>> {
    return this.http.post<AiEnvelope<AiRagHit[]>>(`${this.base}/rag/search`, payload);
  }
}
