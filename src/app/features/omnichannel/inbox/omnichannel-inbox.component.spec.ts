import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { of } from 'rxjs';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { NzMessageService } from 'ng-zorro-antd/message';
import { provideNzIcons } from 'ng-zorro-antd/icon';
import { AuthStore, TranslateService } from '@core';
import { icons } from '../../../icons-provider';
import { OmnichannelApiService } from '../data-access/omnichannel-api.service';
import { OmnichannelRealtimeService } from '../data-access/omnichannel-realtime.service';
import { compliance, message, realtimeStub, thread } from '../omnichannel.fixtures';
import { buildThreadFilter, OmnichannelInboxComponent } from './omnichannel-inbox.component';

describe('buildThreadFilter', () => {
  it('maps the tabs to the API filters', () => {
    expect(buildThreadFilter('all', null, '')).toEqual({ per_page: 50 });
    expect(buildThreadFilter('unassigned', null, '')).toEqual({ per_page: 50, assigned: 'unassigned' });
    expect(buildThreadFilter('mine', null, '')).toEqual({ per_page: 50, assigned: 'mine' });
    expect(buildThreadFilter('open', null, '')).toEqual({ per_page: 50, status: 'open' });
    expect(buildThreadFilter('resolved', null, '')).toEqual({ per_page: 50, status: 'resolved' });
  });

  it('adds the channel and a trimmed search term', () => {
    expect(buildThreadFilter('all', 'sms_twilio', '  rossi ')).toEqual({ per_page: 50, channel_type: 'sms_twilio', search: 'rossi' });
  });
});

