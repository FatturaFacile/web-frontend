import { HttpInterceptorFn } from '@angular/common/http';
import { USER_ID_STORAGE_KEY } from '../auth/auth.store';
import { getXsrfCookie, isBackendApiRequest } from '../auth/csrf.utils';

const MUTATING_METHODS = new Set(['POST', 'PUT', 'PATCH', 'DELETE']);

/**
 * Global Tenant & Auth Request Interceptor for .NET 11 Identity Cookie Session Authentication.
 *
 * Enforces Cookie-First SPA Security:
 * 1. Strictly relies on HttpOnly session cookies (`__Host-fatturafacile_session`) with `withCredentials: true`.
 *    Bearer tokens (`Authorization: Bearer <token>`) are deliberately omitted and never sent.
 * 2. Transmits the CSRF token (`X-XSRF-TOKEN`) read from the decoded `XSRF-TOKEN` cookie on mutating requests.
 * 3. Transmits `X-Tenant-Id: <tenant-uuid>` dynamically from tenant state / storage.
 * 4. Transmits `X-Language-Code` and `Accept-Language` (e.g. it, en, de, fr).
 * 5. Sends standard SPA headers: `Accept: application/json` and `X-Requested-With: XMLHttpRequest`.
 *
 * Error responses (401, 403, 419, 422, 404, 503) are handled centrally by `csrfRefreshInterceptor` and `errorInterceptor`.
 */
export const tenantAuthInterceptor: HttpInterceptorFn = (req, next) => {
  if (!isBackendApiRequest(req.url)) {
    return next(req);
  }

  // Public portal endpoints are anonymous and slug-scoped: never leak the
  // session cookie context or a stale tenant id of a logged-in visitor to them.
  const isPublicPortal =
    req.url.includes('/public/careers/') ||
    req.url.includes('/ski-school/public/') ||
    req.url.includes('/erepair/public/') ||
    req.url.includes('/public/rfq-portal/') ||
    req.url.includes('/public/dock-booking/') ||
    req.url.includes('/public/dock-kiosk/') ||
    req.url.includes('/public/dock-scheduling/') ||
    req.url.includes('/procurement/purchase-requisitions/one-click-action') ||
    req.url.includes('/portal/');

  const headersToSet: Record<string, string> = {
    Accept: 'application/json',
    'X-Requested-With': 'XMLHttpRequest',
  };

  // 1. Dynamic X-Tenant-Id
  let tenantId: string | null = null;
  if (typeof window !== 'undefined' && window.localStorage) {
    tenantId =
      window.localStorage.getItem('ff_active_tenant_id') ||
      window.localStorage.getItem('tenant_id') ||
      window.localStorage.getItem('ff_tenant_id');
  }
  if (tenantId && !isPublicPortal && !req.headers.has('X-Tenant-Id')) {
    headersToSet['X-Tenant-Id'] = tenantId;
  }

  // 2. Dynamic X-Language-Code (+ Accept-Language, as the API accepts either)
  let languageCode: string | null = null;
  if (typeof window !== 'undefined' && window.localStorage) {
    languageCode = window.localStorage.getItem('lang') || window.localStorage.getItem('ff_lang');
  }
  if (languageCode && !req.headers.has('X-Language-Code')) {
    headersToSet['X-Language-Code'] = languageCode;
  }
  if (languageCode && !req.headers.has('Accept-Language')) {
    headersToSet['Accept-Language'] = languageCode;
  }

  // 2b. Dynamic X-User-Id: required together with X-Tenant-Id when the API enforces the request context.
  const userId =
    typeof window !== 'undefined' && window.localStorage
      ? window.localStorage.getItem(USER_ID_STORAGE_KEY)
      : null;
  if (userId && !isPublicPortal && !req.headers.has('X-User-Id')) {
    headersToSet['X-User-Id'] = userId;
  }

  // 3. Attach CSRF token on mutating requests (POST, PUT, PATCH, DELETE)
  if (MUTATING_METHODS.has(req.method.toUpperCase()) && !req.headers.has('X-XSRF-TOKEN')) {
    const xsrfToken = getXsrfCookie('XSRF-TOKEN');
    if (xsrfToken) {
      headersToSet['X-XSRF-TOKEN'] = xsrfToken;
    }
  }

  return next(
    req.clone({
      withCredentials: true,
      setHeaders: headersToSet,
    }),
  );
};

export const authInterceptor: HttpInterceptorFn = tenantAuthInterceptor;
