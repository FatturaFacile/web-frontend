import { HttpClient } from '@angular/common/http';
import { inject, Service } from '@angular/core';
import { environment } from '@env';
import { Observable } from 'rxjs';
import { toHttpParams } from '../http/http-params.utils';
import {
  ApiResponse,
  ArubaConfiguration,
  ArubaConfigurationInput,
  ArubaConnectionTest,
  ArubaDirection,
  ArubaDownload,
  ArubaDownloadType,
  ArubaEsito,
  ArubaEsitoCode,
  ArubaFinancialCommunication,
  ArubaMulticedente,
  ArubaNotification,
  ArubaPreflightResult,
  ArubaReportResult,
  ArubaSendResult,
  ArubaSimulatedInvoiceInput,
  ArubaSimulatedNotification,
  ArubaSimulatedNotificationResult,
  ArubaSimulatorTypes,
  ArubaSummary,
  ArubaTransmission,
  ArubaTransmissionQuery,
  ArubaUploadOptions,
  ArubaUploadResult,
  PaginatedResponse,
} from '../models';

/** Kind of file of an upload: `unsigned` is signed by Aruba with its qualified certificate, `signed` is already signed (.p7m or XAdES). */
export type ArubaUploadKind = 'unsigned' | 'signed';

/** Search on Aruba itself; the creation window may not exceed two days. */
export interface ArubaRemoteSearch {
  creation_start_date: string;
  creation_end_date: string;
  page?: number;
  size?: number;
  sender_vatcode?: string;
  receiver_vatcode?: string;
  status?: string;
  document_type?: string;
}

/** Aruba Fatturazione Elettronica API v2, through the API of the application (module ArubaEInvoicing). */
@Service()
export class ArubaApiService {
  private readonly http = inject(HttpClient);
  private readonly base = `${environment.apiBaseUrl}/aruba`;
  private readonly settings = `${environment.apiBaseUrl}/settings/aruba`;

  // ---- settings and diagnostics

  getConfiguration(): Observable<ApiResponse<ArubaConfiguration>> {
    return this.http.get<ApiResponse<ArubaConfiguration>>(this.settings);
  }

  saveConfiguration(input: ArubaConfigurationInput): Observable<ApiResponse<ArubaConfiguration>> {
    return this.http.put<ApiResponse<ArubaConfiguration>>(this.settings, input);
  }

  /** Signs in (when needed) and reads the account: proves the credentials, the environment and the permissions. */
  testConnection(): Observable<ApiResponse<ArubaConnectionTest>> {
    return this.http.post<ApiResponse<ArubaConnectionTest>>(`${this.settings}/test-connection`, {});
  }

  /** New API key for the callbacks: the old one stops working at once. */
  rotateWebhookSecret(): Observable<ApiResponse<ArubaConfiguration>> {
    return this.http.post<ApiResponse<ArubaConfiguration>>(
      `${this.settings}/webhook-secret/rotate`,
      {},
    );
  }

  listMulticedenti(page = 1, perPage = 25): Observable<PaginatedResponse<ArubaMulticedente>> {
    return this.http.get<PaginatedResponse<ArubaMulticedente>>(`${this.settings}/multicedenti`, {
      params: toHttpParams({ page, per_page: perPage }),
    });
  }

  syncMulticedenti(): Observable<ApiResponse<{ synced: number }>> {
    return this.http.post<ApiResponse<{ synced: number }>>(
      `${this.settings}/multicedenti/sync`,
      {},
    );
  }

  multicedentiReport(): Observable<ApiResponse<ArubaReportResult>> {
    return this.http.post<ApiResponse<ArubaReportResult>>(
      `${this.settings}/multicedenti/report`,
      {},
    );
  }

  // ---- ledger

  summary(): Observable<ApiResponse<ArubaSummary>> {
    return this.http.get<ApiResponse<ArubaSummary>>(`${this.base}/summary`);
  }

  /** Queues the reconciliation with Aruba (sent and received invoices). */
  sync(): Observable<ApiResponse<null>> {
    return this.http.post<ApiResponse<null>>(`${this.base}/sync`, {});
  }

  listInvoices(
    direction: ArubaDirection,
    query?: ArubaTransmissionQuery,
  ): Observable<PaginatedResponse<ArubaTransmission>> {
    // The API reads a boolean filter as 1 / 0: the string "false" would not pass its boolean rule.
    const params = query
      ? { ...query, imported: query.imported === undefined ? undefined : query.imported ? 1 : 0 }
      : undefined;

    return this.http.get<PaginatedResponse<ArubaTransmission>>(
      `${this.base}/invoices-${direction}`,
      {
        params: params ? toHttpParams(params) : undefined,
      },
    );
  }

  getInvoice(direction: ArubaDirection, id: string): Observable<ApiResponse<ArubaTransmission>> {
    return this.http.get<ApiResponse<ArubaTransmission>>(
      `${this.base}/invoices-${direction}/${id}`,
    );
  }

