import { HttpContextToken, HttpErrorResponse, HttpInterceptorFn } from '@angular/common/http';
import { inject, Injector } from '@angular/core';
import { Router } from '@angular/router';
import { NzMessageService } from 'ng-zorro-antd/message';
import { catchError, throwError } from 'rxjs';
import { TWO_FACTOR_SETUP_PATH } from '../auth/auth.guard';
import { AuthStore } from '../auth/auth.store';
import { purgeLegacyTokenKeys } from '../auth/token-storage.service';
import { I18nService } from '../i18n';
import { isLocallyHandled } from '../http/error-handling.context';

interface ProblemDetails {
  type?: string;
  title?: string;
  detail?: string;
  status?: number;
  code?: string;
  message?: string;
  errors?: Record<string, string[]>;
}

/**
 * HTTP statuses the caller renders itself (e.g. 404/409 with a translated `code`):
 * no global toast is shown for them. 401 and network errors keep the global handling.
 */
export const HANDLED_ERROR_STATUSES = new HttpContextToken<readonly number[]>(() => []);

function formatValidationErrors(body: ProblemDetails | null): string | null {
  if (!body?.errors || typeof body.errors !== 'object') {
    return null;
  }
  const fieldErrors = Object.entries(body.errors)
    .map(([field, msgs]) => `${field}: ${Array.isArray(msgs) ? msgs.join(', ') : String(msgs)}`)
    .filter((entry) => entry.length > 0)
    .join('; ');
  return fieldErrors || null;
}

/**
 * Global RFC 9457 Problem Details / ValidationProblemDetails and system error interceptor.
 * - HTTP 401: ends the session, purges legacy token keys, and returns to login (except unauthenticated check endpoints).
 * - HTTP 403 (two-factor-setup-required): triggers the mandatory 2FA setup wizard in AuthStore.
 * - HTTP 404 / 503: surfaces a non-crashing warning for missing or unmigrated backend modules.
 * - HTTP 409 (conflict): surfaces conflict details via nz-message.
 * - HTTP 412 (precondition failed, ETag / If-Match): surfaces the edit conflict so the user reloads the record.
 * - HTTP 400 with `errors` and HTTP 422 (ValidationProblemDetails): surfaces validation details unless handled locally, and always passes the error downstream so forms can bind `serverError`.
 * - HTTP 429 (rate limiting): surfaces too-many-requests warning with retry advice.
 */
export const errorInterceptor: HttpInterceptorFn = (req, next) => {
  const injector = inject(Injector);
  const message = inject(NzMessageService);
  const router = inject(Router);

  return next(req).pipe(
    catchError((err: unknown) => {
      if (
        err instanceof HttpErrorResponse &&
        !isLocallyHandled(req.context, err.status) &&
        !req.context.get(HANDLED_ERROR_STATUSES).includes(err.status)
      ) {
        const i18n = injector.get(I18nService);
        const authStore = injector.get(AuthStore);
        const cleanUrl = req.url.split('?')[0];
        const isAuthCheck =
          cleanUrl.endsWith('/auth/login') ||
          cleanUrl.endsWith('/auth/two-factor-challenge') ||
          cleanUrl.endsWith('/auth/2fa/challenge') ||
          cleanUrl.includes('/auth/two-factor/challenge/') ||
          cleanUrl.includes('/auth/password-policy/') ||
          cleanUrl.endsWith('/auth/profile') ||
          cleanUrl.endsWith('/auth/register') ||
          cleanUrl.endsWith('/auth/verify-email') ||
          cleanUrl.endsWith('/auth/resend-verification-email') ||
          cleanUrl.endsWith('/auth/forgot-password') ||
          cleanUrl.endsWith('/auth/resend-reset-password-email') ||
          cleanUrl.endsWith('/auth/validate-reset-token') ||
          cleanUrl.endsWith('/auth/reset-password') ||
          cleanUrl.endsWith('/auth/csrf-cookie') ||
          // Member area and public enrolment have their own token: a 401 there must not end the staff session.
          cleanUrl.includes('/association-area/') ||
          cleanUrl.includes('/association-public/') ||
          // The family portal is token based: a refused token must not end the session of the staff user.
          cleanUrl.includes('/childcare-family/') ||
          // The reception kiosk authenticates with its own key and secret: a refused kiosk must not end the staff session.
          cleanUrl.includes('/visitor-kiosk/') ||
          // The supplier self-service & public RFQ portal endpoints use token auth: a 401 must not end the staff session.
          cleanUrl.includes('/supplier-self-service/') ||
          cleanUrl.includes('/public/rfq-portal/') ||
          cleanUrl.includes('/public/dock-booking/') ||
          cleanUrl.includes('/public/dock-kiosk/') ||
          cleanUrl.includes('/public/dock-scheduling/') ||
          cleanUrl.includes('/procurement/purchase-requisitions/one-click-action');

        const body: ProblemDetails | null =
          typeof err.error === 'object' && err.error !== null
            ? (err.error as ProblemDetails)
            : null;

        const detailOrMessage =
          body?.detail ||
          body?.message ||
          body?.title ||
          null;

        if (isAuthCheck && (err.status === 401 || err.status === 403 || err.status === 422)) {
          // Authentication/verification endpoints manage their own inline form feedback.
        } else if (err.status === 401) {
          const returnUrl = router.url;
          authStore.logout();
          purgeLegacyTokenKeys();
          if (!router.url.startsWith('/login')) {
            void router.navigate(['/login'], { queryParams: { returnUrl } });
          }
          message.warning(i18n.translate('ERRORS.SESSION_EXPIRED'));
        } else if (err.status === 403) {
          if (
            body?.type === 'urn:fatturafacile:problem:two-factor-setup-required' ||
            body?.code === 'two_factor_setup_required'
          ) {
            authStore.setTwoFactorSetupRequired(true);
            message.warning(detailOrMessage || i18n.translate('ERRORS.TWO_FACTOR_SETUP_REQUIRED'));
            if (!router.url.startsWith(TWO_FACTOR_SETUP_PATH)) {
              router
                .navigate([TWO_FACTOR_SETUP_PATH], { queryParams: { returnUrl: router.url } })
                .catch(() => false);
            }
          } else {
            message.error(
              detailOrMessage || i18n.translate('ERRORS.FORBIDDEN_MODULE')
            );
          }
        } else if (err.status === 422 || (err.status === 400 && body?.errors)) {
          const formatted = formatValidationErrors(body);
          message.error(
            formatted || detailOrMessage || i18n.translate('ERRORS.VALIDATION_FAILED')
          );
        } else if (err.status === 404) {
          message.warning(
            detailOrMessage || i18n.translate('ERRORS.NOT_FOUND')
          );
        } else if (err.status === 503) {
          message.warning(
            detailOrMessage || i18n.translate('ERRORS.SERVICE_UNAVAILABLE')
          );
        } else if (err.status === 409) {
          message.warning(
            detailOrMessage || i18n.translate('ERRORS.CONFLICT')
          );
        } else if (err.status === 412) {
          // Optimistic locking: the record changed since the user read it.
          message.warning(detailOrMessage || i18n.translate('ERRORS.EDIT_CONFLICT'));
        } else if (err.status === 429) {
          message.warning(detailOrMessage || i18n.translate('ERRORS.TOO_MANY_REQUESTS_DESC'));
        } else if (err.status === 0) {
          message.error(i18n.translate('ERRORS.NETWORK'));
        } else {
          message.error(
            detailOrMessage || i18n.translate('ERRORS.GENERIC', { status: err.status })
          );
        }
      }
      return throwError(() => err);
    }),
  );
};
