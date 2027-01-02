import { apiCaseBuilders, describeApiCases, describeBlobCases } from '../../../testing/api-cases';
import { ForeignVatRefundApiService } from './foreign-vat-refund-api.service';

const { get, post, put, patch, remove } =
  apiCaseBuilders<ForeignVatRefundApiService>('/foreign-vat-refund');

const body = {} as never;
const file = new File(['x'], 'doc.pdf');

describeApiCases('ForeignVatRefundApiService', ForeignVatRefundApiService, [
  get((s) => s.getDashboard(), '/dashboard'),
  get((s) => s.getReference(), '/reference'),
  post((s) => s.previewSplit({ country: 'DE', vat_amount: 10 }), '/preview-split', {
    country: 'DE',
    vat_amount: 10,
  }),
  get((s) => s.getSettings(), '/settings'),
  put((s) => s.saveSettings({}), '/settings', {}),
  get((s) => s.listLedger(), '/ledger'),
  post((s) => s.createLedgerEntry(body), '/ledger'),
  patch((s) => s.updateLedgerEntry('l1', { expense_category_code: 1 }), '/ledger/l1', {
    expense_category_code: 1,
  }),
  post((s) => s.recalculateLedgerEntry('l1'), '/ledger/l1/recalculate', {}),
  remove((s) => s.deleteLedgerEntry('l1'), '/ledger/l1'),
  post((s) => s.uploadLedgerAttachment('l1', file), '/ledger/l1/attachment'),
  get((s) => s.listClaims(), '/claims'),
  post((s) => s.previewClaim(body), '/claims/preview'),
  post((s) => s.createClaim(body), '/claims'),
  get((s) => s.getClaim('c1'), '/claims/c1'),
  remove((s) => s.deleteClaim('c1'), '/claims/c1'),
  post((s) => s.markReady('c1'), '/claims/c1/ready', {}),
  post((s) => s.backToDraft('c1'), '/claims/c1/draft', {}),
  post((s) => s.submitClaim('c1', body), '/claims/c1/submit'),
  post((s) => s.requestInformation('c1', 'note'), '/claims/c1/request-information', {
    note: 'note',
  }),
  post((s) => s.decideClaim('c1', body), '/claims/c1/decide'),
  post((s) => s.reconcileClaim('c1', body), '/claims/c1/reconcile'),
  get((s) => s.listRules('DE'), '/rules', { country: 'DE' }),
  post((s) => s.saveRule(body), '/rules'),
  put((s) => s.saveRule(body, 'r1'), '/rules/r1'),
  remove((s) => s.deleteRule('r1'), '/rules/r1'),
  get((s) => s.listMandates(), '/mandates'),
  post((s) => s.saveMandate(body), '/mandates'),
  put((s) => s.saveMandate(body, 'm1'), '/mandates/m1'),
  remove((s) => s.deleteMandate('m1'), '/mandates/m1'),
  post(
    (s) => s.uploadMandateDocument('m1', 'certificate', file, '2026-12-31'),
    '/mandates/m1/documents',
  ),
  post((s) => s.uploadMandateDocument('m1', 'power_of_attorney', file), '/mandates/m1/documents'),
]);

describeBlobCases('ForeignVatRefundApiService', ForeignVatRefundApiService, [
  ['/foreign-vat-refund/ledger/l1/attachment', (s) => s.downloadLedgerAttachment('l1')],
  ['/foreign-vat-refund/claims/c1/exports/xml', (s) => s.downloadExport('c1', 'xml' as never)],
  [
    '/foreign-vat-refund/mandates/m1/documents/certificate',
    (s) => s.downloadMandateDocument('m1', 'certificate'),
  ],
]);