  refreshInvoice(
    direction: ArubaDirection,
    id: string,
  ): Observable<ApiResponse<ArubaTransmission>> {
    return this.http.post<ApiResponse<ArubaTransmission>>(
      `${this.base}/invoices-${direction}/${id}/refresh`,
      {},
    );
  }

  /** Notifications of the SDI about one invoice, oldest first. */
  invoiceNotifications(
    direction: ArubaDirection,
    id: string,
  ): Observable<ApiResponse<ArubaNotification[]>> {
    return this.http.get<ApiResponse<ArubaNotification[]>>(
      `${this.base}/invoices-${direction}/${id}/notifications`,
    );
  }

  syncNotifications(
    direction: ArubaDirection,
    id: string,
  ): Observable<ApiResponse<{ stored: number; transmission: ArubaTransmission }>> {
    return this.http.post<ApiResponse<{ stored: number; transmission: ArubaTransmission }>>(
      `${this.base}/invoices-${direction}/${id}/notifications/sync`,
      {},
    );
  }

  /** Search on Aruba (findInvoices): sender / receiver, status, document type, paging. */
  searchRemote(
    direction: ArubaDirection,
    search: ArubaRemoteSearch,
  ): Observable<ApiResponse<Record<string, unknown>>> {
    return this.http.get<ApiResponse<Record<string, unknown>>>(
      `${this.base}/invoices-${direction}/remote`,
      {
        params: toHttpParams(search),
      },
    );
  }

  listNotifications(query?: {
    direction?: ArubaDirection;
    type?: string;
    search?: string;
    page?: number;
    per_page?: number;
  }): Observable<PaginatedResponse<ArubaNotification>> {
    return this.http.get<PaginatedResponse<ArubaNotification>>(`${this.base}/notifications`, {
      params: query ? toHttpParams(query) : undefined,
    });
  }

  /** The notification with the XML of the SDI, read from Aruba when it is not stored yet. */
  notificationDetail(
    id: string,
  ): Observable<ApiResponse<Record<string, unknown> & { xml: string | null }>> {
    return this.http.get<ApiResponse<Record<string, unknown> & { xml: string | null }>>(
      `${this.base}/notifications/${id}/remote`,
    );
  }

  // ---- files

  xml(direction: ArubaDirection, id: string): Observable<Blob> {
    return this.http.get(`${this.base}/invoices-${direction}/${id}/xml`, { responseType: 'blob' });
  }

  zip(direction: ArubaDirection, id: string): Observable<Blob> {
    return this.http.get(`${this.base}/invoices-${direction}/${id}/zip`, { responseType: 'blob' });
  }

  /** Distribution package for the legal preservation; Aruba answers 404 until it has it. */
  pdd(direction: ArubaDirection, id: string): Observable<Blob> {
    return this.http.get(`${this.base}/invoices-${direction}/${id}/pdd`, { responseType: 'blob' });
  }

  /** Readable rendering of the invoice, to be shown in a sandboxed frame. */
  preview(direction: ArubaDirection, id: string): Observable<ApiResponse<{ html: string }>> {
    return this.http.get<ApiResponse<{ html: string }>>(
      `${this.base}/invoices-${direction}/${id}/preview`,
    );
  }

  // ---- active cycle

  /** Sends an invoice of the application to the SDI through Aruba. */
  sendInvoice(invoiceId: string, queue = false): Observable<ApiResponse<ArubaSendResult>> {
    return this.http.post<ApiResponse<ArubaSendResult>>(`${this.base}/invoices/${invoiceId}/send`, {
      queue,
    });
  }

  /** Synchronous checks only (size, name, XML, schema, transmitter data, self-invoice rules): nothing is sent. */
  preflight(kind: ArubaUploadKind, file: File): Observable<ApiResponse<ArubaPreflightResult>> {
    return this.http.post<ApiResponse<ArubaPreflightResult>>(
      `${this.base}/uploads/${kind}/preflight`,
      uploadForm(file),
    );
  }

  upload(
    kind: ArubaUploadKind,
    file: File,
    options: ArubaUploadOptions = {},
  ): Observable<ApiResponse<ArubaUploadResult | ArubaPreflightResult | null>> {
    return this.http.post<ApiResponse<ArubaUploadResult | ArubaPreflightResult | null>>(
      `${this.base}/uploads/${kind}`,
      uploadForm(file, options),
    );
  }

  // ---- passive cycle

  /** Reads the XML of a received invoice again and imports it into the supplier invoices. */
  importReceived(
    id: string,
  ): Observable<
    ApiResponse<{ outcome: 'imported' | 'duplicate' | 'failed'; transmission: ArubaTransmission }>
  > {
    return this.http.post<
      ApiResponse<{ outcome: 'imported' | 'duplicate' | 'failed'; transmission: ArubaTransmission }>
    >(`${this.base}/invoices-in/${id}/import`, {});
  }

