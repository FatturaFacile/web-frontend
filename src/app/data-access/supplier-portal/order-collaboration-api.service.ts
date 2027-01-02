import { HttpClient } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import { handleErrorsLocally } from '@core/http/error-handling.context';
import { toHttpParams } from '@core/http/http-params.utils';
import { Page } from '@domain/supplier-portal/common.models';
import {
  Asn,
  AsnQuery,
  ChangeProposal,
  ProposalQuery,
  ReceivingInfo,
} from '@domain/supplier-portal/order-collaboration.models';
import { environment } from '@env';
import { map, Observable } from 'rxjs';
import { AsnDto, ChangeProposalDto, ReceivingInfoDto } from './order-collaboration.dto';
import { mapAsn, mapProposal, mapReceiving } from './order-collaboration.mapper';
import { mapPage, WireItem, WireList } from './wire.utils';

/** The business rules answer 422 (or 404) with a stable code: the caller shows it translated. */
const OWN_ERRORS = { context: handleErrorsLocally(403, 404, 409) };

/** Typed HTTP gateway of the change proposal queue and the incoming advance shipping notices. */
@Injectable({ providedIn: 'root' })
export class OrderCollaborationApiService {
  private readonly http = inject(HttpClient);
  private readonly base = `${environment.apiBaseUrl}/supplier-portal`;

  proposals(query: ProposalQuery = {}): Observable<Page<ChangeProposal>> {
    return this.http
      .get<WireList<ChangeProposalDto>>(`${this.base}/change-proposals`, {
        params: toHttpParams({
          status: query.status,
          supplier_id: query.supplierId,
          purchase_order_id: query.purchaseOrderId,
          page: query.page,
          per_page: query.perPage,
        }),
      })
      .pipe(map((body) => mapPage(body, mapProposal)));
  }

  proposal(id: string): Observable<ChangeProposal> {
    return this.http
      .get<WireItem<ChangeProposalDto>>(`${this.base}/change-proposals/${id}`, OWN_ERRORS)
      .pipe(map((body) => mapProposal(body.data)));
  }

  approveProposal(id: string, reason: string | null): Observable<ChangeProposal> {
    return this.http
      .post<WireItem<ChangeProposalDto>>(`${this.base}/change-proposals/${id}/approve`, { reason: reason?.trim() || null }, OWN_ERRORS)
      .pipe(map((body) => mapProposal(body.data)));
  }

  /** The reason is required by the API: the rejected proposal is closed and the supplier is told why. */
  rejectProposal(id: string, reason: string): Observable<ChangeProposal> {
    return this.http
      .post<WireItem<ChangeProposalDto>>(`${this.base}/change-proposals/${id}/reject`, { reason: reason.trim() }, OWN_ERRORS)
      .pipe(map((body) => mapProposal(body.data)));
  }

  asns(query: AsnQuery = {}): Observable<Page<Asn>> {
    return this.http
      .get<WireList<AsnDto>>(`${this.base}/asns`, {
        params: toHttpParams({
          status: query.status,
          supplier_id: query.supplierId,
          purchase_order_id: query.purchaseOrderId,
          ddt: query.ddt,
          sscc: query.sscc,
          page: query.page,
          per_page: query.perPage,
        }),
      })
      .pipe(map((body) => mapPage(body, mapAsn)));
  }

  asn(id: string): Observable<Asn> {
    return this.http.get<WireItem<AsnDto>>(`${this.base}/asns/${id}`, OWN_ERRORS).pipe(map((body) => mapAsn(body.data)));
  }

  /** Receiving data of a notice found by SSCC, notice number or supplier delivery note. */
  lookup(code: string): Observable<ReceivingInfo> {
    return this.http
      .get<WireItem<ReceivingInfoDto>>(`${this.base}/asns/lookup`, { params: toHttpParams({ code: code.trim() }), ...OWN_ERRORS })
      .pipe(map((body) => mapReceiving(body.data)));
  }

  receiving(id: string, sscc?: string | null): Observable<ReceivingInfo> {
    return this.http
      .get<WireItem<ReceivingInfoDto>>(`${this.base}/asns/${id}/receiving`, { params: toHttpParams({ sscc }), ...OWN_ERRORS })
      .pipe(map((body) => mapReceiving(body.data)));
  }

  /** PDF of a notice: the packing list or the GS1-128 SSCC labels. */
  asnDocument(id: string, kind: 'packing-list' | 'sscc-labels'): Observable<Blob> {
    return this.http.get(`${this.base}/asns/${id}/${kind}`, { responseType: 'blob' });
  }

  startReceiving(id: string): Observable<Asn> {
    return this.http.post<WireItem<AsnDto>>(`${this.base}/asns/${id}/start-receiving`, {}, OWN_ERRORS).pipe(map((body) => mapAsn(body.data)));
  }

  linkReceipt(id: string, purchaseReceiptId: string): Observable<Asn> {
    return this.http
      .post<WireItem<AsnDto>>(`${this.base}/asns/${id}/receipts`, { purchase_receipt_id: purchaseReceiptId.trim() }, OWN_ERRORS)
      .pipe(map((body) => mapAsn(body.data)));
  }
}
