import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { LOCALLY_HANDLED_ERROR_STATUSES } from '../http/error-handling.context';
import { ToolDraftsApiService } from './tool-drafts-api.service';

describe('ToolDraftsApiService', () => {
  let service: ToolDraftsApiService;
  let http: HttpTestingController;

  const request = { title: 'Offer', schema_version: 1, payload: { netAmount: 10 } };

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting()],
    });
    service = TestBed.inject(ToolDraftsApiService);
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => http.verify());

  it('lists the drafts of a tool by page', () => {
    service.list('quote', { page: 2, per_page: 10 }).subscribe();

    const call = http.expectOne((r) => r.url.endsWith('/tools/quote/documents'));
    expect(call.request.method).toBe('GET');
    expect(call.request.params.get('page')).toBe('2');
    expect(call.request.params.get('per_page')).toBe('10');
    call.flush({ data: [] });
  });

  it('lists without paging parameters', () => {
    service.list('quote').subscribe();

    const call = http.expectOne((r) => r.url.endsWith('/tools/quote/documents'));
    expect(call.request.params.keys()).toEqual([]);
    call.flush({ data: [] });
  });

  it('reads and deletes one draft', () => {
    service.get('telework', 'd1').subscribe();
    const read = http.expectOne((r) => r.url.endsWith('/tools/telework/documents/d1'));
    expect(read.request.method).toBe('GET');
    read.flush({ data: {} });

    service.delete('telework', 'd1').subscribe();
    const removal = http.expectOne((r) => r.url.endsWith('/tools/telework/documents/d1'));
    expect(removal.request.method).toBe('DELETE');
    removal.flush({});
  });

  it('creates a draft with the payload keys untouched and handles 422 itself', () => {
    service.create('quote', request).subscribe();

    const call = http.expectOne((r) => r.url.endsWith('/tools/quote/documents'));
    expect(call.request.method).toBe('POST');
    expect(call.request.body).toEqual(request);
    expect(call.request.context.get(LOCALLY_HANDLED_ERROR_STATUSES)).toEqual([422]);
    call.flush({ data: {} });
  });

  it('updates a draft with its lock version and handles the conflict itself', () => {
    service.update('quote', 'd1', { ...request, lock_version: 3 }).subscribe();

    const call = http.expectOne((r) => r.url.endsWith('/tools/quote/documents/d1'));
    expect(call.request.method).toBe('PUT');
    expect(call.request.body.lock_version).toBe(3);
    expect(call.request.context.get(LOCALLY_HANDLED_ERROR_STATUSES)).toEqual([409, 412, 422]);
    call.flush({ data: {} });
  });
});
