import { TestBed } from '@angular/core/testing';
import { of, throwError } from 'rxjs';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { PortalChatbotAdminApiService } from '@core';
import { ChatbotHandoffConsoleStore } from './chatbot-handoff-console.store';
import { dossier, envelope, handoff, operatorMessage } from './portal-chatbot.fixtures';

describe('ChatbotHandoffConsoleStore', () => {
  let api: Record<string, ReturnType<typeof vi.fn>>;

  beforeEach(() => {
    api = {
      listHandoffs: vi.fn(() => of(envelope([handoff]))),
      getDossier: vi.fn(() => of(envelope(dossier))),
      getTranscript: vi.fn(() => of(envelope([operatorMessage(3)]))),
      claimHandoff: vi.fn(() => of(envelope({ ...handoff, status: 'assigned' }))),
      replyToHandoff: vi.fn(() =>
        of(envelope(operatorMessage(4, { sender_type: 'human_agent', content: 'Hello' }))),
      ),
      resolveHandoff: vi.fn(() => of(envelope({ ...handoff, status: 'resolved' }))),
    };
    TestBed.configureTestingModule({
      providers: [
        ChatbotHandoffConsoleStore,
        { provide: PortalChatbotAdminApiService, useValue: api },
      ],
    });
  });

  it('loads the queue with the filters of the desk', async () => {
    const store = TestBed.inject(ChatbotHandoffConsoleStore);
    await store.setFilters({ priority: 'urgent', mine: true });

    expect(api['listHandoffs']).toHaveBeenCalledWith({
      status: '',
      priority: 'urgent',
      mine: true,
    });
    expect(store.handoffs()).toHaveLength(1);
  });

  it('opens the dossier of a handoff with the audit of the tool calls', async () => {
    const store = TestBed.inject(ChatbotHandoffConsoleStore);
    await store.loadQueue();
    await store.select('h-1');

    expect(store.selected()?.id).toBe('h-1');
    expect(store.dossier()?.tool_calls[0].stripped_arguments).toEqual(['account_id']);
    expect(store.transcriptEnd()).toBe(2);
    expect(store.open()).toBe(true);
  });

  it('claims a handoff, updating the queue and the dossier', async () => {
    const store = TestBed.inject(ChatbotHandoffConsoleStore);
    await store.loadQueue();
    await store.select('h-1');
    const outcome = await store.claim();

    expect(outcome.ok).toBe(true);
    expect(store.handoffs()[0].status).toBe('assigned');
    expect(store.dossier()?.handoff.status).toBe('assigned');
    // The claim notice of the desk arrives with the transcript refresh.
    expect(store.dossier()?.messages.map((message) => message.sequence)).toEqual([1, 2, 3]);
  });

  it('adds the reply of the operator to the transcript', async () => {
    const store = TestBed.inject(ChatbotHandoffConsoleStore);
    await store.select('h-1');
    const outcome = await store.reply('  Hello  ');

    expect(outcome.ok).toBe(true);
    expect(api['replyToHandoff']).toHaveBeenCalledWith('h-1', 'Hello');
    expect(store.dossier()?.messages.at(-1)?.content).toBe('Hello');
  });

  it('refuses an empty reply without calling the API', async () => {
    const store = TestBed.inject(ChatbotHandoffConsoleStore);
    await store.select('h-1');

    expect((await store.reply('   ')).ok).toBe(false);
    expect(api['replyToHandoff']).not.toHaveBeenCalled();
  });

  it('resolves a handoff and closes the composer', async () => {
    const store = TestBed.inject(ChatbotHandoffConsoleStore);
    await store.loadQueue();
    await store.select('h-1');
    await store.resolve('Done');

    expect(api['resolveHandoff']).toHaveBeenCalledWith('h-1', 'Done');
    expect(store.open()).toBe(false);
  });

  it('keeps the failure of a claim for the desk to show', async () => {
    api['claimHandoff'].mockReturnValue(throwError(() => new Error('boom')));
    const store = TestBed.inject(ChatbotHandoffConsoleStore);
    await store.select('h-1');
    const outcome = await store.claim();

    expect(outcome.ok).toBe(false);
    expect(outcome.error).toBe('portalChatbot.error.generic');
    expect(store.busy()).toBe(false);
  });
});
