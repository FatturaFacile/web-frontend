import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { environment } from '@env';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { CertifiedMailApiService } from './certified-mail-api.service';

describe('CertifiedMailApiService', () => {
  let service: CertifiedMailApiService;
  let http: HttpTestingController;
  const base = `${environment.apiBaseUrl}/certified-mail`;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [CertifiedMailApiService, provideHttpClient(), provideHttpClientTesting()],
    });
    service = TestBed.inject(CertifiedMailApiService);
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => http.verify());

  it('lists the messages with the filters and drops the client-only ones', () => {
    service
      .listMessages({
        provider_type: 'pec_it',
        urgency_level: 'critical_red',
        escalated: true,
        q: 'cartella',
      })
      .subscribe();
    const request = http.expectOne((req) => req.url === `${base}/messages`);

    expect(request.request.params.get('provider_type')).toBe('pec_it');
    expect(request.request.params.get('urgency_level')).toBe('critical_red');
    expect(request.request.params.get('q')).toBe('cartella');
    expect(request.request.params.has('escalated')).toBe(false);
    request.flush({ data: [] });
  });

  it('reads one message and the dashboard statistics', () => {
    service.getMessage('m1').subscribe();
    http.expectOne(`${base}/messages/m1`).flush({ data: {} });

    service.getDashboardStats().subscribe();
    http.expectOne(`${base}/dashboard-stats`).flush({ data: {} });
  });

  it('posts the handling actions of a message', () => {
    service.acknowledge('m1').subscribe();
    const acknowledge = http.expectOne(`${base}/messages/m1/acknowledge`);
    expect(acknowledge.request.method).toBe('POST');
    acknowledge.flush({ data: {} });

    service.assign('m1', { user_id: 'u1' }).subscribe();
    const assign = http.expectOne(`${base}/messages/m1/assign`);
    expect(assign.request.body).toEqual({ user_id: 'u1' });
    assign.flush({ data: {} });

    service.linkEntity('m1', 'legal_case', null).subscribe();
    const link = http.expectOne(`${base}/messages/m1/link-entity`);
    expect(link.request.body).toEqual({ entity_type: 'legal_case', entity_id: null });
    link.flush({ data: {} });

    service.setTriage('m1', 'archived').subscribe();
    const triage = http.expectOne(`${base}/messages/m1/triage`);
    expect(triage.request.body).toEqual({ triage_status: 'archived' });
    triage.flush({ data: {} });

    service.preserve('m1').subscribe();
    http.expectOne(`${base}/messages/m1/preserve`).flush({ data: {} });
  });

  it('sends a reply as multipart form data', () => {
    const file = new File(['x'], 'opposizione.pdf', { type: 'application/pdf' });
    service
      .reply('m1', {
        subject: 'S',
        body: 'B',
        template_id: 't1',
        to_addresses: ['a@pec.it'],
        attachments: [file],
      })
      .subscribe();
    const request = http.expectOne(`${base}/messages/m1/reply`);
    const form = request.request.body as FormData;

    expect(form.get('subject')).toBe('S');
    expect(form.get('template_id')).toBe('t1');
    expect(form.getAll('to_addresses[]')).toEqual(['a@pec.it']);
    expect(form.getAll('attachments[]')).toHaveLength(1);
    request.flush({ data: {} });
  });

  it('downloads the evidence files as blobs', () => {
    service.downloadEnvelopePart('m1', 'daticert').subscribe();
    const part = http.expectOne(`${base}/messages/m1/download/daticert`);
    expect(part.request.responseType).toBe('blob');
    part.flush(new Blob(['x']));

    service.downloadAttachment('m1', 'a1').subscribe();
    const attachment = http.expectOne(`${base}/messages/m1/attachments/a1/download`);
    expect(attachment.request.responseType).toBe('blob');
    attachment.flush(new Blob(['x']));
  });

  it('manages accounts, tests the connection and syncs', () => {
    service.listAccounts().subscribe();
    http.expectOne(`${base}/accounts`).flush({ data: [] });

    service.testConnection('a1').subscribe();
    expect(http.expectOne(`${base}/accounts/a1/test-connection`).request.method).toBe('POST');

    service.syncAccount('a1').subscribe();
    expect(http.expectOne(`${base}/accounts/a1/sync`).request.method).toBe('POST');

    service.deleteAccount('a1').subscribe();
    expect(http.expectOne(`${base}/accounts/a1`).request.method).toBe('DELETE');
  });

  it('lists and resolves deadlines, and looks up the ERP entities', () => {
    service.listDeadlines({ status: 'open', urgency_level: 'warning_amber' }).subscribe();
    const list = http.expectOne((req) => req.url === `${base}/deadlines`);
    expect(list.request.params.get('status')).toBe('open');
    list.flush({ data: [] });

    service.resolveDeadline('d1', 'done').subscribe();
    const resolve = http.expectOne(`${base}/deadlines/d1/resolve`);
    expect(resolve.request.body).toEqual({ resolution_note: 'done' });
    resolve.flush({ data: {} });

    service.lookupEntities('customer', 'ros').subscribe();
    const lookup = http.expectOne((req) => req.url === `${base}/entity-lookup`);
    expect(lookup.request.params.get('type')).toBe('customer');
    expect(lookup.request.params.get('q')).toBe('ros');
    lookup.flush({ data: [] });
  });

  it('manages and renders the reply templates', () => {
    service.listTemplates().subscribe();
    http.expectOne(`${base}/reply-templates`).flush({ data: [] });

    service.renderTemplate('t1', 'm1').subscribe();
    const render = http.expectOne(`${base}/reply-templates/t1/render`);
    expect(render.request.body).toEqual({ message_id: 'm1' });
    render.flush({ data: {} });

    service.deleteTemplate('t1').subscribe();
    expect(http.expectOne(`${base}/reply-templates/t1`).request.method).toBe('DELETE');
  });
});
