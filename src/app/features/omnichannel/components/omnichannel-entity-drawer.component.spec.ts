import { ComponentFixture, TestBed } from '@angular/core/testing';
import { of, throwError } from 'rxjs';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { NzMessageService } from 'ng-zorro-antd/message';
import { provideNzIcons } from 'ng-zorro-antd/icon';
import { TranslateService } from '@core';
import { icons } from '../../../icons-provider';
import { OmnichannelApiService } from '../data-access/omnichannel-api.service';
import { OmnichannelRealtimeService } from '../data-access/omnichannel-realtime.service';
import { context, message, realtimeStub, template } from '../omnichannel.fixtures';
import { OmnichannelEntityDrawerComponent } from './omnichannel-entity-drawer.component';
import { OmnichannelMessageBubbleComponent } from './omnichannel-message-bubble.component';

describe('OmnichannelEntityDrawerComponent', () => {
  let fixture: ComponentFixture<OmnichannelEntityDrawerComponent>;
  let component: OmnichannelEntityDrawerComponent;
  const realtime = realtimeStub();

  const apiSpy = {
    getEntityContext: vi.fn(),
    dispatchMessage: vi.fn(),
    replyToThread: vi.fn(),
    markThreadRead: vi.fn(),
  };
  const messageSpy = { success: vi.fn(), error: vi.fn() };
  const translateSpy = {
    translate: vi.fn().mockImplementation((key: string) => key),
    instant: vi.fn().mockImplementation((key: string) => key),
  };

  // The drawer renders its content in an overlay; the logic is checked on the component and the bubbles on their own.
  const state = (name: string): unknown => (component as unknown as Record<string, () => unknown>)[name]();
  const call = (name: string, ...args: unknown[]): void => (component as unknown as Record<string, (...a: unknown[]) => void>)[name](...args);

  beforeEach(async () => {
    vi.clearAllMocks();
    realtime.lastMessage.set(null);
    realtime.lastDeliveryUpdate.set(null);
    apiSpy.getEntityContext.mockReturnValue(of({ data: context() }));
    apiSpy.markThreadRead.mockReturnValue(of({ data: {} }));
    apiSpy.dispatchMessage.mockReturnValue(of({ data: message({ id: 'm-new', delivery_status: 'queued' }) }));
    apiSpy.replyToThread.mockReturnValue(of({ data: message({ id: 'm-reply' }) }));

    await TestBed.configureTestingModule({
      imports: [OmnichannelEntityDrawerComponent],
      providers: [
        { provide: OmnichannelApiService, useValue: apiSpy },
        { provide: OmnichannelRealtimeService, useValue: realtime },
        { provide: NzMessageService, useValue: messageSpy },
        { provide: TranslateService, useValue: translateSpy },
        provideNzIcons(icons),
      ],
    }).compileComponents();

    fixture = TestBed.createComponent(OmnichannelEntityDrawerComponent);
    component = fixture.componentInstance;
    fixture.componentRef.setInput('entityType', 'invoice');
    fixture.componentRef.setInput('entityId', 'inv-1');
    fixture.componentRef.setInput('open', true);
    fixture.detectChanges();
  });

  it('loads the context of the record when opened and preselects the first template', () => {
    expect(apiSpy.getEntityContext).toHaveBeenCalledWith('invoice', 'inv-1');
    expect(state('templateId')).toBe('tpl-1');
    expect(state('phone')).toBe('+41791234567');
    expect(state('variables')).toEqual({ '1': 'FA-1', '2': '120.00' });
    expect(apiSpy.markThreadRead).toHaveBeenCalledWith('t-1');
  });

  it('previews the selected template with the live variables', () => {
    expect(state('preview')).toBe('Fattura FA-1 di 120.00 CHF');

    call('setVariable', 1, 'FA-9');

    expect(state('preview')).toBe('Fattura FA-9 di 120.00 CHF');
  });

  it('switching template re-derives the variables and the PDF switch', () => {
    apiSpy.getEntityContext.mockReturnValue(
      of({
        data: context({
          templates: [template(), template({ id: 'tpl-2', header_media_type: 'none', body_text: 'Reminder {{1}}' })],
        }),
      }),
    );
    fixture.componentRef.setInput('open', false);
    fixture.detectChanges();
    fixture.componentRef.setInput('open', true);
    fixture.detectChanges();

    expect(state('attachPdf')).toBe(true);

    call('selectTemplate', 'tpl-2');

    expect(state('templateId')).toBe('tpl-2');
    expect(state('indexes')).toEqual([1]);
    expect(state('attachPdf')).toBe(false);
  });

  it('does not preselect the PDF when the record has no document', () => {
    apiSpy.getEntityContext.mockReturnValue(of({ data: context({ document_available: false }) }));
    fixture.componentRef.setInput('open', false);
    fixture.detectChanges();
    fixture.componentRef.setInput('open', true);
    fixture.detectChanges();

    expect(state('attachPdf')).toBe(false);
  });

  it('dispatches the template with the PDF and payment link switches', () => {
    const queued = vi.fn();
    component.dispatched.subscribe(queued);
    (component as unknown as { includePayment: { set(v: boolean): void } }).includePayment.set(true);

    call('send');

    expect(apiSpy.dispatchMessage).toHaveBeenCalledWith({
      template_id: 'tpl-1',
      entity_type: 'invoice',
      entity_id: 'inv-1',
      recipient_phone: '+41791234567',
      account_id: 'acc-1',
      variables: { '1': 'FA-1', '2': '120.00' },
      attach_pdf: true,
      include_payment_link: true,
    });
    expect(queued).toHaveBeenCalled();
    expect((state('messages') as { id: string }[]).map((item) => item.id)).toContain('m-new');
    expect(messageSpy.success).toHaveBeenCalled();
  });

  it('refuses to send without a recipient phone', () => {
    (component as unknown as { phone: { set(v: string): void } }).phone.set('   ');

    call('send');

    expect(apiSpy.dispatchMessage).not.toHaveBeenCalled();
  });

  it('shows the API error when the dispatch fails', () => {
    apiSpy.dispatchMessage.mockReturnValue(throwError(() => new Error('boom')));

    call('send');

    expect(messageSpy.error).toHaveBeenCalled();
  });

  it('sends a trimmed reply in the open conversation and ignores an empty one', () => {
    const body = (component as unknown as { replyBody: { set(v: string): void } }).replyBody;
    body.set('  ');
    call('reply');
    expect(apiSpy.replyToThread).not.toHaveBeenCalled();

    body.set(' On my way ');
    call('reply');

    expect(apiSpy.replyToThread).toHaveBeenCalledWith('t-1', 'On my way');
    expect(state('replyBody')).toBe('');
  });

  it('applies realtime delivery receipts to the messages of the thread', () => {
    realtime.lastDeliveryUpdate.set({
      thread_id: 't-1',
      message_id: 'm-1',
      delivery_status: 'read',
      delivered_at: '2026-12-01T10:01:00Z',
      read_at: '2026-12-01T10:02:00Z',
      failure_reason: null,
    });
    fixture.detectChanges();

    const updated = (state('messages') as { id: string; delivery_status: string }[]).find((item) => item.id === 'm-1');
    expect(updated?.delivery_status).toBe('read');
  });

  it('appends an inbound realtime message of this thread only', () => {
    realtime.lastMessage.set({ thread_id: 'other', message: message({ id: 'x', direction: 'inbound' }) });
    fixture.detectChanges();
    expect((state('messages') as unknown[]).length).toBe(1);

    realtime.lastMessage.set({ thread_id: 't-1', message: message({ id: 'm-in', direction: 'inbound' }) });
    fixture.detectChanges();
    expect((state('messages') as unknown[]).length).toBe(2);
  });
});

