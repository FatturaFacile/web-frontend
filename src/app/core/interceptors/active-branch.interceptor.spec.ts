import { HttpClient, provideHttpClient, withInterceptors } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { environment } from '@env';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { TEST_API_BASE_URL, TEST_API_ORIGIN } from '../../../testing/api';
import { ACTIVE_BRANCH_STORAGE_KEY } from '../state/active-branch.store';
import { ACTIVE_BRANCH_HEADER, activeBranchInterceptor } from './active-branch.interceptor';

describe('activeBranchInterceptor', () => {
  let http: HttpClient;
  let httpTesting: HttpTestingController;
  const originalApiBaseUrl = environment.apiBaseUrl;

  beforeEach(() => {
    localStorage.clear();
    environment.apiBaseUrl = TEST_API_BASE_URL;
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(withInterceptors([activeBranchInterceptor])),
        provideHttpClientTesting(),
      ],
    });
    http = TestBed.inject(HttpClient);
    httpTesting = TestBed.inject(HttpTestingController);
  });

  afterEach(() => {
    httpTesting.verify();
    TestBed.resetTestingModule();
    localStorage.clear();
    environment.apiBaseUrl = originalApiBaseUrl;
  });

  it('adds the header with the chosen branch to the API calls', () => {
    localStorage.setItem(ACTIVE_BRANCH_STORAGE_KEY, 'branch-1');

    http.get(`${TEST_API_ORIGIN}/api/v1/sales/invoices`).subscribe();

    const req = httpTesting.expectOne(`${TEST_API_ORIGIN}/api/v1/sales/invoices`);
    expect(req.request.headers.get(ACTIVE_BRANCH_HEADER)).toBe('branch-1');
    req.flush([]);
  });

  it('sends no header in the consolidated view', () => {
    localStorage.setItem(ACTIVE_BRANCH_STORAGE_KEY, 'all');

    http.get(`${TEST_API_ORIGIN}/api/v1/sales/invoices`).subscribe();

    const req = httpTesting.expectOne(`${TEST_API_ORIGIN}/api/v1/sales/invoices`);
    expect(req.request.headers.has(ACTIVE_BRANCH_HEADER)).toBe(false);
    req.flush([]);
  });

  it('sends no header when no branch is chosen', () => {
    http.get(`${TEST_API_ORIGIN}/api/v1/sales/invoices`).subscribe();

    const req = httpTesting.expectOne(`${TEST_API_ORIGIN}/api/v1/sales/invoices`);
    expect(req.request.headers.has(ACTIVE_BRANCH_HEADER)).toBe(false);
    req.flush([]);
  });

  it('does not scope the context call that lists the branches', () => {
    localStorage.setItem(ACTIVE_BRANCH_STORAGE_KEY, 'branch-1');

    http.get(`${TEST_API_ORIGIN}/api/v1/multi-branch/context`).subscribe();

    const req = httpTesting.expectOne(`${TEST_API_ORIGIN}/api/v1/multi-branch/context`);
    expect(req.request.headers.has(ACTIVE_BRANCH_HEADER)).toBe(false);
    req.flush({});
  });

  it('does not touch third-party requests nor an explicit header', () => {
    localStorage.setItem(ACTIVE_BRANCH_STORAGE_KEY, 'branch-1');

    http.get('https://third-party.example.org/data').subscribe();
    http
      .get(`${TEST_API_ORIGIN}/api/v1/sales/invoices`, {
        headers: { [ACTIVE_BRANCH_HEADER]: 'branch-9' },
      })
      .subscribe();

    const external = httpTesting.expectOne('https://third-party.example.org/data');
    expect(external.request.headers.has(ACTIVE_BRANCH_HEADER)).toBe(false);
    external.flush({});
    const explicit = httpTesting.expectOne(`${TEST_API_ORIGIN}/api/v1/sales/invoices`);
    expect(explicit.request.headers.get(ACTIVE_BRANCH_HEADER)).toBe('branch-9');
    explicit.flush([]);
  });
});
