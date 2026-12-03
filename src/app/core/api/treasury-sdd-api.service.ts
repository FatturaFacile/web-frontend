import { HttpClient } from '@angular/common/http';
import { inject, Service } from '@angular/core';
import { environment } from '@env';
import { Observable } from 'rxjs';
import { toHttpParams } from '../http/laravel-http.utils';
import { ApiResponse } from '../models/api.models';
import {
  SddBatch,
  SddBatchPayload,
  SddCandidate,
  SddMandate,
  SddMandateAmendment,
  SddMandatePayload,
  SddNoticeChannel,
  SddPreNotification,
  SddPreNotificationResult,
  SddReturn,
  SddReturnImportResult,
  SddReturnPayload,
  SddScheme,
  SedaImportResult,
  SedaMessage,
  SedaMessageType,
} from '../models/treasury-sdd.model';

/**
 * CBI SEPA Direct Debit (#288): mandate registry with its consent log, SEDA alignment, advance notices, collection batches
 * (pain.008) and the returns (pain.002 and unpaid notices).
 */
@Service()
export class TreasurySddApiService {
  private readonly http = inject(HttpClient);
  private readonly base = `${environment.apiBaseUrl}/treasury/sdd`;

  // Mandates
  getMandates(
    filters: { status?: string; scheme?: SddScheme; customer_id?: string } = {},
  ): Observable<ApiResponse<SddMandate[]>> {
    return this.http.get<ApiResponse<SddMandate[]>>(`${this.base}/mandates`, {
      params: toHttpParams(filters),
    });
  }

  getMandate(id: string): Observable<ApiResponse<SddMandate>> {
    return this.http.get<ApiResponse<SddMandate>>(`${this.base}/mandates/${id}`);
  }

  createMandate(payload: SddMandatePayload): Observable<ApiResponse<SddMandate>> {
    return this.http.post<ApiResponse<SddMandate>>(`${this.base}/mandates`, payload);
  }

  amendMandate(id: string, payload: SddMandateAmendment): Observable<ApiResponse<SddMandate>> {
    return this.http.put<ApiResponse<SddMandate>>(`${this.base}/mandates/${id}`, payload);
  }

  suspendMandate(id: string, reason: string): Observable<ApiResponse<SddMandate>> {
    return this.http.post<ApiResponse<SddMandate>>(`${this.base}/mandates/${id}/suspend`, {
      reason,
    });
  }

  reactivateMandate(id: string): Observable<ApiResponse<SddMandate>> {
    return this.http.post<ApiResponse<SddMandate>>(`${this.base}/mandates/${id}/reactivate`, {});
  }

  revokeMandate(id: string, reason: string): Observable<ApiResponse<SddMandate>> {
    return this.http.post<ApiResponse<SddMandate>>(`${this.base}/mandates/${id}/revoke`, {
      reason,
    });
  }

  expireMandates(): Observable<ApiResponse<{ expired: number }>> {
    return this.http.post<ApiResponse<{ expired: number }>>(`${this.base}/mandates/expire`, {});
  }

  attachMandateDocument(id: string, file: File): Observable<ApiResponse<SddMandate>> {
    const body = new FormData();
    body.append('document', file, file.name);

    return this.http.post<ApiResponse<SddMandate>>(`${this.base}/mandates/${id}/document`, body);
  }

  downloadMandateDocument(id: string): Observable<Blob> {
    return this.http.get(`${this.base}/mandates/${id}/document`, { responseType: 'blob' });
  }

  // SEDA alignment
  getSedaMessages(mandateId?: string): Observable<ApiResponse<SedaMessage[]>> {
    return this.http.get<ApiResponse<SedaMessage[]>>(`${this.base}/seda-messages`, {
      params: mandateId ? toHttpParams({ mandate_id: mandateId }) : undefined,
    });
  }

  requestSeda(
    mandateId: string,
    type: Exclude<SedaMessageType, 'response'>,
    reason?: string | null,
  ): Observable<ApiResponse<SedaMessage>> {
    return this.http.post<ApiResponse<SedaMessage>>(`${this.base}/mandates/${mandateId}/seda`, {
      type,
      reason: reason || null,
    });
  }

  downloadSedaMessage(id: string): Observable<Blob> {
    return this.http.get(`${this.base}/seda-messages/${id}/download`, { responseType: 'blob' });
  }

  importSedaResponses(file: File): Observable<ApiResponse<SedaImportResult>> {
    const body = new FormData();
    body.append('file', file, file.name);

    return this.http.post<ApiResponse<SedaImportResult>>(`${this.base}/seda-responses`, body);
  }

