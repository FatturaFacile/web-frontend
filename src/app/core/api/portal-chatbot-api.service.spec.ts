import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { environment } from '@env';
import { Observable } from 'rxjs';
import { describe, expect, it } from 'vitest';
import { apiCaseBuilders, describeApiCases } from '../../../testing/api-cases';
import {
  PortalChatbotAdminApiService,
  PortalChatbotWidgetApiService,
} from './portal-chatbot-api.service';

const portal = { mode: 'portal' } as never;
const supplier = { mode: 'supplier', supplierToken: 'test-supplier' } as never;
const visitor = { mode: 'public', publicKey: 'a b' } as never;

const widget = apiCaseBuilders<PortalChatbotWidgetApiService>('/portal/chatbot');

describeApiCases('PortalChatbotWidgetApiService', PortalChatbotWidgetApiService, [
  widget.get((s) => s.getConfig(portal), '/widget-config'),
  widget.post((s) => s.startSession(portal, null), '/sessions', {}),
  widget.post((s) => s.startSession(portal, 'it' as never), '/sessions', { locale: 'it' }),
  widget.get((s) => s.getMessages(portal, 's1', 3, null, null), '/sessions/s1/messages', {
    after: '3',
  }),
  widget.post((s) => s.sendMessage(portal, 's1', 'hi', null, null), '/sessions/s1/messages', {
    message: 'hi',
  }),
  widget.post((s) => s.requestHuman(portal, 's1', null, null), '/sessions/s1/handoff', {}),
  widget.post((s) => s.rate(portal, 's1', 5, null, null), '/sessions/s1/rating', {
    rating: 5,
    comment: null,
  }),
  widget.post(
    (s) => s.invoiceDownload(portal, 's1', 'i1', null),
    '/sessions/s1/cards/invoice-download',
    { invoice_id: 'i1' },
  ),
  widget.post(
    (s) => s.paymentIntent(portal, 's1', 'i1', null, null),
    '/sessions/s1/cards/payment-intent',
    { invoice_id: 'i1', payment_method: null },
  ),
]);

describe('PortalChatbotWidgetApiService entrances', () => {
  const entrances: [string, (s: PortalChatbotWidgetApiService) => Observable<unknown>, string][] = [
    ['supplier', (s) => s.getConfig(supplier), '/supplier-self-service/chatbot/widget-config'],
    ['public', (s) => s.getConfig(visitor), '/chatbot/public/a%20b/widget-config'],
  ];

  function setup() {
    TestBed.configureTestingModule({
      providers: [PortalChatbotWidgetApiService, provideHttpClient(), provideHttpClientTesting()],
    });
    return {
      service: TestBed.inject(PortalChatbotWidgetApiService),
      http: TestBed.inject(HttpTestingController),
    };
  }

  it.each(entrances)('uses the routes of the %s entrance', (_name, call, path) => {
    const { service, http } = setup();

    call(service).subscribe();
    http.expectOne((r) => r.url === `${environment.apiBaseUrl}${path}`).flush({});

    http.verify();
  });

  it('sends the supplier, session and locale headers', () => {
    const { service, http } = setup();

    service.getMessages(supplier, 's1', 0, 'session', 'it' as never).subscribe();
    const request = http.expectOne((r) => r.url.endsWith('/sessions/s1/messages'));
    request.flush({});

    expect(request.request.headers.get('X-Supplier-Token')).toBe('test-supplier');
    expect(request.request.headers.get('X-Chat-Session-Token')).toBe('session');
    expect(request.request.headers.get('X-Chat-Locale')).toBe('it');
    http.verify();
  });
});

const { get, post, put, remove } = apiCaseBuilders<PortalChatbotAdminApiService>('/portal-chatbot');

const body = {} as never;

describeApiCases('PortalChatbotAdminApiService', PortalChatbotAdminApiService, [
  get((s) => s.listHandoffs({ mine: true } as never), '/handoffs', { mine: '1' }),
  get((s) => s.getDossier('h1'), '/handoffs/h1'),
  get((s) => s.getTranscript('h1', 2), '/handoffs/h1/messages', { after: '2' }),
  post((s) => s.claimHandoff('h1'), '/handoffs/h1/claim', {}),
  post((s) => s.replyToHandoff('h1', 'hi'), '/handoffs/h1/reply', { message: 'hi' }),
  post((s) => s.resolveHandoff('h1', null), '/handoffs/h1/resolve', { note: null }),
  get((s) => s.getOptions(), '/options'),
  get((s) => s.listChannels(), '/channels'),
  post((s) => s.createChannel(body), '/channels'),
  put((s) => s.updateChannel('c1', {}), '/channels/c1', {}),
  post((s) => s.rotateChannelKey('c1'), '/channels/c1/rotate-key', {}),
  remove((s) => s.deleteChannel('c1'), '/channels/c1'),
  get((s) => s.listDocuments('it', 'faq'), '/knowledge/documents', {
    locale: 'it',
    source_type: 'faq',
  }),
  post((s) => s.saveDocument(body), '/knowledge/documents'),
  remove((s) => s.deleteDocument('faq', 'a b', 'it'), '/knowledge/documents/faq/a%20b'),
  get((s) => s.getKnowledgeStatus(), '/knowledge/status'),
  post((s) => s.reindexKnowledge('k1'), '/knowledge/reindex', {}),
]);
