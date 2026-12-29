import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { ToolCamtApiService } from './tool-camt-api.service';

describe('ToolCamtApiService', () => {
  let service: ToolCamtApiService;
  let http: HttpTestingController;
  const file = new File(['<Document/>'], 'statement.xml');

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting()],
    });
    service = TestBed.inject(ToolCamtApiService);
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => http.verify());

  it('uploads the files to read them', () => {
    service.read([file]).subscribe();

    const request = http.expectOne((r) => r.url.endsWith('/tools/camt-statement/read'));
    const form = request.request.body as FormData;
    expect(request.request.method).toBe('POST');
    expect((form.get('files') as File).name).toBe('statement.xml');
    request.flush({ data: null });
  });

  it('asks for the CSV of the chosen rows', () => {
    service.csv([file], [3, 0]).subscribe();

    const request = http.expectOne((r) => r.url.endsWith('/tools/camt-statement/csv'));
    expect((request.request.body as FormData).get('rows')).toBe('3,0');
    expect(request.request.responseType).toBe('blob');
    request.flush(new Blob(['a;b']));
  });
});
