import { inject } from '@angular/core';
import { patchState, signalStore, withMethods, withState } from '@ngrx/signals';
import { firstValueFrom } from 'rxjs';
import { SupplierErrorFormatter } from '../core/supplier-api-error';
import { SupplierSessionService } from '../core/supplier-session.service';
import { SupplierAuthRepository } from '../data-access/repositories/supplier-auth.repository';
import {
  NewOrgUser,
  OrgUserChanges,
  SecondFactorMethod,
  SupplierPortalUser,
  TwoFactorSetup,
} from '../domain/auth.model';
import { failed, Outcome, succeeded } from './store.utils';

export interface TeamState {
  users: SupplierPortalUser[];
  loading: boolean;
  error: string | null;
  /** Id of the user an action is running for (`new` while an invitation is sent). */
  busy: string | null;
}

/** The colleagues of the supplier organisation (owners and administrators only). */
export const TeamStore = signalStore(
  withState<TeamState>({ users: [], loading: false, error: null, busy: null }),
  withMethods((store, repository = inject(SupplierAuthRepository), errors = inject(SupplierErrorFormatter)) => {
    function replace(user: SupplierPortalUser): void {
      patchState(store, { users: store.users().map((item) => (item.id === user.id ? user : item)) });
    }

    async function run(
      busy: string,
      action: () => Promise<SupplierPortalUser>,
      onDone: (user: SupplierPortalUser) => void,
    ): Promise<Outcome<SupplierPortalUser>> {
      patchState(store, { busy });
      try {
        const user = await action();
        onDone(user);
        patchState(store, { busy: null });
        return succeeded(user);
      } catch (error) {
        patchState(store, { busy: null });
        return failed(error, errors);
      }
    }

    return {
      async load(): Promise<void> {
        patchState(store, { loading: true, error: null });
        try {
          patchState(store, { users: await firstValueFrom(repository.users()), loading: false });
        } catch (error) {
          patchState(store, { loading: false, error: errors.message(error) });
        }
      },

      invite(user: NewOrgUser): Promise<Outcome<SupplierPortalUser>> {
        return run(
          'new',
          () => firstValueFrom(repository.inviteUser(user)),
          (created) => patchState(store, { users: [...store.users(), created] }),
        );
      },

      update(id: string, changes: OrgUserChanges): Promise<Outcome<SupplierPortalUser>> {
        return run(id, () => firstValueFrom(repository.updateUser(id, changes)), replace);
      },

      suspend(id: string): Promise<Outcome<SupplierPortalUser>> {
        return run(id, () => firstValueFrom(repository.suspendUser(id)), replace);
      },

      reactivate(id: string): Promise<Outcome<SupplierPortalUser>> {
        return run(id, () => firstValueFrom(repository.reactivateUser(id)), replace);
      },
    };
  }),
);

export type SecurityStep = 'idle' | 'confirm-enable' | 'confirm-disable';

export interface SecurityState {
  step: SecurityStep;
  method: SecondFactorMethod;
  setup: TwoFactorSetup | null;
  busy: boolean;
}

/** Second factor of the signed-in user: set up an authenticator app or e-mailed codes, confirm, or switch it off. */
export const SecurityStore = signalStore(
  withState<SecurityState>({ step: 'idle', method: 'totp', setup: null, busy: false }),
  withMethods(
    (
      store,
      repository = inject(SupplierAuthRepository),
      session = inject(SupplierSessionService),
      errors = inject(SupplierErrorFormatter),
    ) => ({
      /** Starts enabling the factor: an authenticator secret is shown, or a code is mailed. */
      async begin(method: SecondFactorMethod): Promise<Outcome<TwoFactorSetup>> {
        patchState(store, { busy: true, method });
        try {
          const setup = await firstValueFrom(repository.setupTwoFactor(method));
          patchState(store, { busy: false, setup, step: 'confirm-enable' });
          return succeeded(setup);
        } catch (error) {
          patchState(store, { busy: false });
          return failed(error, errors);
        }
      },

      /** Confirms with the first code. The API ends the other sessions of the user; this one carries on. */
      async confirmEnable(code: string): Promise<Outcome<SupplierPortalUser>> {
        patchState(store, { busy: true });
        try {
          const user = await firstValueFrom(repository.enableTwoFactor(store.method(), code));
          session.setUser(user);
          patchState(store, { busy: false, step: 'idle', setup: null });
          return succeeded(user);
        } catch (error) {
          patchState(store, { busy: false });
          return failed(error, errors);
        }
      },

      /** Switching off needs a code: the email factor mails it now, an authenticator app already has it. */
      async beginDisable(): Promise<Outcome> {
        const user = session.user();
        patchState(store, { busy: true });
        try {
          if (user?.twoFactorMethod === 'email') {
            await firstValueFrom(repository.sendDisableCode());
          }
          patchState(store, { busy: false, step: 'confirm-disable' });
          return succeeded(undefined);
        } catch (error) {
          patchState(store, { busy: false });
          return failed(error, errors);
        }
      },

      async confirmDisable(code: string): Promise<Outcome<SupplierPortalUser>> {
        patchState(store, { busy: true });
        try {
          const user = await firstValueFrom(repository.disableTwoFactor(code));
          session.setUser(user);
          patchState(store, { busy: false, step: 'idle' });
          return succeeded(user);
        } catch (error) {
          patchState(store, { busy: false });
          return failed(error, errors);
        }
      },

      cancel(): void {
        patchState(store, { step: 'idle', setup: null });
      },
    }),
  ),
);