  answerSeda(
    messageId: string,
    accepted: boolean,
    code?: string | null,
  ): Observable<ApiResponse<SedaMessage>> {
    return this.http.post<ApiResponse<SedaMessage>>(`${this.base}/seda-responses`, {
      message_id: messageId,
      accepted,
      code: code || null,
    });
  }

  // Pre-notifications
  getCandidates(
    collectionDate: string,
    scheme: SddScheme,
  ): Observable<ApiResponse<SddCandidate[]>> {
    return this.http.get<ApiResponse<SddCandidate[]>>(`${this.base}/candidates`, {
      params: toHttpParams({ collection_date: collectionDate, scheme }),
    });
  }

  getPreNotifications(mandateId?: string): Observable<ApiResponse<SddPreNotification[]>> {
    return this.http.get<ApiResponse<SddPreNotification[]>>(`${this.base}/prenotifications`, {
      params: mandateId ? toHttpParams({ mandate_id: mandateId }) : undefined,
    });
  }

  sendPreNotification(
    receivableItemId: string,
    collectionDate: string,
    channel: SddNoticeChannel,
  ): Observable<ApiResponse<SddPreNotification>> {
    return this.http.post<ApiResponse<SddPreNotification>>(`${this.base}/prenotifications`, {
      receivable_item_id: receivableItemId,
      collection_date: collectionDate,
      channel,
    });
  }

  generatePreNotifications(
    collectionDate: string,
    scheme: SddScheme,
    channel: SddNoticeChannel,
  ): Observable<ApiResponse<SddPreNotificationResult>> {
    return this.http.post<ApiResponse<SddPreNotificationResult>>(
      `${this.base}/prenotifications/generate`,
      { collection_date: collectionDate, scheme, channel },
    );
  }

  // Collection batches
  getBatches(status?: string): Observable<ApiResponse<SddBatch[]>> {
    return this.http.get<ApiResponse<SddBatch[]>>(`${this.base}/batches`, {
      params: status ? toHttpParams({ status }) : undefined,
    });
  }

  getBatch(id: string): Observable<ApiResponse<SddBatch>> {
    return this.http.get<ApiResponse<SddBatch>>(`${this.base}/batches/${id}`);
  }

  createBatch(payload: SddBatchPayload): Observable<ApiResponse<SddBatch>> {
    return this.http.post<ApiResponse<SddBatch>>(`${this.base}/batches`, payload);
  }

  exportBatch(id: string): Observable<ApiResponse<SddBatch>> {
    return this.http.post<ApiResponse<SddBatch>>(`${this.base}/batches/${id}/export`, {});
  }

  downloadBatch(id: string): Observable<Blob> {
    return this.http.get(`${this.base}/batches/${id}/download`, { responseType: 'blob' });
  }

  submitBatch(id: string): Observable<ApiResponse<SddBatch>> {
    return this.http.post<ApiResponse<SddBatch>>(`${this.base}/batches/${id}/submit`, {});
  }

  cancelBatch(id: string): Observable<ApiResponse<SddBatch>> {
    return this.http.post<ApiResponse<SddBatch>>(`${this.base}/batches/${id}/cancel`, {});
  }

  settleBatch(id: string, valueDate?: string | null): Observable<ApiResponse<SddBatch>> {
    return this.http.post<ApiResponse<SddBatch>>(`${this.base}/batches/${id}/settle`, {
      value_date: valueDate || null,
    });
  }

  // Returns (R-transactions)
  getReturns(): Observable<ApiResponse<SddReturn[]>> {
    return this.http.get<ApiResponse<SddReturn[]>>(`${this.base}/returns`);
  }

  importReturns(
    file: File,
    options: { bankFee?: string | null; valueDate?: string | null } = {},
  ): Observable<ApiResponse<SddReturnImportResult>> {
    const body = new FormData();
    body.append('file', file, file.name);

    if (options.bankFee) {
      body.append('bank_fee', options.bankFee);
    }

    if (options.valueDate) {
      body.append('value_date', options.valueDate);
    }

    return this.http.post<ApiResponse<SddReturnImportResult>>(`${this.base}/returns/import`, body);
  }

  recordReturn(payload: SddReturnPayload): Observable<ApiResponse<SddReturn>> {
    return this.http.post<ApiResponse<SddReturn>>(`${this.base}/returns`, payload);
  }
}
