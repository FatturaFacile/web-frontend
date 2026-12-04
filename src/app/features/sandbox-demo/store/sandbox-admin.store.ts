import { computed, inject } from '@angular/core';
import { Router } from '@angular/router';
import { patchState, signalStore, withComputed, withHooks, withMethods, withState } from '@ngrx/signals';
import { NzMessageService } from 'ng-zorro-antd/message';
import { firstValueFrom, Subscription, switchMap, takeWhile, tap, timer } from 'rxjs';
import { AuthApiService } from '@core/api/auth-api.service';
import { AuthStore } from '@core/auth/auth.store';
import { I18nService } from '@core/i18n/i18n.service';
import { SandboxDemoApi } from '../data-access/sandbox-demo-api.service';
import { CloneSandboxRequest, SandboxStatus } from '../models/sandbox-demo.models';
import { problemDetail, toDemoLocale } from '../sandbox-demo.util';
import { DEMO_LANDING_URL, DEMO_POLL_INTERVAL_MS, SandboxDemoStore } from './sandbox-demo.store';

interface SandboxAdminState {
  readonly items: readonly SandboxStatus[];
  readonly loading: boolean;
  readonly failed: boolean;
  readonly cloning: boolean;
  /** Ids of the sandboxes with an action (reset, purge, open) in progress. */
  readonly busyIds: readonly string[];
  /** The text the API sent with the last failed action. */
  readonly error: string | null;
}

/** State of the tenant administration panel of the staging sandboxes (`sandbox_admin`). */
export const SandboxAdminStore = signalStore(
  { providedIn: 'root' },
  withState<SandboxAdminState>({
    items: [],
    loading: false,
    failed: false,
    cloning: false,
    busyIds: [],
    error: null,
  }),
  withComputed((store) => ({
    hasProvisioning: computed(() => store.items().some((item) => item.status === 'provisioning')),
  })),
  withMethods((store) => {
    const api = inject(SandboxDemoApi);
    const authApi = inject(AuthApiService);
    const authStore = inject(AuthStore);
    const demo = inject(SandboxDemoStore);
    const i18n = inject(I18nService);
    const router = inject(Router);
    const message = inject(NzMessageService);
    const pollIntervalMs = inject(DEMO_POLL_INTERVAL_MS);
    const pollers = new Map<string, Subscription>();

    const locale = (): ReturnType<typeof toDemoLocale> => toDemoLocale(i18n.currentLanguage());

    const replace = (status: SandboxStatus): void => {
      demo.addTexts(status.texts);
      const exists = store.items().some((item) => item.id === status.id);
      patchState(store, {
        items: exists
          ? store.items().map((item) => (item.id === status.id ? status : item))
          : [status, ...store.items()],
      });
    };

    const setBusy = (id: string, busy: boolean): void => {
      const rest = store.busyIds().filter((candidate) => candidate !== id);
      patchState(store, { busyIds: busy ? [...rest, id] : rest });
    };

    const notify = (kind: 'success' | 'error', text: string): void => {
      if (text !== '') {
        message[kind](text);
      }
    };

    const stopPoller = (id: string): void => {
      pollers.get(id)?.unsubscribe();
      pollers.delete(id);
    };

    const poll = (id: string): void => {
      stopPoller(id);
      pollers.set(
        id,
        timer(pollIntervalMs, pollIntervalMs)
          .pipe(
            switchMap(() => api.getAdminEnvironment(id)),
            tap((status) => replace(status)),
            takeWhile((status) => status.status === 'provisioning', true),
          )
          .subscribe({
            complete: () => stopPoller(id),
            error: () => stopPoller(id),
          }),
      );
    };

    return {
      async load(): Promise<void> {
        patchState(store, { loading: true, failed: false });
        try {
          const items = await firstValueFrom(api.listEnvironments(locale()));
          for (const item of items) {
            demo.addTexts(item.texts);
          }
          patchState(store, { items, loading: false });
          for (const item of items) {
            if (item.status === 'provisioning') {
              poll(item.id);
            }
          }
        } catch (err) {
          patchState(store, { loading: false, failed: true, error: problemDetail(err) });
        }
      },

      /** Creates a masked clone of the active tenant and follows its provisioning. */
      async clone(request: CloneSandboxRequest): Promise<boolean> {
        patchState(store, { cloning: true, error: null });
        try {
          const created = await firstValueFrom(api.cloneEnvironment(request));
          replace(created);
          patchState(store, { cloning: false });
          notify('success', demo.t('admin.cloned_success'));
          if (created.status === 'provisioning') {
            poll(created.id);
          }
          return true;
        } catch (err) {
          const detail = problemDetail(err);
          patchState(store, { cloning: false, error: detail });
          notify('error', demo.t('admin.clone_error') || detail || '');
          return false;
        }
      },

      async reset(id: string): Promise<boolean> {
        setBusy(id, true);
        try {
          replace(await firstValueFrom(api.resetEnvironment(id)));
          notify('success', demo.t('admin.reset_success'));
          return true;
        } catch (err) {
          notify('error', problemDetail(err) ?? demo.t('reset.error'));
          return false;
        } finally {
          setBusy(id, false);
        }
      },

      async purge(id: string): Promise<boolean> {
        setBusy(id, true);
        try {
          await firstValueFrom(api.purgeEnvironment(id));
          stopPoller(id);
          patchState(store, { items: store.items().filter((item) => item.id !== id) });
          notify('success', demo.t('admin.purged_success'));
          return true;
        } catch (err) {
          notify('error', problemDetail(err) ?? '');
          return false;
        } finally {
          setBusy(id, false);
        }
      },

      /** Works in the sandbox: the tenant of the session (`X-Tenant-Id`) becomes the sandbox tenant. */
      async open(item: SandboxStatus): Promise<boolean> {
        if (item.status !== 'ready') {
          return false;
        }
        setBusy(item.id, true);
        try {
          await firstValueFrom(authApi.switchTenant({ tenant_id: item.sandbox_tenant_id }));
          try {
            const profile = await firstValueFrom(authApi.me());
            if (profile?.data) {
              authStore.updateProfile(profile.data);
            }
          } catch {
            // The membership list is refreshed by the next profile load.
          }
          authStore.switchTenant(item.sandbox_tenant_id);
          await demo.refreshCurrent();
          await router.navigateByUrl(DEMO_LANDING_URL);
          return true;
        } catch (err) {
          notify('error', problemDetail(err) ?? '');
          return false;
        } finally {
          setBusy(item.id, false);
        }
      },

      stopPolling(): void {
        for (const id of [...pollers.keys()]) {
          stopPoller(id);
        }
      },
    };
  }),
  withHooks({
    onDestroy(store) {
      store.stopPolling();
    },
  }),
);
