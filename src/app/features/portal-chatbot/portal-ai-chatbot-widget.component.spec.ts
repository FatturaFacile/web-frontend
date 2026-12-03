import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { of } from 'rxjs';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { I18nService, PortalChatbotWidgetApiService } from '@core';
import { PortalAiChatbotWidgetComponent } from './portal-ai-chatbot-widget.component';
import { chatMessage, envelope, session } from './portal-chatbot.fixtures';

describe('PortalAiChatbotWidgetComponent', () => {
  let api: Record<string, ReturnType<typeof vi.fn>>;
  let i18n: { instant: ReturnType<typeof vi.fn>; setLanguage: ReturnType<typeof vi.fn> };

  beforeEach(() => {
    api = {
      getConfig: vi.fn(() =>
        of(
          envelope({
            channel: 'portal',
            enabled_locales: ['en', 'de-CH'],
            default_locale: 'en',
            persona: { name: 'Mia' },
            widget_appearance: { primary_color: '#336699', launcher_label: 'Chat' },
          }),
        ),
      ),
      startSession: vi.fn(() =>
        of(
          envelope({
            session,
            access_token: null,
            messages: [chatMessage(0, { sender_type: 'assistant', content: 'Hello, I am Mia' })],
          }),
        ),
      ),
      sendMessage: vi.fn(() =>
        of(
          envelope({
            session,
            messages: [
              chatMessage(1, { content: 'Where is my order?' }),
              chatMessage(2, { content: 'It ships tomorrow.', guardrail_status: 'corrected' }),
            ],
            handoff: null,
          }),
        ),
      ),
      getMessages: vi.fn(() => of(envelope({ session, messages: [], handoff: null }))),
      requestHuman: vi.fn(() =>
        of(
          envelope({
            session: { ...session, status: 'handed_off' },
            messages: [],
            handoff: { status: 'queued', operator_assigned: false },
          }),
        ),
      ),
      rate: vi.fn(),
      invoiceDownload: vi.fn(),
      paymentIntent: vi.fn(),
    };
    i18n = {
      instant: vi.fn((key: string) => key),
      setLanguage: vi.fn(() => Promise.resolve({})),
    };
    TestBed.configureTestingModule({
      providers: [
        { provide: PortalChatbotWidgetApiService, useValue: api },
        {
          provide: I18nService,
          useValue: {
            ...i18n,
            translate: vi.fn((key: string) => key),
            currentLanguage: signal('en'),
            locale: signal('en'),
          },
        },
      ],
    });
  });

  async function render(docked = true) {
    const fixture = TestBed.createComponent(PortalAiChatbotWidgetComponent);
    fixture.componentRef.setInput('mode', 'portal');
    fixture.componentRef.setInput('docked', docked);
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();

    return { fixture, root: fixture.nativeElement as HTMLElement };
  }

  it('shows only the launcher until it is opened', async () => {
    const { fixture, root } = await render(false);

    expect(root.querySelector('[data-testid="pcb-launcher"]')).not.toBeNull();
    expect(api['startSession']).not.toHaveBeenCalled();
    fixture.destroy();
  });

  it('starts the conversation when docked and shows the greeting of the bot', async () => {
    const { root } = await render();

    expect(api['getConfig']).toHaveBeenCalledTimes(1);
    expect(api['startSession']).toHaveBeenCalledTimes(1);
    expect(root.querySelector('[data-testid="pcb-message-0"]')?.textContent).toContain(
      'Hello, I am Mia',
    );
  });

  it('sends the typed message and shows the answer with the guardrail shield', async () => {
    const { fixture, root } = await render();
    const input = root.querySelector('[data-testid="pcb-input"]') as HTMLTextAreaElement;
    input.value = 'Where is my order?';
    input.dispatchEvent(new Event('input'));
    fixture.detectChanges();
    (root.querySelector('[data-testid="pcb-send"]') as HTMLButtonElement).click();
    await fixture.whenStable();
    fixture.detectChanges();

    expect(api['sendMessage']).toHaveBeenCalledTimes(1);
    expect(api['sendMessage'].mock.calls[0][2]).toBe('Where is my order?');
    expect(root.querySelector('[data-testid="pcb-message-2"]')?.textContent).toContain(
      'It ships tomorrow.',
    );
    expect(root.querySelector('[data-testid="pcb-shield-corrected"]')).not.toBeNull();
  });

  it('does not send an empty message', async () => {
    const { fixture, root } = await render();
    const send = root.querySelector('[data-testid="pcb-send"]') as HTMLButtonElement;
    send.click();
    fixture.detectChanges();

    expect(send.disabled).toBe(true);
    expect(api['sendMessage']).not.toHaveBeenCalled();
  });

  it('asks for a person and shows that the conversation was handed off', async () => {
    const { fixture, root } = await render();
    (root.querySelector('[data-testid="pcb-human"]') as HTMLButtonElement).click();
    await fixture.whenStable();
    fixture.detectChanges();

    expect(api['requestHuman']).toHaveBeenCalledTimes(1);
    expect(root.querySelector('[data-testid="pcb-handoff-banner"]')).not.toBeNull();
  });

  it('applies the colour of the channel to the widget', async () => {
    const { fixture } = await render();

    expect(fixture.componentInstance.primaryColor()).toBe('#336699');
    expect(fixture.componentInstance.position()).toBe('bottom-right');
  });
});
