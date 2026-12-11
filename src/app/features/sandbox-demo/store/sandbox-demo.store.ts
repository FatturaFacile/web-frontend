import { computed, inject, InjectionToken } from '@angular/core';
import { Router } from '@angular/router';
import { patchState, signalStore, withComputed, withHooks, withMethods, withState } from '@ngrx/signals';
import { NzMessageService } from 'ng-zorro-antd/message';
import { firstValueFrom, lastValueFrom, Subject, switchMap, takeUntil, takeWhile, tap, timer } from 'rxjs';
import { AuthApiService } from '@core/api/auth-api.service';
import { AuthStore } from '@core/auth/auth.store';
import { purgeLegacyTokenKeys } from '@core/auth/token-storage.service';
import { I18nService } from '@core/i18n/i18n.service';
import { SandboxDemoApi } from '../data-access/sandbox-demo-api.service';
import {
  DemoCatalog,
  DemoEnvironmentCreated,
  DemoPersona,
  DemoTexts,
  isSandboxStatus,
  SandboxSessionResult,
  SandboxStatus,
} from '../models/sandbox-demo.models';
import {
  DemoTextParams,
  lookupText,
  problemDetail,
  SANDBOX_BANNER_COLLAPSED_KEY,
  secondsUntil,
  toDemoLocale,
} from '../sandbox-demo.util';

/** Milliseconds between two polls of the provisioning status. */
export const DEMO_POLL_INTERVAL_MS = new InjectionToken<number>('DEMO_POLL_INTERVAL_MS', {
  providedIn: 'root',
  factory: () => 1000,
});

/** Where a launched demo lands once the session is open. */
export const DEMO_LANDING_URL = '/dashboard';

export type LaunchPhase = 'idle' | 'creating' | 'provisioning' | 'signing_in' | 'failed';

export interface LaunchState {
  readonly phase: LaunchPhase;
  readonly blueprintCode: string | null;
  readonly environment: SandboxStatus | null;
  /** The text the API sent with a failure (problem detail or `failure_reason`), when there is one. */
  readonly error: string | null;
}

export type CurrentBusy = 'persona' | 'reset' | null;

interface SandboxDemoState {
  readonly catalog: DemoCatalog | null;
  readonly catalogLoading: boolean;
  readonly catalogFailed: boolean;
  readonly launch: LaunchState;
  readonly current: SandboxStatus | null;
  readonly currentChecked: boolean;
  readonly busy: CurrentBusy;
  /** Texts adopted from other payloads (the tenant sandbox list), consulted after the sandbox and catalog ones. */
  readonly extraTexts: DemoTexts;
  /** Wall clock in ms, ticked once per second while a sandbox that expires is current. */
  readonly now: number;
  readonly collapsed: boolean;
  /** Bumped after a persona switch or a reset so stores and pages can reload their data. */
  readonly dataVersion: number;
}

const IDLE_LAUNCH: LaunchState = { phase: 'idle', blueprintCode: null, environment: null, error: null };

/** The status of a freshly created environment without its access token, which must not sit in the state. */
function withoutToken(created: DemoEnvironmentCreated): SandboxStatus {
  const copy: { -readonly [K in keyof DemoEnvironmentCreated]?: DemoEnvironmentCreated[K] } = { ...created };
  delete copy.access_token;
  return copy as SandboxStatus;
}

function readCollapsed(): boolean {
  try {
    return typeof window !== 'undefined' && window.sessionStorage?.getItem(SANDBOX_BANNER_COLLAPSED_KEY) === '1';
  } catch {
    return false;
  }
}

function writeCollapsed(collapsed: boolean): void {
  try {
    window.sessionStorage?.setItem(SANDBOX_BANNER_COLLAPSED_KEY, collapsed ? '1' : '0');
  } catch {
    // Storage disabled: the choice lasts until the page is reloaded.
  }
}

