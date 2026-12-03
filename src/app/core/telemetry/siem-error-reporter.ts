import { HttpClient } from '@angular/common/http';
import { inject, Injector, Service } from '@angular/core';
import { environment } from '@env';
import { AuthStore } from '../auth/auth.store';
import { describeError } from './pii-scrubber';

/** One error span as the API stores it (W3C trace and span ids, component, severity). */
export interface SiemErrorReport {
  trace_id: string;
  span_id: string;
  service_component: 'AngularWeb';
  severity: 'Error';
  exception_class: string;
  message: string;
  stack_trace?: string;
  request_route: string;
  occurred_at: string;
}

const MAX_BATCH = 10;
const FLUSH_DELAY_MS = 2000;
const MAX_STACK = 8000;

function randomHex(bytes: number): string {
  const values = new Uint8Array(bytes);
  crypto.getRandomValues(values);
  // The W3C ids must not be all zeros.
  values[bytes - 1] = values[bytes - 1] | 1;
  return Array.from(values, (value) => value.toString(16).padStart(2, '0')).join('');
}

/**
 * Sends the unhandled errors of the page to the SIEM technical log (issue #359): signed-in users to the tenant endpoint, anonymous visitors to the
 * throttled public one. Batched, de-duplicated and best effort: reporting an error never raises another one. The message goes through the PII
 * scrubber here and again on the server.
 */
@Service()
export class SiemErrorReporter {
  private readonly http = inject(HttpClient, { optional: true });
  private readonly injector = inject(Injector);
  private readonly base = `${environment.apiBaseUrl}/telemetry/errors`;
  private queue: SiemErrorReport[] = [];
  private readonly seen = new Set<string>();
  private timer: ReturnType<typeof setTimeout> | null = null;

  /** Builds the report of an error (also used by the specs). */
  toReport(error: unknown, route: string = this.currentRoute()): SiemErrorReport {
    const { type, message } = describeError(error);
    return {
      trace_id: randomHex(16),
      span_id: randomHex(8),
      service_component: 'AngularWeb',
      severity: 'Error',
      exception_class: type,
      message,
      stack_trace:
        error instanceof Error && error.stack ? error.stack.slice(0, MAX_STACK) : undefined,
      request_route: route,
      occurred_at: new Date().toISOString(),
    };
  }

  report(error: unknown): void {
    if (!this.http) {
      return;
    }
    const report = this.toReport(error);
    const signature = `${report.exception_class}|${report.message}|${report.request_route}`;
    if (this.seen.has(signature)) {
      return;
    }
    this.seen.add(signature);
    this.queue.push(report);
    if (this.queue.length >= MAX_BATCH) {
      this.flush();
      return;
    }
    this.timer ??= setTimeout(() => this.flush(), FLUSH_DELAY_MS);
  }

  flush(): void {
    if (this.timer !== null) {
      clearTimeout(this.timer);
      this.timer = null;
    }
    const batch = this.queue.splice(0, MAX_BATCH);
    if (batch.length === 0 || !this.http) {
      return;
    }
    // The sign-in state is looked up now, not at construction: the store is only needed when something is sent.
    const url = this.injector.get(AuthStore, null)?.isAuthenticated()
      ? this.base
      : `${this.base}/public`;
    this.http.post(url, { errors: batch }).subscribe({ error: () => undefined });
  }

  private currentRoute(): string {
    return typeof location === 'undefined' ? '' : location.pathname.slice(0, 200);
  }
}
