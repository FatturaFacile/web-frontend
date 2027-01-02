import { apiCaseBuilders, describeApiCases, describeBlobCases } from '../../../testing/api-cases';
import { TreasurySddApiService } from './treasury-sdd-api.service';

const { get, post, put } = apiCaseBuilders<TreasurySddApiService>('/treasury/sdd');

const body = {} as never;
const file = new File(['x'], 'sdd.xml');

describeApiCases('TreasurySddApiService routes', TreasurySddApiService, [
  get((s) => s.getMandates(), '/mandates'),
  get((s) => s.getMandate('m1'), '/mandates/m1'),
  post((s) => s.createMandate(body), '/mandates'),
  put((s) => s.amendMandate('m1', body), '/mandates/m1'),
  post((s) => s.suspendMandate('m1', 'why'), '/mandates/m1/suspend', { reason: 'why' }),
  post((s) => s.reactivateMandate('m1'), '/mandates/m1/reactivate', {}),
  post((s) => s.revokeMandate('m1', 'why'), '/mandates/m1/revoke', { reason: 'why' }),
  post((s) => s.expireMandates(), '/mandates/expire', {}),
  post((s) => s.attachMandateDocument('m1', file), '/mandates/m1/document'),
  get((s) => s.getSedaMessages(), '/seda-messages'),
  get((s) => s.getSedaMessages('m1'), '/seda-messages', { mandate_id: 'm1' }),
  post((s) => s.requestSeda('m1', 'request' as never), '/mandates/m1/seda', {
    type: 'request',
    reason: null,
  }),
  post((s) => s.importSedaResponses(file), '/seda-responses'),
  post((s) => s.answerSeda('g1', true), '/seda-responses', {
    message_id: 'g1',
    accepted: true,
    code: null,
  }),
  get((s) => s.getCandidates('2026-01-31', 'core' as never), '/candidates', {
    collection_date: '2026-01-31',
    scheme: 'core',
  }),
  get((s) => s.getPreNotifications(), '/prenotifications'),
  get((s) => s.getPreNotifications('m1'), '/prenotifications', { mandate_id: 'm1' }),
  post((s) => s.sendPreNotification('r1', '2026-01-31', 'email' as never), '/prenotifications', {
    receivable_item_id: 'r1',
    collection_date: '2026-01-31',
    channel: 'email',
  }),
  post(
    (s) => s.generatePreNotifications('2026-01-31', 'core' as never, 'email' as never),
    '/prenotifications/generate',
    { collection_date: '2026-01-31', scheme: 'core', channel: 'email' },
  ),
  get((s) => s.getBatches(), '/batches'),
  get((s) => s.getBatches('open'), '/batches', { status: 'open' }),
  get((s) => s.getBatch('b1'), '/batches/b1'),
  post((s) => s.createBatch(body), '/batches'),
  post((s) => s.exportBatch('b1'), '/batches/b1/export', {}),
  post((s) => s.submitBatch('b1'), '/batches/b1/submit', {}),
  post((s) => s.cancelBatch('b1'), '/batches/b1/cancel', {}),
  post((s) => s.settleBatch('b1'), '/batches/b1/settle', { value_date: null }),
  get((s) => s.getReturns(), '/returns'),
  post((s) => s.importReturns(file), '/returns/import'),
  post((s) => s.importReturns(file, { bankFee: '5', valueDate: '2026-01-31' }), '/returns/import'),
  post((s) => s.recordReturn(body), '/returns'),
]);

describeBlobCases('TreasurySddApiService', TreasurySddApiService, [
  ['/treasury/sdd/mandates/m1/document', (s) => s.downloadMandateDocument('m1')],
  ['/treasury/sdd/seda-messages/g1/download', (s) => s.downloadSedaMessage('g1')],
  ['/treasury/sdd/batches/b1/download', (s) => s.downloadBatch('b1')],
]);
