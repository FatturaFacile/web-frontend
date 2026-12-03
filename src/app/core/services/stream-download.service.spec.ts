import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { provideHttpClient } from '@angular/common/http';
import { TestBed } from '@angular/core/testing';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { environment } from '@env';
import {
  DownloadProgress,
  fileNameFromDisposition,
  StreamDownloadService,
} from './stream-download.service';

describe('fileNameFromDisposition', () => {
  it('reads the plain and the encoded file name', () => {
    expect(fileNameFromDisposition('attachment; filename="contacts-20270118.csv"')).toBe(
      'contacts-20270118.csv',
    );
    expect(fileNameFromDisposition("attachment; filename*=UTF-8''citt%C3%A0.csv")).toBe(
      'città.csv',
    );
    expect(fileNameFromDisposition('attachment; filename=plain.xml')).toBe('plain.xml');
  });

  it('returns null without a usable header', () => {
    expect(fileNameFromDisposition(null)).toBeNull();
    expect(fileNameFromDisposition('inline')).toBeNull();
    expect(fileNameFromDisposition("attachment; filename*=UTF-8''%E0%A4%A")).toBeNull();
  });
});

describe('StreamDownloadService', () => {
  let http: HttpTestingController;
  let service: StreamDownloadService;
  const createUrl = vi.fn(() => 'blob:test');
  const revokeUrl = vi.fn();

  beforeEach(() => {
    vi.useFakeTimers();
    URL.createObjectURL = createUrl;
    URL.revokeObjectURL = revokeUrl;
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting()],
    });
    http = TestBed.inject(HttpTestingController);
    service = TestBed.inject(StreamDownloadService);
  });

  afterEach(() => {
    http.verify();
    vi.useRealTimers();
    vi.clearAllMocks();
  });

  it('streams the file as a blob, reports progress and saves it under the name of the server', () => {
    const clicked: string[] = [];
    vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(function (
      this: HTMLAnchorElement,
    ) {
      clicked.push(this.download);
    });
    const events: DownloadProgress[] = [];

    service
      .download('/platform/data/contacts/stream', { format: 'csv' }, 'fallback.csv')
      .subscribe((event) => events.push(event));
    const request = http.expectOne(
      `${environment.apiBaseUrl}/platform/data/contacts/stream?format=csv`,
    );
    expect(request.request.responseType).toBe('blob');

    request.event({ type: 3 /* DownloadProgress */, loaded: 50, total: 100 });
    request.flush(new Blob(['a,b\n1,2\n']), {
      headers: { 'Content-Disposition': 'attachment; filename="contacts-1.csv"' },
    });

    expect(events[0]).toEqual({ percent: 50, loaded: 50, done: false });
    expect(events.at(-1)?.done).toBe(true);
    expect(clicked).toEqual(['contacts-1.csv']);
    expect(createUrl).toHaveBeenCalledTimes(1);

    vi.runAllTimers();
    expect(revokeUrl).toHaveBeenCalledWith('blob:test');
  });

  it('reports no percentage while the size of a streamed response is unknown and falls back to the given name', () => {
    const clicked: string[] = [];
    vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(function (
      this: HTMLAnchorElement,
    ) {
      clicked.push(this.download);
    });
    const events: DownloadProgress[] = [];

    service
      .download('/platform/tasks/1/download', {}, 'fallback.csv')
      .subscribe((event) => events.push(event));
    const request = http.expectOne(`${environment.apiBaseUrl}/platform/tasks/1/download`);
    request.event({ type: 3, loaded: 1024 });
    request.flush(new Blob(['x']));

    expect(events[0].percent).toBeNull();
    expect(clicked).toEqual(['fallback.csv']);
  });

  it('fails the stream when the server refuses, without saving anything', () => {
    const click = vi
      .spyOn(HTMLAnchorElement.prototype, 'click')
      .mockImplementation(() => undefined);
    let failed = false;

    service.download('/platform/tasks/1/download').subscribe({ error: () => (failed = true) });
    http
      .expectOne(`${environment.apiBaseUrl}/platform/tasks/1/download`)
      .flush(new Blob(), { status: 409, statusText: 'Conflict' });

    expect(failed).toBe(true);
    expect(click).not.toHaveBeenCalled();
  });
});
