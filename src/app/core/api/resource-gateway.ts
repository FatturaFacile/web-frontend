import { inject } from '@angular/core';
import { map, Observable, throwError } from 'rxjs';
import { ResourceHttpMethod, ResourceListResult } from '../models/resource.model';
import { normalizeListResponse, ResourceApiService, unwrapResponse } from './resource-api.service';

/** What a typed operation receives from a declarative page: path parameters, query string and body. */
export interface ResourceCall {
  readonly params: Readonly<Record<string, string>>;
  readonly query: object | undefined;
  readonly body: object | undefined;
}

/** Binds a method and a path template (`/payables/{id}`) to a typed method of a resource service. */
export interface ResourceRoute {
  readonly method: ResourceHttpMethod;
  readonly template: string;
  readonly call: (request: ResourceCall) => Observable<unknown>;
}

export function resourceRoute(
  method: ResourceHttpMethod,
  template: string,
  call: ResourceRoute['call'],
): ResourceRoute {
  return { method, template, call };
}

/** The parameters of the path when it matches the template, otherwise null. */
export function matchTemplate(template: string, path: string): Record<string, string> | null {
  const expected = template.split('/');
  const actual = path.split('/');
  if (expected.length !== actual.length) {
    return null;
  }
  const params: Record<string, string> = {};
  for (const [index, segment] of expected.entries()) {
    if (segment.startsWith('{')) {
      params[segment.slice(1, -1)] = decodeURIComponent(actual[index]);
    } else if (segment !== actual[index]) {
      return null;
    }
  }
  return params;
}

/**
 * Base of the dedicated resource services: the declarative pages keep describing the screen by path, and every path is
 * served by the typed method bound in `routes`. File downloads go through the untyped gateway.
 */
export abstract class ResourceGateway {
  private readonly files = inject(ResourceApiService);

  /** The operations of the resource. A literal segment must come before a parameter in the same position. */
  abstract readonly routes: readonly ResourceRoute[];

  list(path: string, filters?: object): Observable<ResourceListResult> {
    return this.dispatch('GET', path, undefined, filters).pipe(map(normalizeListResponse));
  }

  request(
    method: ResourceHttpMethod,
    path: string,
    body?: object,
    filters?: object,
  ): Observable<unknown> {
    return this.dispatch(method, path, body, filters).pipe(map(unwrapResponse));
  }

  blob(
    method: ResourceHttpMethod,
    path: string,
    body?: object,
    filters?: object,
  ): Observable<Blob> {
    return this.files.blob(method, path, body, filters);
  }

  private dispatch(
    method: ResourceHttpMethod,
    path: string,
    body: object | undefined,
    query: object | undefined,
  ): Observable<unknown> {
    // A page may fix a query parameter in its path (`/balance?employee_id={id}`).
    const [plainPath, search] = path.split('?');
    const fullQuery = search
      ? { ...Object.fromEntries(new URLSearchParams(search)), ...query }
      : query;
    for (const route of this.routes) {
      const params = route.method === method ? matchTemplate(route.template, plainPath) : null;
      if (params) {
        return route.call({ params, query: fullQuery, body });
      }
    }
    return throwError(() => new Error(`No typed operation for ${method} ${path}`));
  }
}
