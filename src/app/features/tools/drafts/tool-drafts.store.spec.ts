import { HttpErrorResponse } from '@angular/common/http';
import { TestBed } from '@angular/core/testing';
import { Observable, of, Subject, throwError } from 'rxjs';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ToolDraftsApiService } from '@core/api/tool-drafts-api.service';
import { ToolDraft, ToolDraftInput } from '@core/models/tool-draft.model';
import {
  draftErrorMessage,
  TOOL_DRAFT_AUTOSAVE_DELAY_MS,
  ToolDraftsStore,
} from './tool-drafts.store';

const draft = (id: string, lockVersion = 1, title = id): ToolDraft => ({
  id,
  tool: 'quote',
  title,
  schema_version: 1,
  lock_version: lockVersion,
  created_at: '2026-01-01T00:00:00Z',
  updated_at: '2026-01-01T00:00:00Z',
  payload: { title },
});

const input = (title: string): ToolDraftInput => ({
  title,
  schema_version: 1,
  payload: { title },
});

const failure = (status: number, body: unknown = null) =>
  throwError(() => new HttpErrorResponse({ status, error: body }));

describe('ToolDraftsStore', () => {
  let api: Record<'list' | 'get' | 'create' | 'update' | 'delete', ReturnType<typeof vi.fn>>;
  let store: InstanceType<typeof ToolDraftsStore>;

  /** Lets the debounce elapse and the resulting requests settle. */
  const rest = () => vi.advanceTimersByTimeAsync(TOOL_DRAFT_AUTOSAVE_DELAY_MS);

  const openDraft = async (id = 'd1'): Promise<void> => {
    await store.open(id);
  };

  beforeEach(() => {
    vi.useFakeTimers();
    api = {
      list: vi.fn(() =>
        of({ data: [draft('d1'), draft('d2')], meta: { total: 7, current_page: 1 } }),
      ),
      get: vi.fn((_tool: string, id: string) => of({ data: draft(id) })),
      create: vi.fn(() => of({ data: draft('new') })),
      update: vi.fn((_tool: string, id: string, body: { lock_version: number; title: string }) =>
        of({ data: draft(id, body.lock_version + 1, body.title) }),
      ),
      delete: vi.fn(() => of({})),
    };
    TestBed.configureTestingModule({
      providers: [ToolDraftsStore, { provide: ToolDraftsApiService, useValue: api }],
    });
    store = TestBed.inject(ToolDraftsStore);
    store.setTool('quote');
  });

  afterEach(() => vi.useRealTimers());

  describe('list', () => {
    it('loads a page of drafts', async () => {
      expect(await store.list()).toBe(true);

      expect(api.list).toHaveBeenCalledWith('quote', { page: 1, per_page: 20 });
      expect(store.items()).toHaveLength(2);
      expect(store.total()).toBe(7);
      expect(store.loading()).toBe(false);
    });

    it('keeps the API message of a failure', async () => {
      api.list.mockReturnValue(failure(500, { message: 'Broken' }));

      expect(await store.list()).toBe(false);
      expect(store.error()).toBe('Broken');
    });

    it('ignores the answer to an outdated request', async () => {
      const slow = new Subject<unknown>();
      api.list.mockReturnValueOnce(slow as Observable<unknown>);
      const first = store.list(1);
      await store.list(2);

      slow.next({ data: [], meta: { total: 0, current_page: 1 } });

      expect(await first).toBe(false);
      expect(store.items()).toHaveLength(2);
    });

    it('does nothing before a tool is set', async () => {
      const unset = TestBed.runInInjectionContext(() => new ToolDraftsStore());

      expect(await unset.list()).toBe(false);
      expect(await unset.open('d1')).toBe(false);
      expect(await unset.create(input('a'))).toBe(false);
      expect(await unset.remove('d1')).toBe(false);
      expect(api.list).not.toHaveBeenCalled();
    });

    it('keeps its state for the same tool and empties on a change of tool', async () => {
      await store.list();
      await openDraft();
      store.setTool('quote');
      expect(store.current()).not.toBeNull();

      store.setTool('telework');

      expect(store.items()).toEqual([]);
      expect(store.current()).toBeNull();
    });
  });

  describe('open', () => {
    it('reads the draft and asks the form to refill', async () => {
      const before = store.revision();

      expect(await store.open('d1')).toBe(true);

      expect(store.current()?.id).toBe('d1');
      expect(store.revision()).toBe(before + 1);
      expect(store.opening()).toBe(false);
    });

    it('reports a draft that cannot be read', async () => {
      api.get.mockReturnValue(failure(404));

      expect(await store.open('gone')).toBe(false);
      expect(store.error()).toBe('TOOLS.COMMON.DRAFT_LOAD_ERROR');
      expect(store.current()).toBeNull();
    });

    it('keeps only the latest of two drafts asked for together', async () => {
      const slow = new Subject<unknown>();
      api.get.mockReturnValueOnce(slow as Observable<unknown>);
      const first = store.open('d1');
      const second = store.open('d2');
      await second;

      slow.next({ data: draft('d1') });
      slow.complete();

      expect(await first).toBe(false);
      expect(store.current()?.id).toBe('d2');
    });

    it('saves the pending change of the open draft first', async () => {
      await openDraft();
      store.edit(input('changed'));

      await store.open('d2');

      expect(api.update).toHaveBeenCalledTimes(1);
      expect(store.current()?.id).toBe('d2');
    });

    it('stays on the draft when its change cannot be saved', async () => {
      await openDraft();
      api.update.mockReturnValue(failure(500));
      store.edit(input('changed'));

      expect(await store.open('d2')).toBe(false);
      expect(store.current()?.id).toBe('d1');
    });
  });

  describe('autosave', () => {
    beforeEach(async () => {
      await store.list();
      await openDraft();
    });

    it('saves only the latest change once the input rests', async () => {
      store.edit(input('a'));
      store.edit(input('ab'));
      expect(store.unsaved()).toBe(true);
      expect(api.update).not.toHaveBeenCalled();

      await rest();

      expect(api.update).toHaveBeenCalledTimes(1);
      expect(api.update).toHaveBeenCalledWith('quote', 'd1', { ...input('ab'), lock_version: 1 });
      expect(store.unsaved()).toBe(false);
      expect(store.current()?.lock_version).toBe(2);
      expect(store.items()[0].title).toBe('ab');
    });

    it('never overlaps two saves and uses the returned lock version', async () => {
      const slow = new Subject<unknown>();
      api.update.mockReturnValueOnce(slow as Observable<unknown>);
      store.edit(input('first'));
      await rest();
      store.edit(input('second'));
      await rest();
      expect(api.update).toHaveBeenCalledTimes(1);
      expect(store.saving()).toBe(true);

      slow.next({ data: draft('d1', 2, 'first') });
      slow.complete();
      await vi.advanceTimersByTimeAsync(0);

      expect(api.update).toHaveBeenCalledTimes(2);
      expect(api.update).toHaveBeenLastCalledWith('quote', 'd1', {
        ...input('second'),
        lock_version: 2,
      });
      expect(store.saving()).toBe(false);
    });

    it('stops at a conflict and reloads on demand', async () => {
      api.update.mockReturnValueOnce(failure(409));
      store.edit(input('mine'));
      await rest();

      expect(store.conflict()).toBe(true);
      expect(store.error()).toBe('TOOLS.COMMON.DRAFT_CONFLICT');
      store.edit(input('more'));
      await rest();
      expect(await store.flush()).toBe(false);
      expect(api.update).toHaveBeenCalledTimes(1);

      const before = store.revision();
      expect(await store.reload()).toBe(true);

      expect(store.conflict()).toBe(false);
      expect(store.unsaved()).toBe(false);
      expect(store.revision()).toBe(before + 1);
    });

    it('treats a failed precondition as a conflict', async () => {
      api.update.mockReturnValueOnce(failure(412));
      store.edit(input('mine'));
      await rest();

      expect(store.conflict()).toBe(true);
    });

    it('keeps the change after a failure and sends it with the next flush', async () => {
      api.update.mockReturnValueOnce(failure(422, { errors: { title: ['Too long'] } }));
      store.edit(input('mine'));
      await rest();

      expect(store.error()).toBe('Too long');
      expect(store.unsaved()).toBe(true);

      expect(await store.flush()).toBe(true);
      expect(api.update).toHaveBeenCalledTimes(2);
      expect(store.error()).toBeNull();
    });

    it('refuses a blank or too long title and a payload over 512 KB without calling the API', async () => {
      store.edit(input('  '));
      await rest();
      expect(store.error()).toBe('TOOLS.COMMON.DRAFT_TITLE_INVALID');

      store.edit(input('x'.repeat(201)));
      await rest();
      expect(store.error()).toBe('TOOLS.COMMON.DRAFT_TITLE_INVALID');

      store.edit({ ...input('ok'), payload: { text: 'à'.repeat(300 * 1024) } });
      await rest();
      expect(store.error()).toBe('TOOLS.COMMON.DRAFT_TOO_LARGE');
      expect(api.update).not.toHaveBeenCalled();
    });

    it('ignores the late answer for a draft that was closed', async () => {
      const slow = new Subject<unknown>();
      api.update.mockReturnValueOnce(slow as Observable<unknown>);
      store.edit(input('late'));
      await rest();

      store.close();
      slow.next({ data: draft('d1', 2) });
      slow.complete();
      await vi.advanceTimersByTimeAsync(0);

      expect(store.current()).toBeNull();
      expect(store.saving()).toBe(false);
    });

    it('drops the changes when closed', async () => {
      store.edit(input('mine'));

      store.close();
      await rest();

      expect(api.update).not.toHaveBeenCalled();
      expect(store.unsaved()).toBe(false);
    });

    it('saves what is left when destroyed', () => {
      store.edit(input('last'));

      TestBed.resetTestingModule();

      expect(api.update).toHaveBeenCalledTimes(1);
    });
  });

  describe('create', () => {
    it('stores a new draft and opens it without refilling the form', async () => {
      await store.list();
      const before = store.revision();

      expect(await store.create(input('new'))).toBe(true);

      expect(api.create).toHaveBeenCalledWith('quote', input('new'));
      expect(store.current()?.id).toBe('new');
      expect(store.items()[0].id).toBe('new');
      expect(store.total()).toBe(8);
      expect(store.revision()).toBe(before);
    });

    it('saves the changes typed while creating into the new draft', async () => {
      const slow = new Subject<unknown>();
      api.create.mockReturnValueOnce(slow as Observable<unknown>);
      const creation = store.create(input('new'));
      await vi.advanceTimersByTimeAsync(0);
      store.edit(input('typed meanwhile'));
      await rest();
      expect(api.update).not.toHaveBeenCalled();

      slow.next({ data: draft('new') });
      slow.complete();
      await creation;
      await vi.advanceTimersByTimeAsync(0);

      expect(api.update).toHaveBeenCalledWith('quote', 'new', {
        ...input('typed meanwhile'),
        lock_version: 1,
      });
    });

    it('creates only one draft for a double click', async () => {
      const results = await Promise.all([store.create(input('a')), store.create(input('a'))]);

      expect(results).toEqual([true, false]);
      expect(api.create).toHaveBeenCalledTimes(1);
    });

    it('keeps the local version as a copy after a conflict', async () => {
      await openDraft();
      api.update.mockReturnValueOnce(failure(409));
      store.edit(input('mine'));
      await rest();

      expect(await store.create(input('mine'))).toBe(true);

      expect(store.conflict()).toBe(false);
      expect(store.unsaved()).toBe(false);
      expect(store.current()?.id).toBe('new');
    });

    it('reports a refused or failed creation', async () => {
      expect(await store.create(input(''))).toBe(false);
      expect(api.create).not.toHaveBeenCalled();

      api.create.mockReturnValue(failure(500));
      expect(await store.create(input('a'))).toBe(false);
      expect(store.error()).toBe('TOOLS.COMMON.DRAFT_SAVE_ERROR');
      expect(store.saving()).toBe(false);
    });

    it('does not create when the open draft cannot be saved', async () => {
      await openDraft();
      api.update.mockReturnValue(failure(500));
      store.edit(input('changed'));

      expect(await store.create(input('other'))).toBe(false);
      expect(api.create).not.toHaveBeenCalled();
    });
  });

  describe('remove', () => {
    beforeEach(async () => {
      await store.list();
    });

    it('removes a draft that is not open', async () => {
      await openDraft('d1');

      expect(await store.remove('d2')).toBe(true);

      expect(store.items().map((item) => item.id)).toEqual(['d1']);
      expect(store.total()).toBe(6);
      expect(store.current()?.id).toBe('d1');
    });

    it('closes the open draft without saving it', async () => {
      await openDraft('d1');
      store.edit(input('mine'));

      expect(await store.remove('d1')).toBe(true);
      await rest();

      expect(api.update).not.toHaveBeenCalled();
      expect(store.current()).toBeNull();
    });

    it('keeps the draft and its change when the deletion fails', async () => {
      await openDraft('d1');
      api.delete.mockReturnValue(failure(500));
      store.edit(input('mine'));

      expect(await store.remove('d1')).toBe(false);
      expect(store.error()).toBe('TOOLS.COMMON.DRAFT_DELETE_ERROR');
      await rest();

      expect(api.update).toHaveBeenCalledTimes(1);
      expect(store.items()).toHaveLength(2);
    });
  });

  it('ignores edits and reloads without an open draft', async () => {
    store.edit(input('nothing'));
    await rest();

    expect(store.unsaved()).toBe(false);
    expect(await store.reload()).toBe(false);
    expect(api.update).not.toHaveBeenCalled();
  });

  it('reads the message of a failed call', () => {
    expect(draftErrorMessage(new Error('x'), 'KEY')).toBe('KEY');
    expect(draftErrorMessage(new HttpErrorResponse({ error: { detail: 'Detail' } }), 'KEY')).toBe(
      'Detail',
    );
  });
});
