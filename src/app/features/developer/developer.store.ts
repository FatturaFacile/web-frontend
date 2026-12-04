import { computed, inject } from '@angular/core';
import { patchState, signalStore, withComputed, withMethods, withState } from '@ngrx/signals';
import { firstValueFrom } from 'rxjs';
import { ApiKeyIssued, ApiKeyRecord, ApiKeyRequest, ApiKeyScopesInfo, DeveloperApiService, OpenApiDocument } from '@core';
import { apiErrorMessage } from '../receivables/receivables.util';
import { ExplorerOperation, filterOperations, groupOperations, listOperations } from './openapi.util';

export interface DeveloperState {
  keys: ApiKeyRecord[];
  scopesInfo: ApiKeyScopesInfo | null;
  /** Key just created or rotated: the only place its token exists. */
  issued: ApiKeyIssued | null;
  document: OpenApiDocument | null;
  search: string;
  tag: string | null;
  loadingKeys: boolean;
  loadingDocument: boolean;
  saving: boolean;
  /** A translation key or the message sent by the API. */
  error: string | null;
  /** Set when the specification could not be loaded (not generated yet, or no permission). */
  documentError: string | null;
}

const initialState: DeveloperState = {
  keys: [],
  scopesInfo: null,
  issued: null,
  document: null,
  search: '',
  tag: null,
  loadingKeys: false,
  loadingDocument: false,
  saving: false,
  error: null,
  documentError: null,
};

/** State of the developer portal: API keys with their limits, and the OpenAPI document with the explorer filters. */
export const DeveloperStore = signalStore(
  withState(initialState),
  withComputed((store) => {
    const operations = computed<ExplorerOperation[]>(() => {
      const document = store.document();
      return document ? listOperations(document) : [];
    });
    const filtered = computed(() => filterOperations(operations(), store.search(), store.tag()));
    return {
      operations,
      filtered,
      groups: computed(() => {
        const document = store.document();
        return document ? groupOperations(document, filtered()) : [];
      }),
      tags: computed(() => [...new Set(operations().map((o) => o.tag))]),
      activeKeys: computed(() => store.keys().filter((k) => k.revoked_at === null)),
    };
  }),
  withMethods((store, api = inject(DeveloperApiService)) => {
    const reloadKeys = async (): Promise<void> => {
      const response = await firstValueFrom(api.listKeys());
      patchState(store, { keys: response.data });
    };

    const saving = async (action: () => Promise<void>): Promise<boolean> => {
      patchState(store, { saving: true, error: null });
      try {
        await action();
        return true;
      } catch (error) {
        patchState(store, { error: apiErrorMessage(error) ?? 'DEV.LOAD_ERROR' });
        return false;
      } finally {
        patchState(store, { saving: false });
      }
    };

    return {
      async loadKeys(): Promise<boolean> {
        patchState(store, { loadingKeys: true, error: null });
        try {
          const [keys, scopes] = await Promise.all([firstValueFrom(api.listKeys()), firstValueFrom(api.getScopes())]);
          patchState(store, { keys: keys.data, scopesInfo: scopes.data });
          return true;
        } catch (error) {
          patchState(store, { error: apiErrorMessage(error) ?? 'DEV.LOAD_ERROR' });
          return false;
        } finally {
          patchState(store, { loadingKeys: false });
        }
      },

      async loadDocument(): Promise<boolean> {
        patchState(store, { loadingDocument: true, documentError: null });
        try {
          patchState(store, { document: await firstValueFrom(api.getOpenApiDocument()) });
          return true;
        } catch (error) {
          patchState(store, { documentError: apiErrorMessage(error) ?? 'DEV.DOC_LOAD_ERROR' });
          return false;
        } finally {
          patchState(store, { loadingDocument: false });
        }
      },

      createKey: (payload: ApiKeyRequest): Promise<boolean> =>
        saving(async () => {
          const response = await firstValueFrom(api.createKey(payload));
          patchState(store, { issued: response.data });
          await reloadKeys();
        }),

      rotateKey: (id: string): Promise<boolean> =>
        saving(async () => {
          const response = await firstValueFrom(api.rotateKey(id));
          patchState(store, { issued: response.data });
          await reloadKeys();
        }),

      revokeKey: (id: string): Promise<boolean> =>
        saving(async () => {
          await firstValueFrom(api.revokeKey(id));
          await reloadKeys();
        }),

      /** Forgets the token: it cannot be shown again. */
      dismissIssued(): void {
        patchState(store, { issued: null });
      },

      setSearch(search: string): void {
        patchState(store, { search });
      },

      setTag(tag: string | null): void {
        patchState(store, { tag });
      },
    };
  }),
);
