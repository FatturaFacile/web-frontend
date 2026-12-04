import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { environment } from '@env';
import { describe, expect, it, beforeEach, afterEach } from 'vitest';
import { HcmDashboardApiService } from './hcm-dashboard-api.service';
import { dashboardFixture } from './hcm-dashboard.fixtures';
import { HcmDashboardStore } from './hcm-dashboard.store';

const URL = `${environment.apiBaseUrl}/hr/hcm-dashboard`;

describe('HcmDashboardApiService', () => {
  let http: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({ providers: [provideHttpClient(), provideHttpClientTesting()] });
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => http.verify());

  it('asks for the window and leaves out the payroll month it was not given', () => {
    TestBed.inject(HcmDashboardApiService).dashboard({ days: 90 }).subscribe();

    const req = http.expectOne((r) => r.url === URL);
    expect(req.request.method).toBe('GET');
    expect(req.request.params.get('days')).toBe('90');
    expect(req.request.params.has('year')).toBe(false);
    expect(req.request.params.has('month')).toBe(false);
    req.flush({ success: true, message: '', data: dashboardFixture() });
  });

  it('sends the payroll month when both parts are given', () => {
    TestBed.inject(HcmDashboardApiService).dashboard({ days: 30, year: 2026, month: 9 }).subscribe();

    const req = http.expectOne((r) => r.url === URL);
    expect(req.request.params.get('year')).toBe('2026');
    expect(req.request.params.get('month')).toBe('9');
    req.flush({ success: true, message: '', data: dashboardFixture() });
  });
});

describe('HcmDashboardStore', () => {
  let http: HttpTestingController;
  let store: HcmDashboardStore;

  beforeEach(() => {
    TestBed.configureTestingModule({ providers: [provideHttpClient(), provideHttpClientTesting()] });
    http = TestBed.inject(HttpTestingController);
    store = TestBed.inject(HcmDashboardStore);
  });

  afterEach(() => http.verify());

  it('starts with a 60 day window and nothing loaded', () => {
    expect(store.days()).toBe(60);
    expect(store.data()).toBeNull();
    expect(store.empty()).toBe(false);
    expect(store.loading()).toBe(false);
    expect(store.failed()).toBe(false);
  });

  it('loads the report into the signals and clears the loading flag', () => {
    store.load().subscribe();
    expect(store.loading()).toBe(true);

    http.expectOne((r) => r.url === URL).flush({ success: true, message: '', data: dashboardFixture() });

    expect(store.loading()).toBe(false);
    expect(store.headcount()?.total).toBe(4);
    expect(store.pendingLeave()?.count).toBe(3);
    expect(store.payroll()?.blocking_anomalies).toBe(2);
    expect(store.failed()).toBe(false);
  });

  it('uses the window the user picked', () => {
    store.setDays(180);
    store.load().subscribe();

    const req = http.expectOne((r) => r.url === URL);
    expect(req.request.params.get('days')).toBe('180');
    req.flush({ success: true, message: '', data: dashboardFixture() });
  });

  it('flags an empty company when nobody is employed', () => {
    store.load().subscribe();
    const empty = dashboardFixture();
    empty.headcount.total = 0;
    http.expectOne((r) => r.url === URL).flush({ success: true, message: '', data: empty });

    expect(store.empty()).toBe(true);
  });

  it('flags a failed load and stops loading', () => {
    store.load().subscribe({ error: () => undefined });
    http.expectOne((r) => r.url === URL).flush({ detail: 'down' }, { status: 500, statusText: 'Server Error' });

    expect(store.failed()).toBe(true);
    expect(store.loading()).toBe(false);
  });

  it('clears the failure flag on the next attempt', () => {
    store.load().subscribe({ error: () => undefined });
    http.expectOne((r) => r.url === URL).flush({}, { status: 500, statusText: 'Server Error' });
    expect(store.failed()).toBe(true);

    store.load().subscribe();
    expect(store.failed()).toBe(false);
    http.expectOne((r) => r.url === URL).flush({ success: true, message: '', data: dashboardFixture() });
  });
});
