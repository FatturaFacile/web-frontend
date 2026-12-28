import { HttpErrorResponse } from '@angular/common/http';
import { inject } from '@angular/core';
import { patchState, signalStore, withHooks, withMethods, withState } from '@ngrx/signals';
import { firstValueFrom } from 'rxjs';
import { ToolDraftsApiService } from '@core/api/tool-drafts-api.service';
import {
  DraftToolId,
  TOOL_DRAFT_PAYLOAD_MAX_BYTES,
  TOOL_DRAFT_TITLE_MAX_LENGTH,
  ToolDraft,
  ToolDraftInput,
  ToolDraftSummary,
} from '@core/models/tool-draft.model';

/** How long the input must rest before the open draft is saved. */
export const TOOL_DRAFT_AUTOSAVE_DELAY_MS = 1500;
export const TOOL_DRAFTS_PAGE_SIZE = 20;

export interface ToolDraftsState {
  tool: DraftToolId | null;
  items: ToolDraftSummary[];
  total: number;
  page: number;
  /** The open draft as last read from or stored by the API. */
  current: ToolDraft | null;
  /** Grows when the form must be refilled from `current`: a draft was opened, reloaded or closed. */
  revision: number;
  loading: boolean;
  opening: boolean;
  saving: boolean;
  /** The open draft has changes the API does not have yet. */
  unsaved: boolean;
  /** The draft was changed elsewhere: nothing is saved until it is reloaded, closed or copied. */
  conflict: boolean;
  /** A translation key or the message sent by the API. */
  error: string | null;
}

const initialState: ToolDraftsState = {
  tool: null,
  items: [],
  total: 0,
  page: 1,
  current: null,
  revision: 0,
  loading: false,
  opening: false,
  saving: false,
  unsaved: false,
  conflict: false,
  error: null,
};

/** The message the API sent for a failed call (validation error first), or the fallback key. */
export function draftErrorMessage(error: unknown, fallbackKey: string): string {
  if (!(error instanceof HttpErrorResponse)) {
    return fallbackKey;
  }
  const body = error.error as {
    message?: string;
    detail?: string;
    errors?: Record<string, string[]>;
  } | null;
  const first = body?.errors ? Object.values(body.errors).flat()[0] : undefined;
  return first ?? body?.detail ?? body?.message ?? fallbackKey;
}

/** The translation key of the reason the API would refuse the draft, or null. */
function refusalKey(input: ToolDraftInput): string | null {
  const title = input.title.trim();
  if (title === '' || title.length > TOOL_DRAFT_TITLE_MAX_LENGTH) {
    return 'TOOLS.COMMON.DRAFT_TITLE_INVALID';
  }
  const bytes = new TextEncoder().encode(JSON.stringify(input.payload)).length;
  return bytes > TOOL_DRAFT_PAYLOAD_MAX_BYTES ? 'TOOLS.COMMON.DRAFT_TOO_LARGE' : null;
}

function summaryOf({ payload: _payload, ...summary }: ToolDraft): ToolDraftSummary {
  return summary;
}

/**
 * The drafts of one tool: list, open, create, autosave and delete. Provide it on the tool component, call
 * `setTool` once, then report every change of the form to `edit`. Saves never overlap, so each one carries the
 * lock version returned by the previous one.
 */
