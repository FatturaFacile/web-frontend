import { HttpErrorResponse } from '@angular/common/http';
import { inject } from '@angular/core';
import { patchState, signalStore, withMethods, withState } from '@ngrx/signals';
import { firstValueFrom } from 'rxjs';
import { LaravelPaginationMeta, WebhookDeliveryParams, WebhookEndpointRequest, WebhooksApiService } from '@core';
import {
  asDelivery,
  asDeliveryDetail,
  asEndpoint,
  DeliveryStatus,
  IssuedSecret,
  WebhookCatalog,
  WebhookDelivery,
  WebhookDeliveryDetail,
  WebhookEndpoint,
} from './webhooks.types';

export interface WebhooksState {
  endpoints: WebhookEndpoint[];
  catalog: WebhookCatalog | null;
  deliveries: WebhookDelivery[];
  deliveriesMeta: LaravelPaginationMeta | null;
  filters: WebhookDeliveryParams;
  /** Detail (JSON sent and attempt log) of the deliveries opened so far, by id. */
  details: Record<string, WebhookDeliveryDetail>;
  /** Secret just issued (creation or rotation): the only place it exists. */
  issued: IssuedSecret | null;
  loading: boolean;
  loadingDeliveries: boolean;
  saving: boolean;
  /** A translation key or the message the API sent. */
  error: string | null;
}

const PAGE_SIZE = 20;

const initialState: WebhooksState = {
  endpoints: [],
  catalog: null,
  deliveries: [],
  deliveriesMeta: null,
  filters: { per_page: PAGE_SIZE, page: 1 },
  details: {},
  issued: null,
  loading: false,
  loadingDeliveries: false,
  saving: false,
  error: null,
};

/** The message the API sent for a failed call (validation error first), or null when it sent none. */
export function webhookErrorMessage(error: unknown): string | null {
  if (!(error instanceof HttpErrorResponse)) {
    return null;
  }
  const body = error.error as { message?: string; detail?: string; errors?: Record<string, string[]> } | null;
  const first = body?.errors ? Object.values(body.errors).flat()[0] : undefined;
  return first ?? body?.detail ?? body?.message ?? null;
}

/** State of the webhooks page: endpoints, event catalogue, delivery log with opened details, one-time secret. */
export const WebhooksStore = signalStore(
  withState(initialState),
  withMethods((store, api = inject(WebhooksApiService)) => {
    const guarded = async (action: () => Promise<void>, flag: 'loading' | 'loadingDeliveries' | 'saving'): Promise<boolean> => {
      const set = (value: boolean): void => {
        if (flag === 'loading') {
          patchState(store, { loading: value });
        } else if (flag === 'loadingDeliveries') {
          patchState(store, { loadingDeliveries: value });
        } else {
          patchState(store, { saving: value });
        }
      };
      set(true);
      patchState(store, { error: null });
      try {
        await action();
        return true;
      } catch (error) {
        patchState(store, { error: webhookErrorMessage(error) ?? 'WEBHOOKS.UI.LOAD_ERROR' });
        return false;
      } finally {
        set(false);
      }
    };

    const reloadEndpoints = async (): Promise<void> => {
      const response = await firstValueFrom(api.getEndpoints());
      patchState(store, { endpoints: response.data.map(asEndpoint) });
    };

    const loadDeliveries = (filters: WebhookDeliveryParams): Promise<boolean> => {
      patchState(store, { filters });
      return guarded(async () => {
        const response = await firstValueFrom(api.getDeliveries(filters));
        patchState(store, { deliveries: response.data.map(asDelivery), deliveriesMeta: response.meta });
      }, 'loadingDeliveries');
    };

    const issue = (endpointName: string, secret: unknown): void => {
      if (typeof secret === 'string') {
        patchState(store, { issued: { endpointName, secret } });
      }
    };

    return {
      load: (): Promise<boolean> =>
        guarded(async () => {
          const [endpoints, catalog] = await Promise.all([firstValueFrom(api.getEndpoints()), firstValueFrom(api.getEventCatalog())]);
          patchState(store, { endpoints: endpoints.data.map(asEndpoint), catalog: catalog.data as unknown as WebhookCatalog });
        }, 'loading'),

      save: (id: string | null, payload: WebhookEndpointRequest): Promise<boolean> =>
        guarded(async () => {
          if (id === null) {
            const response = await firstValueFrom(api.createEndpoint(payload));
            issue(payload.name, response.data['secret'] ?? response.data['signing_secret']);
          } else {
            await firstValueFrom(api.updateEndpoint(id, payload));
          }
          await reloadEndpoints();
        }, 'saving'),

      rotate: (endpoint: WebhookEndpoint): Promise<boolean> =>
        guarded(async () => {
          const response = await firstValueFrom(api.rotateEndpointSecret(endpoint.id));
          issue(endpoint.name, response.data['secret'] ?? response.data['signing_secret']);
          await reloadEndpoints();
        }, 'saving'),

      setEnabled: (endpoint: WebhookEndpoint, enabled: boolean): Promise<boolean> =>
        guarded(async () => {
          await firstValueFrom(enabled ? api.enableEndpoint(endpoint.id) : api.disableEndpoint(endpoint.id));
          await reloadEndpoints();
        }, 'saving'),

      test: (endpoint: WebhookEndpoint): Promise<boolean> =>
        guarded(async () => {
          await firstValueFrom(api.testEndpoint(endpoint.id));
        }, 'saving'),

      remove: (endpoint: WebhookEndpoint): Promise<boolean> =>
        guarded(async () => {
          await firstValueFrom(api.deleteEndpoint(endpoint.id));
          await reloadEndpoints();
        }, 'saving'),

      /** Forgets the secret: it cannot be shown again. */
      dismissIssued(): void {
        patchState(store, { issued: null });
      },

      loadDeliveries: (filters: WebhookDeliveryParams = store.filters()): Promise<boolean> => loadDeliveries(filters),

      setDeliveryFilter: (patch: { endpoint_id?: string; status?: DeliveryStatus; event_name?: string }): Promise<boolean> =>
        loadDeliveries({ ...store.filters(), ...patch, page: 1 }),

      setDeliveriesPage: (page: number): Promise<boolean> => loadDeliveries({ ...store.filters(), page }),

      /** Loads the JSON sent and the attempt log of a delivery (once). */
      async openDelivery(id: string): Promise<boolean> {
        if (store.details()[id]) {
          return true;
        }
        return guarded(async () => {
          const response = await firstValueFrom(api.getDelivery(id));
          patchState(store, { details: { ...store.details(), [id]: asDeliveryDetail(response.data) } });
        }, 'loadingDeliveries');
      },

      /** Queues the delivery again and refreshes its row and detail. */
      redeliver: (id: string): Promise<boolean> =>
        guarded(async () => {
          await firstValueFrom(api.redeliver(id));
          const { [id]: _stale, ...details } = store.details();
          patchState(store, { details });
          const response = await firstValueFrom(api.getDeliveries(store.filters()));
          patchState(store, { deliveries: response.data.map(asDelivery), deliveriesMeta: response.meta });
        }, 'saving'),
    };
  }),
);
