import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { environment } from '@env';
import { Observable } from 'rxjs';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { MspPortalApiService } from './msp-portal-api.service';

describe('MspPortalApiService', () => {
  let service: MspPortalApiService;
  let httpTesting: HttpTestingController;
  const base = `${environment.apiBaseUrl}/portal/msp`;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [MspPortalApiService, provideHttpClient(), provideHttpClientTesting()],
    });
    service = TestBed.inject(MspPortalApiService);
    httpTesting = TestBed.inject(HttpTestingController);
  });

  afterEach(() => {
    httpTesting.verify();
  });

  const cases: [string, string, string, () => Observable<unknown>][] = [
    ['getOverview', 'GET', 'overview', () => service.getOverview()],
    ['listLedger', 'GET', 'contracts/c1/ledger', () => service.listLedger('c1', 2)],
    ['listAssets', 'GET', 'assets', () => service.listAssets()],
    ['listSubscriptions', 'GET', 'cloud-subscriptions', () => service.listSubscriptions()],
    [
      'previewSeatChange',
      'GET',
      'cloud-subscriptions/s1/seat-preview',
      () => service.previewSeatChange('s1', { new_quantity: 12, effective_date: '2028-06-10' }),
    ],
    [
      'requestSeatChange',
      'POST',
      'cloud-subscriptions/s1/seat-requests',
      () => service.requestSeatChange('s1', { new_quantity: 12, effective_date: '2028-06-10' }),
    ],
    ['listSeatRequests', 'GET', 'seat-requests', () => service.listSeatRequests()],
    [
      'approveSeatRequest',
      'POST',
      'seat-requests/e1/approve',
      () => service.approveSeatRequest('e1'),
    ],
    ['rejectSeatRequest', 'POST', 'seat-requests/e1/reject', () => service.rejectSeatRequest('e1')],
    ['listReleaseNotes', 'GET', 'release-notes', () => service.listReleaseNotes()],
    [
      'downloadReleaseNote',
      'GET',
      'release-notes/n1/download',
      () => service.downloadReleaseNote('n1'),
    ],
    [
      'createTicket',
      'POST',
      'tickets',
      () => service.createTicket({ subject: 'Down', description: 'It is down', asset_ids: ['a1'] }),
    ],
  ];

  it.each(cases)('%s calls %s %s', (_name, method, path, call) => {
    call().subscribe();

    const request = httpTesting.expectOne((req) => req.url === `${base}/${path}`);
    expect(request.request.method).toBe(method);
    request.flush(request.request.responseType === 'blob' ? new Blob([]) : {});
  });

  it('pages the ledger of a contract', () => {
    service.listLedger('c1', 3).subscribe();

    const request = httpTesting.expectOne((req) => req.url === `${base}/contracts/c1/ledger`);
    expect(request.request.params.get('page')).toBe('3');
    request.flush({});
  });

  it('downloads the release note as a blob and sends the picked assets of the ticket', () => {
    service.downloadReleaseNote('n1').subscribe();
    const file = httpTesting.expectOne(`${base}/release-notes/n1/download`);
    expect(file.request.responseType).toBe('blob');
    file.flush(new Blob(['# Notes']));

    service
      .createTicket({
        subject: 'Down',
        description: 'x',
        priority: 'high',
        asset_ids: ['a1', 'a2'],
      })
      .subscribe();
    const ticket = httpTesting.expectOne(`${base}/tickets`);
    expect(ticket.request.body).toEqual({
      subject: 'Down',
      description: 'x',
      priority: 'high',
      asset_ids: ['a1', 'a2'],
    });
    ticket.flush({});
  });
});
