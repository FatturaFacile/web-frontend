import { HttpErrorResponse, provideHttpClient } from '@angular/common/http';
import { provideHttpClientTesting } from '@angular/common/http/testing';
import { signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import {
  HelpdeskTicketActivityResource,
  HelpdeskTicketMessageResource,
  I18nService,
  TicketApiService,
  TicketAttachment,
  TicketResource,
  TranslateService,
} from '@core';
import { provideNzIcons } from 'ng-zorro-antd/icon';
import { NzMessageService } from 'ng-zorro-antd/message';
import { NzModalService } from 'ng-zorro-antd/modal';
import { of, throwError } from 'rxjs';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { icons } from '../../../../icons-provider';
import { TicketDetailDrawerComponent } from './ticket-detail-drawer.component';

const TICKET: TicketResource = {
  id: 't-1',
  subject: 'Printer offline',
  title: 'Printer offline',
  description: 'Cannot print',
  type: 'incident',
  priority: 'high',
  impact: 'medium',
  urgency: 'high',
  status: 'open',
  sla_state: 'warning',
  contact_email: 'user@example.com',
  contact_phone: '+41790000000',
  assigned_to_id: 'u-1',
  service_team_id: 'team-1',
} as unknown as TicketResource;

const MESSAGE: HelpdeskTicketMessageResource = {
  id: 'm-1',
  body: 'Checking now',
  visibility: 'public',
  created_at: '2026-01-01T10:00:00Z',
} as unknown as HelpdeskTicketMessageResource;

const ACTIVITY: HelpdeskTicketActivityResource = {
  id: 'a-1',
  description: 'Ticket created',
  created_at: '2026-01-01T09:00:00Z',
} as unknown as HelpdeskTicketActivityResource;

describe('TicketDetailDrawerComponent', () => {
  let fixture: ComponentFixture<TicketDetailDrawerComponent>;
  let component: TicketDetailDrawerComponent;
  let apiMock: Record<string, ReturnType<typeof vi.fn>>;
  let messageMock: {
    success: ReturnType<typeof vi.fn>;
    error: ReturnType<typeof vi.fn>;
    warning: ReturnType<typeof vi.fn>;
  };

  beforeEach(() => {
    const baseMethods: Record<string, ReturnType<typeof vi.fn>> = {
      getTicket: vi.fn().mockReturnValue(of({ data: TICKET })),
      getTicketMessages: vi.fn().mockReturnValue(of({ data: [MESSAGE], meta: { unread: 1 } })),
      markRead: vi.fn().mockReturnValue(of({})),
      getTicketActivities: vi.fn().mockReturnValue(of({ data: [ACTIVITY] })),
      downloadAttachment: vi.fn().mockReturnValue(of(new Blob(['data']))),
      updateTicket: vi.fn().mockReturnValue(of({ data: TICKET })),
      addTicketMessage: vi.fn().mockReturnValue(of({ data: MESSAGE })),
      changeTicketStatus: vi.fn().mockReturnValue(of({ data: { ...TICKET, status: 'resolved' } })),
      assignTicket: vi.fn().mockReturnValue(of({ data: TICKET })),
      resolveTicket: vi.fn().mockReturnValue(of({ data: { ...TICKET, status: 'resolved' } })),
      escalateToFieldService: vi.fn().mockReturnValue(of({ data: {} })),
      closeTicket: vi.fn().mockReturnValue(of({ data: { ...TICKET, status: 'closed' } })),
      reopenTicket: vi.fn().mockReturnValue(of({ data: { ...TICKET, status: 'open' } })),
      getWatchers: vi.fn().mockReturnValue(of({ data: [] })),
      getCannedResponses: vi.fn().mockReturnValue(of({ data: [] })),
      getTicketLinks: vi.fn().mockReturnValue(of({ data: [] })),
      getTimeEntries: vi.fn().mockReturnValue(of({ data: [] })),
      getMacros: vi.fn().mockReturnValue(of({ data: [] })),
    };
    apiMock = new Proxy(baseMethods, {
      get(target, prop: string) {
        if (!(prop in target)) {
          target[prop] = vi.fn().mockReturnValue(of({ data: [] }));
        }
        return target[prop];
      },
    });
    messageMock = { success: vi.fn(), error: vi.fn(), warning: vi.fn() };

    TestBed.configureTestingModule({
      imports: [TicketDetailDrawerComponent],
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        provideNzIcons(icons),
        { provide: TicketApiService, useValue: apiMock },
        { provide: NzMessageService, useValue: messageMock },
        { provide: TranslateService, useValue: { instant: (k: string) => k, translate: (k: string) => k, currentLanguage: signal('en') } },
        { provide: I18nService, useValue: { currentLanguage: signal('en'), translate: (k: string) => k, instant: (k: string) => k } },
      ],
    });

    fixture = TestBed.createComponent(TicketDetailDrawerComponent);
    component = fixture.componentInstance;
    fixture.componentRef.setInput('ticketId', 't-1');
    fixture.componentRef.setInput('open', true);
    fixture.detectChanges();
  });

  it('loads ticket, messages, marks unread as read, and loads activities when opened', () => {
    expect(apiMock['getTicket']).toHaveBeenCalledWith('t-1');
    expect(apiMock['getTicketMessages']).toHaveBeenCalledWith('t-1');
    expect(apiMock['markRead']).toHaveBeenCalledWith('t-1');
    expect(apiMock['getTicketActivities']).toHaveBeenCalledWith('t-1');

    const p = component as unknown as {
      statusColor: () => string;
      priorityColor: () => string;
      slaColor: () => string;
      ticket: { set: (t: TicketResource | null) => void };
      close: () => void;
    };
    expect(p.statusColor()).toBe('blue');
    expect(p.priorityColor()).toBe('warning');
    expect(p.slaColor()).toBe('warning');

    p.ticket.set({ ...TICKET, status: 'new', priority: 'critical', sla_state: 'breached' });
    expect(p.statusColor()).toBe('cyan');
    expect(p.priorityColor()).toBe('error');
    expect(p.slaColor()).toBe('error');

    p.ticket.set({ ...TICKET, status: 'pending_customer', priority: 'low', sla_state: 'ok' });
    expect(p.statusColor()).toBe('purple');
    expect(p.priorityColor()).toBe('default');
    expect(p.slaColor()).toBe('success');

    p.ticket.set({ ...TICKET, status: 'on_hold', priority: 'medium', sla_state: 'paused' });
    expect(p.statusColor()).toBe('warning');
    expect(p.priorityColor()).toBe('blue');
    expect(p.slaColor()).toBe('default');

    p.ticket.set({ ...TICKET, status: 'resolved' });
    expect(p.statusColor()).toBe('success');
    p.ticket.set({ ...TICKET, status: 'closed' });
    expect(p.statusColor()).toBe('default');

    p.close();
    expect(component.open()).toBe(false);
  });

  it('handles ticket load errors', () => {
    apiMock['getTicket'].mockReturnValueOnce(throwError(() => ({ error: { detail: 'Load fail' } })));
    apiMock['getTicketMessages'].mockReturnValueOnce(throwError(() => new Error('Msg fail')));
    apiMock['getTicketActivities'].mockReturnValueOnce(throwError(() => new Error('Act fail')));
    component.loadTicket('t-1');
    expect(messageMock.error).toHaveBeenCalledWith('Load fail');
  });

  it('saves ticket details, handles invalid form and server errors', () => {
    const updatedSpy = vi.fn();
    component.updated.subscribe(updatedSpy);

    const p = component as unknown as {
      form: { patchValue: (v: Record<string, unknown>) => void };
      saveDetails: () => void;
      getErrorMessage: (name: string) => string | null;
    };

    p.form.patchValue({ subject: '' });
    p.saveDetails();
    expect(apiMock['updateTicket']).not.toHaveBeenCalled();

    p.form.patchValue({ subject: 'Updated subject' });
    p.saveDetails();
    expect(apiMock['updateTicket']).toHaveBeenCalledWith('t-1', expect.objectContaining({ subject: 'Updated subject' }));
    expect(messageMock.success).toHaveBeenCalledWith('TICKET_TOOLS.MSG_TICKET_AGGIORNATO');
    expect(updatedSpy).toHaveBeenCalledTimes(1);

    apiMock['updateTicket'].mockReturnValueOnce(
      throwError(() => new HttpErrorResponse({ status: 422, error: { errors: { subject: ['Too short'] } } })),
    );
    p.saveDetails();
    expect(p.getErrorMessage('subject')).toBe('Too short');

    messageMock.error.mockClear();
    p.form.patchValue({ subject: 'Updated subject' });
    apiMock['updateTicket'].mockReturnValueOnce(throwError(() => ({ error: { detail: 'Server down' } })));
    p.saveDetails();
    expect(messageMock.error).toHaveBeenCalledWith('Server down');
  });

  it('posts replies, inserts reply templates, and downloads attachments', () => {
    const p = component as unknown as {
      insertReply: (text: string) => void;
      postReply: () => void;
      downloadAttachment: (a: TicketAttachment) => void;
    };

    p.insertReply('Hello customer');
    p.postReply();
    expect(apiMock['addTicketMessage']).toHaveBeenCalledWith('t-1', { body: 'Hello customer', visibility: 'public' });
    expect(messageMock.success).toHaveBeenCalledWith('TICKET_TOOLS.MSG_MESSAGGIO_INVIATO');

    apiMock['addTicketMessage'].mockReturnValueOnce(throwError(() => ({ error: { detail: 'Reply err' } })));
    p.insertReply('Retry');
    p.postReply();
    expect(messageMock.error).toHaveBeenCalledWith('Reply err');

    const createUrlSpy = vi.spyOn(URL, 'createObjectURL').mockReturnValue('blob:att');
    const revokeUrlSpy = vi.spyOn(URL, 'revokeObjectURL').mockImplementation(() => undefined);
    const clickSpy = vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => undefined);
    p.downloadAttachment({ id: 'att-1', filename: 'log.txt' } as TicketAttachment);
    expect(apiMock['downloadAttachment']).toHaveBeenCalledWith('t-1', 'att-1');
    createUrlSpy.mockRestore();
    revokeUrlSpy.mockRestore();
    clickSpy.mockRestore();

    apiMock['downloadAttachment'].mockReturnValueOnce(throwError(() => new Error('DL err')));
    p.downloadAttachment({ id: 'att-1', filename: 'log.txt' } as TicketAttachment);
    expect(messageMock.error).toHaveBeenCalledWith('TICKET_TOOLS.MSG_ERRORE_NEL_DOWNLOAD_DELL_ALLEGATO');
  });

  it('executes status change, assign, resolve, escalate, close, and reopen workflows', () => {
    const confirmSpy = vi.spyOn(NzModalService.prototype, 'confirm').mockImplementation((opts) => {
      if (opts && typeof opts.nzOnOk === 'function') {
        (opts.nzOnOk as () => void)();
      }
      return {} as never;
    });

    const p = component as unknown as {
      openStatusModal: () => void;
      confirmStatusChange: () => void;
      openAssignModal: () => void;
      assignedUserId: { set: (v: string) => void };
      confirmAssign: () => void;
      openResolveModal: () => void;
      confirmResolve: () => void;
      escalateToFieldService: () => void;
      confirmClose: () => void;
      confirmReopen: () => void;
      onToolsChanged: () => void;
      onTimeLogged: () => void;
    };

    p.openStatusModal();
    p.confirmStatusChange();
    expect(apiMock['changeTicketStatus']).toHaveBeenCalled();

    p.openAssignModal();
    p.assignedUserId.set('');
    p.confirmAssign();
    expect(messageMock.warning).toHaveBeenCalled();

    p.assignedUserId.set('u-2');
    p.confirmAssign();
    expect(apiMock['assignTicket']).toHaveBeenCalled();

    p.openResolveModal();
    p.confirmResolve();
    expect(apiMock['resolveTicket']).toHaveBeenCalled();

    p.escalateToFieldService();
    expect(apiMock['escalateToFieldService']).toHaveBeenCalled();

    p.confirmClose();
    expect(apiMock['closeTicket']).toHaveBeenCalled();

    p.confirmReopen();
    expect(apiMock['reopenTicket']).toHaveBeenCalled();

    p.onToolsChanged();
    p.onTimeLogged();

    confirmSpy.mockRestore();
  });
});
