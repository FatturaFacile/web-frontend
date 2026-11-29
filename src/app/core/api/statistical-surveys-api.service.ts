import { HttpClient, HttpErrorResponse, HttpResponse } from '@angular/common/http';
import { inject, Service } from '@angular/core';
import { environment } from '@env';
import { catchError, from, map, Observable, switchMap, throwError } from 'rxjs';
import { toHttpParams } from '../http/laravel-http.utils';
import { filenameFromDisposition } from './inventory-valuation-api.service';
import {
  SvyCatalog,
  SvyCompilePayload,
  SvyDashboard,
  SvyDownload,
  SvyDrilldown,
  SvyEnvelope,
  SvyMapping,
  SvyMappingFilters,
  SvyMappingPayload,
  SvyObligation,
  SvyObligationFilters,
  SvyObligationPayload,
  SvyOverridePayload,
  SvyPage,
  SvyPageMeta,
  SvyReceiptPayload,
  SvyRun,
  SvySeedCalendarPayload,
  SvySeedCalendarResult,
} from '../models';

/** Endpoints of the Official Statistical Surveys Center (Mod 360): the envelope is unwrapped here. */
@Service()
export class StatisticalSurveysApiService {
  private readonly http = inject(HttpClient);
  private readonly base = `${environment.apiBaseUrl}/statistical-surveys`;

  private data<T>(source: Observable<SvyEnvelope<T>>): Observable<T> {
    return source.pipe(map((envelope) => envelope.data));
  }

  private page<T>(source: Observable<SvyEnvelope<T[]>>): Observable<SvyPage<T>> {
    return source.pipe(map((envelope) => ({ items: envelope.data, meta: envelope.meta ?? null })));
  }

  // --- Catalog and dashboard ---

  getCatalog(): Observable<SvyCatalog> {
    return this.data(this.http.get<SvyEnvelope<SvyCatalog>>(`${this.base}/catalog`));
  }

  getDashboard(year?: number | null): Observable<SvyDashboard> {
    return this.data(
      this.http.get<SvyEnvelope<SvyDashboard>>(`${this.base}/dashboard`, {
        params: toHttpParams({ year }),
      }),
    );
  }

  // --- Obligations ---

  listObligations(filters: SvyObligationFilters = {}): Observable<SvyPage<SvyObligation>> {
    return this.page(
      this.http.get<SvyEnvelope<SvyObligation[]>>(`${this.base}/obligations`, {
        params: toHttpParams({ ...filters }),
      }),
    );
  }

  createObligation(payload: SvyObligationPayload): Observable<SvyObligation> {
    return this.data(
      this.http.post<SvyEnvelope<SvyObligation>>(`${this.base}/obligations`, payload),
    );
  }

  updateObligation(id: string, payload: Partial<SvyObligationPayload>): Observable<SvyObligation> {
    return this.data(
      this.http.put<SvyEnvelope<SvyObligation>>(`${this.base}/obligations/${id}`, payload),
    );
  }

  deleteObligation(id: string): Observable<unknown> {
    return this.data(this.http.delete<SvyEnvelope<unknown>>(`${this.base}/obligations/${id}`));
  }

  seedCalendar(payload: SvySeedCalendarPayload): Observable<SvySeedCalendarResult> {
    return this.data(
      this.http.post<SvyEnvelope<SvySeedCalendarResult>>(
        `${this.base}/obligations/seed-calendar`,
        payload,
      ),
    );
  }

  compile(obligationId: string, payload: SvyCompilePayload = {}): Observable<SvyRun> {
    return this.data(
      this.http.post<SvyEnvelope<SvyRun>>(
        `${this.base}/obligations/${obligationId}/compile`,
        payload,
      ),
    );
  }

  listRuns(obligationId: string): Observable<SvyRun[]> {
    return this.data(
      this.http.get<SvyEnvelope<SvyRun[]>>(`${this.base}/obligations/${obligationId}/runs`),
    );
  }

  // --- Runs ---

