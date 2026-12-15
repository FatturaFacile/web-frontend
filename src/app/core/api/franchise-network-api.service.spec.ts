import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { Observable } from 'rxjs';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { environment } from '@env';
import { FranchiseNetworkApiService } from './franchise-network-api.service';

interface FrnCase {
  name: string;
  call: (s: FranchiseNetworkApiService) => Observable<unknown>;
  method: string;
  path: string;
  params?: Record<string, string>;
  body?: unknown;
  isBlob?: boolean;
}

const CASES: FrnCase[] = [
  { name: 'getLookups', call: (s) => s.getLookups(), method: 'GET', path: '/lookups' },
  { name: 'getDashboard', call: (s) => s.getDashboard('2026-03'), method: 'GET', path: '/dashboard', params: { period: '2026-03' } },
  { name: 'getDashboardNoPeriod', call: (s) => s.getDashboard(), method: 'GET', path: '/dashboard' },
  { name: 'listStores', call: (s) => s.listStores('milano'), method: 'GET', path: '/stores', params: { q: 'milano', per_page: '100' } },
  { name: 'listStoresNoQuery', call: (s) => s.listStores(), method: 'GET', path: '/stores', params: { per_page: '100' } },
  { name: 'createStore', call: (s) => s.createStore({ code: 'S1', name: 'Store 1' } as never), method: 'POST', path: '/stores', body: { code: 'S1', name: 'Store 1' } },
  { name: 'updateStore', call: (s) => s.updateStore('s1', { name: 'Store 1B' }), method: 'PUT', path: '/stores/s1', body: { name: 'Store 1B' } },
  { name: 'deleteStore', call: (s) => s.deleteStore('s1'), method: 'DELETE', path: '/stores/s1' },
  { name: 'issueLinkCode', call: (s) => s.issueLinkCode('s1'), method: 'POST', path: '/stores/s1/link-code', body: {} },
  { name: 'listFormulas', call: (s) => s.listFormulas(), method: 'GET', path: '/formulas' },
  { name: 'createFormula', call: (s) => s.createFormula({ code: 'F1' } as never), method: 'POST', path: '/formulas', body: { code: 'F1' } },
  { name: 'updateFormula', call: (s) => s.updateFormula('f1', { code: 'F2' }), method: 'PUT', path: '/formulas/f1', body: { code: 'F2' } },
  { name: 'deleteFormula', call: (s) => s.deleteFormula('f1'), method: 'DELETE', path: '/formulas/f1' },
  { name: 'cloneFormula', call: (s) => s.cloneFormula('f1', 'F1_COPY'), method: 'POST', path: '/formulas/f1/clone', body: { code: 'F1_COPY' } },
  { name: 'simulateFormula', call: (s) => s.simulateFormula('f1', { net_sales: 50000, period: '2026-03' }), method: 'POST', path: '/formulas/f1/simulate', body: { net_sales: 50000, period: '2026-03' } },
  { name: 'listAgreements', call: (s) => s.listAgreements({ status: 'active', store_id: 's1' }), method: 'GET', path: '/agreements', params: { status: 'active', store_id: 's1', per_page: '100' } },
  { name: 'listAgreementsDefault', call: (s) => s.listAgreements(), method: 'GET', path: '/agreements', params: { per_page: '100' } },
  { name: 'getAgreementAlerts', call: (s) => s.getAgreementAlerts(), method: 'GET', path: '/agreements/alerts' },
  { name: 'getAgreement', call: (s) => s.getAgreement('a1'), method: 'GET', path: '/agreements/a1' },
  { name: 'createAgreement', call: (s) => s.createAgreement({ store_id: 's1' } as never), method: 'POST', path: '/agreements', body: { store_id: 's1' } },
  { name: 'updateAgreement', call: (s) => s.updateAgreement('a1', { notes: 'ok' } as never), method: 'PUT', path: '/agreements/a1', body: { notes: 'ok' } },
  { name: 'deleteAgreement', call: (s) => s.deleteAgreement('a1'), method: 'DELETE', path: '/agreements/a1' },
  { name: 'activateAgreement', call: (s) => s.activateAgreement('a1'), method: 'POST', path: '/agreements/a1/activate', body: {} },
  { name: 'terminateAgreement', call: (s) => s.terminateAgreement('a1'), method: 'POST', path: '/agreements/a1/terminate', body: {} },
  { name: 'renewAgreement', call: (s) => s.renewAgreement('a1', '2028-12-31'), method: 'POST', path: '/agreements/a1/renew', body: { end_date: '2028-12-31' } },
  { name: 'listPushes', call: (s) => s.listPushes('pending'), method: 'GET', path: '/pushes', params: { status: 'pending', per_page: '50' } },
  { name: 'listPushesDefault', call: (s) => s.listPushes(), method: 'GET', path: '/pushes', params: { per_page: '50' } },
  { name: 'getPush', call: (s) => s.getPush('p1'), method: 'GET', path: '/pushes/p1' },
  { name: 'createPush', call: (s) => s.createPush({ title: 'Promo' } as never), method: 'POST', path: '/pushes', body: { title: 'Promo' } },
  { name: 'dispatchPush', call: (s) => s.dispatchPush('p1'), method: 'POST', path: '/pushes/p1/dispatch', body: {} },
  { name: 'retryPush', call: (s) => s.retryPush('p1'), method: 'POST', path: '/pushes/p1/retry', body: {} },
  { name: 'listSellOut', call: (s) => s.listSellOut('2026-03', 's1'), method: 'GET', path: '/sell-out', params: { period: '2026-03', store_id: 's1', per_page: '100' } },
  { name: 'listSellOutDefault', call: (s) => s.listSellOut(), method: 'GET', path: '/sell-out', params: { per_page: '100' } },
  { name: 'saveSellOut', call: (s) => s.saveSellOut('s1', '2026-03', { gross_sales: 1000 } as never), method: 'PUT', path: '/stores/s1/sell-out/2026-03', body: { gross_sales: 1000 } },
  { name: 'importSellOut', call: (s) => s.importSellOut('2026-03', [{ store_code: 'S1', gross_sales: 1000 }]), method: 'POST', path: '/sell-out/import', body: { period: '2026-03', rows: [{ store_code: 'S1', gross_sales: 1000 }] } },
  { name: 'listPurchases', call: (s) => s.listPurchases('2026-03'), method: 'GET', path: '/purchases', params: { period: '2026-03', per_page: '100' } },
  { name: 'listPurchasesDefault', call: (s) => s.listPurchases(), method: 'GET', path: '/purchases', params: { per_page: '100' } },
  { name: 'savePurchase', call: (s) => s.savePurchase('s1', '2026-03', 2500), method: 'PUT', path: '/stores/s1/purchases/2026-03', body: { purchased_amount: 2500 } },
  { name: 'listLoyalty', call: (s) => s.listLoyalty('2026-03'), method: 'GET', path: '/loyalty/transactions', params: { period: '2026-03', per_page: '50' } },
  { name: 'listLoyaltyDefault', call: (s) => s.listLoyalty(), method: 'GET', path: '/loyalty/transactions', params: { per_page: '50' } },
  { name: 'getLoyaltySettlement', call: (s) => s.getLoyaltySettlement('2026-03'), method: 'GET', path: '/loyalty/settlement', params: { period: '2026-03' } },
  { name: 'listRuns', call: (s) => s.listRuns(), method: 'GET', path: '/royalty-runs' },
  { name: 'getRun', call: (s) => s.getRun('r1'), method: 'GET', path: '/royalty-runs/r1' },
  { name: 'calculateRun', call: (s) => s.calculateRun('2026-03'), method: 'POST', path: '/royalty-runs', body: { period: '2026-03' } },
  { name: 'invoiceRun', call: (s) => s.invoiceRun('r1'), method: 'POST', path: '/royalty-runs/r1/invoice', body: {} },
  { name: 'getRunBatches', call: (s) => s.getRunBatches('r1'), method: 'GET', path: '/royalty-runs/r1/batches' },
  { name: 'listAudits', call: (s) => s.listAudits({ store_id: 's1', status: 'open' }), method: 'GET', path: '/audits', params: { store_id: 's1', status: 'open', per_page: '50' } },
  { name: 'listAuditsDefault', call: (s) => s.listAudits(), method: 'GET', path: '/audits', params: { per_page: '50' } },
  { name: 'getAudit', call: (s) => s.getAudit('au1'), method: 'GET', path: '/audits/au1' },
  { name: 'startAudit', call: (s) => s.startAudit({ store_id: 's1', template_id: 't1', audited_on: '2026-03-10' }), method: 'POST', path: '/audits', body: { store_id: 's1', template_id: 't1', audited_on: '2026-03-10' } },
  { name: 'saveAuditAnswers', call: (s) => s.saveAuditAnswers('au1', [], 'good'), method: 'PUT', path: '/audits/au1/answers', body: { answers: [], notes: 'good' } },
  { name: 'removeAuditPhoto', call: (s) => s.removeAuditPhoto('au1', 'ph1'), method: 'DELETE', path: '/audits/au1/photos/ph1' },
  { name: 'auditPhotoBlob', call: (s) => s.auditPhotoBlob('au1', 'ph1'), method: 'GET', path: '/audits/au1/photos/ph1', isBlob: true },
  { name: 'submitAudit', call: (s) => s.submitAudit('au1'), method: 'POST', path: '/audits/au1/submit', body: {} },
  { name: 'listAuditActions', call: (s) => s.listAuditActions({ status: 'open' }), method: 'GET', path: '/audit-actions', params: { status: 'open', per_page: '100' } },
  { name: 'listAuditActionsDefault', call: (s) => s.listAuditActions(), method: 'GET', path: '/audit-actions', params: { per_page: '100' } },
  { name: 'completeAuditAction', call: (s) => s.completeAuditAction('act1', 'done'), method: 'POST', path: '/audit-actions/act1/complete', body: { completion_note: 'done' } },
  { name: 'computeBenchmark', call: (s) => s.computeBenchmark('2026-03'), method: 'POST', path: '/benchmark/snapshot', body: { period: '2026-03' } },
  { name: 'getBenchmarkStats', call: (s) => s.getBenchmarkStats('2026-03'), method: 'GET', path: '/benchmark/stats', params: { period: '2026-03' } },
  { name: 'getBenchmarkStatsDefault', call: (s) => s.getBenchmarkStats(), method: 'GET', path: '/benchmark/stats' },
  { name: 'getPortalStores', call: (s) => s.getPortalStores(), method: 'GET', path: '/portal/me' },
  { name: 'linkPortal', call: (s) => s.linkPortal('CODE123'), method: 'POST', path: '/portal/link', body: { code: 'CODE123' } },
  { name: 'getPortalContract', call: (s) => s.getPortalContract('s1'), method: 'GET', path: '/portal/contract', params: { store_id: 's1' } },
  { name: 'getPortalContractDefault', call: (s) => s.getPortalContract(), method: 'GET', path: '/portal/contract' },
  { name: 'getPortalSyncs', call: (s) => s.getPortalSyncs('s1'), method: 'GET', path: '/portal/syncs', params: { store_id: 's1' } },
  { name: 'acknowledgePortalSync', call: (s) => s.acknowledgePortalSync('sy1', 's1'), method: 'POST', path: '/portal/syncs/sy1/acknowledge', params: { store_id: 's1' }, body: {} },
  { name: 'getPortalStatements', call: (s) => s.getPortalStatements('s1'), method: 'GET', path: '/portal/statements', params: { store_id: 's1' } },
  { name: 'getPortalBenchmark', call: (s) => s.getPortalBenchmark('s1', '2026-03'), method: 'GET', path: '/portal/benchmark', params: { store_id: 's1', period: '2026-03' } },
];

