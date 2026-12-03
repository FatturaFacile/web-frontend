import { HttpClient, HttpResponse } from '@angular/common/http';
import { inject, Service } from '@angular/core';
import { environment } from '@env';
import { Observable } from 'rxjs';
import { handleErrorsLocally } from '../http/error-handling.context';
import { toHttpParams } from '../http/laravel-http.utils';
import {
  MspAsset,
  MspCloudSubscription,
  MspDeduction,
  MspEnvelope,
  MspPortalOverview,
  MspPortalSeatRequestPayload,
  MspPortalTicketPayload,
  MspPortalTicketResult,
  MspReleaseNote,
  MspSeatEvent,
  MspSeatPreview,
  MspSeatPreviewQuery,
} from '../models';

/** The portal screens render every error themselves (no global toast, no redirect to the staff login). */
const PORTAL_ERRORS = () => handleErrorsLocally(0, 401, 403, 404, 410, 422, 429, 500, 503);

type Envelope<T> = Observable<MspEnvelope<T>>;

/** MSP part of the customer portal (`{apiBaseUrl}/portal/msp`): the session bearer is attached by the portal interceptor. */
@Service()
export class MspPortalApiService {
  private readonly http = inject(HttpClient);
  private readonly base = `${environment.apiBaseUrl}/portal/msp`;

  getOverview(): Envelope<MspPortalOverview> {
    return this.http.get<MspEnvelope<MspPortalOverview>>(`${this.base}/overview`, {
      context: PORTAL_ERRORS(),
    });
  }

  listLedger(contractId: string, page = 1): Envelope<MspDeduction[]> {
    return this.http.get<MspEnvelope<MspDeduction[]>>(
      `${this.base}/contracts/${contractId}/ledger`,
      {
        params: toHttpParams({ page }),
        context: PORTAL_ERRORS(),
      },
    );
  }

  listAssets(): Envelope<MspAsset[]> {
    return this.http.get<MspEnvelope<MspAsset[]>>(`${this.base}/assets`, {
      context: PORTAL_ERRORS(),
    });
  }

  listSubscriptions(): Envelope<MspCloudSubscription[]> {
    return this.http.get<MspEnvelope<MspCloudSubscription[]>>(`${this.base}/cloud-subscriptions`, {
      context: PORTAL_ERRORS(),
    });
  }

  previewSeatChange(subscriptionId: string, query: MspSeatPreviewQuery): Envelope<MspSeatPreview> {
    return this.http.get<MspEnvelope<MspSeatPreview>>(
      `${this.base}/cloud-subscriptions/${subscriptionId}/seat-preview`,
      { params: toHttpParams({ ...query }), context: PORTAL_ERRORS() },
    );
  }

  requestSeatChange(
    subscriptionId: string,
    payload: MspPortalSeatRequestPayload,
  ): Envelope<MspSeatEvent> {
    return this.http.post<MspEnvelope<MspSeatEvent>>(
      `${this.base}/cloud-subscriptions/${subscriptionId}/seat-requests`,
      payload,
      { context: PORTAL_ERRORS() },
    );
  }

  listSeatRequests(): Envelope<MspSeatEvent[]> {
    return this.http.get<MspEnvelope<MspSeatEvent[]>>(`${this.base}/seat-requests`, {
      context: PORTAL_ERRORS(),
    });
  }

  approveSeatRequest(id: string): Envelope<MspSeatEvent> {
    return this.http.post<MspEnvelope<MspSeatEvent>>(
      `${this.base}/seat-requests/${id}/approve`,
      {},
      { context: PORTAL_ERRORS() },
    );
  }

  rejectSeatRequest(id: string): Envelope<MspSeatEvent> {
    return this.http.post<MspEnvelope<MspSeatEvent>>(
      `${this.base}/seat-requests/${id}/reject`,
      {},
      { context: PORTAL_ERRORS() },
    );
  }

  listReleaseNotes(): Envelope<MspReleaseNote[]> {
    return this.http.get<MspEnvelope<MspReleaseNote[]>>(`${this.base}/release-notes`, {
      context: PORTAL_ERRORS(),
    });
  }

  /** The markdown file is fetched with the bearer header, then saved from a blob. */
  downloadReleaseNote(id: string): Observable<HttpResponse<Blob>> {
    return this.http.get(`${this.base}/release-notes/${id}/download`, {
      observe: 'response',
      responseType: 'blob',
      context: PORTAL_ERRORS(),
    });
  }

  createTicket(payload: MspPortalTicketPayload): Envelope<MspPortalTicketResult> {
    return this.http.post<MspEnvelope<MspPortalTicketResult>>(`${this.base}/tickets`, payload, {
      context: PORTAL_ERRORS(),
    });
  }
}
