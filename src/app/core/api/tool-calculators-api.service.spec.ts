import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { Observable } from 'rxjs';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { LOCALLY_HANDLED_ERROR_STATUSES } from '../http/error-handling.context';
import { ToolCalculatorsApiService } from './tool-calculators-api.service';

describe('ToolCalculatorsApiService', () => {
  let service: ToolCalculatorsApiService;
  let http: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting()],
    });
    service = TestBed.inject(ToolCalculatorsApiService);
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => http.verify());

  it.each([
    ['2026-06-01', '2026-06-01'],
    [undefined, null],
  ])('reads the VAT rates on %s', (day, expected) => {
    service.vatRates(day).subscribe();

    const call = http.expectOne((r) => r.url.endsWith('/tools/vat-calculator/rates'));
    expect(call.request.method).toBe('GET');
    expect(call.request.params.get('on_date')).toBe(expected);
    call.flush({ data: {} });
  });

  it.each([
    ['vat-calculator', () => service.calculateVat({} as never)],
    ['margin-calculator', () => service.calculateMargin({} as never)],
    ['working-hours', () => service.calculateWorkingHours({} as never)],
    ['telework', () => service.calculateTelework({} as never)],
  ] as const)('posts the input of %s and keeps validation errors', (tool, send) => {
    (send as () => Observable<unknown>)().subscribe();

    const call = http.expectOne((r) => r.url.endsWith(`/tools/${tool}/calculate`));
    expect(call.request.method).toBe('POST');
    expect(call.request.context.get(LOCALLY_HANDLED_ERROR_STATUSES)).toEqual([422]);
    call.flush({ data: {} });
  });

  it.each([
    ['working-hours', () => service.workingHoursPdf({} as never)],
    ['telework', () => service.teleworkPdf({} as never)],
  ] as const)('downloads the PDF of %s', (tool, send) => {
    send().subscribe();

    const call = http.expectOne((r) => r.url.endsWith(`/tools/${tool}/pdf`));
    expect(call.request.responseType).toBe('blob');
    call.flush(new Blob());
  });
});
