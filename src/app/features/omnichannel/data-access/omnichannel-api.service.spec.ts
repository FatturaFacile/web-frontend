import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { OmnichannelApiService } from './omnichannel-api.service';

describe('OmnichannelApiService', () => {
  let service: OmnichannelApiService;
  let http: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [OmnichannelApiService, provideHttpClient(), provideHttpClientTesting()],
    });
    service = TestBed.inject(OmnichannelApiService);
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => http.verify());

  it('lists the accounts', () => {
    service.getAccounts().subscribe((response) => expect(response.data).toEqual([]));

    const req = http.expectOne((r) => r.url.endsWith('/omnichannel/accounts'));
    expect(req.request.method).toBe('GET');
    req.flush({ success: true, message: '', data: [], meta: { current_page: 1, last_page: 1, per_page: 25, total: 0 } });
  });

  it('creates, updates, tests and deletes an account', () => {
    service
      .createAccount({ channel_type: 'sms_twilio', display_name: 'Twilio CH', credentials: { account_sid: 'AC1', auth_token: 't' } })
      .subscribe();
    const create = http.expectOne((r) => r.url.endsWith('/omnichannel/accounts') && r.method === 'POST');
    expect(create.request.body).toMatchObject({ channel_type: 'sms_twilio', credentials: { account_sid: 'AC1' } });
    create.flush({ success: true, message: '', data: {} });

    service.updateAccount('a1', { fallback_delay_minutes: 10 }).subscribe();
    const update = http.expectOne((r) => r.url.endsWith('/omnichannel/accounts/a1'));
    expect(update.request.method).toBe('PUT');
    expect(update.request.body).toEqual({ fallback_delay_minutes: 10 });
    update.flush({ success: true, message: '', data: {} });

    service.testAccountConnection('a1').subscribe((response) => expect(response.data.ok).toBe(true));
    const test = http.expectOne((r) => r.url.endsWith('/omnichannel/accounts/a1/test-connection'));
    expect(test.request.method).toBe('POST');
    test.flush({ success: true, message: '', data: { ok: true, message: 'ok' } });

    service.deleteAccount('a1').subscribe();
    const remove = http.expectOne((r) => r.url.endsWith('/omnichannel/accounts/a1'));
    expect(remove.request.method).toBe('DELETE');
    remove.flush({ success: true, message: '', data: null });
  });

  it('filters templates and drops empty filters', () => {
    service.getTemplates({ locale_code: 'it-CH', category: 'utility', approval_status: undefined }).subscribe();

    const req = http.expectOne((r) => r.url.endsWith('/omnichannel/templates'));
    expect(req.request.params.get('locale_code')).toBe('it-CH');
    expect(req.request.params.get('category')).toBe('utility');
    expect(req.request.params.has('approval_status')).toBe(false);
    req.flush({ success: true, message: '', data: [], meta: {} });
  });

  it('previews a template with its variables', () => {
    service.previewTemplate({ body_text: 'Hello {{1}}', variables: { '1': 'Anna' } }).subscribe();

    const req = http.expectOne((r) => r.url.endsWith('/omnichannel/templates/preview'));
    expect(req.request.method).toBe('POST');
    expect(req.request.body.variables).toEqual({ '1': 'Anna' });
    req.flush({ success: true, message: '', data: { rendered_body: 'Hello Anna', buttons: [] } });
  });

  it('sends thread filters as query parameters', () => {
    service.getThreads({ assigned: 'mine', status: 'open', search: 'rossi', linked_entity_type: 'invoice' }).subscribe();

    const req = http.expectOne((r) => r.url.endsWith('/omnichannel/threads'));
    expect(req.request.params.get('assigned')).toBe('mine');
    expect(req.request.params.get('status')).toBe('open');
    expect(req.request.params.get('search')).toBe('rossi');
    expect(req.request.params.get('linked_entity_type')).toBe('invoice');
    req.flush({ success: true, message: '', data: [], meta: {} });
  });

  it('loads messages, replies, assigns, changes status and marks as read', () => {
    service.getThreadMessages('t1', 2, 50).subscribe();
    const messages = http.expectOne((r) => r.url.endsWith('/omnichannel/threads/t1/messages'));
    expect(messages.request.params.get('page')).toBe('2');
    expect(messages.request.params.get('per_page')).toBe('50');
    messages.flush({ success: true, message: '', data: [], meta: {} });

    service.replyToThread('t1', 'Hello').subscribe();
    const reply = http.expectOne((r) => r.url.endsWith('/omnichannel/threads/t1/reply'));
    expect(reply.request.body).toEqual({ body: 'Hello' });
    reply.flush({ success: true, message: '', data: {} });

    service.assignThread('t1', null).subscribe();
    const assign = http.expectOne((r) => r.url.endsWith('/omnichannel/threads/t1/assign'));
    expect(assign.request.body).toEqual({ user_id: null });
    assign.flush({ success: true, message: '', data: {} });

    service.changeThreadStatus('t1', 'resolved').subscribe();
    const status = http.expectOne((r) => r.url.endsWith('/omnichannel/threads/t1/status'));
    expect(status.request.body).toEqual({ status: 'resolved' });
    status.flush({ success: true, message: '', data: {} });

    service.markThreadRead('t1').subscribe();
    http.expectOne((r) => r.url.endsWith('/omnichannel/threads/t1/read') && r.method === 'POST').flush({ success: true, message: '', data: {} });
  });

  it('dispatches a template message from an ERP record and reads its context', () => {
    service
      .dispatchMessage({ template_id: 'tpl', entity_type: 'invoice', entity_id: 'inv-1', attach_pdf: true, include_payment_link: false })
      .subscribe();
    const dispatch = http.expectOne((r) => r.url.endsWith('/omnichannel/messages/dispatch'));
    expect(dispatch.request.body).toMatchObject({ entity_type: 'invoice', attach_pdf: true });
    dispatch.flush({ success: true, message: '', data: {} });

    service.getEntityContext('appointment', 'app-1').subscribe();
    const context = http.expectOne((r) => r.url.endsWith('/omnichannel/entities/appointment/app-1/context'));
    expect(context.request.method).toBe('GET');
    context.flush({ success: true, message: '', data: {} });
  });

  it('reads compliance, assignees, consents and analytics', () => {
    service.getThreadCompliance('t1').subscribe();
    http.expectOne((r) => r.url.endsWith('/omnichannel/threads/t1/compliance')).flush({ success: true, message: '', data: {} });

    service.getAssignees().subscribe();
    http.expectOne((r) => r.url.endsWith('/omnichannel/assignees')).flush({ success: true, message: '', data: [] });

    service.getConsents('+41791234567').subscribe();
    const consents = http.expectOne((r) => r.url.endsWith('/omnichannel/consents'));
    expect(consents.request.params.get('phone_e164')).toBe('+41791234567');
    consents.flush({ success: true, message: '', data: [], meta: {} });

    service.optOutConsent('c1', 'asked').subscribe();
    const optOut = http.expectOne((r) => r.url.endsWith('/omnichannel/consents/c1/opt-out'));
    expect(optOut.request.body).toEqual({ reason: 'asked' });
    optOut.flush({ success: true, message: '', data: {} });

    service.getAnalytics().subscribe();
    http.expectOne((r) => r.url.endsWith('/omnichannel/analytics')).flush({ success: true, message: '', data: {} });
  });
});
