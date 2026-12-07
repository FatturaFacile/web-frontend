import { HttpErrorResponse, HttpInterceptorFn, HttpClient } from '@angular/common/http';
import { inject } from '@angular/core';
import { catchError, switchMap, throwError } from 'rxjs';
import { getCsrfCookieUrl, getXsrfCookie } from '../auth/csrf.utils';

const MUTATING_METHODS = new Set(['POST', 'PUT', 'PATCH', 'DELETE']);

function resolveCsrfCookieUrl(requestUrl: string): string {
  if (requestUrl.startsWith('http://') || requestUrl.startsWith('https://')) {
    try {
      const reqOrigin = new URL(requestUrl).origin;
      const defaultUrl = getCsrfCookieUrl();
      if (defaultUrl.startsWith(reqOrigin)) {
        return defaultUrl;
      }
      return `${reqOrigin}/api/v1/auth/csrf-cookie`;
    } catch {
      // Fallback
    }
  }
  return getCsrfCookieUrl();
}

export const csrfRefreshInterceptor: HttpInterceptorFn = (req, next) => {
  const http = inject(HttpClient);
  const csrfUrl = resolveCsrfCookieUrl(req.url);

  return next(req).pipe(
    catchError((error: unknown) => {
      // Intercept 419 CSRF Token Mismatch and avoid infinite loops on the csrf-cookie route itself
      if (
        error instanceof HttpErrorResponse &&
        error.status === 419 &&
        !req.url.includes('/auth/csrf-cookie')
      ) {
        return http.get(csrfUrl, { withCredentials: true }).pipe(
          switchMap(() => {
            // Re-execute original failed request with the refreshed token and withCredentials
            const freshXsrf = getXsrfCookie('XSRF-TOKEN');
            let updatedReq = req.clone({ withCredentials: true });
            if (freshXsrf && MUTATING_METHODS.has(req.method.toUpperCase())) {
              updatedReq = updatedReq.clone({
                setHeaders: { 'X-XSRF-TOKEN': freshXsrf },
              });
            }
            return next(updatedReq);
          }),
          catchError((refreshErr: unknown) => throwError(() => refreshErr)),
        );
      }

      return throwError(() => error);
    }),
  );
};
