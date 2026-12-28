import { HttpClient } from '@angular/common/http';
import { inject, Service } from '@angular/core';
import { environment } from '@env';
import { Observable } from 'rxjs';
import { toHttpParams } from '../http/http-params.utils';
import { ApiResponse } from '../models/api.models';
import {
  TransferDiscrepanciesQuery,
  TransferDiscrepancy,
  ResolveTransferDiscrepancyRequest,
  InTransitQuery,
  InTransitLine,
} from '../models/transfer-discrepancies-resource.models';
import { ResourceGateway, resourceRoute } from './resource-gateway';

/** Typed operations behind the `TRANSFER_DISCREPANCIES_PAGE` screen. */
@Service()
export class TransferDiscrepanciesResourceService extends ResourceGateway {
  private readonly http = inject(HttpClient);
  private readonly base = environment.apiBaseUrl;

  readonly routes = [
    resourceRoute('GET', '/inventory/in-transit', ({ query }) =>
      this.listInTransit(query as InTransitQuery),
    ),
    resourceRoute('GET', '/inventory/transfer-discrepancies', ({ query }) =>
      this.listTransferDiscrepancies(query as TransferDiscrepanciesQuery),
    ),
    resourceRoute('POST', '/inventory/transfer-discrepancies/{id}/resolve', ({ params, body }) =>
      this.resolveTransferDiscrepancy(params['id'], body as ResolveTransferDiscrepancyRequest),
    ),
  ];

  /** Lists the discrepancies of the transfer orders, the latest first, with the grid protocol. "status" keeps the ones in a status. */
  listTransferDiscrepancies(
    query: TransferDiscrepanciesQuery = {},
  ): Observable<ApiResponse<TransferDiscrepancy[]>> {
    return this.http.get<ApiResponse<TransferDiscrepancy[]>>(
      `${this.base}/inventory/transfer-discrepancies`,
      { params: toHttpParams(query) },
    );
  }

  /** Resolves a discrepancy by its id: "resolution" is "approved_write_off", "carrier_claim" or "returned_to_origin". The stock that is still on the transit bin is written off, claimed or sent back, and the order is closed with the last discrepancy. Send an "Idempotency-Key" header to make retries safe. */
  resolveTransferDiscrepancy(
    id: string,
    body: ResolveTransferDiscrepancyRequest,
  ): Observable<ApiResponse<TransferDiscrepancy>> {
    return this.http.post<ApiResponse<TransferDiscrepancy>>(
      `${this.base}/inventory/transfer-discrepancies/${encodeURIComponent(id)}/resolve`,
      body,
    );
  }

  /** Lists the transfer lines shipped and not yet fully received, with the shipped, received, damaged and outstanding quantities; "destination_warehouse_id" keeps the transfers to one warehouse. */
  listInTransit(query: InTransitQuery = {}): Observable<ApiResponse<InTransitLine[]>> {
    return this.http.get<ApiResponse<InTransitLine[]>>(`${this.base}/inventory/in-transit`, {
      params: toHttpParams(query),
    });
  }
}
