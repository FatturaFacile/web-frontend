import { apiCaseBuilders, describeApiCases, describeBlobCases } from '../../../testing/api-cases';
import { CustomerSatisfactionApiService } from './customer-satisfaction-api.service';

const { get, post, put, remove } =
  apiCaseBuilders<CustomerSatisfactionApiService>('/customer-satisfaction');
const surveys = apiCaseBuilders<CustomerSatisfactionApiService>('/public/surveys');

const body = {} as never;

describeApiCases('CustomerSatisfactionApiService', CustomerSatisfactionApiService, [
  get((s) => s.getLookups(), '/lookups'),
  get((s) => s.listTemplates(), '/templates'),
  post((s) => s.createTemplate(body), '/templates'),
  put((s) => s.updateTemplate('t1', {}), '/templates/t1', {}),
  remove((s) => s.deleteTemplate('t1'), '/templates/t1'),
  post((s) => s.installDefaultTemplates(), '/templates/install-defaults', {}),
  get((s) => s.listDispatches(), '/dispatches'),
  get((s) => s.getDispatch('d1'), '/dispatches/d1'),
  post((s) => s.processDispatches(), '/dispatches/process', {}),
  get((s) => s.listResponses(), '/responses'),
  get((s) => s.listRecoveryCases(), '/recovery-cases'),
  post((s) => s.transitionRecoveryCase('c1', body), '/recovery-cases/c1/transition'),
  put((s) => s.assignRecoveryCase('c1', body), '/recovery-cases/c1/assign'),
  get((s) => s.getOverview(), '/analytics/overview'),
  get((s) => s.getBreakdown('channel' as never), '/analytics/breakdown', { group_by: 'channel' }),
  get((s) => s.getTrend('month' as never), '/analytics/trend', { granularity: 'month' }),
  get((s) => s.getSentiment(), '/analytics/sentiment'),
  get((s) => s.listReports(), '/reports'),
  get((s) => s.getReport('r1'), '/reports/r1'),
  post((s) => s.generateReport(body), '/reports'),
  surveys.get((s) => s.getPublicSurvey('tok'), '/tok'),
  surveys.post((s) => s.submitPublicScore('tok', 5), '/tok/respond', {
    score: 5,
    submitted_via: 'landing_page',
  }),
  surveys.post((s) => s.submitPublicFeedback('tok', body), '/tok/feedback'),
  surveys.post(
    (s) =>
      s.submitPublicFeedback('tok', {
        comment_text: 'ok',
        voice: new Blob(['x']),
        voice_duration_seconds: 3,
        voice_transcript: 'ok',
      } as never),
    '/tok/feedback',
  ),
  surveys.post((s) => s.optOutPublic('tok'), '/tok/opt-out', {}),
]);

describeBlobCases('CustomerSatisfactionApiService', CustomerSatisfactionApiService, [
  ['/customer-satisfaction/responses/r1/voice', (s) => s.getVoice('r1')],
  ['/customer-satisfaction/reports/r1/export', (s) => s.exportReport('r1', 'pdf' as never)],
]);
