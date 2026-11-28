import { HttpClient } from '@angular/common/http';
import { inject, Service } from '@angular/core';
import { environment } from '@env';
import { Observable } from 'rxjs';
import { toHttpParams } from '../http/laravel-http.utils';
import {
  OmAdjustPayload,
  OmByproduct,
  OmByproductFilters,
  OmByproductPayload,
  OmComplianceAlerts,
  OmCompleteCyclePayload,
  OmCycle,
  OmCycleFilters,
  OmDelivery,
  OmDeliveryFilters,
  OmDeliveryPayload,
  OmEnvelope,
  OmExportFormat,
  OmMovementFilters,
  OmPackagePayload,
  OmReference,
  OmSchedule,
  OmSettlement,
  OmSettlementPayload,
  OmSettlementPreview,
  OmSianMovement,
  OmStartCyclePayload,
  OmStats,
  OmTank,
  OmTankOperationResult,
  OmTankPayload,
  OmTransferPayload,
  OmTransferResult,
  OmTransmitPayload,
  OmTransmitResult,
  OmWeighingPayload,
} from '../models';

type Envelope<T> = Observable<OmEnvelope<T>>;

/** Endpoints of the olive oil mill and grain mill module (Mod 297). */
@Service()
export class OliveMillApiService {
  private readonly http = inject(HttpClient);
  private readonly base = `${environment.apiBaseUrl}/olive-mill`;

  getStats(campaignYear?: number | null): Envelope<OmStats> {
    return this.http.get<OmEnvelope<OmStats>>(`${this.base}/mill-dashboard/stats`, {
      params: toHttpParams({ campaign_year: campaignYear ?? null }),
    });
  }

  getReference(): Envelope<OmReference> {
    return this.http.get<OmEnvelope<OmReference>>(`${this.base}/reference`);
  }

  listDeliveries(filters: OmDeliveryFilters = {}): Envelope<OmDelivery[]> {
    return this.http.get<OmEnvelope<OmDelivery[]>>(`${this.base}/olive-deliveries`, {
      params: toHttpParams({ ...filters }),
    });
  }

  getDelivery(id: string): Envelope<OmDelivery> {
    return this.http.get<OmEnvelope<OmDelivery>>(`${this.base}/olive-deliveries/${id}`);
  }

  saveDelivery(payload: OmDeliveryPayload, id: string | null = null): Envelope<OmDelivery> {
    return id === null
      ? this.http.post<OmEnvelope<OmDelivery>>(`${this.base}/olive-deliveries`, payload)
      : this.http.put<OmEnvelope<OmDelivery>>(`${this.base}/olive-deliveries/${id}`, payload);
  }

  cancelDelivery(id: string): Envelope<null> {
    return this.http.delete<OmEnvelope<null>>(`${this.base}/olive-deliveries/${id}`);
  }

  weighDelivery(id: string, payload: OmWeighingPayload): Envelope<OmDelivery> {
    return this.http.post<OmEnvelope<OmDelivery>>(
      `${this.base}/olive-deliveries/${id}/weigh`,
      payload,
    );
  }

  sendSmsReminder(id: string): Envelope<OmDelivery> {
    return this.http.post<OmEnvelope<OmDelivery>>(
      `${this.base}/olive-deliveries/${id}/send-sms-reminder`,
      {},
    );
  }

  getSchedule(from: string, to: string, line?: string | null): Envelope<OmSchedule> {
    return this.http.get<OmEnvelope<OmSchedule>>(`${this.base}/milling-schedule`, {
      params: toHttpParams({ from, to, line: line ?? null }),
    });
  }

  listCycles(filters: OmCycleFilters = {}): Envelope<OmCycle[]> {
    return this.http.get<OmEnvelope<OmCycle[]>>(`${this.base}/milling-cycles`, {
      params: toHttpParams({ ...filters }),
    });
  }

  startCycle(payload: OmStartCyclePayload): Envelope<OmCycle> {
    return this.http.post<OmEnvelope<OmCycle>>(`${this.base}/milling-cycles`, payload);
  }

