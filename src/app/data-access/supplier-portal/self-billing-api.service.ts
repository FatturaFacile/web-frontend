import { HttpClient } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import { handleErrorsLocally } from '@core/http/error-handling.context';
import { toHttpParams } from '@core/http/laravel-http.utils';
import { Page } from '@domain/supplier-portal/common.models';
import {
  AcceptanceInput,
  Agreement,
  AgreementInput,
  AgreementQuery,
  DownloadFormat,
  HistoryEvent,
  Run,
  RunPreview,
  RunQuery,
  RunRequest,
  SdiOutcome,
  SourceGroup,
  SourcesQuery,
} from '@domain/supplier-portal/self-billing.models';
import { environment } from '@env';
import { map, Observable } from 'rxjs';
import {
  AgreementDto,
  HistoryEventDto,
  RunDto,
  RunPreviewDto,
  SourceGroupDto,
} from './self-billing.dto';
import {
  mapAgreement,
  mapHistoryEvent,
  mapPreview,
  mapRun,
  mapSourceGroup,
  toAgreementBody,
  toRunBody,
} from './self-billing.mapper';
import { mapPage, WireItem, WireList } from './wire.utils';

/** Business rule violations are 422 problems with a localised `detail`: the caller shows them; 409 and 404 as well. */
const OWN_ERRORS = { context: handleErrorsLocally(403, 404, 409) };

/** Typed HTTP gateway of the self-billing agreements, the billable sources and the billing runs. */
@Injectable({ providedIn: 'root' })
export class SelfBillingApiService {
  private readonly http = inject(HttpClient);
  private readonly base = `${environment.apiBaseUrl}/supplier-portal/self-billing`;

  // Agreements
  agreements(query: AgreementQuery = {}): Observable<Page<Agreement>> {
    return this.http
      .get<WireList<AgreementDto>>(`${this.base}/agreements`, {
        params: toHttpParams({
          status: query.status,
          supplier_id: query.supplierId,
          fiscal_regime: query.fiscalRegime,
          page: query.page,
          per_page: query.perPage,
        }),
      })
      .pipe(map((body) => mapPage(body, mapAgreement)));
  }

  agreement(id: string): Observable<Agreement> {
    return this.http.get<WireItem<AgreementDto>>(`${this.base}/agreements/${id}`, OWN_ERRORS).pipe(map((body) => mapAgreement(body.data)));
  }

  createAgreement(input: AgreementInput): Observable<Agreement> {
    return this.http.post<WireItem<AgreementDto>>(`${this.base}/agreements`, toAgreementBody(input), OWN_ERRORS).pipe(map((body) => mapAgreement(body.data)));
  }

  /** A full replace: only a draft agreement can be updated. */
  updateAgreement(id: string, input: AgreementInput): Observable<Agreement> {
    return this.http.put<WireItem<AgreementDto>>(`${this.base}/agreements/${id}`, toAgreementBody(input), OWN_ERRORS).pipe(map((body) => mapAgreement(body.data)));
  }

  deleteAgreement(id: string): Observable<void> {
    return this.http.delete<void>(`${this.base}/agreements/${id}`, OWN_ERRORS);
  }

  /** submit, approve and resume take no body. */
  transition(id: string, action: 'submit' | 'approve' | 'resume'): Observable<Agreement> {
    return this.http.post<WireItem<AgreementDto>>(`${this.base}/agreements/${id}/${action}`, {}, OWN_ERRORS).pipe(map((body) => mapAgreement(body.data)));
  }

  /** reject, suspend and terminate need a reason. */
  transitionWithReason(id: string, action: 'reject' | 'suspend' | 'terminate', reason: string): Observable<Agreement> {
    return this.http
      .post<WireItem<AgreementDto>>(`${this.base}/agreements/${id}/${action}`, { reason: reason.trim() }, OWN_ERRORS)
      .pipe(map((body) => mapAgreement(body.data)));
  }

