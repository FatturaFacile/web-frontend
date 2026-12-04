import { HttpErrorResponse, HttpInterceptorFn, HttpResponse } from '@angular/common/http';
import { inject, Service, signal } from '@angular/core';
import { tap } from 'rxjs';
import { isBackendApiRequest } from '../auth/csrf.utils';

export const CORRELATION_HEADER = 'X-Correlation-ID';
export const TRACE_ID_HEADER = 'X-Trace-Id';

export interface FailedRequestTrace {
  /** Correlation id the web-api answered with (the one this client sent unless the API replaced it). */
  correlationId: string;
  traceId: string | null;
  status: number;
  method: string;
  /** Path only: the query string can hold personal data. */
  path: string;
  at: string;
}

/**
 * Remembers the correlation id of the last failed API call, so the support and the observability explorer can find the matching
 * request, trace and log lines on the backend.
 */
@Service()
export class CorrelationRegistry {
  readonly lastFailure = signal<FailedRequestTrace | null>(null);

  recordFailure(trace: FailedRequestTrace): void {
    this.lastFailure.set(trace);
  }

  clear(): void {
    this.lastFailure.set(null);
  }
}

/** Path of a request URL without origin, query and fragment. */
export function pathOf(url: string): string {
  try {
    return new URL(url, 'http://localhost').pathname;
  } catch {
    return url.split(/[?#]/)[0] ?? url;
  }
}

/**
 * Adds an `X-Correlation-ID` (a fresh UUID unless the caller set one) to every call to the backend API. The web-api carries the id through
 * its logs, spans, queued jobs and outgoing calls and echoes it back, so a failing call can be traced end to end.
 */
export const correlationIdInterceptor: HttpInterceptorFn = (req, next) => {
  if (!isBackendApiRequest(req.url)) {
    return next(req);
  }

  const registry = inject(CorrelationRegistry);
  const sent = req.headers.get(CORRELATION_HEADER) ?? crypto.randomUUID();
  const outgoing = req.headers.has(CORRELATION_HEADER)
    ? req
    : req.clone({ setHeaders: { [CORRELATION_HEADER]: sent } });

  return next(outgoing).pipe(
    tap({
      error: (error: unknown) => {
        if (error instanceof HttpErrorResponse && error.status >= 400) {
          registry.recordFailure({
            correlationId: error.headers?.get(CORRELATION_HEADER) ?? sent,
            traceId: error.headers?.get(TRACE_ID_HEADER) ?? null,
            status: error.status,
            method: req.method,
            path: pathOf(req.url),
            at: new Date().toISOString(),
          });
        }
      },
      next: (event) => {
        if (event instanceof HttpResponse && event.status >= 500) {
          registry.recordFailure({
            correlationId: event.headers.get(CORRELATION_HEADER) ?? sent,
            traceId: event.headers.get(TRACE_ID_HEADER),
            status: event.status,
            method: req.method,
            path: pathOf(req.url),
            at: new Date().toISOString(),
          });
        }
      },
    }),
  );
};
