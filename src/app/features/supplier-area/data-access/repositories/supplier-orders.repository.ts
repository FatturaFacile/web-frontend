import { HttpClient, HttpParams, HttpResponse } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import { map, Observable } from 'rxjs';
import { SUPPLIER_PAGE_SIZE, supplierApiBase } from '../../core/supplier-area.config';
import {
  Asn,
  AsnInput,
  ChangeProposal,
  ConfirmOrderInput,
  ListQuery,
  OrderAttachment,
  OrderSummary,
  OrderWorkspace,
  Page,
  ProposalInput,
} from '../../domain/orders.model';
import {
  AsnDto,
  AttachmentDto,
  DataDto,
  OrderSummaryDto,
  PagedDto,
  ProposalDto,
  WorkspaceDto,
} from '../dto/supplier-area.dto';
import {
  toAsn,
  toAsnPayload,
  toAttachment,
  toConfirmBody,
  toOrderSummary,
  toProposal,
  toProposalPayload,
  toWorkspace,
} from '../mappers/orders.mapper';

function listParams(query: ListQuery): HttpParams {
  let params = new HttpParams()
    .set('page', String(query.page ?? 1))
    .set('per_page', String(query.perPage ?? SUPPLIER_PAGE_SIZE));
  if (query.status) {
    params = params.set('status', query.status);
  }
  if (query.purchaseOrderId) {
    params = params.set('purchase_order_id', query.purchaseOrderId);
  }
  return params;
}

function toPage<TDto, T>(response: PagedDto<TDto>, mapItem: (dto: TDto) => T, query: ListQuery): Page<T> {
  const items = response.data.map(mapItem);
  return {
    items,
    page: response.meta?.current_page ?? query.page ?? 1,
    perPage: response.meta?.per_page ?? query.perPage ?? SUPPLIER_PAGE_SIZE,
    total: response.meta?.total ?? items.length,
  };
}

/** Purchase orders, change proposals, technical files and advance shipping notices of the supplier. */
@Injectable()
export class SupplierOrdersRepository {
  private readonly http = inject(HttpClient);

  orders(): Observable<OrderSummary[]> {
    return this.http
      .get<DataDto<OrderSummaryDto[]>>(`${supplierApiBase()}/purchase-orders`)
      .pipe(map((response) => response.data.map(toOrderSummary)));
  }

  workspace(orderId: string): Observable<OrderWorkspace> {
    return this.http
      .get<DataDto<WorkspaceDto>>(`${supplierApiBase()}/purchase-orders/${orderId}/workspace`)
      .pipe(map((response) => toWorkspace(response.data)));
  }

  /** Confirms the order as it is; answers the refreshed workspace. */
  confirm(orderId: string, input: ConfirmOrderInput): Observable<OrderWorkspace> {
    return this.http
      .post<DataDto<WorkspaceDto>>(`${supplierApiBase()}/purchase-orders/${orderId}/confirm`, toConfirmBody(input))
      .pipe(map((response) => toWorkspace(response.data)));
  }

  propose(orderId: string, input: ProposalInput): Observable<ChangeProposal> {
    return this.http
      .post<DataDto<ProposalDto>>(
        `${supplierApiBase()}/purchase-orders/${orderId}/change-proposals`,
        toProposalPayload(input),
      )
      .pipe(map((response) => toProposal(response.data)));
  }

  proposals(query: ListQuery = {}): Observable<Page<ChangeProposal>> {
    return this.http
      .get<PagedDto<ProposalDto>>(`${supplierApiBase()}/change-proposals`, { params: listParams(query) })
      .pipe(map((response) => toPage(response, toProposal, query)));
  }

  proposal(id: string): Observable<ChangeProposal> {
    return this.http
      .get<DataDto<ProposalDto>>(`${supplierApiBase()}/change-proposals/${id}`)
      .pipe(map((response) => toProposal(response.data)));
  }

  withdrawProposal(id: string): Observable<ChangeProposal> {
    return this.http
      .post<DataDto<ProposalDto>>(`${supplierApiBase()}/change-proposals/${id}/withdraw`, {})
      .pipe(map((response) => toProposal(response.data)));
  }

  attachments(orderId: string): Observable<OrderAttachment[]> {
    return this.http
      .get<DataDto<AttachmentDto[]>>(`${supplierApiBase()}/purchase-orders/${orderId}/attachments`)
      .pipe(map((response) => response.data.map(toAttachment)));
  }

  downloadAttachment(orderId: string, shareId: string): Observable<HttpResponse<Blob>> {
    return this.http.get(`${supplierApiBase()}/purchase-orders/${orderId}/attachments/${shareId}/download`, {
      observe: 'response',
      responseType: 'blob',
    });
  }

  asns(query: ListQuery = {}): Observable<Page<Asn>> {
    return this.http
      .get<PagedDto<AsnDto>>(`${supplierApiBase()}/asns`, { params: listParams(query) })
      .pipe(map((response) => toPage(response, toAsn, query)));
  }

  asn(id: string): Observable<Asn> {
    return this.http
      .get<DataDto<AsnDto>>(`${supplierApiBase()}/asns/${id}`)
      .pipe(map((response) => toAsn(response.data)));
  }

  createAsn(input: AsnInput): Observable<Asn> {
    return this.http
      .post<DataDto<AsnDto>>(`${supplierApiBase()}/asns`, toAsnPayload(input))
      .pipe(map((response) => toAsn(response.data)));
  }

  /** Replaces the whole content of a draft; the order of a notice cannot change, so it is not sent. */
  updateAsn(id: string, input: AsnInput): Observable<Asn> {
    return this.http
      .put<DataDto<AsnDto>>(`${supplierApiBase()}/asns/${id}`, toAsnPayload({ ...input, purchaseOrderId: null }))
      .pipe(map((response) => toAsn(response.data)));
  }

  submitAsn(id: string): Observable<Asn> {
    return this.http
      .post<DataDto<AsnDto>>(`${supplierApiBase()}/asns/${id}/submit`, {})
      .pipe(map((response) => toAsn(response.data)));
  }

  /** PDF of a notice: the packing list, or the GS1-128 SSCC labels (of one unit when `sscc` is given). */
  downloadAsnDocument(
    id: string,
    kind: 'packing-list' | 'sscc-labels',
    sscc: string | null = null,
  ): Observable<HttpResponse<Blob>> {
    const params = sscc ? new HttpParams().set('sscc', sscc) : new HttpParams();
    return this.http.get(`${supplierApiBase()}/asns/${id}/${kind}`, {
      params,
      observe: 'response',
      responseType: 'blob',
    });
  }

  cancelAsn(id: string, reason: string | null): Observable<Asn> {
    return this.http
      .post<DataDto<AsnDto>>(`${supplierApiBase()}/asns/${id}/cancel`, reason ? { reason } : {})
      .pipe(map((response) => toAsn(response.data)));
  }
}
