import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { Type } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { ResourceGateway } from '@core/api/resource-gateway';
import { ResourceHttpMethod } from '@core/models/resource.model';
import { environment } from '@env';
import { describe, expect, it } from 'vitest';

/** Method, path template and the path with its parameters filled in. */
export type ResourceGatewayCase = readonly [ResourceHttpMethod, string, string];

/** Checks that every operation of a typed resource service reaches its endpoint, and that no operation is left out. */
export function describeResourceGateway(
  name: string,
  service: Type<ResourceGateway>,
  cases: readonly ResourceGatewayCase[],
): void {
  describe(name, () => {
    const setup = (): { gateway: ResourceGateway; http: HttpTestingController } => {
      TestBed.configureTestingModule({
        providers: [provideHttpClient(), provideHttpClientTesting()],
      });
      return { gateway: TestBed.inject(service), http: TestBed.inject(HttpTestingController) };
    };

    it('covers exactly the listed operations', () => {
      const { gateway } = setup();
      const actual = gateway.routes.map((route) => `${route.method} ${route.template}`).sort();
      expect(actual).toEqual(cases.map(([method, template]) => `${method} ${template}`).sort());
    });

    it.each(cases)('%s %s calls the API', (method, _template, path) => {
      const { gateway, http } = setup();
      const sent = method === 'GET' ? undefined : { name: 'x' };
      let result: unknown;
      gateway
        .request(method, path, sent, method === 'GET' ? { status: 'open' } : undefined)
        .subscribe((value) => {
          result = value;
        });
      const request = http.expectOne(
        (candidate) => candidate.url === `${environment.apiBaseUrl}${path}`,
      );
      expect(request.request.method).toBe(method);
      request.flush({ success: true, message: '', data: { id: '1' } });
      expect(result).toEqual({ id: '1' });
      http.verify();
    });
  });
}
