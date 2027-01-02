import { apiCaseBuilders, describeApiCases, describeBlobCases } from '../../../testing/api-cases';
import { CollectionRemittancesApiService } from './collection-remittances-api.service';

const { get, post, put } =
  apiCaseBuilders<CollectionRemittancesApiService>('/collection-remittances');

const body = {} as never;
const file = new File(['x'], 'mandate.pdf');

describeApiCases('CollectionRemittancesApiService', CollectionRemittancesApiService, [
  get((s) => s.getDictionary(), '/dictionary'),
  get((s) => s.getEligibleInstallments(), '/eligible-installments'),
  post((s) => s.simulateRemittance(body), '/remittances/simulate'),
  post((s) => s.createRemittance(body), '/remittances'),
  post((s) => s.createAdvanceOrFactoring(body), '/remittances/advance-factoring'),
  get((s) => s.listBatches(), '/remittances'),
  get((s) => s.getBatch('b1'), '/remittances/b1'),
  post((s) => s.generateBatchFile('b1'), '/remittances/b1/generate-file', {}),
  post((s) => s.submitBatch('b1'), '/remittances/b1/submit', {}),
  post((s) => s.recallItem('i1'), '/remittance-items/i1/recall', {}),
  post((s) => s.settleMatured(), '/remittances/settle-matured', { as_of: null, batch_id: null }),
  post((s) => s.settleMatured('2026-01-31', 'b1'), '/remittances/settle-matured', {
    as_of: '2026-01-31',
    batch_id: 'b1',
  }),
  get((s) => s.getCreditLinesDashboard('a1'), '/credit-lines/dashboard', { bank_account_id: 'a1' }),
  get((s) => s.listCreditLines(), '/credit-lines', { per_page: '100' }),
  post((s) => s.createCreditLine(body), '/credit-lines'),
  put((s) => s.updateCreditLine('l1', body), '/credit-lines/l1'),
  get((s) => s.listMandates(), '/mandates'),
  get((s) => s.getMandate('m1'), '/mandates/m1'),
  post((s) => s.createMandate(body), '/mandates'),
  put((s) => s.updateMandate('m1', {}), '/mandates/m1', {}),
  post((s) => s.uploadMandateDocument('m1', file, '2026-01-31'), '/mandates/m1/document'),
  post((s) => s.uploadMandateDocument('m1', file), '/mandates/m1/document'),
  post((s) => s.activateMandate('m1'), '/mandates/m1/activate', {}),
  post((s) => s.suspendMandate('m1'), '/mandates/m1/suspend', {}),
  post((s) => s.revokeMandate('m1', 'why'), '/mandates/m1/revoke', { reason: 'why' }),
  get((s) => s.getUnpaidDashboard(), '/unpaids/dashboard'),
  post((s) => s.processUnpaids({ preview: true } as never), '/unpaids/process'),
  post(
    (s) =>
      s.processUnpaids({
        preview: false,
        format: 'cbi',
        file,
        entries: [{ reference: 'R1', amount: null }],
        return_date: '2026-01-31',
      } as never),
    '/unpaids/process',
  ),
  post((s) => s.issuePenaltyNote('n1'), '/penalty-notes/n1/issue', {}),
  post((s) => s.markPenaltyNotePaid('n1'), '/penalty-notes/n1/mark-paid', {}),
]);

describeBlobCases('CollectionRemittancesApiService', CollectionRemittancesApiService, [
  ['/collection-remittances/remittances/b1/download', (s) => s.downloadBatchFile('b1')],
  ['/collection-remittances/mandates/m1/pdf', (s) => s.downloadMandatePdf('m1')],
]);