describe('OmnichannelMessageBubbleComponent ticks', () => {
  let fixture: ComponentFixture<OmnichannelMessageBubbleComponent>;

  const translateSpy = {
    translate: vi.fn().mockImplementation((key: string) => key),
    instant: vi.fn().mockImplementation((key: string) => key),
  };

  const render = (overrides: Parameters<typeof message>[0]): HTMLElement => {
    fixture = TestBed.createComponent(OmnichannelMessageBubbleComponent);
    fixture.componentRef.setInput('message', message(overrides));
    fixture.detectChanges();
    return fixture.nativeElement as HTMLElement;
  };

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [OmnichannelMessageBubbleComponent],
      providers: [{ provide: TranslateService, useValue: translateSpy }, provideNzIcons(icons)],
    }).compileComponents();
  });

  it.each([
    ['sent', 'single', 'fa-check'],
    ['delivered', 'double', 'fa-check-double'],
    ['read', 'double-read', 'fa-check-double'],
    ['failed', 'failed', 'fa-circle-exclamation'],
  ] as const)('renders the %s status as the %s tick', (status, tick, iconClass) => {
    const element = render({ delivery_status: status, failure_reason: status === 'failed' ? 'Number unreachable' : null });
    const ticks = element.querySelector('[data-testid="ticks"]');

    expect(ticks?.getAttribute('data-tick')).toBe(tick);
    expect(ticks?.querySelector(`.${iconClass}`)).not.toBeNull();
    expect(!!element.querySelector('[data-testid="failure-reason"]')).toBe(status === 'failed');
  });

  it('shows no ticks on inbound messages', () => {
    const element = render({ direction: 'inbound' });

    expect(element.querySelector('[data-testid="ticks"]')).toBeNull();
  });

  it('marks cascade fallback attempts and interactive buttons', () => {
    const element = render({ is_fallback_attempt: true, interactive_payload: { buttons: [{ id: 'CONFIRM_APPOINTMENT', label: 'Confirm' }] } });

    expect(element.querySelector('[data-testid="fallback-tag"]')).not.toBeNull();
    expect(element.querySelector('[data-testid="button-badge"]')?.textContent).toContain('Confirm');
  });

  it('shows the channel icon of the message', () => {
    const element = render({ channel_type: 'telegram_bot' });

    expect(element.querySelector('[data-testid="channel-icon"]')?.className).toContain('telegram');
  });

  it('renders system messages as a note without bubble', () => {
    const element = render({ is_system: true, message_body: 'Customer confirmed the appointment' });

    expect(element.querySelector('[data-testid="system-message"]')?.textContent).toContain('Customer confirmed');
    expect(element.querySelector('[data-testid="bubble"]')).toBeNull();
  });
});
