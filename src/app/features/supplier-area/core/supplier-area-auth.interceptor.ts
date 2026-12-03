import { HttpErrorResponse, HttpInterceptorFn } from '@angular/common/http';
import { inject } from '@angular/core';
import { Router } from '@angular/router';
import { catchError, throwError } from 'rxjs';
import { isInsecureBackendRequest } from '@core/auth/csrf.utils';
import { I18nService } from '@core/i18n/i18n.service';
import { SUPPLIER_AREA_LOGIN_PATH, SUPPLIER_PUBLIC_API_PATHS, supplierApiPath } from './supplier-area.config';
import { SupplierSessionService } from './supplier-session.service';

/** Headers of the back office that must never travel with a supplier request. */
const INTERNAL_HEADERS = ['X-Tenant-Id', 'X-User-Id', 'X-XSRF-TOKEN', 'X-Supplier-Token', 'X-CSRF-TOKEN'];

/**
 * The only HTTP interceptor of the supplier area (its own `HttpClient`, see `provideSupplierAreaHttp`):
 * - the bearer session goes to `{api}/supplier-self-service/*` only, and not to the public login routes;
 * - nothing of the back office (staff cookie, CSRF token, tenant or user headers) is ever added or forwarded;
 * - a 401 on a session call ends the session and sends the supplier back to the login page;
 * - the request carries the language of the page, so the API answers in it.
 * Any other URL passes through untouched, without a token.
 */
export const supplierAreaAuthInterceptor: HttpInterceptorFn = (req, next) => {
  const path = supplierApiPath(req.url);
  if (path === null) {
    return next(req);
  }

  if (isInsecureBackendRequest(req.url)) {
    return throwError(
      () =>
        new HttpErrorResponse({
          url: req.url,
          status: 0,
          statusText: 'HTTPS required',
          error: 'https-required',
        }),
    );
  }

  const session = inject(SupplierSessionService);
  const router = inject(Router);
  const language = inject(I18nService).currentLanguage();
  const isPublic = SUPPLIER_PUBLIC_API_PATHS.includes(path);
  const token = session.token();

  let headers = req.headers
    .set('Accept', req.headers.get('Accept') ?? 'application/json')
    .set('Accept-Language', language)
    .set('X-Language-Code', language);
  for (const name of INTERNAL_HEADERS) {
    headers = headers.delete(name);
  }
  headers = !isPublic && token ? headers.set('Authorization', `Bearer ${token}`) : headers.delete('Authorization');

  return next(req.clone({ headers, withCredentials: false })).pipe(
    catchError((error: unknown) => {
      if (error instanceof HttpErrorResponse && error.status === 401 && !isPublic) {
        session.expire();
        void router.navigate([SUPPLIER_AREA_LOGIN_PATH]);
      }
      return throwError(() => error);
    }),
  );
};
