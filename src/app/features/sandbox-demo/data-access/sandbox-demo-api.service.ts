import { HttpClient, HttpContext, HttpHeaders, HttpParams } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import { environment } from '@env';
import { map, Observable, switchMap } from 'rxjs';
import { AuthApiService } from '@core/api/auth-api.service';
import { handleErrorsLocally } from '@core/http/error-handling.context';
import {
  CloneSandboxRequest,
  CurrentSandboxAnswer,
  DEMO_ACCESS_TOKEN_HEADER,
  DemoCatalog,
  DemoEnvironmentCreated,
  DemoLocale,
  EMPTY_SINKHOLE_META,
  SandboxSessionResult,
  SandboxStatus,
  SinkholeLogEntry,
  SinkholePage,
  SinkholePageMeta,
  SinkholeQuery,
} from '../models/sandbox-demo.models';

interface ApiEnvelope<T> {
  readonly success?: boolean;
  readonly message?: string;
  readonly data: T;
  readonly meta?: Partial<SinkholePageMeta>;
}

/** Statuses the screens map to their own (API served) texts: the global toasts stay quiet for them. */
const LOCAL_ERRORS = [400, 403, 404, 409, 410, 422, 423, 429, 500, 502, 503];
/** Public demo endpoints have no session: a 401 is an answer to show, not an expired session to redirect from. */
const PUBLIC_LOCAL_ERRORS = [401, ...LOCAL_ERRORS];

/** HTTP adapter of the demo launcher (`/demo/*`, public), the current sandbox (`/sandbox/current/*`) and the tenant sandbox administration (`/sandbox/environments/*`). */
@Injectable({ providedIn: 'root' })
export class SandboxDemoApi {
  private readonly http = inject(HttpClient);
  private readonly authApi = inject(AuthApiService);
  private readonly base = environment.apiBaseUrl;

  private readonly publicContext = (): HttpContext => handleErrorsLocally(...PUBLIC_LOCAL_ERRORS);
  private readonly sessionContext = (): HttpContext => handleErrorsLocally(...LOCAL_ERRORS);

  // --- Public launcher ---

  getCatalog(locale: DemoLocale): Observable<DemoCatalog> {
    return this.http
      .get<ApiEnvelope<DemoCatalog>>(`${this.base}/demo/catalog`, {
        params: new HttpParams().set('locale', locale),
        context: this.publicContext(),
      })
      .pipe(map((res) => res.data));
  }

  /** Starts provisioning (202); the answer carries the access token once. */
  createEnvironment(blueprintCode: string, locale: DemoLocale): Observable<DemoEnvironmentCreated> {
    return this.authApi.getCsrfCookie().pipe(
      switchMap(() =>
        this.http.post<ApiEnvelope<DemoEnvironmentCreated>>(
          `${this.base}/demo/environments`,
          { blueprint_code: blueprintCode, locale },
          { withCredentials: true, context: this.publicContext() },
        ),
      ),
      map((res) => res.data),
    );
  }

  getEnvironment(id: string, accessToken: string, locale: DemoLocale): Observable<SandboxStatus> {
    return this.http
      .get<ApiEnvelope<SandboxStatus>>(`${this.base}/demo/environments/${encodeURIComponent(id)}`, {
        params: new HttpParams().set('locale', locale),
        headers: this.tokenHeaders(accessToken),
        context: this.publicContext(),
      })
      .pipe(map((res) => res.data));
  }

  /** Opens the session of a persona of a ready environment; the answer is that of the password login plus `sandbox`. */
  startSession(id: string, accessToken: string, persona?: string): Observable<SandboxSessionResult> {
    return this.authApi.getCsrfCookie().pipe(
      switchMap(() =>
        this.http.post<ApiEnvelope<SandboxSessionResult>>(
          `${this.base}/demo/environments/${encodeURIComponent(id)}/session`,
          persona ? { persona } : {},
          { headers: this.tokenHeaders(accessToken), withCredentials: true, context: this.publicContext() },
        ),
      ),
      map((res) => res.data),
    );
  }