/**
 * State of the demo launcher (catalog, provisioning progress, session opening) and of the sandbox the signed-in user
 * works in (banner, persona switch, reset). Every user-visible text comes from the API payloads and is read with `t`.
 */
export const SandboxDemoStore = signalStore(
  { providedIn: 'root' },
  withState<SandboxDemoState>(() => ({
    catalog: null,
    catalogLoading: false,
    catalogFailed: false,
    launch: IDLE_LAUNCH,
    current: null,
    currentChecked: false,
    busy: null,
    extraTexts: {},
    now: Date.now(),
    collapsed: readCollapsed(),
    dataVersion: 0,
  })),
  withComputed((store) => {
    const personas = computed<readonly DemoPersona[]>(() => store.current()?.personas ?? []);
    const remainingSeconds = computed<number | null>(() => {
      const current = store.current();
      if (!current) {
        return null;
      }
      return secondsUntil(current.expires_at, store.now());
    });
    return {
      isSandbox: computed(() => store.current() !== null),
      personas,
      activePersona: computed<DemoPersona | null>(() => {
        const code = store.current()?.active_persona;
        return personas().find((persona) => persona.code === code) ?? null;
      }),
      remainingSeconds,
      expired: computed(() => remainingSeconds() === 0),
      sinkholeActive: computed(() => store.current()?.sinkhole.active ?? false),
      sinkholeCount: computed(() => store.current()?.sinkhole.intercepted_count ?? 0),
      blueprints: computed(() => store.catalog()?.blueprints ?? []),
      ttlHours: computed(() => store.catalog()?.ttl_hours ?? 24),
      launching: computed(() => store.launch().phase !== 'idle' && store.launch().phase !== 'failed'),
      progressPercent: computed(() => {
        const launch = store.launch();
        if (launch.phase === 'creating') {
          return 0;
        }
        if (launch.phase === 'signing_in') {
          return 100;
        }
        return Math.min(100, Math.max(0, launch.environment?.progress_percent ?? 0));
      }),
      progressStep: computed(() => store.launch().environment?.progress_step ?? null),
    };
  }),
  withMethods((store) => {
    const api = inject(SandboxDemoApi);
    const authApi = inject(AuthApiService);
    const authStore = inject(AuthStore);
    const i18n = inject(I18nService);
    const router = inject(Router);
    const message = inject(NzMessageService);
    const pollIntervalMs = inject(DEMO_POLL_INTERVAL_MS);

    const stopPoll$ = new Subject<void>();
    let clock: ReturnType<typeof setInterval> | null = null;
    let accessToken: string | null = null;
    let launchSeq = 0;

    const locale = (): ReturnType<typeof toDemoLocale> => toDemoLocale(i18n.currentLanguage());

    const stopClock = (): void => {
      if (clock !== null) {
        clearInterval(clock);
        clock = null;
      }
    };

    const syncClock = (current: SandboxStatus | null): void => {
      if (current?.expires_at) {
        patchState(store, { now: Date.now() });
        if (clock === null) {
          clock = setInterval(() => patchState(store, { now: Date.now() }), 1000);
        }
      } else {
        stopClock();
      }
    };

    const setCurrent = (current: SandboxStatus | null): void => {
      patchState(store, { current, currentChecked: true });
      syncClock(current);
    };

    const stopPolling = (): void => {
      stopPoll$.next();
    };

    /** Hydrates the app session exactly like a successful password login. */
    const applySession = (result: SandboxSessionResult): void => {
      purgeLegacyTokenKeys();
      const activeTenantId = result.active_tenant?.id ?? result.tenant_id;
      authStore.login(activeTenantId ?? undefined, result.user ?? null);
      if (result.two_factor_setup_required) {
        authStore.setTwoFactorSetupRequired(true);
      }
    };

    /** Loads the full profile (roles and permissions of the persona) so the menu and the guards follow the switch. */
    const refreshProfile = async (): Promise<void> => {
      try {
        const profile = await firstValueFrom(authApi.me());
        if (profile?.data) {
          authStore.updateProfile(profile.data);
        }
      } catch {
        // The error interceptor handles an expired session; the login answer already holds the user.
      }
    };

    const reloadRoute = async (): Promise<void> => {
      const url = router.url;
      patchState(store, { dataVersion: store.dataVersion() + 1 });
      await router.navigateByUrl('/', { skipLocationChange: true });
      await router.navigateByUrl(url);
    };

    const fail = (error: string | null, environment: SandboxStatus | null = store.launch().environment): void => {
      stopPolling();
      patchState(store, {
        launch: { ...store.launch(), phase: 'failed', environment, error },
      });
    };

    const t = (key: string, params?: DemoTextParams): string =>
      lookupText(
        [store.current()?.texts, store.launch().environment?.texts, store.catalog()?.texts, store.extraTexts()],
        key,
        params,
      );

    const notify = (kind: 'success' | 'error', text: string): void => {
      if (text !== '') {
        message[kind](text);
      }
    };

    return {
      /** Text of the demo screens by `group.name` key, `{name}` placeholders filled; empty while the API texts are not loaded. */
      t,

      /** True once any API text is available, so screens can show a skeleton instead of words before that. */
      hasTexts(): boolean {
        return (
          Object.keys(store.catalog()?.texts ?? {}).length > 0 ||
          Object.keys(store.current()?.texts ?? {}).length > 0 ||
          Object.keys(store.extraTexts()).length > 0
        );
      },

      addTexts(texts: DemoTexts | null | undefined): void {
        if (texts && Object.keys(texts).length > 0) {
          patchState(store, { extraTexts: { ...store.extraTexts(), ...texts } });
        }
      },

      async loadCatalog(force = false): Promise<void> {
        if (store.catalogLoading() || (store.catalog() && !force)) {
          return;
        }
        patchState(store, { catalogLoading: true, catalogFailed: false });
        try {
          const catalog = await firstValueFrom(api.getCatalog(locale()));
          patchState(store, { catalog, catalogLoading: false });
        } catch {
          patchState(store, { catalogLoading: false, catalogFailed: true });
        }
      },

      /** The language changed: the catalog texts are served per locale. */
      invalidateCatalog(): void {
        patchState(store, { catalog: null });
      },

      /** Provisions the demo of a blueprint, waits for it, opens the session and enters the app. */
      async startLaunch(blueprintCode: string, personaCode?: string): Promise<void> {
        stopPolling();
        const seq = ++launchSeq;
        accessToken = null;
        patchState(store, {
          launch: { phase: 'creating', blueprintCode, environment: null, error: null },
        });

        let created: DemoEnvironmentCreated;
        try {
          created = await firstValueFrom(api.createEnvironment(blueprintCode, locale()));
        } catch (err) {
          if (seq === launchSeq) {
            fail(problemDetail(err), null);
          }
          return;
        }
        if (seq !== launchSeq) {
          return;
        }
        accessToken = created.access_token;
        const environment = withoutToken(created);
        patchState(store, { launch: { phase: 'provisioning', blueprintCode, environment, error: null } });

        let finalStatus: SandboxStatus | null = environment;
        if (environment.status === 'provisioning') {
          try {
            finalStatus = await lastValueFrom(
              timer(pollIntervalMs, pollIntervalMs).pipe(
                switchMap(() => api.getEnvironment(environment.id, created.access_token, locale())),
                tap((status) => {
                  if (seq === launchSeq) {
                    patchState(store, { launch: { phase: 'provisioning', blueprintCode, environment: status, error: null } });
                  }
                }),
                takeWhile((status) => status.status === 'provisioning', true),
                takeUntil(stopPoll$),
              ),
              { defaultValue: null },
            );
          } catch (err) {
            if (seq === launchSeq) {
              fail(problemDetail(err));
            }
            return;
          }
        }

        if (seq !== launchSeq || finalStatus === null) {
          return;
        }
        if (finalStatus.status === 'provisioning') {
          return;
        }
        if (finalStatus.status !== 'ready') {
          fail(finalStatus.failure_reason);
          return;
        }

        patchState(store, { launch: { ...store.launch(), phase: 'signing_in' } });
        try {
          const session = await firstValueFrom(api.startSession(finalStatus.id, created.access_token, personaCode));
          if (seq !== launchSeq) {
            return;
          }
          applySession(session);
          setCurrent(session.sandbox ?? finalStatus);
          accessToken = null;
          patchState(store, { launch: IDLE_LAUNCH });
          await router.navigateByUrl(DEMO_LANDING_URL);
        } catch (err) {
          if (seq === launchSeq) {
            fail(problemDetail(err), finalStatus);
          }
        }
      },

      /** Starts the failed launch again with the same blueprint. */
      async retryLaunch(personaCode?: string): Promise<void> {
        const code = store.launch().blueprintCode;
        if (code) {
          await this.startLaunch(code, personaCode);
        }
      },

      /** Abandons the launch in progress (drawer closed) and forgets the access token. */
      cancelLaunch(): void {
        launchSeq++;
        stopPolling();
        accessToken = null;
        patchState(store, { launch: IDLE_LAUNCH });
      },

      /** Asks `GET /sandbox/current`; called after login, tenant switch and app start. Failures leave the app as it is. */
      async refreshCurrent(): Promise<void> {
        try {
          const answer = await firstValueFrom(api.getCurrent(locale()));
          setCurrent(isSandboxStatus(answer) ? answer : null);
        } catch {
          patchState(store, { currentChecked: true });
        }
      },

      clearCurrent(): void {
        setCurrent(null);
        patchState(store, { busy: null });
      },

      /** Same sandbox, another role: new user, permissions and menu without logout or reload. */
      async switchPersona(personaCode: string): Promise<boolean> {
        if (store.busy() !== null || personaCode === store.current()?.active_persona) {
          return false;
        }
        patchState(store, { busy: 'persona' });
        try {
          const result = await firstValueFrom(api.switchPersona(personaCode));
          applySession(result);
          const next = result.sandbox;
          if (next) {
            setCurrent(next);
          }
          await refreshProfile();
          const persona = store.personas().find((candidate) => candidate.code === personaCode);
          notify('success', t('banner.persona_switched', { persona: persona?.label ?? personaCode }));
          patchState(store, { busy: null });
          await reloadRoute();
          return true;
        } catch {
          patchState(store, { busy: null });
          notify('error', t('banner.persona_error'));
          return false;
        }
      },

      /** Restores the sandbox to its clean seed and reloads the data of the current route. */
      async reset(): Promise<boolean> {
        if (store.busy() !== null) {
          return false;
        }
        patchState(store, { busy: 'reset' });
        try {
          const status = await firstValueFrom(api.resetCurrent());
          setCurrent(status);
          notify('success', t('reset.success'));
          patchState(store, { busy: null });
          await reloadRoute();
          return true;
        } catch {
          patchState(store, { busy: null });
          notify('error', t('reset.error'));
          return false;
        }
      },

      toggleCollapsed(): void {
        const collapsed = !store.collapsed();
        patchState(store, { collapsed });
        writeCollapsed(collapsed);
      },

      /** Replaces the current sandbox status with a fresher payload (sink-hole drawer refresh). */
      adoptStatus(status: SandboxStatus): void {
        setCurrent(status);
      },

      /** The access token of the launch in progress, kept only in memory. */
      hasAccessToken(): boolean {
        return accessToken !== null;
      },

      stopTimers(): void {
        stopPolling();
        stopClock();
      },
    };
  }),
  withHooks({
    onDestroy(store) {
      store.stopTimers();
    },
  }),
);
