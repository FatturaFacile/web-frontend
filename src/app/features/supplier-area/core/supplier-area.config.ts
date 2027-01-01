import { environment } from '@env';

/** Front-end mount point of the external supplier self-service area (`/supplier-area/...`). */
export const SUPPLIER_AREA_PATH = '/supplier-area';
export const SUPPLIER_AREA_LOGIN_PATH = `${SUPPLIER_AREA_PATH}/login`;
export const SUPPLIER_AREA_HOME_PATH = `${SUPPLIER_AREA_PATH}/onboarding`;

/** API prefix of everything the supplier is allowed to call: the bearer session is never sent anywhere else. */
export const SUPPLIER_API_PREFIX = '/supplier-self-service';

/** Routes that run before there is a session: they never carry a bearer token. */
export const SUPPLIER_PUBLIC_API_PATHS: readonly string[] = [
  '/auth/login-request',
  '/auth/verify',
  '/auth/second-factor',
  '/auth/exchange',
];

/** Documents of the compliance dossier: PDF, JPG or PNG up to 10 MB (`supplier_portal.upload_max_kilobytes`). */
export const SUPPLIER_UPLOAD_MAX_BYTES = 10 * 1024 * 1024;
export const SUPPLIER_UPLOAD_EXTENSIONS: readonly string[] = ['pdf', 'jpg', 'jpeg', 'png'];

/** Page size used by the server paginated lists (proposals, shipping notices). */
export const SUPPLIER_PAGE_SIZE = 25;

/** Base URL of the supplier self-service API, read at call time so the environment can be switched (tests). */
export function supplierApiBase(): string {
  return `${environment.apiBaseUrl}${SUPPLIER_API_PREFIX}`;
}

/** Path below the supplier API prefix (`/auth/verify`, `/dossier`, ...) of a request URL, or null for any other URL. */
export function supplierApiPath(url: string): string | null {
  const base = `${supplierApiBase()}/`;
  if (!url.startsWith(base)) {
    return null;
  }
  const rest = url.slice(base.length - 1).split('?')[0].split('#')[0];
  return rest.includes('..') ? null : rest;
}

/** Keeps a post-login redirect inside the supplier area (no open redirect to another site or the back office). */
export function safeReturnUrl(candidate: string | null | undefined): string | null {
  if (!candidate || !candidate.startsWith(`${SUPPLIER_AREA_PATH}/`)) {
    return null;
  }
  if (candidate.startsWith('//') || candidate.includes('://') || candidate.includes('\\')) {
    return null;
  }
  return candidate === SUPPLIER_AREA_LOGIN_PATH || candidate.startsWith(`${SUPPLIER_AREA_LOGIN_PATH}?`)
    ? null
    : candidate;
}
