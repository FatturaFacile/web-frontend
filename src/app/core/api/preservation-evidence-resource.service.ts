import { HttpClient } from '@angular/common/http';
import { inject, Service } from '@angular/core';
import { environment } from '@env';
import { Observable } from 'rxjs';
import { toHttpParams } from '../http/http-params.utils';
import { ApiResponse } from '../models/api.models';
import {
  PreservationBatch,
  GebuevManifest,
  ItemsQuery,
  PreservationBatchItem,
  PreservationMerkleProof,
  ProcedureDossier,
  CreateGebuevDossierRequest,
} from '../models/preservation-evidence-resource.models';
import { ResourcePageQuery } from '../models/resource.model';
import { ResourceGateway, resourceRoute } from './resource-gateway';

/** Typed operations behind the `PRESERVATION_EVIDENCE_PAGE` screen. */
@Service()
export class PreservationEvidenceResourceService extends ResourceGateway {
  private readonly http = inject(HttpClient);
  private readonly base = environment.apiBaseUrl;

  readonly routes = [
    resourceRoute('GET', '/preservation/batches', ({ query }) =>
      this.listBatches(query as ResourcePageQuery),
    ),
    resourceRoute('GET', '/preservation/batches/{id}/gebuev-manifest', ({ params }) =>
      this.getBatchGebuevManifest(params['id']),
    ),
    resourceRoute('GET', '/preservation/gebuev/dossiers', ({ query }) =>
      this.listGebuevDossiers(query as ResourcePageQuery),
    ),
    resourceRoute('POST', '/preservation/gebuev/dossiers', ({ body }) =>
      this.createGebuevDossier(body as CreateGebuevDossierRequest),
    ),
    resourceRoute('POST', '/preservation/gebuev/dossiers/{id}/approve', ({ params }) =>
      this.approveGebuevDossier(params['id']),
    ),
    resourceRoute('GET', '/preservation/items', ({ query }) => this.listItems(query as ItemsQuery)),
    resourceRoute('GET', '/preservation/items/{id}/merkle-proof', ({ params }) =>
      this.getItemMerkleProof(params['id']),
    ),
  ];

  /** Lists the batches, newest first; status, jurisdiction, document_category and search (in the batch number) narrow the list and per_page runs from 1 to 100 (25 by default). */
  listBatches(query: ResourcePageQuery = {}): Observable<ApiResponse<PreservationBatch[]>> {
    return this.http.get<ApiResponse<PreservationBatch[]>>(`${this.base}/preservation/batches`, {
      params: toHttpParams(query),
    });
  }

  /** Reads the GeBueV manifest of a sealed batch kept under the Swiss regime; a batch of another regime answers 422. */
  getBatchGebuevManifest(id: string): Observable<ApiResponse<GebuevManifest>> {
    return this.http.get<ApiResponse<GebuevManifest>>(
      `${this.base}/preservation/batches/${encodeURIComponent(id)}/gebuev-manifest`,
    );
  }

  /** Lists the documents kept in the batches, in the order of the batches; batch_id and search (in the file name, the number and the counterpart) narrow the list and per_page runs from 1 to 100 (25 by default). The search is written in the access log. */
  listItems(query: ItemsQuery = {}): Observable<ApiResponse<PreservationBatchItem[]>> {
    return this.http.get<ApiResponse<PreservationBatchItem[]>>(`${this.base}/preservation/items`, {
      params: toHttpParams(query),
    });
  }

  /** Reads the Merkle proof of a document of a sealed batch: the steps that fold the sealed hash of the file into the sealed root. The file is not read again. */
  getItemMerkleProof(id: string): Observable<ApiResponse<PreservationMerkleProof>> {
    return this.http.get<ApiResponse<PreservationMerkleProof>>(
      `${this.base}/preservation/items/${encodeURIComponent(id)}/merkle-proof`,
    );
  }

  /** Lists the versions of the procedure dossier (the GeBueV procedure documentation), the newest first. */
  listGebuevDossiers(query: ResourcePageQuery = {}): Observable<ApiResponse<ProcedureDossier[]>> {
    return this.http.get<ApiResponse<ProcedureDossier[]>>(
      `${this.base}/preservation/gebuev/dossiers`,
      { params: toHttpParams(query) },
    );
  }

  /** Writes a new draft version of the procedure dossier. The body needs title (200 characters at most), organisation_description, responsibilities, process_description, technical_description, security_measures and periodic_check_policy (20000 characters at most each), and valid_from (Y-m-d). Send an "Idempotency-Key" header to make retries safe. */
  createGebuevDossier(body: CreateGebuevDossierRequest): Observable<ApiResponse<ProcedureDossier>> {
    return this.http.post<ApiResponse<ProcedureDossier>>(
      `${this.base}/preservation/gebuev/dossiers`,
      body,
    );
  }

  /** Approves a draft procedure dossier (owners and administrators); the dossier in force becomes superseded. A dossier that is not a draft answers 409. */
  approveGebuevDossier(id: string): Observable<ApiResponse<ProcedureDossier>> {
    return this.http.post<ApiResponse<ProcedureDossier>>(
      `${this.base}/preservation/gebuev/dossiers/${encodeURIComponent(id)}/approve`,
      {},
    );
  }
}