  // --- Current sandbox (authenticated) ---

  getCurrent(locale: DemoLocale): Observable<CurrentSandboxAnswer> {
    return this.http
      .get<ApiEnvelope<CurrentSandboxAnswer>>(`${this.base}/sandbox/current`, {
        params: new HttpParams().set('locale', locale),
        context: this.sessionContext(),
      })
      .pipe(map((res) => res.data));
  }

  switchPersona(persona: string): Observable<SandboxSessionResult> {
    return this.http
      .post<ApiEnvelope<SandboxSessionResult>>(
        `${this.base}/sandbox/current/persona`,
        { persona },
        { context: this.sessionContext() },
      )
      .pipe(map((res) => res.data));
  }

  resetCurrent(): Observable<SandboxStatus> {
    return this.http
      .post<ApiEnvelope<SandboxStatus>>(`${this.base}/sandbox/current/reset`, {}, { context: this.sessionContext() })
      .pipe(map((res) => res.data));
  }

  getCurrentSinkholeLogs(query: SinkholeQuery = {}): Observable<SinkholePage> {
    return this.getLogs(`${this.base}/sandbox/current/sinkhole-logs`, query);
  }

  // --- Tenant administration (module `sandbox_admin`) ---

  listEnvironments(locale: DemoLocale): Observable<readonly SandboxStatus[]> {
    return this.http
      .get<ApiEnvelope<readonly SandboxStatus[]>>(`${this.base}/sandbox/environments`, {
        params: new HttpParams().set('locale', locale),
        context: this.sessionContext(),
      })
      .pipe(map((res) => res.data ?? []));
  }

  cloneEnvironment(request: CloneSandboxRequest): Observable<SandboxStatus> {
    return this.http
      .post<ApiEnvelope<SandboxStatus>>(`${this.base}/sandbox/environments/clone`, request, {
        context: this.sessionContext(),
      })
      .pipe(map((res) => res.data));
  }

  getAdminEnvironment(id: string): Observable<SandboxStatus> {
    return this.http
      .get<ApiEnvelope<SandboxStatus>>(`${this.base}/sandbox/environments/${encodeURIComponent(id)}`, {
        context: this.sessionContext(),
      })
      .pipe(map((res) => res.data));
  }

  resetEnvironment(id: string): Observable<SandboxStatus> {
    return this.http
      .post<ApiEnvelope<SandboxStatus>>(
        `${this.base}/sandbox/environments/${encodeURIComponent(id)}/reset`,
        {},
        { context: this.sessionContext() },
      )
      .pipe(map((res) => res.data));
  }

  purgeEnvironment(id: string): Observable<void> {
    return this.http
      .delete<unknown>(`${this.base}/sandbox/environments/${encodeURIComponent(id)}`, {
        context: this.sessionContext(),
      })
      .pipe(map(() => undefined));
  }

  getEnvironmentSinkholeLogs(id: string, query: SinkholeQuery = {}): Observable<SinkholePage> {
    return this.getLogs(`${this.base}/sandbox/environments/${encodeURIComponent(id)}/sinkhole-logs`, query);
  }

  // --- Helpers ---

  private getLogs(url: string, query: SinkholeQuery): Observable<SinkholePage> {
    let params = new HttpParams();
    if (query.channel) {
      params = params.set('channel', query.channel);
    }
    if (query.perPage) {
      params = params.set('per_page', String(query.perPage));
    }
    if (query.page) {
      params = params.set('page', String(query.page));
    }
    return this.http.get<ApiEnvelope<readonly SinkholeLogEntry[]>>(url, { params, context: this.sessionContext() }).pipe(
      map((res) => ({
        data: res.data ?? [],
        meta: { ...EMPTY_SINKHOLE_META, ...(res.meta ?? {}) },
      })),
    );
  }

  private tokenHeaders(accessToken: string): HttpHeaders {
    return new HttpHeaders({ [DEMO_ACCESS_TOKEN_HEADER]: accessToken });
  }
}
