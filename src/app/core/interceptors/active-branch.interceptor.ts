import { HttpInterceptorFn } from '@angular/common/http';
import { isBackendApiRequest } from '../auth/csrf.utils';
import { ACTIVE_BRANCH_STORAGE_KEY, ALL_BRANCHES } from '../state/active-branch.store';

/** Header that tells the API which branch the request works on (Mod 185). Absent (or `all`) means the consolidated view. */
export const ACTIVE_BRANCH_HEADER = 'X-Active-Branch-Id';

const UNSCOPED_PATHS = ['/public/', '/portal/', '/auth/', '/sanctum/', '/multi-branch/context'];

/**
 * Adds `X-Active-Branch-Id` to the calls to the backend API from the branch chosen in the header selector. The consolidated view sends no header. The context
 * call itself is never scoped: it is what lists the branches to choose from.
 */
export const activeBranchInterceptor: HttpInterceptorFn = (req, next) => {
  if (!isBackendApiRequest(req.url) || req.headers.has(ACTIVE_BRANCH_HEADER)) {
    return next(req);
  }
  if (UNSCOPED_PATHS.some((path) => req.url.includes(path))) {
    return next(req);
  }

  let branchId: string | null = null;
  try {
    branchId =
      typeof localStorage === 'undefined' ? null : localStorage.getItem(ACTIVE_BRANCH_STORAGE_KEY);
  } catch {
    branchId = null;
  }

  if (!branchId || branchId === ALL_BRANCHES) {
    return next(req);
  }

  return next(req.clone({ setHeaders: { [ACTIVE_BRANCH_HEADER]: branchId } }));
};
