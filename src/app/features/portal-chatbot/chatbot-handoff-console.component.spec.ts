import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { of } from 'rxjs';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { I18nService, PermissionsService, PortalChatbotAdminApiService } from '@core';
import { ChatbotHandoffConsoleComponent } from './chatbot-handoff-console.component';
import { dossier, envelope, handoff, operatorMessage } from './portal-chatbot.fixtures';

describe('ChatbotHandoffConsoleComponent', () => {
  let api: Record<string, ReturnType<typeof vi.fn>>;
  let canWrite: boolean;

  beforeEach(() => {
    canWrite = true;
    api = {
      listHandoffs: vi.fn(() => of(envelope([handoff]))),
      getDossier: vi.fn(() => of(envelope(dossier))),
      getTranscript: vi.fn(() => of(envelope([]))),
      claimHandoff: vi.fn(() => of(envelope({ ...handoff, status: 'assigned' }))),
      replyToHandoff: vi.fn(() =>
        of(envelope(operatorMessage(3, { sender_type: 'human_agent', content: 'On it' }))),
      ),
      resolveHandoff: vi.fn(() => of(envelope({ ...handoff, status: 'resolved' }))),
    };
    TestBed.configureTestingModule({
      providers: [
        { provide: PortalChatbotAdminApiService, useValue: api },
        { provide: PermissionsService, useValue: { canWrite: () => canWrite } },
        {
          provide: I18nService,
          useValue: {
            instant: (key: string) => key,
            translate: (key: string) => key,
            currentLanguage: signal('en'),
            locale: signal('en'),
          },
        },
      ],
    });
  });

  async function render() {
    const fixture = TestBed.createComponent(ChatbotHandoffConsoleComponent);
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();

    return { fixture, root: fixture.nativeElement as HTMLElement };
  }

  async function openFirst(
    fixture: Awaited<ReturnType<typeof render>>['fixture'],
    root: HTMLElement,
  ) {
    (root.querySelector('[data-testid="pcb-queue-h-1"]') as HTMLElement).click();
    await fixture.whenStable();
    fixture.detectChanges();
  }

  it('lists the handoff queue', async () => {
    const { root } = await render();

    expect(api['listHandoffs']).toHaveBeenCalled();
    expect(root.querySelector('[data-testid="pcb-queue-h-1"]')).not.toBeNull();
    expect(root.querySelector('[data-testid="pcb-dossier"]')).toBeNull();
  });

  it('opens the dossier with the AI summary, the tool audit and the transcript', async () => {
    const { fixture, root } = await render();
    await openFirst(fixture, root);

    expect(root.querySelector('[data-testid="pcb-summary"]')?.textContent).toContain(
      'Question about an invoice',
    );
    expect(root.querySelector('[data-testid="pcb-audit"]')?.textContent).toContain(
      'get_account_statement_and_invoices',
    );
    expect(root.querySelector('[data-testid="pcb-audit"]')?.textContent).toContain('account_id');
    expect(root.querySelector('[data-testid="pcb-transcript"]')?.textContent).toContain(
      'message 1',
    );
  });

  it('claims a queued handoff', async () => {
    const { fixture, root } = await render();
    await openFirst(fixture, root);
    (root.querySelector('[data-testid="pcb-claim"]') as HTMLButtonElement).click();
    await fixture.whenStable();

    expect(api['claimHandoff']).toHaveBeenCalledWith('h-1');
  });

  it('sends the reply of the operator and clears the composer', async () => {
    const { fixture, root } = await render();
    await openFirst(fixture, root);
    const input = root.querySelector('[data-testid="pcb-reply-input"]') as HTMLTextAreaElement;
    input.value = 'On it';
    input.dispatchEvent(new Event('input'));
    fixture.detectChanges();
    (root.querySelector('[data-testid="pcb-reply-send"]') as HTMLButtonElement).click();
    await fixture.whenStable();
    fixture.detectChanges();

    expect(api['replyToHandoff']).toHaveBeenCalledWith('h-1', 'On it');
    expect(
      (root.querySelector('[data-testid="pcb-reply-input"]') as HTMLTextAreaElement).value,
    ).toBe('');
  });

  it('gives a read-only member the dossier without any action', async () => {
    canWrite = false;
    const { fixture, root } = await render();
    await openFirst(fixture, root);

    expect(root.querySelector('[data-testid="pcb-dossier"]')).not.toBeNull();
    expect(root.querySelector('[data-testid="pcb-claim"]')).toBeNull();
    expect(root.querySelector('[data-testid="pcb-resolve"]')).toBeNull();
    expect(root.querySelector('[data-testid="pcb-reply-input"]')).toBeNull();
  });
});