  completeCycle(id: string, payload: OmCompleteCyclePayload): Envelope<OmCycle> {
    return this.http.post<OmEnvelope<OmCycle>>(
      `${this.base}/milling-cycles/${id}/complete`,
      payload,
    );
  }

  previewSettlement(cycleId: string, payload: OmSettlementPayload): Envelope<OmSettlementPreview> {
    return this.http.post<OmEnvelope<OmSettlementPreview>>(
      `${this.base}/milling-cycles/${cycleId}/preview-settlement`,
      payload,
    );
  }

  settle(cycleId: string, payload: OmSettlementPayload): Envelope<OmSettlement> {
    return this.http.post<OmEnvelope<OmSettlement>>(
      `${this.base}/milling-cycles/${cycleId}/settle`,
      payload,
    );
  }

  listSettlements(filters: { page?: number; per_page?: number } = {}): Envelope<OmSettlement[]> {
    return this.http.get<OmEnvelope<OmSettlement[]>>(`${this.base}/settlements`, {
      params: toHttpParams({ ...filters }),
    });
  }

  listTanks(): Envelope<OmTank[]> {
    return this.http.get<OmEnvelope<OmTank[]>>(`${this.base}/sian-tanks`);
  }

  saveTank(payload: OmTankPayload, id: string | null = null): Envelope<OmTank> {
    return id === null
      ? this.http.post<OmEnvelope<OmTank>>(`${this.base}/sian-tanks`, payload)
      : this.http.put<OmEnvelope<OmTank>>(`${this.base}/sian-tanks/${id}`, payload);
  }

  deleteTank(id: string): Envelope<null> {
    return this.http.delete<OmEnvelope<null>>(`${this.base}/sian-tanks/${id}`);
  }

  transfer(payload: OmTransferPayload): Envelope<OmTransferResult> {
    return this.http.post<OmEnvelope<OmTransferResult>>(
      `${this.base}/sian-tanks/transfer`,
      payload,
    );
  }

  packageOil(payload: OmPackagePayload): Envelope<OmTankOperationResult> {
    return this.http.post<OmEnvelope<OmTankOperationResult>>(
      `${this.base}/sian-tanks/package`,
      payload,
    );
  }

  adjustTank(payload: OmAdjustPayload): Envelope<OmTankOperationResult> {
    return this.http.post<OmEnvelope<OmTankOperationResult>>(
      `${this.base}/sian-tanks/adjust`,
      payload,
    );
  }

  listMovements(filters: OmMovementFilters = {}): Envelope<OmSianMovement[]> {
    return this.http.get<OmEnvelope<OmSianMovement[]>>(`${this.base}/sian-movements`, {
      params: toHttpParams({ ...filters }),
    });
  }

  getAlerts(): Envelope<OmComplianceAlerts> {
    return this.http.get<OmEnvelope<OmComplianceAlerts>>(
      `${this.base}/sian-movements/compliance-alerts`,
    );
  }

  transmit(payload: OmTransmitPayload): Envelope<OmTransmitResult> {
    return this.http.post<OmEnvelope<OmTransmitResult>>(
      `${this.base}/sian-movements/transmit`,
      payload,
    );
  }

  /** The official file of the pending operations (they are marked as exported). */
  exportMovements(format: OmExportFormat, payload: OmTransmitPayload = {}): Observable<Blob> {
    return this.http.post(`${this.base}/sian-movements/export/${format}`, payload, {
      responseType: 'blob',
    });
  }

  listByproducts(filters: OmByproductFilters = {}): Envelope<OmByproduct[]> {
    return this.http.get<OmEnvelope<OmByproduct[]>>(`${this.base}/mill-byproducts`, {
      params: toHttpParams({ ...filters }),
    });
  }

  recordByproduct(payload: OmByproductPayload): Envelope<OmByproduct> {
    return this.http.post<OmEnvelope<OmByproduct>>(`${this.base}/mill-byproducts`, payload);
  }
}
