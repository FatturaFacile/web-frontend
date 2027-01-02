import { apiCaseBuilders, describeApiCases } from '../../../testing/api-cases';
import { GdoTradeTermsApiService } from './gdo-trade-terms-api.service';

const { get, post, put, remove } = apiCaseBuilders<GdoTradeTermsApiService>('/gdo-trade-terms');

const body = {} as never;

describeApiCases('GdoTradeTermsApiService', GdoTradeTermsApiService, [
  get((s) => s.getLookups(), '/lookups'),
  get((s) => s.searchProducts('milk'), '/products', { q: 'milk' }),
  get((s) => s.getDashboard('2026-01-31'), '/dashboard', { as_of: '2026-01-31' }),
  get((s) => s.listContracts(), '/contracts'),
  get((s) => s.getContract('c1'), '/contracts/c1'),
  post((s) => s.createContract(body), '/contracts'),
  put((s) => s.updateContract('c1', {}), '/contracts/c1', {}),
  remove((s) => s.deleteContract('c1'), '/contracts/c1'),
  post((s) => s.transitionContract('c1', 'activate' as never), '/contracts/c1/transition', {
    action: 'activate',
  }),
  get((s) => s.getProgress('c1'), '/contracts/c1/progress'),
  post((s) => s.createScale('c1', body), '/contracts/c1/scales'),
  put((s) => s.updateScale('c1', 's1', {}), '/contracts/c1/scales/s1', {}),
  remove((s) => s.deleteScale('c1', 's1'), '/contracts/c1/scales/s1'),
  post((s) => s.simulate(body), '/scale-simulations'),
  get((s) => s.listPromotions(), '/promotions'),
  post((s) => s.createPromotion('c1', body), '/contracts/c1/promotions'),
  put((s) => s.updatePromotion('c1', 'p1', {}), '/contracts/c1/promotions/p1', {}),
  post(
    (s) => s.transitionPromotion('c1', 'p1', 'activate' as never),
    '/contracts/c1/promotions/p1/transition',
    { action: 'activate' },
  ),
  remove((s) => s.deletePromotion('c1', 'p1'), '/contracts/c1/promotions/p1'),
  get((s) => s.listDeliveryPoints({ q: 'x' }), '/delivery-points', { q: 'x' }),
  post((s) => s.createDeliveryPoint(body), '/delivery-points'),
  put((s) => s.updateDeliveryPoint('d1', {}), '/delivery-points/d1', {}),
  remove((s) => s.deleteDeliveryPoint('d1'), '/delivery-points/d1'),
  get((s) => s.listAccrualRuns({ page: 2 }), '/accrual-runs', { page: '2' }),
  post((s) => s.previewAccrual('2026-01'), '/accrual-runs/preview', { period: '2026-01' }),
  post((s) => s.runAccrual(body), '/accrual-runs'),
  get((s) => s.getAccrualRun('r1'), '/accrual-runs/r1'),
  post((s) => s.reverseAccrualRun('r1', 'why'), '/accrual-runs/r1/reverse', { reason: 'why' }),
  get((s) => s.listSettlements(), '/settlements'),
  post((s) => s.proposeSettlement(body), '/settlements'),
  get((s) => s.getSettlement('s1'), '/settlements/s1'),
  post((s) => s.settleCreditNote('s1', body), '/settlements/s1/credit-note'),
  post((s) => s.reconcilePromoInvoice('s1', body), '/settlements/s1/promo-invoice'),
  post((s) => s.resolveDispute('s1', 'accept' as never, null), '/settlements/s1/resolve-dispute', {
    resolution: 'accept',
    notes: null,
  }),
  post((s) => s.cancelSettlement('s1'), '/settlements/s1/cancel', {}),
  get((s) => s.getNetNetMargin({} as never), '/net-net-margin'),
]);