  getRun(runId: string): Observable<SvyRun> {
    return this.data(this.http.get<SvyEnvelope<SvyRun>>(`${this.base}/runs/${runId}`));
  }

  getDrilldown(
    runId: string,
    fieldId: string,
    page = 1,
    perPage = 25,
  ): Observable<{ drilldown: SvyDrilldown; meta: SvyPageMeta | null }> {
    return this.http
      .get<SvyEnvelope<SvyDrilldown>>(`${this.base}/runs/${runId}/fields/${fieldId}/drilldown`, {
        params: toHttpParams({ page, per_page: perPage }),
      })
      .pipe(map((envelope) => ({ drilldown: envelope.data, meta: envelope.meta ?? null })));
  }

  /** Sets (or, with a null value, clears) the manual override of a field; the API re-runs the plausibility checks. */
  overrideField(runId: string, fieldId: string, payload: SvyOverridePayload): Observable<SvyRun> {
    return this.data(
      this.http.patch<SvyEnvelope<SvyRun>>(`${this.base}/runs/${runId}/fields/${fieldId}`, payload),
    );
  }

  /** The official file of a run; a refusal (plausibility FAILED) comes back as a problem like any other call. */
  exportRun(runId: string): Observable<SvyDownload> {
    return this.http
      .get(`${this.base}/runs/${runId}/export`, { observe: 'response', responseType: 'blob' })
      .pipe(
        map((response: HttpResponse<Blob>) => ({
          blob: response.body ?? new Blob(),
          filename: filenameFromDisposition(
            response.headers.get('Content-Disposition'),
            `statistical-survey-${runId}`,
          ),
        })),
        catchError((error: unknown) => this.problemOfBlob(error)),
      );
  }

  submitReceipt(runId: string, payload: SvyReceiptPayload): Observable<SvyRun> {
    const body = new FormData();
    body.append('protocol_receipt_number', payload.protocol_receipt_number);
    if (payload.submitted_at) {
      body.append('submitted_at', payload.submitted_at);
    }
    body.append('acknowledged', payload.acknowledged === false ? '0' : '1');
    if (payload.receipt_file) {
      body.append('receipt_file', payload.receipt_file, payload.receipt_file.name);
    }
    return this.data(
      this.http.post<SvyEnvelope<SvyRun>>(`${this.base}/runs/${runId}/submit-receipt`, body),
    );
  }

  // --- Mapping rules ---

  listMappings(filters: SvyMappingFilters = {}): Observable<SvyPage<SvyMapping>> {
    return this.page(
      this.http.get<SvyEnvelope<SvyMapping[]>>(`${this.base}/mapping-rules`, {
        params: toHttpParams({ ...filters }),
      }),
    );
  }

  createMapping(payload: SvyMappingPayload): Observable<SvyMapping> {
    return this.data(
      this.http.post<SvyEnvelope<SvyMapping>>(`${this.base}/mapping-rules`, payload),
    );
  }

  updateMapping(id: string, payload: Partial<SvyMappingPayload>): Observable<SvyMapping> {
    return this.data(
      this.http.put<SvyEnvelope<SvyMapping>>(`${this.base}/mapping-rules/${id}`, payload),
    );
  }

  deleteMapping(id: string): Observable<unknown> {
    return this.data(this.http.delete<SvyEnvelope<unknown>>(`${this.base}/mapping-rules/${id}`));
  }

  /** With a blob response type the body of an error is a blob too: read it back so the callers see the problem details. */
  private problemOfBlob(error: unknown): Observable<never> {
    if (error instanceof HttpErrorResponse && error.error instanceof Blob) {
      return from(error.error.text()).pipe(
        map((text): unknown => {
          try {
            return JSON.parse(text) as unknown;
          } catch {
            return null;
          }
        }),
        switchMap((body) =>
          throwError(
            () =>
              new HttpErrorResponse({
                error: body,
                headers: error.headers,
                status: error.status,
                statusText: error.statusText,
                url: error.url ?? undefined,
              }),
          ),
        ),
      );
    }
    return throwError(() => error);
  }
}