describe('FranchiseNetworkApiService', () => {
  let service: FranchiseNetworkApiService;
  let httpMock: HttpTestingController;
  const base = `${environment.apiBaseUrl}/franchise-network`;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [FranchiseNetworkApiService, provideHttpClient(), provideHttpClientTesting()],
    });
    service = TestBed.inject(FranchiseNetworkApiService);
    httpMock = TestBed.inject(HttpTestingController);
  });

  afterEach(() => httpMock.verify());

  it.each(CASES)('$name sends $method $path', (c) => {
    c.call(service).subscribe();
    const req = httpMock.expectOne((r) => r.url === `${base}${c.path}`);
    expect(req.request.method).toBe(c.method);
    for (const [key, value] of Object.entries(c.params ?? {})) {
      expect(req.request.params.get(key)).toBe(value);
    }
    if (c.body !== undefined) {
      expect(req.request.body).toEqual(c.body);
    }
    if (c.isBlob) {
      expect(req.request.responseType).toBe('blob');
      req.flush(new Blob(['img']));
    } else {
      req.flush({ success: true, message: 'ok', data: {} });
    }
  });

  it('uploads audit photo as FormData with optional criterion and caption', () => {
    const file = new File(['img'], 'photo.jpg', { type: 'image/jpeg' });
    service.addAuditPhoto('au1', file, 'C01', 'Clean').subscribe();
    const withMeta = httpMock.expectOne(`${base}/audits/au1/photos`);
    expect(withMeta.request.method).toBe('POST');
    const body1 = withMeta.request.body as FormData;
    expect(body1.get('photo')).toBeInstanceOf(File);
    expect(body1.get('criterion_code')).toBe('C01');
    expect(body1.get('caption')).toBe('Clean');
    withMeta.flush({ success: true, message: 'ok', data: {} });

    service.addAuditPhoto('au1', file, null, null).subscribe();
    const bare = httpMock.expectOne(`${base}/audits/au1/photos`);
    const body2 = bare.request.body as FormData;
    expect(body2.has('criterion_code')).toBe(false);
    expect(body2.has('caption')).toBe(false);
    bare.flush({ success: true, message: 'ok', data: {} });
  });
});
