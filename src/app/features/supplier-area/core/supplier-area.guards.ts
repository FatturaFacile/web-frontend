import { inject } from '@angular/core';
import { CanActivateFn, Router, UrlTree } from '@angular/router';
import { SupplierOrgRole } from '../domain/auth.model';
import {
  safeReturnUrl,
  SUPPLIER_AREA_HOME_PATH,
  SUPPLIER_AREA_LOGIN_PATH,
} from './supplier-area.config';
import { SupplierSessionService } from './supplier-session.service';

/** Lets a signed-in supplier user through; anyone else goes to the supplier login and returns to the page afterwards. */
export const supplierAreaAuthGuard: CanActivateFn = (_route, state): boolean | UrlTree => {
  const session = inject(SupplierSessionService);
  if (session.isAuthenticated()) {
    return true;
  }
  const hadSession = session.token() !== null;
  if (hadSession) {
    session.expire();
  }
  const returnUrl = safeReturnUrl(state?.url);
  return inject(Router).createUrlTree([SUPPLIER_AREA_LOGIN_PATH], {
    queryParams: returnUrl ? { returnUrl } : {},
  });
};

/**
 * The login page: a signed-in user goes straight to the dossier, unless the page was opened from a magic link (the link
 * replaces the current session with the one of the link).
 */
export const supplierAreaGuestGuard: CanActivateFn = (route): boolean | UrlTree => {
  const session = inject(SupplierSessionService);
  if (session.isAuthenticated() && !route.queryParamMap.has('token')) {
    return inject(Router).createUrlTree([SUPPLIER_AREA_HOME_PATH]);
  }
  return true;
};

/** Pages of the organisation (colleagues): only for the given roles; everyone else lands on the dossier. */
export function supplierAreaRoleGuard(...roles: SupplierOrgRole[]): CanActivateFn {
  return (): boolean | UrlTree => {
    const user = inject(SupplierSessionService).user();
    if (user !== null && roles.includes(user.orgRole)) {
      return true;
    }
    return inject(Router).createUrlTree([SUPPLIER_AREA_HOME_PATH]);
  };
}
