import { HttpErrorResponse } from '@angular/common/http';
import { TestBed } from '@angular/core/testing';
import { of, throwError } from 'rxjs';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { CertifiedMailApiService } from '@core';
import { detail, escalatedMessage, message, stats } from './certified-mail.fixtures';
import { CertifiedMailStore } from './certified-mail.store';

describe('CertifiedMailStore', () => {
  let api: Record<string, ReturnType<typeof vi.fn>>;

  beforeEach(() => {
    api = {
      listMessages: vi.fn(() =>
        of({
          data: [message, escalatedMessage],
          meta: { current_page: 1, per_page: 25, total: 2, last_page: 1 },
        }),
      ),
      getDashboardStats: vi.fn(() => of({ data: stats })),
      getMessage: vi.fn(() => of({ data: detail })),
      acknowledge: vi.fn(() =>
        of({ data: { ...detail, acknowledged_at: '2026-11-27T10:00:00Z' } }),
      ),
      assign: vi.fn(() => of({ data: detail })),
      linkEntity: vi.fn(() => of({ data: detail })),
      setTriage: vi.fn(() => of({ data: detail })),
      preserve: vi.fn(() => of({ data: detail })),
      reply: vi.fn(() => of({ data: detail })),
      resolveDeadline: vi.fn(() => of({ data: detail.deadlines[0] })),
      listDeadlines: vi.fn(() => of({ data: detail.deadlines })),
      syncAccount: vi.fn(() => of({ data: { fetched: 3, new_messages: 2, errors: [] } })),
      downloadEnvelopePart: vi.fn(() => of(new Blob(['x']))),
      downloadAttachment: vi.fn(() => of(new Blob(['x']))),
      lookupEntities: vi.fn(() => of({ data: [{ id: 'c-1', label: 'Rossi SA' }] })),
      renderTemplate: vi.fn(() => of({ data: { subject: 'S', body: 'B', variables: {} } })),
      listTemplates: vi.fn(() => of({ data: [] })),
    };
    TestBed.configureTestingModule({
      providers: [CertifiedMailStore, { provide: CertifiedMailApiService, useValue: api }],
    });
  });

  it('loads the inbox and the KPI statistics', async () => {
    const store = TestBed.inject(CertifiedMailStore);
    await store.init();

    expect(store.messages()).toHaveLength(2);
    expect(store.meta()?.total).toBe(2);
    expect(store.urgencyCounts().critical_red).toBe(1);
    expect(store.escalatedCount()).toBe(1);
    expect(store.lastSyncAt()).toBe('2026-11-27T09:00:00Z');
  });

  it('sends the quick filter and the scope to the API', async () => {
    const store = TestBed.inject(CertifiedMailStore);
    await store.setScope('provider:pec_it');
    await store.setQuick('critical_red');

    const filters = api['listMessages'].mock.calls.at(-1)?.[0];
    expect(filters.provider_type).toBe('pec_it');
    expect(filters.urgency_level).toBe('critical_red');
    expect(filters.page).toBe(1);

    await store.setQuick('critical_red');
    expect(store.quick()).toBeNull();
  });

  it('narrows the list to the escalated acts on the client', async () => {
    const store = TestBed.inject(CertifiedMailStore);
    await store.init();
    await store.setQuick('escalated');

    expect(store.visibleMessages().map((item) => item.id)).toEqual([escalatedMessage.id]);
    expect(api['listMessages'].mock.calls.at(-1)?.[0].urgency_level).toBeUndefined();
  });

  it('opens the envelope detail and closes it', async () => {
    const store = TestBed.inject(CertifiedMailStore);
    await store.select('msg-1');

    expect(api['getMessage']).toHaveBeenCalledWith('msg-1');
    expect(store.detail()?.id).toBe('msg-1');

    await store.select(null);
    expect(store.detail()).toBeNull();
  });

  it('acknowledges an act and refreshes the list and the KPIs', async () => {
    const store = TestBed.inject(CertifiedMailStore);
    const outcome = await store.acknowledge('msg-1');

    expect(outcome.ok).toBe(true);
    expect(store.detail()?.acknowledged_at).toBe('2026-11-27T10:00:00Z');
    expect(api['listMessages']).toHaveBeenCalled();
    expect(api['getDashboardStats']).toHaveBeenCalled();
  });

  it('reports the API message when a write fails', async () => {
    api['preserve'].mockReturnValue(
      throwError(
        () => new HttpErrorResponse({ status: 422, error: { detail: 'Already preserved' } }),
      ),
    );
    const store = TestBed.inject(CertifiedMailStore);
    const outcome = await store.preserve('msg-1');

    expect(outcome).toEqual({ ok: false, error: 'Already preserved' });
    expect(store.saving()).toBe(false);
  });

  it('syncs only the accounts of the scope', async () => {
    const store = TestBed.inject(CertifiedMailStore);
    await store.init();
    await store.setScope('provider:pec_it');
    const outcome = await store.syncAll();

    expect(outcome.ok).toBe(true);
    expect(api['syncAccount']).toHaveBeenCalledTimes(1);
    expect(api['syncAccount']).toHaveBeenCalledWith('acc-2');
    expect(store.lastSync()?.new_messages).toBe(2);
  });

  it('resolves a deadline and reloads the deadlines', async () => {
    const store = TestBed.inject(CertifiedMailStore);
    const outcome = await store.resolveDeadline('dl-1', 'Opposition filed');

    expect(outcome.ok).toBe(true);
    expect(api['resolveDeadline']).toHaveBeenCalledWith('dl-1', 'Opposition filed');
    expect(api['listDeadlines']).toHaveBeenCalled();
  });

  it('downloads an envelope part with a stable file name', async () => {
    const store = TestBed.inject(CertifiedMailStore);
    const result = await store.downloadPart('12345678-aaaa', 'eml');

    expect(result.ok).toBe(true);
    expect(result.filename).toBe('message-12345678.eml');
  });

  it('shows the load error of the inbox', async () => {
    api['listMessages'].mockReturnValue(throwError(() => new Error('boom')));
    const store = TestBed.inject(CertifiedMailStore);
    await store.init();

    expect(store.error()).toBe('certifiedMail.error.load');
    expect(store.loading()).toBe(false);
  });
});
