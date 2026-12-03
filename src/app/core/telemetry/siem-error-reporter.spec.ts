import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { ErrorHandler } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { AuthStore } from '../auth/auth.store';
import { SiemErrorReporter } from './siem-error-reporter';
import { TelemetryErrorHandler } from './telemetry-error-handler';
import { TelemetryService } from './telemetry.service';

describe('SiemErrorReporter', () => {
  let http: HttpTestingController;
  const auth = { isAuthenticated: vi.fn() };

  beforeEach(() => {
    vi.useFakeTimers();
    auth.isAuthenticated.mockReset().mockReturnValue(true);
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        { provide: AuthStore, useValue: auth },
      ],
    });
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => {
    vi.useRealTimers();
    http.verify();
  });

  it('builds W3C ids, the component and the scrubbed message of an error', () => {
    const report = TestBed.inject(SiemErrorReporter).toReport(
      new TypeError('failed with password=hunter2'),
      '/invoices',
    );

    expect(report.trace_id).toMatch(/^[0-9a-f]{32}$/);
    expect(report.span_id).toMatch(/^[0-9a-f]{16}$/);
    expect(report.trace_id).not.toMatch(/^0+$/);
    expect(report.service_component).toBe('AngularWeb');
    expect(report.severity).toBe('Error');
    expect(report.exception_class).toBe('TypeError');
    expect(report.message).not.toContain('hunter2');
    expect(report.request_route).toBe('/invoices');
  });

  it('sends a signed-in user error to the tenant endpoint after a short delay, batched and without duplicates', () => {
    const reporter = TestBed.inject(SiemErrorReporter);

    reporter.report(new Error('first'));
    reporter.report(new Error('first'));
    reporter.report(new Error('second'));
    http.expectNone((req) => req.url.includes('/telemetry/errors'));

    vi.advanceTimersByTime(2000);

    const request = http.expectOne((req) => req.url.endsWith('/telemetry/errors'));
    expect(request.request.method).toBe('POST');
    expect(request.request.body.errors).toHaveLength(2);
    request.flush({});
  });

  it('uses the public throttled endpoint when nobody is signed in', () => {
    auth.isAuthenticated.mockReturnValue(false);

    TestBed.inject(SiemErrorReporter).report(new Error('boot failed'));
    vi.advanceTimersByTime(2000);

    http.expectOne((req) => req.url.endsWith('/telemetry/errors/public')).flush({});
  });

  it('flushes at once when the batch is full', () => {
    const reporter = TestBed.inject(SiemErrorReporter);

    for (let index = 0; index < 10; index++) {
      reporter.report(new Error(`error ${index}`));
    }

    http.expectOne((req) => req.url.endsWith('/telemetry/errors')).flush({});
  });

  it('never raises an error when the API refuses the report', () => {
    TestBed.inject(SiemErrorReporter).report(new Error('x'));
    vi.advanceTimersByTime(2000);

    const request = http.expectOne((req) => req.url.endsWith('/telemetry/errors'));

    expect(() => request.flush({}, { status: 500, statusText: 'Server Error' })).not.toThrow();
  });
});

describe('TelemetryErrorHandler with the SIEM reporter', () => {
  it('reports the error to the SIEM log and still logs it', () => {
    const siem = { report: vi.fn() };
    const consoleError = vi.spyOn(console, 'error').mockImplementation(() => undefined);
    TestBed.configureTestingModule({
      providers: [
        { provide: TelemetryService, useValue: { recordError: vi.fn() } },
        { provide: SiemErrorReporter, useValue: siem },
        { provide: ErrorHandler, useClass: TelemetryErrorHandler },
      ],
    });
    const error = new Error('boom');

    TestBed.inject(ErrorHandler).handleError(error);

    expect(siem.report).toHaveBeenCalledWith(error);
    expect(consoleError).toHaveBeenCalledWith(error);
    consoleError.mockRestore();
  });

  it('survives a failing reporter', () => {
    const consoleError = vi.spyOn(console, 'error').mockImplementation(() => undefined);
    TestBed.configureTestingModule({
      providers: [
        { provide: TelemetryService, useValue: { recordError: vi.fn() } },
        {
          provide: SiemErrorReporter,
          useValue: {
            report: () => {
              throw new Error('reporter down');
            },
          },
        },
        { provide: ErrorHandler, useClass: TelemetryErrorHandler },
      ],
    });

    expect(() => TestBed.inject(ErrorHandler).handleError(new Error('boom'))).not.toThrow();
    consoleError.mockRestore();
  });
});
