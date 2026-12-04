import { inject } from '@angular/core';
import { isFeatureFlagEnabled, PermissionsService } from '@core';
import { PACKAGING_MODULE } from './packaging.util';

/** What the current user may do with the packaging module (Mod 151); call it in an injection context. */
export interface PackagingAccess {
  /** The module is released and the user may read it: the packaging sections of the product, customer, delivery note and invoice screens show. */
  canRead: boolean;
  canWrite: boolean;
}

export function packagingAccess(): PackagingAccess {
  const permissions = inject(PermissionsService);
  const released = isFeatureFlagEnabled(PACKAGING_MODULE);
  return {
    canRead: released && permissions.canRead(PACKAGING_MODULE),
    canWrite: released && permissions.canWrite(PACKAGING_MODULE),
  };
}