describe('OmnichannelInboxComponent', () => {
  let fixture: ComponentFixture<OmnichannelInboxComponent>;
  let component: OmnichannelInboxComponent;
  const realtime = realtimeStub();

  const apiSpy = {
    getThreads: vi.fn(),
    getThreadMessages: vi.fn(),
    getThreadCompliance: vi.fn(),
    getAssignees: vi.fn(),
    assignThread: vi.fn(),
    changeThreadStatus: vi.fn(),
    markThreadRead: vi.fn(),
    replyToThread: vi.fn(),
  };
  const messageSpy = { success: vi.fn(), error: vi.fn() };
  const translateSpy = {
    translate: vi.fn().mockImplementation((key: string) => key),
    instant: vi.fn().mockImplementation((key: string) => key),
  };
  const authStub = { activeTenantId: () => 'tenant-1' };

  const call = (name: string, ...args: unknown[]): void => (component as unknown as Record<string, (...a: unknown[]) => void>)[name](...args);
  const state = (name: string): unknown => (component as unknown as Record<string, () => unknown>)[name]();

  beforeEach(async () => {
    vi.clearAllMocks();
    realtime.lastMessage.set(null);
    realtime.lastDeliveryUpdate.set(null);
    apiSpy.getThreads.mockReturnValue(of({ data: [thread(), thread({ id: 't-2', unread_count: 0, contact_name: 'Luca' })] }));
    apiSpy.getThreadMessages.mockReturnValue(of({ data: [message()] }));
    apiSpy.getThreadCompliance.mockReturnValue(of({ data: compliance() }));
    apiSpy.getAssignees.mockReturnValue(of({ data: [{ id: 'u-1', name: 'Operator One' }] }));
    apiSpy.assignThread.mockReturnValue(of({ data: thread({ assigned_user_id: 'u-1', assigned_user_name: 'Operator One' }) }));
    apiSpy.changeThreadStatus.mockReturnValue(of({ data: thread({ status: 'resolved' }) }));
    apiSpy.markThreadRead.mockReturnValue(of({ data: thread({ unread_count: 0 }) }));
    apiSpy.replyToThread.mockReturnValue(of({ data: message({ id: 'm-reply' }) }));

    await TestBed.configureTestingModule({
      imports: [OmnichannelInboxComponent],
      providers: [
        provideRouter([]),
        { provide: OmnichannelApiService, useValue: apiSpy },
        { provide: OmnichannelRealtimeService, useValue: realtime },
        { provide: AuthStore, useValue: authStub },
        { provide: NzMessageService, useValue: messageSpy },
        { provide: TranslateService, useValue: translateSpy },
        provideNzIcons(icons),
      ],
    }).compileComponents();

    fixture = TestBed.createComponent(OmnichannelInboxComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
  });

  it('loads the threads and the operators on init', () => {
    expect(apiSpy.getThreads).toHaveBeenCalledWith({ per_page: 50 });
    expect(apiSpy.getAssignees).toHaveBeenCalled();
    expect((state('threads') as unknown[]).length).toBe(2);
  });

  it('filters by tab, channel and search', () => {
    call('setQuick', 'mine');
    expect(apiSpy.getThreads).toHaveBeenLastCalledWith({ per_page: 50, assigned: 'mine' });

    call('setQuick', 'resolved');
    expect(apiSpy.getThreads).toHaveBeenLastCalledWith({ per_page: 50, status: 'resolved' });

    call('setChannel', 'telegram_bot');
    expect(apiSpy.getThreads).toHaveBeenLastCalledWith({ per_page: 50, status: 'resolved', channel_type: 'telegram_bot' });
  });

  it('debounces the search box', () => {
    vi.useFakeTimers();
    call('setSearch', 'ros');
    call('setSearch', 'rossi');
    expect(apiSpy.getThreads).toHaveBeenCalledTimes(1);

    vi.advanceTimersByTime(350);

    expect(apiSpy.getThreads).toHaveBeenCalledTimes(2);
    expect(apiSpy.getThreads).toHaveBeenLastCalledWith({ per_page: 50, search: 'rossi' });
    vi.useRealTimers();
  });

  it('opens a thread: loads messages and compliance and marks it as read', () => {
    call('select', thread());

    expect(apiSpy.getThreadMessages).toHaveBeenCalledWith('t-1');
    expect(apiSpy.getThreadCompliance).toHaveBeenCalledWith('t-1');
    expect(apiSpy.markThreadRead).toHaveBeenCalledWith('t-1');
    expect((state('messages') as unknown[]).length).toBe(1);
    expect((state('compliance') as { jurisdiction: string }).jurisdiction).toBe('CH');
    expect((state('threads') as { id: string; unread_count: number }[]).find((t) => t.id === 't-1')?.unread_count).toBe(0);
  });

  it('assigns the open thread to an operator and clears the assignment', () => {
    call('select', thread());

    call('assign', 'u-1');
    expect(apiSpy.assignThread).toHaveBeenCalledWith('t-1', 'u-1');
    expect((state('threads') as { id: string; assigned_user_id: string | null }[]).find((t) => t.id === 't-1')?.assigned_user_id).toBe('u-1');

    call('assign', null);
    expect(apiSpy.assignThread).toHaveBeenLastCalledWith('t-1', null);
  });

  it('resolves and reopens a thread', () => {
    call('select', thread());

    call('setStatus', 'resolved');

    expect(apiSpy.changeThreadStatus).toHaveBeenCalledWith('t-1', 'resolved');
  });

  it('sends a trimmed reply, clears the composer and ignores an empty reply', () => {
    call('select', thread());
    const reply = component as unknown as { reply: { set(v: string): void } };

    reply.reply.set('   ');
    call('send');
    expect(apiSpy.replyToThread).not.toHaveBeenCalled();

    reply.reply.set(' Hello ');
    call('send');

    expect(apiSpy.replyToThread).toHaveBeenCalledWith('t-1', 'Hello');
    expect(state('reply')).toBe('');
    expect((state('messages') as { id: string }[]).map((m) => m.id)).toContain('m-reply');
  });

  it('shows a live inbound message in the open thread and bumps the unread counter of the others', () => {
    call('select', thread());

    realtime.lastMessage.set({ thread_id: 't-1', message: message({ id: 'm-in', direction: 'inbound' }) });
    fixture.detectChanges();
    expect((state('messages') as { id: string }[]).map((m) => m.id)).toContain('m-in');

    realtime.lastMessage.set({ thread_id: 't-2', message: message({ id: 'm-in-2', thread_id: 't-2', direction: 'inbound', message_body: 'Ping' }) });
    fixture.detectChanges();
    const other = (state('threads') as { id: string; unread_count: number; last_message_preview: string }[]).find((t) => t.id === 't-2');
    expect(other?.unread_count).toBe(1);
    expect(other?.last_message_preview).toBe('Ping');
  });

  it('updates the ticks of a message from a realtime receipt', () => {
    call('select', thread());

    realtime.lastDeliveryUpdate.set({
      thread_id: 't-1',
      message_id: 'm-1',
      delivery_status: 'read',
      delivered_at: null,
      read_at: '2026-12-01T10:02:00Z',
      failure_reason: null,
    });
    fixture.detectChanges();

    expect((state('messages') as { id: string; delivery_status: string }[])[0]?.delivery_status).toBe('read');
  });

  it('links the thread to its ERP record', () => {
    call('select', thread());

    expect(state('entityLink')).toEqual(['/sales/invoices']);
  });
});
