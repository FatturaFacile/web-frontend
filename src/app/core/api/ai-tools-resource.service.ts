import { HttpClient } from '@angular/common/http';
import { inject, Service } from '@angular/core';
import { environment } from '@env';
import { Observable } from 'rxjs';
import { toHttpParams } from '../http/http-params.utils';
import { ApiResponse } from '../models/api.models';
import {
  SuggestionsQuery,
  Suggestion,
  ExtractSuggestionsRequest,
  ProposeAccountingCodingRequest,
  ProposeAccountingReconciliationRequest,
  QueryCopilotRequest,
  CopilotAnswer,
  CreateCopilotDraftRequest,
  Draft,
  RebuildCopilotIndexRequest,
  IndexRebuild,
} from '../models/ai-tools-resource.models';
import { ResourceGateway, resourceRoute } from './resource-gateway';

/** Typed operations behind the `AI_TOOLS_PAGE` screen. */
@Service()
export class AiToolsResourceService extends ResourceGateway {
  private readonly http = inject(HttpClient);
  private readonly base = environment.apiBaseUrl;

  readonly routes = [
    resourceRoute('POST', '/ai/accounting/coding', ({ body }) =>
      this.proposeAccountingCoding(body as ProposeAccountingCodingRequest),
    ),
    resourceRoute('POST', '/ai/accounting/reconciliation', ({ body }) =>
      this.proposeAccountingReconciliation(body as ProposeAccountingReconciliationRequest),
    ),
    resourceRoute('POST', '/ai/copilot/drafts', ({ body }) =>
      this.createCopilotDraft(body as CreateCopilotDraftRequest),
    ),
    resourceRoute('POST', '/ai/copilot/index/rebuild', ({ body }) =>
      this.rebuildCopilotIndex(body as RebuildCopilotIndexRequest),
    ),
    resourceRoute('POST', '/ai/copilot/query', ({ body }) =>
      this.queryCopilot(body as QueryCopilotRequest),
    ),
    resourceRoute('GET', '/ai/suggestions', ({ query }) =>
      this.listSuggestions(query as SuggestionsQuery),
    ),
    resourceRoute('POST', '/ai/suggestions/extract', ({ body }) =>
      this.extractSuggestions(body as ExtractSuggestionsRequest),
    ),
    resourceRoute('GET', '/ai/suggestions/{id}', ({ params }) => this.getSuggestion(params['id'])),
  ];

  /** Lists the workbench queue: the open suggestions (pending and failed), the most urgent first, with the count of open items per kind in "meta.open_by_kind". Filter by "status", "kind" and "priority"; the grid protocol pages, sorts and filters. */
  listSuggestions(query: SuggestionsQuery = {}): Observable<ApiResponse<Suggestion[]>> {
    return this.http.get<ApiResponse<Suggestion[]>>(`${this.base}/ai/suggestions`, {
      params: toHttpParams(query),
    });
  }

  /** Reads a suggestion with the source text, the proposed ERP action, the field confidences and the reasoning. */
  getSuggestion(id: string): Observable<ApiResponse<Suggestion>> {
    return this.http.get<ApiResponse<Suggestion>>(
      `${this.base}/ai/suggestions/${encodeURIComponent(id)}`,
    );
  }

  /** Reads an unstructured text (customer e-mail, RFQ, supplier delivery note, support message) into a draft sales quote, purchase order, support ticket or contact with field level confidences. The draft is executed at once when the company policy allows it, otherwise it enters the review queue. Send an "Idempotency-Key" header to make retries safe. */
  extractSuggestions(body: ExtractSuggestionsRequest): Observable<ApiResponse<Suggestion>> {
    return this.http.post<ApiResponse<Suggestion>>(`${this.base}/ai/suggestions/extract`, body);
  }

  /** Proposes the expense account, the VAT code (Swiss MWST or Italian IVA) and the cost center of an unmapped bank transaction or an expense receipt, only from the lists of the company: a code that is not in a list counts as no answer. */
  proposeAccountingCoding(
    body: ProposeAccountingCodingRequest,
  ): Observable<ApiResponse<Suggestion>> {
    return this.http.post<ApiResponse<Suggestion>>(`${this.base}/ai/accounting/coding`, body);
  }

  /** Proposes matches between the unmatched bank movements and the open invoices (exact, partial and grouped payments) by amount, payment reference, name similarity and semantic similarity. Each match enters the review queue; the body may be empty. */
  proposeAccountingReconciliation(
    body: ProposeAccountingReconciliationRequest,
  ): Observable<ApiResponse<Suggestion[]>> {
    return this.http.post<ApiResponse<Suggestion[]>>(
      `${this.base}/ai/accounting/reconciliation`,
      body,
    );
  }

  /** Asks the ERP copilot. An analytics question becomes a governed, parameterized, tenant-scoped query (the model never writes SQL); a knowledge question is answered from the company index with source citations. The "mode" is "auto" (default), "analytics" or "knowledge". */
  queryCopilot(body: QueryCopilotRequest): Observable<ApiResponse<CopilotAnswer>> {
    return this.http.post<ApiResponse<CopilotAnswer>>(`${this.base}/ai/copilot/query`, body);
  }

  /** Drafts a customer e-mail, a payment reminder or a quote cover letter in Swiss Italian, Swiss German, Swiss French, English or Italian from the facts the user gives. The draft is returned for review; nothing is sent. */
  createCopilotDraft(body: CreateCopilotDraftRequest): Observable<ApiResponse<Draft>> {
    return this.http.post<ApiResponse<Draft>>(`${this.base}/ai/copilot/drafts`, body);
  }

  /** Rebuilds the knowledge index of the company (customers, suppliers, invoices, quotes and the Swiss and Italian fiscal rules). Unchanged chunks keep their vector. There is no queue worker in this API, so the index is embedded inside the request, which is answered with 202 Accepted and "queued": false. Owners and administrators only. */
  rebuildCopilotIndex(body: RebuildCopilotIndexRequest): Observable<ApiResponse<IndexRebuild>> {
    return this.http.post<ApiResponse<IndexRebuild>>(`${this.base}/ai/copilot/index/rebuild`, body);
  }
}