export const ToolDraftsStore = signalStore(
  withState(initialState),
  withMethods((store, api = inject(ToolDraftsApiService)) => {
    /** The latest change not sent yet. */
    let pending: ToolDraftInput | null = null;
    let timer: ReturnType<typeof setTimeout> | null = null;
    /** The write on its way, resolving with its success. */
    let running: Promise<boolean> | null = null;
    /** Grows whenever another draft becomes the open one, to ignore late answers about the previous one. */
    let session = 0;
    let listRequest = 0;
    let openRequest = 0;
    let creating = false;
    let removingId: string | null = null;

    const cancelTimer = (): void => {
      if (timer !== null) {
        clearTimeout(timer);
        timer = null;
      }
    };

    const update = async (
      tool: DraftToolId,
      current: ToolDraft,
      input: ToolDraftInput,
    ): Promise<boolean> => {
      const started = session;
      patchState(store, { saving: true, error: null });
      try {
        const response = await firstValueFrom(
          api.update(tool, current.id, { ...input, lock_version: current.lock_version }),
        );
        if (started === session) {
          patchState(store, {
            current: response.data,
            items: store
              .items()
              .map((item) => (item.id === current.id ? summaryOf(response.data) : item)),
            unsaved: pending !== null,
          });
        }
        return true;
      } catch (error) {
        if (started === session) {
          pending ??= input;
          const status = error instanceof HttpErrorResponse ? error.status : 0;
          const conflict = status === 409 || status === 412;
          patchState(store, {
            unsaved: true,
            conflict,
            error: conflict
              ? 'TOOLS.COMMON.DRAFT_CONFLICT'
              : draftErrorMessage(error, 'TOOLS.COMMON.DRAFT_SAVE_ERROR'),
          });
        }
        return false;
      } finally {
        patchState(store, { saving: false });
      }
    };

    /** Saves the pending change now, after the write on its way; true when nothing is left to save. */
    const flush = async (): Promise<boolean> => {
      cancelTimer();
      while (running !== null) {
        const waitingIn = session;
        if (!(await running) && waitingIn === session) {
          return false;
        }
      }
      const tool = store.tool();
      const current = store.current();
      const input = pending;
      if (tool === null || current === null || input === null) {
        return true;
      }
      if (store.conflict() || current.id === removingId) {
        return false;
      }
      const refusal = refusalKey(input);
      if (refusal !== null) {
        patchState(store, { error: refusal });
        return false;
      }
      pending = null;
      running = update(tool, current, input).finally(() => (running = null));
      return running;
    };

    const schedule = (): void => {
      cancelTimer();
      timer = setTimeout(() => void flush(), TOOL_DRAFT_AUTOSAVE_DELAY_MS);
    };

    const post = async (tool: DraftToolId, input: ToolDraftInput): Promise<boolean> => {
      // After a conflict the unsaved change belongs to the copy, which `input` carries. Otherwise whatever
      // is pending was typed after `input` and is saved into the new draft.
      const superseded = store.conflict() ? pending : null;
      if (store.conflict()) {
        pending = null;
      }
      patchState(store, { saving: true, error: null });
      try {
        const response = await firstValueFrom(api.create(tool, input));
        session++;
        patchState(store, {
          current: response.data,
          items: [summaryOf(response.data), ...store.items()],
          total: store.total() + 1,
          conflict: false,
          unsaved: pending !== null,
        });
        if (pending !== null && timer === null) {
          schedule();
        }
        return true;
      } catch (error) {
        pending ??= superseded;
        patchState(store, {
          unsaved: store.current() !== null && pending !== null,
          error: draftErrorMessage(error, 'TOOLS.COMMON.DRAFT_SAVE_ERROR'),
        });
        return false;
      } finally {
        patchState(store, { saving: false });
      }
    };

    const read = async (tool: DraftToolId, id: string): Promise<boolean> => {
      const request = ++openRequest;
      patchState(store, { opening: true, error: null });
      try {
        const response = await firstValueFrom(api.get(tool, id));
        if (request !== openRequest) {
          return false;
        }
        session++;
        cancelTimer();
        pending = null;
        patchState(store, {
          current: response.data,
          revision: store.revision() + 1,
          conflict: false,
          unsaved: false,
        });
        return true;
      } catch (error) {
        if (request === openRequest) {
          patchState(store, {
            error: draftErrorMessage(error, 'TOOLS.COMMON.DRAFT_LOAD_ERROR'),
          });
        }
        return false;
      } finally {
        if (request === openRequest) {
          patchState(store, { opening: false });
        }
      }
    };

    /** Leaves the open draft and drops its unsaved changes; call `flush` first to keep them. */
    const close = (): void => {
      cancelTimer();
      pending = null;
      session++;
      openRequest++;
      patchState(store, {
        current: null,
        revision: store.revision() + 1,
        opening: false,
        unsaved: false,
        conflict: false,
        error: null,
      });
    };

    return {
      flush,
      close,

      setTool: (tool: DraftToolId): void => {
        if (tool === store.tool()) {
          return;
        }
        close();
        listRequest++;
        patchState(store, { tool, items: [], total: 0, page: 1, loading: false });
      },

      list: async (page = 1): Promise<boolean> => {
        const tool = store.tool();
        if (tool === null) {
          return false;
        }
        const request = ++listRequest;
        patchState(store, { loading: true, error: null });
        try {
          const response = await firstValueFrom(
            api.list(tool, { page, per_page: TOOL_DRAFTS_PAGE_SIZE }),
          );
          if (request !== listRequest) {
            return false;
          }
          patchState(store, {
            items: response.data,
            total: response.meta.total,
            page: response.meta.current_page,
          });
          return true;
        } catch (error) {
          if (request === listRequest) {
            patchState(store, {
              error: draftErrorMessage(error, 'TOOLS.COMMON.DRAFT_LOAD_ERROR'),
            });
          }
          return false;
        } finally {
          if (request === listRequest) {
            patchState(store, { loading: false });
          }
        }
      },

      /** Saves the open draft, then opens another; false (and nothing changes) when the save fails. */
      open: async (id: string): Promise<boolean> => {
        const tool = store.tool();
        if (tool === null || !(await flush())) {
          return false;
        }
        return read(tool, id);
      },

      /** Reads the open draft again and drops the local changes: the way out of a conflict. */
      reload: async (): Promise<boolean> => {
        const tool = store.tool();
        const current = store.current();
        if (tool === null || current === null) {
          return false;
        }
        cancelTimer();
        const done = await read(tool, current.id);
        if (!done && pending !== null && !store.conflict()) {
          schedule();
        }
        return done;
      },

      /**
       * Stores a new draft and makes it the open one; the form already holds its content, so `revision` does
       * not change. After a conflict this keeps the local version as a copy.
       */
      create: async (input: ToolDraftInput): Promise<boolean> => {
        const tool = store.tool();
        if (tool === null || creating) {
          return false;
        }
        const refusal = refusalKey(input);
        if (refusal !== null) {
          patchState(store, { error: refusal });
          return false;
        }
        creating = true;
        try {
          if (!store.conflict() && !(await flush())) {
            return false;
          }
          running = post(tool, input).finally(() => (running = null));
          return await running;
        } finally {
          creating = false;
        }
      },

      /** Reports a change of the form; the open draft is saved once the input rests. */
      edit: (input: ToolDraftInput): void => {
        if (store.current() === null && !creating) {
          return;
        }
        pending = input;
        patchState(store, { unsaved: true });
        if (!store.conflict()) {
          schedule();
        }
      },

      remove: async (id: string): Promise<boolean> => {
        const tool = store.tool();
        if (tool === null) {
          return false;
        }
        removingId = id;
        try {
          if (store.current()?.id === id) {
            cancelTimer();
            await running;
          }
          await firstValueFrom(api.delete(tool, id));
        } catch (error) {
          patchState(store, {
            error: draftErrorMessage(error, 'TOOLS.COMMON.DRAFT_DELETE_ERROR'),
          });
          if (pending !== null && !store.conflict()) {
            schedule();
          }
          return false;
        } finally {
          removingId = null;
        }
        if (store.current()?.id === id) {
          close();
        }
        patchState(store, {
          items: store.items().filter((item) => item.id !== id),
          total: Math.max(0, store.total() - 1),
        });
        return true;
      },
    };
  }),
  withHooks({
    onDestroy(store) {
      void store.flush();
    },
  }),
);
