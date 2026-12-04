import { HttpClient } from '@angular/common/http';
import { inject, Service } from '@angular/core';
import { environment } from '@env';
import { map, Observable } from 'rxjs';
import { toHttpParams } from '../http/laravel-http.utils';
import {
  MdmBatchPayload,
  MdmBatchResult,
  MdmCandidate,
  MdmCandidateFilters,
  MdmDetectPayload,
  MdmDuplicateMatch,
  MdmEnvelope,
  MdmMergeAudit,
  MdmMergeAuditFilters,
  MdmMergePayload,
  MdmMergePreviewPartner,
  MdmPage,
  MdmRegistryLookup,
  MdmRegistryLookupMeta,
  MdmRegistryLookupParams,
  MdmRegistryResult,
  MdmResolvePayload,
} from '../models';

/** Endpoints of Master Data Management (Mod 145): the envelope is unwrapped here. */
@Service()
export class MasterDataApiService {
  private readonly http = inject(HttpClient);
  private readonly base = `${environment.apiBaseUrl}/mdm`;

  private page<T>(source: Observable<MdmEnvelope<T[]>>): Observable<MdmPage<T>> {
    return source.pipe(map((envelope) => ({ items: envelope.data, meta: envelope.meta ?? null })));
  }

  /** Searches the official registries (ZEFIX / UID, Registro Imprese / INI-PEC, VIES). */
  lookupRegistry(params: MdmRegistryLookupParams): Observable<MdmRegistryLookup> {
    return this.http
      .get<MdmEnvelope<MdmRegistryResult[], MdmRegistryLookupMeta>>(`${this.base}/registry-lookup`, {
        params: toHttpParams({ ...params }),
      })
      .pipe(
        map((envelope) => ({
          results: envelope.data,
          meta: envelope.meta ?? {
            query_type: 'company_name',
            normalized_term: params.q,
            from_cache: false,
            warnings: [],
          },
        })),
      );
  }

  /** The stored partners a partner about to be saved would duplicate, best first. */
  detectDuplicates(payload: MdmDetectPayload): Observable<MdmDuplicateMatch[]> {
    return this.http
      .post<MdmEnvelope<MdmDuplicateMatch[]>>(`${this.base}/detect-duplicates`, payload)
      .pipe(map((envelope) => envelope.data));
  }

  /** Step 1 and 2 of the merge wizard: the partners side by side. */
  mergePreview(partnerIds: readonly string[]): Observable<MdmMergePreviewPartner[]> {
    return this.http
      .get<MdmEnvelope<MdmMergePreviewPartner[]>>(`${this.base}/merge-preview`, {
        params: toHttpParams({ partner_ids: [...partnerIds] }),
      })
      .pipe(map((envelope) => envelope.data));
  }

  merge(payload: MdmMergePayload): Observable<MdmMergeAudit[]> {
    return this.http
      .post<MdmEnvelope<MdmMergeAudit[]>>(`${this.base}/merge`, payload)
      .pipe(map((envelope) => envelope.data));
  }

  listCandidates(filters: MdmCandidateFilters = {}): Observable<MdmPage<MdmCandidate>> {
    return this.page(
      this.http.get<MdmEnvelope<MdmCandidate[]>>(`${this.base}/duplicates`, {
        params: toHttpParams({ ...filters }),
      }),
    );
  }

  resolveCandidate(id: string, payload: MdmResolvePayload): Observable<MdmCandidate> {
    return this.http
      .post<MdmEnvelope<MdmCandidate>>(`${this.base}/duplicates/${id}/resolve`, payload)
      .pipe(map((envelope) => envelope.data));
  }

  startBatch(payload: MdmBatchPayload = {}): Observable<MdmBatchResult> {
    return this.http
      .post<MdmEnvelope<MdmBatchResult>>(`${this.base}/batch-enrich`, payload)
      .pipe(map((envelope) => envelope.data));
  }

  listMergeAudits(filters: MdmMergeAuditFilters = {}): Observable<MdmPage<MdmMergeAudit>> {
    return this.page(
      this.http.get<MdmEnvelope<MdmMergeAudit[]>>(`${this.base}/merge-audits`, {
        params: toHttpParams({ ...filters }),
      }),
    );
  }
}
