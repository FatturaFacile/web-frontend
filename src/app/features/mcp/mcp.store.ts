import { HttpErrorResponse } from '@angular/common/http';
import { inject } from '@angular/core';
import { patchState, signalStore, withMethods, withState } from '@ngrx/signals';
import { firstValueFrom } from 'rxjs';
import {
  LaravelPaginationMeta,
  McpApiService,
  McpCatalog,
  McpConnection,
  McpConnectionRequest,
  McpIssuedConnection,
  McpToolCall,
  McpToolCallFilters,
} from '@core';

export interface McpState {
  connections: McpConnection[];
  catalog: McpCatalog | null;
  calls: McpToolCall[];
  callsMeta: LaravelPaginationMeta | null;
  callsFilters: McpToolCallFilters;
  /** Connection just created or rotated: the only place the token and the snippets exist. */
  issued: McpIssuedConnection | null;
  loading: boolean;
  loadingCalls: boolean;
  saving: boolean;
  /** A translation key or the message sent by the API. */
  error: string | null;
}

const PAGE_SIZE = 20;

const initialState: McpState = {
  connections: [],
  catalog: null,
  calls: [],
  callsMeta: null,
  callsFilters: { per_page: PAGE_SIZE, page: 1 },
  issued: null,
  loading: false,
  loadingCalls: false,
  saving: false,
  error: null,
};

/** The message the API sent for a failed call (validation error first), or null when it sent none. */
export function mcpErrorMessage(error: unknown): string | null {
  if (!(error instanceof HttpErrorResponse)) {
    return null;
  }
  const body = error.error as { message?: string; detail?: string; errors?: Record<string, string[]> } | null;
  const first = body?.errors ? Object.values(body.errors).flat()[0] : undefined;
  return first ?? body?.detail ?? body?.message ?? null;
}

/** State of the MCP connections page: connections, catalogue, the one-time issued token and the audit log. */
export const McpStore = signalStore(
  withState(initialState),
  withMethods((store, api = inject(McpApiService)) => {
    type Flag = 'saving' | 'loading' | 'loadingCalls';
    const setFlag = (flag: Flag, value: boolean): void => {
      if (flag === 'saving') {
        patchState(store, { saving: value });
      } else if (flag === 'loading') {
        patchState(store, { loading: value });
      } else {
        patchState(store, { loadingCalls: value });
      }
    };

    const run = async (action: () => Promise<void>, flag: Flag): Promise<boolean> => {
      setFlag(flag, true);
      patchState(store, { error: null });
      try {
        await action();
        return true;
      } catch (error) {
        patchState(store, { error: mcpErrorMessage(error) ?? 'MCP.LOAD_ERROR' });
        return false;
      } finally {
        setFlag(flag, false);
      }
    };

    const loadCalls = async (filters: McpToolCallFilters): Promise<boolean> => {
      patchState(store, { callsFilters: filters });
      return run(async () => {
        const response = await firstValueFrom(api.listToolCalls(filters));
        patchState(store, { calls: response.data, callsMeta: response.meta });
      }, 'loadingCalls');
    };

    const reloadConnections = async (): Promise<void> => {
      const response = await firstValueFrom(api.listConnections());
      patchState(store, { connections: response.data });
    };

    return {
      async load(): Promise<boolean> {
        return run(async () => {
          const [connections, catalog] = await Promise.all([
            firstValueFrom(api.listConnections()),
            firstValueFrom(api.getCatalog()),
          ]);
          patchState(store, { connections: connections.data, catalog: catalog.data });
        }, 'loading');
      },

      loadCalls: (filters: McpToolCallFilters = store.callsFilters()): Promise<boolean> => loadCalls(filters),

      setCallsFilter: (patch: Partial<McpToolCallFilters>): Promise<boolean> =>
        loadCalls({ ...store.callsFilters(), ...patch, page: 1 }),

      setCallsPage: (page: number): Promise<boolean> => loadCalls({ ...store.callsFilters(), page }),

      async create(payload: McpConnectionRequest): Promise<boolean> {
        return run(async () => {
          const response = await firstValueFrom(api.createConnection(payload));
          patchState(store, { issued: response.data });
          await reloadConnections();
        }, 'saving');
      },

      async update(id: string, payload: McpConnectionRequest): Promise<boolean> {
        return run(async () => {
          await firstValueFrom(api.updateConnection(id, payload));
          await reloadConnections();
        }, 'saving');
      },

      async rotate(id: string): Promise<boolean> {
        return run(async () => {
          const response = await firstValueFrom(api.rotateConnection(id));
          patchState(store, { issued: response.data });
          await reloadConnections();
        }, 'saving');
      },

      async revoke(id: string): Promise<boolean> {
        return run(async () => {
          await firstValueFrom(api.revokeConnection(id));
          await reloadConnections();
        }, 'saving');
      },

      /** Forgets the token: it cannot be shown again. */
      dismissIssued(): void {
        patchState(store, { issued: null });
      },
    };
  }),
);
