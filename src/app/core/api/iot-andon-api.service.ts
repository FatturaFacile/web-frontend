import { HttpClient } from '@angular/common/http';
import { inject, Service } from '@angular/core';
import { environment } from '@env';
import { Observable } from 'rxjs';
import { toHttpParams } from '../http/laravel-http.utils';
import {
  IotAnalyticsFilters,
  IotBoard,
  IotComplianceReport,
  IotConnectionTest,
  IotDictionary,
  IotDispatch,
  IotDispatchPayload,
  IotEnergy,
  IotEnvelope,
  IotExportFormat,
  IotGateway,
  IotGatewayFilters,
  IotGatewayLogs,
  IotGatewayPayload,
  IotLookups,
  IotMappingValidation,
  IotNodeMappings,
  IotPage,
  IotPareto,
  IotProtocol,
  IotStopEvent,
  IotStopFilters,
} from '../models';

type Envelope<T> = Observable<IotEnvelope<T>>;

/** Endpoints of the industrial IoT connector, OEE and Andon board (Mod 163). */
@Service()
export class IotAndonApiService {
  private readonly http = inject(HttpClient);
  private readonly base = `${environment.apiBaseUrl}/iot`;

  getDictionary(): Envelope<IotDictionary> {
    return this.http.get<IotEnvelope<IotDictionary>>(`${this.base}/dictionary`);
  }

  getLookups(): Envelope<IotLookups> {
    return this.http.get<IotEnvelope<IotLookups>>(`${this.base}/lookups`);
  }

  getBoard(): Envelope<IotBoard> {
    return this.http.get<IotEnvelope<IotBoard>>(`${this.base}/andon-board`);
  }

  // --- Gateways ---

  listGateways(filters: IotGatewayFilters = {}): Observable<IotPage<IotGateway>> {
    return this.http.get<IotPage<IotGateway>>(`${this.base}/gateways`, {
      params: toHttpParams(filters),
    });
  }

  saveGateway(id: string | null, payload: IotGatewayPayload): Envelope<IotGateway> {
    return id === null
      ? this.http.post<IotEnvelope<IotGateway>>(`${this.base}/gateways`, payload)
      : this.http.put<IotEnvelope<IotGateway>>(`${this.base}/gateways/${id}`, payload);
  }

  deleteGateway(id: string): Envelope<null> {
    return this.http.delete<IotEnvelope<null>>(`${this.base}/gateways/${id}`);
  }

  testConnection(id: string): Envelope<IotConnectionTest> {
    return this.http.post<IotEnvelope<IotConnectionTest>>(
      `${this.base}/gateways/${id}/test-connection`,
      {},
    );
  }

  validateMappings(
    protocolType: IotProtocol,
    nodeMappings: Partial<IotNodeMappings>,
  ): Envelope<IotMappingValidation> {
    return this.http.post<IotEnvelope<IotMappingValidation>>(
      `${this.base}/gateways/validate-mappings`,
      { protocol_type: protocolType, node_mappings: nodeMappings },
    );
  }

  getGatewayLogs(id: string): Envelope<IotGatewayLogs> {
    return this.http.get<IotEnvelope<IotGatewayLogs>>(`${this.base}/gateways/${id}/logs`);
  }

  dispatchRecipe(id: string, payload: IotDispatchPayload): Envelope<IotDispatch> {
    return this.http.post<IotEnvelope<IotDispatch>>(
      `${this.base}/gateways/${id}/dispatch-recipe`,
      payload,
    );
  }

  // --- Stops ---

  listStopEvents(filters: IotStopFilters = {}): Observable<IotPage<IotStopEvent>> {
    return this.http.get<IotPage<IotStopEvent>>(`${this.base}/stop-events`, {
      params: toHttpParams(filters),
    });
  }

  assignStopReason(
    id: string,
    reasonCode: string,
    notes: string | null = null,
  ): Envelope<IotStopEvent> {
    return this.http.patch<IotEnvelope<IotStopEvent>>(`${this.base}/stop-events/${id}/reason`, {
      operator_reason_code: reasonCode,
      operator_notes: notes,
    });
  }

  // --- Analytics and compliance ---

  getDowntimePareto(filters: IotAnalyticsFilters = {}): Envelope<IotPareto> {
    return this.http.get<IotEnvelope<IotPareto>>(`${this.base}/analytics/downtime-pareto`, {
      params: toHttpParams(filters),
    });
  }

  getEnergy(filters: IotAnalyticsFilters = {}): Envelope<IotEnergy> {
    return this.http.get<IotEnvelope<IotEnergy>>(`${this.base}/analytics/energy-consumption`, {
      params: toHttpParams(filters),
    });
  }

  getComplianceReport(filters: IotAnalyticsFilters = {}): Envelope<IotComplianceReport> {
    return this.http.get<IotEnvelope<IotComplianceReport>>(`${this.base}/compliance/report`, {
      params: toHttpParams({ ...filters, format: 'json' }),
    });
  }

  downloadComplianceReport(
    format: IotExportFormat,
    filters: IotAnalyticsFilters = {},
  ): Observable<Blob> {
    return this.http.get(`${this.base}/compliance/report`, {
      params: toHttpParams({ ...filters, format }),
      responseType: 'blob',
    });
  }
}
