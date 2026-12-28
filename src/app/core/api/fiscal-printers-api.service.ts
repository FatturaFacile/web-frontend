import { HttpClient } from '@angular/common/http';
import { inject, Service } from '@angular/core';
import { environment } from '@env';
import { Observable } from 'rxjs';
import { toHttpParams } from '../http/http-params.utils';
import {
  FpClosure,
  FpClosureFilters,
  FpConnectionTest,
  FpDevice,
  FpDeviceFilters,
  FpDevicePayload,
  FpDeviceStatusReport,
  FpEnvelope,
  FpOptions,
  FpReceipt,
  FpReceiptFilters,
  FpReceiptPreview,
  FpReceiptRequest,
  FpReversalPayload,
  FpTerminalPayload,
  FpTerminalTransaction,
} from '../models';

type Envelope<T> = Observable<FpEnvelope<T>>;

/** Endpoints of the fiscal printers module (Mod 086): devices, fiscal receipts, EFT/POS terminals and daily Z closures. */
@Service()
export class FiscalPrintersApiService {
  private readonly http = inject(HttpClient);
  private readonly base = `${environment.apiBaseUrl}/fiscal-printers`;

  getOptions(): Envelope<FpOptions> {
    return this.http.get<FpEnvelope<FpOptions>>(`${this.base}/options`);
  }

  // --- Devices ---

  listDevices(filters: FpDeviceFilters = {}): Envelope<FpDevice[]> {
    return this.http.get<FpEnvelope<FpDevice[]>>(`${this.base}/devices`, {
      params: toHttpParams({ ...filters }),
    });
  }

  getDevice(id: string): Envelope<FpDevice> {
    return this.http.get<FpEnvelope<FpDevice>>(`${this.base}/devices/${id}`);
  }

  saveDevice(payload: FpDevicePayload, id: string | null = null): Envelope<FpDevice> {
    return id === null
      ? this.http.post<FpEnvelope<FpDevice>>(`${this.base}/devices`, payload)
      : this.http.put<FpEnvelope<FpDevice>>(`${this.base}/devices/${id}`, payload);
  }

  deleteDevice(id: string): Observable<unknown> {
    return this.http.delete(`${this.base}/devices/${id}`);
  }

  testConnection(id: string): Envelope<FpConnectionTest> {
    return this.http.post<FpEnvelope<FpConnectionTest>>(
      `${this.base}/devices/${id}/test-connection`,
      {},
    );
  }

  getDeviceStatus(id: string): Envelope<FpDeviceStatusReport> {
    return this.http.get<FpEnvelope<FpDeviceStatusReport>>(`${this.base}/devices/${id}/status`);
  }

  executeZClosure(id: string, closureDate: string | null = null): Envelope<FpClosure> {
    return this.http.post<FpEnvelope<FpClosure>>(
      `${this.base}/devices/${id}/z-closure`,
      closureDate === null ? {} : { closure_date: closureDate },
    );
  }

  // --- Receipts ---

  previewReceipt(payload: FpReceiptRequest): Envelope<FpReceiptPreview> {
    return this.http.post<FpEnvelope<FpReceiptPreview>>(`${this.base}/receipts/preview`, payload);
  }

  emitReceipt(payload: FpReceiptRequest): Envelope<FpReceipt> {
    return this.http.post<FpEnvelope<FpReceipt>>(`${this.base}/receipts`, payload);
  }

  listReceipts(filters: FpReceiptFilters = {}): Envelope<FpReceipt[]> {
    return this.http.get<FpEnvelope<FpReceipt[]>>(`${this.base}/receipts`, {
      params: toHttpParams({ ...filters }),
    });
  }

  getReceipt(id: string): Envelope<FpReceipt> {
    return this.http.get<FpEnvelope<FpReceipt>>(`${this.base}/receipts/${id}`);
  }

  /** Records the answer of the device for a receipt still pending (local bridge or unknown outcome). */
  confirmReceipt(id: string, rawDeviceResponse: string): Envelope<FpReceipt> {
    return this.http.post<FpEnvelope<FpReceipt>>(`${this.base}/receipts/${id}/confirm`, {
      raw_device_response: rawDeviceResponse,
    });
  }

  voidReceipt(id: string, payload: FpReversalPayload = {}): Envelope<FpReceipt> {
    return this.http.post<FpEnvelope<FpReceipt>>(`${this.base}/receipts/${id}/void`, payload);
  }

  returnReceipt(id: string, payload: FpReversalPayload = {}): Envelope<FpReceipt> {
    return this.http.post<FpEnvelope<FpReceipt>>(`${this.base}/receipts/${id}/return`, payload);
  }

  // --- Daily closures ---

  listClosures(filters: FpClosureFilters = {}): Envelope<FpClosure[]> {
    return this.http.get<FpEnvelope<FpClosure[]>>(`${this.base}/closures`, {
      params: toHttpParams({ ...filters }),
    });
  }

  getClosure(id: string): Envelope<FpClosure> {
    return this.http.get<FpEnvelope<FpClosure>>(`${this.base}/closures/${id}`);
  }

  downloadClosureXml(id: string): Observable<Blob> {
    return this.http.get(`${this.base}/closures/${id}/xml`, { responseType: 'blob' });
  }

  retryTransmission(id: string): Envelope<FpClosure> {
    return this.http.post<FpEnvelope<FpClosure>>(
      `${this.base}/closures/${id}/retry-transmission`,
      {},
    );
  }

  // --- EFT/POS terminal ---

  initiateTerminalTransaction(payload: FpTerminalPayload): Envelope<FpTerminalTransaction> {
    return this.http.post<FpEnvelope<FpTerminalTransaction>>(
      `${this.base}/payment-terminal-transactions`,
      payload,
    );
  }

  getTerminalTransaction(id: string): Envelope<FpTerminalTransaction> {
    return this.http.get<FpEnvelope<FpTerminalTransaction>>(
      `${this.base}/payment-terminal-transactions/${id}`,
    );
  }

  cancelTerminalTransaction(id: string): Envelope<FpTerminalTransaction> {
    return this.http.post<FpEnvelope<FpTerminalTransaction>>(
      `${this.base}/payment-terminal-transactions/${id}/cancel`,
      {},
    );
  }
}
