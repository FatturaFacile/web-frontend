import { apiCaseBuilders, describeApiCases } from '../../../testing/api-cases';
import { RetailApiService } from './retail-api.service';

const { get, post, put, remove } = apiCaseBuilders<RetailApiService>('/fiscal-retail');
const retail = apiCaseBuilders<RetailApiService>('/retail/pos');

const body = {} as never;

describeApiCases('RetailApiService routes', RetailApiService, [
  get((s) => s.getCommercialDocuments(), '/commercial-documents'),
  get((s) => s.getCommercialDocument('d1'), '/commercial-documents/d1'),
  post((s) => s.createCommercialDocument(body), '/commercial-documents'),
  post((s) => s.voidCommercialDocument('d1'), '/commercial-documents/d1/void', {}),
  get((s) => s.getDailyCorrispettivi('2026-01-31'), '/corrispettivi/daily/2026-01-31'),
  retail.get((s) => s.getPosSessions(), '/sessions'),
  post((s) => s.previewTicket([]), '/pos/promotions/preview', { items: [] }),
  post((s) => s.previewTicket([], 't1'), '/pos/promotions/preview', {
    items: [],
    pos_terminal_id: 't1',
  }),
  post((s) => s.createTicket(body), '/pos/tickets'),
  get((s) => s.getTicket('k1'), '/pos/tickets/k1'),
  post((s) => s.createReturn('s1', body), '/pos/sales/s1/returns'),
  post((s) => s.refundSale('s1', body), '/pos/sales/s1/refund'),
  get((s) => s.getTerminals(), '/pos/terminals'),
  post((s) => s.createTerminal(body), '/pos/terminals'),
  put((s) => s.updateTerminal('t1', {}), '/pos/terminals/t1', {}),
  remove((s) => s.deleteTerminal('t1'), '/pos/terminals/t1'),
  retail.post((s) => s.openSession('t1', 100), '/sessions', {
    pos_terminal_id: 't1',
    opening_float: 100,
  }),
  retail.post((s) => s.closeSession('s1', 120), '/sessions/s1/close', { closing_cash: 120 }),
  get((s) => s.getCashMovements('s1'), '/pos/sessions/s1/cash-movements'),
  post((s) => s.createCashMovement('s1', body), '/pos/sessions/s1/cash-movements'),
  get((s) => s.getXReport('s1'), '/pos/sessions/s1/x-report'),
  get((s) => s.getZReport('s1'), '/pos/sessions/s1/z-report'),
  get((s) => s.getZReports(), '/pos/z-reports'),
  post((s) => s.syncSales([], null), '/pos/sync/sales', { pos_terminal_id: null, sales: [] }),
  get((s) => s.getSyncConflicts(), '/pos/sync/conflicts'),
  post((s) => s.resolveSyncConflict('c1', 'discard', null, 'n'), '/pos/sync/conflicts/c1/resolve', {
    action: 'discard',
    pos_session_id: null,
    note: 'n',
  }),
  get((s) => s.getGiftCards(), '/pos/gift-cards'),
  get((s) => s.getGiftCards('active'), '/pos/gift-cards', { status: 'active' }),
  post((s) => s.createGiftCard(body), '/pos/gift-cards'),
  get((s) => s.lookupGiftCard('A B'), '/pos/gift-cards/lookup/A%20B'),
  post((s) => s.cancelGiftCard('g1'), '/pos/gift-cards/g1/cancel', {}),
  post((s) => s.invoiceSale('s1', 'c1', true), '/pos/sales/s1/invoice', {
    contact_id: 'c1',
    simplified: true,
  }),
  get((s) => s.getCatalog({ search: 'x' }), '/omnichannel/catalog', { search: 'x' }),
  get((s) => s.getOmnichannelStock(), '/omnichannel/stock'),
  get((s) => s.getOmnichannelStock('w1'), '/omnichannel/stock', { warehouse_id: 'w1' }),
  get((s) => s.getOmnichannelOverview(), '/omnichannel/overview'),
  get((s) => s.getChannelEvents({ limit: 5 }), '/omnichannel/events', { limit: '5' }),
  get((s) => s.getPromotions(), '/pos/promotions', { per_page: '100' }),
  get((s) => s.getPromotions(true), '/pos/promotions', { is_active: '1' }),
  get((s) => s.getPromotions(false), '/pos/promotions', { is_active: '0' }),
]);