  recordAcceptance(id: string, input: AcceptanceInput): Observable<Agreement> {
    const form = new FormData();
    form.append('signed_on', input.signedOn);
    form.append('reference', input.reference.trim());
    if (input.document) {
      form.append('document', input.document, input.document.name);
    }
    return this.http.post<WireItem<AgreementDto>>(`${this.base}/agreements/${id}/acceptance`, form, OWN_ERRORS).pipe(map((body) => mapAgreement(body.data)));
  }

  acceptanceDocument(id: string): Observable<Blob> {
    return this.http.get(`${this.base}/agreements/${id}/acceptance-document`, { responseType: 'blob', ...OWN_ERRORS });
  }

  agreementHistory(id: string): Observable<HistoryEvent[]> {
    return this.http.get<WireList<HistoryEventDto>>(`${this.base}/agreements/${id}/history`).pipe(map((body) => (body.data ?? []).map(mapHistoryEvent)));
  }

  // Sources and runs
  sources(query: SourcesQuery): Observable<SourceGroup[]> {
    return this.http
      .get<WireList<SourceGroupDto>>(`${this.base}/sources`, {
        params: toHttpParams({ agreement_id: query.agreementId, supplier_id: query.supplierId, from: query.from, to: query.to }),
        ...OWN_ERRORS,
      })
      .pipe(map((body) => (body.data ?? []).map(mapSourceGroup)));
  }

  /** The dry run: writes nothing and claims no source. */
  preview(request: RunRequest): Observable<RunPreview> {
    return this.http.post<WireItem<RunPreviewDto>>(`${this.base}/runs/preview`, toRunBody(request), OWN_ERRORS).pipe(map((body) => mapPreview(body.data)));
  }

  createRun(request: RunRequest): Observable<Run> {
    return this.http.post<WireItem<RunDto>>(`${this.base}/runs`, toRunBody(request), OWN_ERRORS).pipe(map((body) => mapRun(body.data)));
  }

  runs(query: RunQuery = {}): Observable<Page<Run>> {
    return this.http
      .get<WireList<RunDto>>(`${this.base}/runs`, {
        params: toHttpParams({
          status: query.status,
          agreement_id: query.agreementId,
          supplier_id: query.supplierId,
          page: query.page,
          per_page: query.perPage,
        }),
      })
      .pipe(map((body) => mapPage(body, mapRun)));
  }

  run(id: string): Observable<Run> {
    return this.http.get<WireItem<RunDto>>(`${this.base}/runs/${id}`, OWN_ERRORS).pipe(map((body) => mapRun(body.data)));
  }

  runHistory(id: string): Observable<HistoryEvent[]> {
    return this.http.get<WireList<HistoryEventDto>>(`${this.base}/runs/${id}/history`).pipe(map((body) => (body.data ?? []).map(mapHistoryEvent)));
  }

  /** generate, regenerate and issue take no body. */
  runAction(id: string, action: 'generate' | 'regenerate' | 'issue'): Observable<Run> {
    return this.http.post<WireItem<RunDto>>(`${this.base}/runs/${id}/${action}`, {}, OWN_ERRORS).pipe(map((body) => mapRun(body.data)));
  }

  cancelRun(id: string, reason: string): Observable<Run> {
    return this.http.post<WireItem<RunDto>>(`${this.base}/runs/${id}/cancel`, { reason: reason.trim() }, OWN_ERRORS).pipe(map((body) => mapRun(body.data)));
  }

  /** Records the answer of SDI; a message is required for a rejection. */
  recordSdiOutcome(id: string, outcome: SdiOutcome, message: string | null): Observable<Run> {
    return this.http
      .post<WireItem<RunDto>>(`${this.base}/runs/${id}/sdi-outcome`, { outcome, message: message?.trim() || null }, OWN_ERRORS)
      .pipe(map((body) => mapRun(body.data)));
  }

  downloadRun(id: string, format: DownloadFormat): Observable<Blob> {
    return this.http.get(`${this.base}/runs/${id}/download/${format}`, { responseType: 'blob', ...OWN_ERRORS });
  }
}