  /** Buyer outcome: EC01 accepts, EC02 refuses (the reason is required). */
  sendEsito(
    id: string,
    esito: ArubaEsitoCode,
    description?: string,
  ): Observable<ApiResponse<ArubaEsito>> {
    return this.http.post<ApiResponse<ArubaEsito>>(`${this.base}/invoices-in/${id}/esito`, {
      esito,
      description,
    });
  }

  listEsiti(page = 1): Observable<PaginatedResponse<ArubaEsito>> {
    return this.http.get<PaginatedResponse<ArubaEsito>>(`${this.base}/esiti`, {
      params: toHttpParams({ page }),
    });
  }

  refreshEsito(id: string): Observable<ApiResponse<ArubaEsito>> {
    return this.http.post<ApiResponse<ArubaEsito>>(`${this.base}/esiti/${id}/refresh`, {});
  }

  // ---- bulk downloads

  listDownloads(page = 1): Observable<PaginatedResponse<ArubaDownload>> {
    return this.http.get<PaginatedResponse<ArubaDownload>>(`${this.base}/downloads`, {
      params: toHttpParams({ page }),
    });
  }

  requestDownload(
    direction: ArubaDirection,
    ids: string[],
    types: ArubaDownloadType[],
  ): Observable<ApiResponse<ArubaDownload>> {
    return this.http.post<ApiResponse<ArubaDownload>>(`${this.base}/downloads`, {
      direction,
      ids,
      types,
    });
  }

  /** Status of an archive; each call also asks Aruba, so it can be polled. */
  getDownload(id: string): Observable<ApiResponse<ArubaDownload>> {
    return this.http.get<ApiResponse<ArubaDownload>>(`${this.base}/downloads/${id}`);
  }

  downloadFile(id: string): Observable<Blob> {
    return this.http.get(`${this.base}/downloads/${id}/file`, { responseType: 'blob' });
  }

  // ---- financial communications

  listFinancialCommunications(
    page = 1,
  ): Observable<PaginatedResponse<ArubaFinancialCommunication>> {
    return this.http.get<PaginatedResponse<ArubaFinancialCommunication>>(
      `${this.base}/financial-communications`,
      {
        params: toHttpParams({ page }),
      },
    );
  }

  /** Sends a communication already signed (CAdES, .p7m): LI for the periodic VAT settlements, DF for the invoice data. */
  submitFinancialCommunication(
    type: 'LI' | 'DF',
    file: File,
    arubaUserId?: string,
  ): Observable<ApiResponse<ArubaFinancialCommunication>> {
    const form = new FormData();
    form.append('comunication_type', type);
    form.append('file', file, file.name);
    if (arubaUserId) {
      form.append('aruba_user_id', arubaUserId);
    }

    return this.http.post<ApiResponse<ArubaFinancialCommunication>>(
      `${this.base}/financial-communications`,
      form,
    );
  }

  refreshFinancialCommunication(id: string): Observable<ApiResponse<ArubaFinancialCommunication>> {
    return this.http.post<ApiResponse<ArubaFinancialCommunication>>(
      `${this.base}/financial-communications/${id}/refresh`,
      {},
    );
  }

  financialCommunicationPdd(id: string): Observable<Blob> {
    return this.http.get(`${this.base}/financial-communications/${id}/pdd`, {
      responseType: 'blob',
    });
  }

  // ---- SDI simulator (demo environment only)

  simulateReceivedInvoice(
    input: ArubaSimulatedInvoiceInput = {},
  ): Observable<ApiResponse<Record<string, unknown>>> {
    return this.http.post<ApiResponse<Record<string, unknown>>>(
      `${this.base}/simulator/received-invoice`,
      input,
    );
  }

  simulatorTypes(): Observable<ApiResponse<ArubaSimulatorTypes>> {
    return this.http.get<ApiResponse<ArubaSimulatorTypes>>(`${this.base}/simulator/types`);
  }

  simulateNotification(
    transmissionId: string,
    type: ArubaSimulatedNotification,
  ): Observable<ApiResponse<ArubaSimulatedNotificationResult>> {
    return this.http.post<ApiResponse<ArubaSimulatedNotificationResult>>(
      `${this.base}/simulator/notification`,
      {
        transmission_id: transmissionId,
        notification_type: type,
      },
    );
  }
}

/** Multipart body of an upload: the file and the options as `1` / `0` flags, which the API reads as booleans. */
export function uploadForm(file: File, options: ArubaUploadOptions = {}): FormData {
  const form = new FormData();
  form.append('file', file, file.name);

  for (const [key, value] of Object.entries(options)) {
    if (value === undefined || value === null || value === '') {
      continue;
    }
    form.append(key, typeof value === 'boolean' ? (value ? '1' : '0') : String(value));
  }

  return form;
}
