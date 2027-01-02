import { apiCaseBuilders, describeApiCases } from '../../../testing/api-cases';
import { MarketingAutomationApiService } from './marketing-automation-api.service';

const { get, post, put, remove } =
  apiCaseBuilders<MarketingAutomationApiService>('/marketing-automation');

const body = {} as never;

describeApiCases('MarketingAutomationApiService', MarketingAutomationApiService, [
  get((s) => s.getDashboard('CHF'), '/dashboard', { currency: 'CHF' }),
  get((s) => s.getBlueprints(), '/blueprints'),
  get((s) => s.searchProducts('a'), '/catalog/products', { q: 'a', limit: '20' }),
  get((s) => s.getStrategies(), '/compliance/strategies'),
  get((s) => s.getSegments(), '/segments'),
  post((s) => s.createSegment(body), '/segments'),
  put((s) => s.updateSegment('s1', {}), '/segments/s1', {}),
  remove((s) => s.deleteSegment('s1'), '/segments/s1'),
  post((s) => s.evaluateSegment('s1'), '/segments/s1/evaluate', {}),
  post((s) => s.previewSegment(body), '/segments/preview', { criteria: {} }),
  get((s) => s.getRfmMatrix('s1'), '/segments/s1/rfm-matrix'),
  get((s) => s.getCampaigns(), '/campaigns'),
  get((s) => s.getCampaign('c1'), '/campaigns/c1'),
  post((s) => s.createCampaign(body), '/campaigns'),
  put((s) => s.updateCampaign('c1', body), '/campaigns/c1'),
  remove((s) => s.deleteCampaign('c1'), '/campaigns/c1'),
  post((s) => s.transitionCampaign('c1', 'pause'), '/campaigns/c1/pause', {}),
  put((s) => s.saveJourney('c1', []), '/campaigns/c1/journey', { steps: [] }),
  put(
    (s) => s.saveJourney('c1', [{ step_key: 'a', type: 'email', extra: 1 } as never]),
    '/campaigns/c1/journey',
    { steps: [{ step_key: 'a', type: 'email' }] },
  ),
  post((s) => s.previewTemplate('it' as never, body), '/template-preview', {
    locale: 'it',
    template: {},
    variant: null,
  }),
  get((s) => s.getCampaignLogs('c1'), '/campaigns/c1/logs'),
  get((s) => s.getAbStats('c1'), '/campaigns/c1/ab-stats'),
  get((s) => s.getConsents(true), '/consents', { unsubscribed: '1' }),
  get((s) => s.getConsent('k1'), '/consents/k1'),
  put((s) => s.updateConsent('k1', body), '/consents/k1'),
  get((s) => s.getConsentEvents('k1'), '/consent-events', { contact_id: 'k1' }),
]);
