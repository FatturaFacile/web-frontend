import { Type } from '@angular/core';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { environment } from '@env';
import { Observable } from 'rxjs';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';

export interface ApiCase<S> {
  name: string;
  call: (service: S) => Observable<unknown>;
  method: 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE';
  /** Path after `environment.apiBaseUrl`, starting with a slash. */
  path: string;
  body?: unknown;
  params?: Record<string, string>;
  /** What the server answers with; the envelope below by default. */
  reply?: string | object;
  /** What the call emits; the answer itself by default. */
  expected?: unknown;
}

/** Table-driven check of an API service: one request per case (method, URL, params, body, response). */
export function describeApiCases<S>(
  title: string,
  serviceType: Type<S>,
  cases: ApiCase<S>[],
): void {
  describe(title, () => {
    let service: S;
    let httpTesting: HttpTestingController;

    beforeEach(() => {
      TestBed.configureTestingModule({
        providers: [serviceType, provideHttpClient(), provideHttpClientTesting()],
      });
      service = TestBed.inject(serviceType);
      httpTesting = TestBed.inject(HttpTestingController);
    });

    afterEach(() => httpTesting.verify());

    it.each(cases)(
      '$name calls $method $path',
      ({ call, method, path, body, params, reply, expected }) => {
        let result: unknown;
        call(service).subscribe((res) => (result = res));

        const req = httpTesting.expectOne((r) => r.url === `${environment.apiBaseUrl}${path}`);
        expect(req.request.method).toBe(method);
        for (const [key, value] of Object.entries(params ?? {})) {
          expect(req.request.params.get(key)).toBe(value);
        }
        if (body !== undefined) {
          expect(req.request.body).toEqual(body);
        }
        const response = { success: true, message: 'ok', data: { id: 'x' } };
        req.flush(reply ?? response);
        expect(result).toEqual(expected ?? reply ?? response);
      },
    );
  });
}

/** Short forms of {@link ApiCase} for the endpoints of one service; `prefix` is the route of the service. */
export function apiCaseBuilders<S>(prefix: string) {
  const build = (
    method: ApiCase<S>['method'],
    call: ApiCase<S>['call'],
    path: string,
    extra: Pick<ApiCase<S>, 'body' | 'params'> = {},
  ): ApiCase<S> => ({ name: String(call), call, method, path: `${prefix}${path}`, ...extra });

  return {
    get: (call: ApiCase<S>['call'], path: string, params?: ApiCase<S>['params']) =>
      build('GET', call, path, { params }),
    post: (call: ApiCase<S>['call'], path: string, body?: unknown) =>
      build('POST', call, path, { body }),
    put: (call: ApiCase<S>['call'], path: string, body?: unknown) =>
      build('PUT', call, path, { body }),
    patch: (call: ApiCase<S>['call'], path: string, body?: unknown) =>
      build('PATCH', call, path, { body }),
    remove: (call: ApiCase<S>['call'], path: string) => build('DELETE', call, path),
  };
}

/** One file download per case: the path after `environment.apiBaseUrl`, the blob answer and nothing else pending. */
export function describeBlobCases<S>(
  title: string,
  serviceType: Type<S>,
  cases: [path: string, call: (service: S) => Observable<Blob>][],
): void {
  describe(`${title} downloads`, () => {
    it.each(cases)('downloads %s as a file', (path, call) => {
      TestBed.configureTestingModule({
        providers: [serviceType, provideHttpClient(), provideHttpClientTesting()],
      });
      const httpTesting = TestBed.inject(HttpTestingController);
      const blob = new Blob(['x']);
      let result: Blob | undefined;

      call(TestBed.inject(serviceType)).subscribe((value) => (result = value));
      const request = httpTesting.expectOne((r) => r.url === `${environment.apiBaseUrl}${path}`);
      request.flush(blob);

      expect(request.request.method).toBe('GET');
      expect(request.request.responseType).toBe('blob');
      expect(result).toBe(blob);
      httpTesting.verify();
    });
  });
}
