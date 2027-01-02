import { apiCaseBuilders, describeApiCases, describeBlobCases } from '../../../testing/api-cases';
import { OpenApiInvoiceApiService } from './openapi-invoice-api.service';

const { get, post, put, patch, remove } =
  apiCaseBuilders<OpenApiInvoiceApiService>('/openapi-invoice');

const body = {} as never;

describeApiCases('OpenApiInvoiceApiService routes', OpenApiInvoiceApiService, [
  get((s) => s.getSettings(), '/settings'),
  put((s) => s.saveSettings(body), '/settings'),
  post((s) => s.testConnection(), '/settings/test-connection', {}),
  post((s) => s.rotateWebhookSecret(), '/settings/rotate-webhook-secret', {}),
  get((s) => s.getMeta(), '/meta'),
  get((s) => s.getDashboard(), '/dashboard'),
  get((s) => s.listConfigurations(), '/configurations', { per_page: '100' }),
  post((s) => s.syncConfigurations('IT' as never), '/configurations/sync', { country: 'IT' }),
  post((s) => s.createConfiguration(body), '/configurations'),
  post((s) => s.refreshConfiguration('c1'), '/configurations/c1/refresh', {}),
  patch((s) => s.updateConfiguration('c1', body), '/configurations/c1'),
  remove((s) => s.deleteConfiguration('c1'), '/configurations/c1'),
  post((s) => s.registerCallbacks('c1'), '/configurations/c1/callbacks', {}),
  post((s) => s.registerCallbacks('c1', ['a']), '/configurations/c1/callbacks', { events: ['a'] }),
  patch((s) => s.updateStoreCashRegisters('c1', 's 1', []), '/configurations/c1/stores/s%201', {
    cash_registers: [],
  }),
  patch(
    (s) => s.updateCashRegister('c1', 's1', 'r 1', 'Front'),
    '/configurations/c1/stores/s1/cash-registers/r%201',
    { label: 'Front' },
  ),
  get((s) => s.getAnnuaire('c1'), '/configurations/c1/annuaire'),
  patch((s) => s.updateAnnuaire('c1', body), '/configurations/c1/annuaire'),
  remove((s) => s.deleteAnnuaire('c1'), '/configurations/c1/annuaire'),
  get((s) => s.listInvoices(), '/invoices'),
  get((s) => s.getInvoice('i1'), '/invoices/i1'),
  get((s) => s.getInvoiceTimeline('i1'), '/invoices/i1/timeline'),
  post((s) => s.validateXml('<a/>'), '/invoices/validate', { xml: '<a/>' }),
  post((s) => s.sendItalianInvoice(body), '/invoices/italian'),
  post((s) => s.sendForeignInvoice('FR' as never, body), '/invoices/FR/send'),
  post((s) => s.importInvoice(body), '/invoices/import'),
  post((s) => s.simulateSupplierInvoice('IT1'), '/invoices/simulate-supplier', {
    fiscal_id: 'IT1',
  }),
  post((s) => s.syncInvoices('IT' as never), '/invoices/sync', { country: 'IT' }),
  post((s) => s.refreshInvoice('i1'), '/invoices/i1/refresh', {}),
  post((s) => s.retryInvoice('i1'), '/invoices/i1/retry', {}),
  post((s) => s.respondToInvoice('i1', body), '/invoices/i1/response'),
  get((s) => s.listEreports(), '/ereports', { per_page: '50' }),
  post((s) => s.createEreport(body), '/ereports'),
  post((s) => s.syncEreports(), '/ereports/sync', {}),
  post((s) => s.refreshEreport('e1'), '/ereports/e1/refresh', {}),
  post((s) => s.notifyPayment({ invoice_id: 'i1' }), '/payment-notifications', {
    invoice_id: 'i1',
  }),
  get((s) => s.listReceipts('it' as never), '/receipts/it'),
  post((s) => s.createReceipt('it' as never, body), '/receipts/it'),
  post((s) => s.syncReceipts('it' as never), '/receipts/it/sync', {}),
  get((s) => s.getReceipt('it' as never, 'r1'), '/receipts/it/r1'),
  post((s) => s.refreshReceipt('it' as never, 'r1'), '/receipts/it/r1/refresh', {}),
  patch((s) => s.returnReceiptItems('it' as never, 'r1', body), '/receipts/it/r1/return'),
  remove((s) => s.voidReceipt('it' as never, 'r1'), '/receipts/it/r1'),
  get((s) => s.getReturnableItems('it' as never, 'r1'), '/receipts/it/r1/returnable-items'),
  get((s) => s.listCashiers(), '/cashiers', { per_page: '100' }),
  post((s) => s.syncCashiers(), '/cashiers/sync', {}),
  post((s) => s.createCashier(body), '/cashiers'),
  post((s) => s.refreshCashier('k1'), '/cashiers/k1/refresh', {}),
  remove((s) => s.deleteCashier('k1'), '/cashiers/k1'),
  remove((s) => s.discardStore('s1'), '/stores/s1'),
  remove((s) => s.discardStore('s1', 'closed'), '/stores/s1'),
  patch((s) => s.activateStore('s1'), '/stores/s1/activate', {}),
  patch((s) => s.activateStore('s1', 5), '/stores/s1/activate', { years: 5 }),
  post((s) => s.runStoreAction('s1', 'close', body), '/stores/s1/actions/close'),
  get((s) => s.listStoreEvents('s1'), '/store-events', { store_id: 's1', per_page: '50' }),
  post((s) => s.syncStoreEvents(), '/store-events/sync', {}),
  get((s) => s.listApiLogs(), '/api-logs', { page: '1' }),
  get((s) => s.listApiLogs(false), '/api-logs', { success: '0' }),
  get((s) => s.listApiLogs(true, 2), '/api-logs', { success: '1', page: '2' }),
  get((s) => s.listWebhookEvents('failed'), '/webhook-events', { status: 'failed', page: '1' }),
  post((s) => s.reprocessWebhookEvent('w1'), '/webhook-events/w1/reprocess', {}),
]);

describeBlobCases('OpenApiInvoiceApiService', OpenApiInvoiceApiService, [
  ['/openapi-invoice/invoices/i1/download/xml', (s) => s.downloadInvoice('i1', 'xml')],
  ['/openapi-invoice/invoices/i1/attachments/0', (s) => s.downloadAttachment('i1', 0)],
]);
