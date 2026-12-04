import { HttpClient } from '@angular/common/http';
import { DestroyRef, inject, InjectionToken, Service, signal } from '@angular/core';
import { firstValueFrom } from 'rxjs';
import { environment } from '@env';
import { getXsrfCookie } from '../../auth/csrf.utils';
import { I18nService } from '../i18n.service';
import type { TranslationRealtimeConfig, TranslationsUpdatedEvent } from './customizer.models';

/** The part of Laravel Echo this service uses; a double in the tests. */
export interface TranslationEchoLike {
  private(channel: string): {
    listen(event: string, callback: (payload: TranslationsUpdatedEvent) => void): unknown;
  };
  leave(channel: string): void;
  disconnect(): void;
}

/** Opens the WebSocket connection of the tenant channel. Replaced by a double in the tests. */
export type TranslationEchoFactory = (
  config: TranslationRealtimeConfig,
) => Promise<TranslationEchoLike>;

type ChannelAuthCallback = (
  error: Error | null,
  data: { auth: string; channel_data?: string; shared_secret?: string } | null,
) => void;

/** Connects to the Reverb server the way the notification centre does: the session cookie, the CSRF token and the tenant authorise the channel. */
export const defaultTranslationEchoFactory: TranslationEchoFactory = async (config) => {
  const [{ default: Echo }, { default: Pusher }] = await Promise.all([
    import('laravel-echo'),
    import('pusher-js'),
  ]);
  (window as unknown as { Pusher: unknown }).Pusher = Pusher;

  const origin = environment.apiBaseUrl.startsWith('http')
    ? new URL(environment.apiBaseUrl).origin
    : '';

  return new Echo({
    broadcaster: 'reverb',
    key: config.key ?? undefined,
    wsHost: config.host ?? undefined,
    wsPort: config.port ?? 80,
    wssPort: config.port ?? 443,
    forceTLS: config.scheme === 'https',
    enabledTransports: ['ws', 'wss'],
    authorizer: (channel: { name: string }) => ({
      authorize: (socketId: string, callback: ChannelAuthCallback): void => {
        const headers: Record<string, string> = {
          'Content-Type': 'application/json',
          Accept: 'application/json',
        };
        const xsrf = getXsrfCookie();
        if (xsrf) {
          headers['X-XSRF-TOKEN'] = xsrf;
        }
        const tenant = window.localStorage.getItem('ff_active_tenant_id');
        if (tenant) {
          headers['X-Tenant-Id'] = tenant;
        }
        fetch(`${origin}${config.auth_endpoint}`, {
          method: 'POST',
          credentials: 'include',
          headers,
          body: JSON.stringify({ socket_id: socketId, channel_name: channel.name }),
        })
          .then((response) =>
            response.ok ? response.json() : Promise.reject(new Error(`HTTP ${response.status}`)),
          )
          .then((data: { auth: string; channel_data?: string; shared_secret?: string }) =>
            callback(null, data),
          )
          .catch((error: unknown) =>
            callback(
              error instanceof Error ? error : new Error('Channel authorisation failed'),
              null,
            ),
          );
      },
    }),
  }) as unknown as TranslationEchoLike;
};

export const TRANSLATION_ECHO_FACTORY = new InjectionToken<TranslationEchoFactory>(
  'TRANSLATION_ECHO_FACTORY',
  {
    providedIn: 'root',
    factory: () => defaultTranslationEchoFactory,
  },
);

/**
 * Live translations: subscribes to the private channel `tenant.{tenantId}.translations` and, whenever an administrator saves or resets
 * a text (in this or in any other browser tab, WPF or mobile session), patches the dictionaries in memory so the open pages re-render
 * without a reload. When broadcasting is not configured or the connection cannot be opened, `connected` stays false and the next
 * page load revalidates the bundle by ETag as always.
 */
@Service()
export class TranslationLiveSyncService {
  private readonly http = inject(HttpClient);
  private readonly i18n = inject(I18nService);
  private readonly createEcho = inject(TRANSLATION_ECHO_FACTORY);

  private echo: TranslationEchoLike | null = null;
  private channel: string | null = null;
  private starting = false;

  /** True while the WebSocket is subscribed to the channel of the tenant. */
  readonly connected = signal(false);
  /** The latest event received from the server; null until the first one. */
  readonly lastEvent = signal<TranslationsUpdatedEvent | null>(null);

  constructor() {
    inject(DestroyRef).onDestroy(() => this.stop());
  }

  async start(): Promise<void> {
    if (this.echo !== null || this.starting) {
      return;
    }
    this.starting = true;
    try {
      const response = await firstValueFrom(
        this.http.get<{ data: TranslationRealtimeConfig }>(
          `${environment.apiBaseUrl}/i18n/realtime`,
        ),
      );
      const config = response.data;
      if (!config.enabled || config.key === null || config.host === null) {
        return;
      }
      const echo = await this.createEcho(config);
      this.echo = echo;
      this.channel = config.channel;
      echo.private(config.channel).listen(`.${config.event}`, (event) => this.handle(event));
      this.connected.set(true);
    } catch {
      // Live updates are an enhancement: any failure leaves the ETag revalidation of the next load in charge.
      this.connected.set(false);
    } finally {
      this.starting = false;
    }
  }

  /** An event of the channel: the dictionaries of the changed locales are patched in memory. */
  handle(event: TranslationsUpdatedEvent): void {
    this.lastEvent.set(event);
    void this.i18n.applyRemoteUpdate(event);
  }

  stop(): void {
    if (this.echo !== null && this.channel !== null) {
      this.echo.leave(this.channel);
    }
    this.echo?.disconnect();
    this.echo = null;
    this.channel = null;
    this.connected.set(false);
  }
}
