import { TestBed } from '@angular/core/testing';
import { of, throwError } from 'rxjs';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { PortalChatbotWidgetApiService } from '@core';
import { chatMessage, envelope, session } from './portal-chatbot.fixtures';
import { PortalChatbotWidgetStore } from './portal-chatbot-widget.store';

describe('PortalChatbotWidgetStore', () => {
  let api: Record<string, ReturnType<typeof vi.fn>>;

  beforeEach(() => {
    api = {
      getConfig: vi.fn(() =>
        of(
          envelope({
            channel: 'portal',
            enabled_locales: ['en', 'de-CH'],
            default_locale: 'de-CH',
            persona: {},
            widget_appearance: {},
          }),
        ),
      ),
      startSession: vi.fn(() =>
        of(
          envelope({
            session,
            access_token: null,
            messages: [chatMessage(0, { sender_type: 'assistant' })],
          }),
        ),
      ),
      sendMessage: vi.fn(() =>
        of(envelope({ session, messages: [chatMessage(1), chatMessage(2)], handoff: null })),
      ),
      getMessages: vi.fn(() =>
        of(
          envelope({
            session: { ...session, status: 'handed_off' },
            messages: [chatMessage(3, { sender_type: 'human_agent' })],
            handoff: { status: 'assigned', operator_assigned: true },
          }),
        ),
      ),
      requestHuman: vi.fn(() =>
        of(
          envelope({
            session,
            messages: [],
            handoff: { status: 'queued', operator_assigned: false },
          }),
        ),
      ),
      rate: vi.fn(() => of(envelope({ ...session, status: 'closed' }))),
      invoiceDownload: vi.fn(() =>
        of(envelope({ url: 'https://files.example/inv.pdf', expires_in_minutes: 10 })),
      ),
      paymentIntent: vi.fn(),
    };
    TestBed.configureTestingModule({
      providers: [
        PortalChatbotWidgetStore,
        { provide: PortalChatbotWidgetApiService, useValue: api },
      ],
    });
  });

  it('starts with the default language of the channel and shows the greeting', async () => {
    const store = TestBed.inject(PortalChatbotWidgetStore);
    store.configure({ mode: 'portal' });
    await store.loadConfig();

    expect(store.locale()).toBe('de-CH');
    expect(store.locales()).toEqual(['en', 'de-CH']);

    await store.start();
    expect(store.hasSession()).toBe(true);
    expect(store.messages()).toHaveLength(1);
  });

  it('starts the conversation only once', async () => {
    const store = TestBed.inject(PortalChatbotWidgetStore);
    store.configure({ mode: 'portal' });
    await store.start();
    await store.start();

    expect(api['startSession']).toHaveBeenCalledTimes(1);
  });

  it('sends a trimmed message and merges the answer', async () => {
    const store = TestBed.inject(PortalChatbotWidgetStore);
    store.configure({ mode: 'portal' });
    await store.start();
    const result = await store.send('  where is my order?  ');

    expect(result.ok).toBe(true);
    expect(api['sendMessage'].mock.calls[0][2]).toBe('where is my order?');
    expect(store.messages().map((message) => message.sequence)).toEqual([0, 1, 2]);
    expect(store.pendingText()).toBeNull();
  });

  it('does not send an empty or over-long message', async () => {
    const store = TestBed.inject(PortalChatbotWidgetStore);
    store.configure({ mode: 'portal' });
    await store.start();

    expect((await store.send('   ')).ok).toBe(false);
    expect((await store.send('x'.repeat(4001))).ok).toBe(false);
    expect(api['sendMessage']).not.toHaveBeenCalled();
  });

  it('polls for the replies of the operator after a handoff', async () => {
    const store = TestBed.inject(PortalChatbotWidgetStore);
    store.configure({ mode: 'portal' });
    await store.start();
    await store.poll();

    expect(store.handedOff()).toBe(true);
    expect(store.operatorJoined()).toBe(true);
    expect(store.messages().at(-1)?.sender_type).toBe('human_agent');
  });

  it('keeps the failure of a message for the widget to show', async () => {
    api['sendMessage'].mockReturnValue(throwError(() => new Error('boom')));
    const store = TestBed.inject(PortalChatbotWidgetStore);
    store.configure({ mode: 'portal' });
    await store.start();
    const result = await store.send('hello');

    expect(result.ok).toBe(false);
    expect(store.error()).toBe('portalChatbot.error.generic');
    expect(store.sending()).toBe(false);
  });

  it('asks for a fresh signed link for the invoice download', async () => {
    const store = TestBed.inject(PortalChatbotWidgetStore);
    store.configure({ mode: 'portal' });
    await store.start();

    expect(await store.invoiceLink('i-1')).toBe('https://files.example/inv.pdf');
  });

  it('forgets the conversation on reset', async () => {
    const store = TestBed.inject(PortalChatbotWidgetStore);
    store.configure({ mode: 'portal' });
    await store.start();
    store.reset();

    expect(store.hasSession()).toBe(false);
    expect(store.messages()).toEqual([]);
  });
});
