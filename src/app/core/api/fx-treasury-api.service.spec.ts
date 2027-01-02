import { apiCaseBuilders, describeApiCases } from '../../../testing/api-cases';
import { FxTreasuryApiService } from './fx-treasury-api.service';

const { get, post, put, remove } = apiCaseBuilders<FxTreasuryApiService>('/fx-hedging');

describeApiCases('FxTreasuryApiService', FxTreasuryApiService, [
  get((s) => s.options(), '/options'),
  get((s) => s.exposure('2026-01-31', 6), '/exposure', {
    as_of: '2026-01-31',
    horizon_months: '6',
  }),
  get((s) => s.sensitivity({}, '2026-01-31'), '/sensitivity', { as_of: '2026-01-31' }),
  get((s) => s.contracts(), '/contracts'),
  post((s) => s.createContract({} as never), '/contracts'),
  put((s) => s.updateContract('c1', {} as never), '/contracts/c1'),
  post((s) => s.contractAction('c1', 'activate'), '/contracts/c1/activate', {}),
  post((s) => s.computeMtm('c1', null, true), '/contracts/c1/mtm', {
    valuation_date: null,
    post_to_ledger: true,
  }),
  get((s) => s.valuations('c1'), '/contracts/c1/valuations'),
  get((s) => s.allocations('c1'), '/contracts/c1/allocations'),
  post((s) => s.allocate('c1', {} as never), '/contracts/c1/allocations'),
  remove((s) => s.cancelAllocation('a1'), '/allocations/a1'),
  post((s) => s.settle('c1', { settlement_date: '2026-01-31' }), '/contracts/c1/settle'),
  get((s) => s.entries('c1'), '/contracts/c1/accounting-entries'),
  post((s) => s.postEntry('c1', 'e1'), '/contracts/c1/accounting-entries/e1/post', {}),
  get((s) => s.securitiesOverview(), '/securities/overview'),
  get((s) => s.holdings(), '/securities/holdings'),
  post((s) => s.createHolding({} as never), '/securities/holdings'),
  put((s) => s.updateHolding('h1', {} as never), '/securities/holdings/h1'),
  get((s) => s.holdingTransactions('h1'), '/securities/holdings/h1/transactions'),
  post((s) => s.recordTransaction('h1', {} as never), '/securities/holdings/h1/transactions'),
  post((s) => s.revalue({}), '/securities/revalue', {}),
  get((s) => s.pools(), '/cash-pools'),
  post((s) => s.createPool({} as never), '/cash-pools'),
  post((s) => s.poolAction('p1', 'suspend'), '/cash-pools/p1/suspend', {}),
  post((s) => s.addParticipant('p1', {} as never), '/cash-pools/p1/participants'),
  remove((s) => s.removeParticipant('p1', 'm1'), '/cash-pools/p1/participants/m1'),
  get((s) => s.poolTree('p1'), '/cash-pools/p1/tree'),
  post((s) => s.sweep('p1', '2026-01-31', true), '/cash-pools/p1/sweeps', {
    sweep_date: '2026-01-31',
    simulate: true,
  }),
  get((s) => s.sweeps('p1'), '/cash-pools/p1/sweeps'),
  get(
    (s) => s.scalarStatement('p1', '2026-01-01', '2026-03-31'),
    '/cash-pools/p1/scalar-statement',
    { from: '2026-01-01', to: '2026-03-31' },
  ),
  post((s) => s.liquidate('p1', 2026, 1, false), '/cash-pools/p1/liquidations', {
    year: 2026,
    quarter: 1,
    simulate: false,
  }),
  get((s) => s.safeHarbourRates(2026), '/safe-harbour-rates', { fiscal_year: '2026' }),
  post((s) => s.saveSafeHarbourRate({} as never), '/safe-harbour-rates'),
  get((s) => s.findings(), '/compliance/findings'),
  get((s) => s.report(2026), '/compliance/report', { year: '2026' }),
  get((s) => s.accountMappings(), '/account-mappings'),
  put((s) => s.saveAccountMappings([]), '/account-mappings', { mappings: [] }),
  get((s) => s.marketRates(), '/market-rates'),
  post((s) => s.storeMarketRate({} as never), '/market-rates'),
]);
