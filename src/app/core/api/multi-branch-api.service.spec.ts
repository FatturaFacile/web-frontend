import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { environment } from '@env';
import { Observable } from 'rxjs';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { MultiBranchApiService } from './multi-branch-api.service';

describe('MultiBranchApiService', () => {
  let service: MultiBranchApiService;
  let httpTesting: HttpTestingController;
  const base = `${environment.apiBaseUrl}/multi-branch`;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [MultiBranchApiService, provideHttpClient(), provideHttpClientTesting()],
    });
    service = TestBed.inject(MultiBranchApiService);
    httpTesting = TestBed.inject(HttpTestingController);
  });

  afterEach(() => httpTesting.verify());

  const cases: [string, string, string, () => Observable<unknown>][] = [
    ['getContext', 'GET', 'context', () => service.getContext()],
    ['getAssignments', 'GET', 'users/u1/branch-assignments', () => service.getAssignments('u1')],
    [
      'saveAssignments',
      'PUT',
      'users/u1/branch-assignments',
      () => service.saveAssignments('u1', [{ branch_id: 'b1' }]),
    ],
    ['listBranches', 'GET', 'branches', () => service.listBranches({ search: 'mil' })],
    ['saveBranch (create)', 'POST', 'branches', () => service.saveBranch({ name: 'x' })],
    ['saveBranch (update)', 'PUT', 'branches/b1', () => service.saveBranch({ name: 'x' }, 'b1')],
    ['deleteBranch', 'DELETE', 'branches/b1', () => service.deleteBranch('b1')],
    ['getLetterhead', 'GET', 'branches/b1/letterhead', () => service.getLetterhead('b1')],
    ['listSequences', 'GET', 'sequences', () => service.listSequences({ fiscal_year: 2026 })],
    ['saveSequence', 'POST', 'sequences', () => service.saveSequence({ prefix_pattern: 'x' })],
    [
      'previewSequence',
      'POST',
      'sequences/preview',
      () => service.previewSequence({ branch_id: 'b1', prefix_pattern: '{{Year}}/' }),
    ],
    [
      'allocateNumber',
      'POST',
      'sequences/allocate',
      () => service.allocateNumber({ sequence_id: 's1', document_date: '2026-03-01' }),
    ],
    ['deleteSequence', 'DELETE', 'sequences/s1', () => service.deleteSequence('s1')],
    ['listGeoPriceLists', 'GET', 'geo-price-lists', () => service.listGeoPriceLists()],
    [
      'saveGeoPriceList',
      'PUT',
      'geo-price-lists/g1',
      () => service.saveGeoPriceList({ name: 'x' }, 'g1'),
    ],
    ['syncOverrides', 'PUT', 'geo-price-lists/g1/overrides', () => service.syncOverrides('g1', [])],
    [
      'resolvePrice',
      'POST',
      'geo-price-lists/resolve-price',
      () => service.resolvePrice({ product_id: 'p1', quantity: 1 }),
    ],
    ['listActivities', 'GET', 'art36/activities', () => service.listActivities()],
    [
      'saveActivity',
      'POST',
      'art36/activities',
      () => service.saveActivity({ activity_code: 'A' }),
    ],
    ['listTransfers', 'GET', 'art36/transfers', () => service.listTransfers()],
    [
      'issueTransfer',
      'POST',
      'art36/transfers',
      () =>
        service.issueTransfer({
          from_activity_id: 'a',
          to_activity_id: 'b',
          transfer_date: '2026-03-01',
          taxable_amount: 100,
          vat_rate: 22,
          description: 'x',
        }),
    ],
    [
      'getSettlement',
      'GET',
      'art36/settlement',
      () => service.getSettlement({ year: 2026, period_type: 'monthly', period: 3 }),
    ],
    [
      'getProfitAndLoss',
      'GET',
      'reports/branch-profit-and-loss',
      () => service.getProfitAndLoss({ from: '2026-01-01', to: '2026-12-31', branch_ids: ['b1'] }),
    ],
  ];

  it.each(cases)('%s calls %s %s', (_name, method, path, call) => {
    call().subscribe();

    const req = httpTesting.expectOne((request) => request.url === `${base}/${path}`);
    expect(req.request.method).toBe(method);
    req.flush({ success: true, message: '', data: null });
  });

  it('sends the filters of a list as query parameters', () => {
    service.listBranches({ search: 'mil', is_active: 1 }).subscribe();

    const req = httpTesting.expectOne((request) => request.url === `${base}/branches`);
    expect(req.request.params.get('search')).toBe('mil');
    expect(req.request.params.get('is_active')).toBe('1');
    req.flush({ success: true, message: '', data: [] });
  });
});
