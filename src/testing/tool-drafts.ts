import { of } from 'rxjs';
import { vi } from 'vitest';
import type { ToolDraft } from '@core/models/tool-draft.model';

/** A stored draft with the given payload. */
export function toolDraft(id: string, payload: object = {}, lockVersion = 1): ToolDraft {
  return {
    id,
    tool: 'working-hours',
    title: id,
    schema_version: 1,
    lock_version: lockVersion,
    created_at: null,
    updated_at: null,
    payload: payload as Record<string, unknown>,
  };
}

/** The drafts API with no stored draft; every call succeeds. */
export function toolDraftsApiMock() {
  return {
    list: vi.fn(() => of({ data: [] as ToolDraft[], meta: { total: 0, current_page: 1 } })),
    get: vi.fn((_tool: string, id: string) => of({ data: toolDraft(id) })),
    create: vi.fn((_tool: string, body: { payload: object }) =>
      of({ data: toolDraft('new', body.payload) }),
    ),
    update: vi.fn((_tool: string, id: string, body: { payload: object; lock_version: number }) =>
      of({ data: toolDraft(id, body.payload, body.lock_version + 1) }),
    ),
    delete: vi.fn(() => of({})),
  };
}
