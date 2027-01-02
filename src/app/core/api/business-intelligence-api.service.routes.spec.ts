import { apiCaseBuilders, describeApiCases } from '../../../testing/api-cases';
import { BusinessIntelligenceApiService } from './business-intelligence-api.service';

const { get, post, put, remove } =
  apiCaseBuilders<BusinessIntelligenceApiService>('/business-intelligence');

const body = {} as never;

describeApiCases('BusinessIntelligenceApiService routes', BusinessIntelligenceApiService, [
  get((s) => s.getOverview(), '/overview'),
  get((s) => s.getDatasets(), '/datasets'),
  get((s) => s.getDataset('sales'), '/datasets/sales'),
  get((s) => s.getCalculatedMeasure('m1'), '/calculated-measures/m1'),
  get((s) => s.getCalculatedMeasures('sales'), '/calculated-measures', {
    dataset: 'sales',
    per_page: '100',
  }),
  post((s) => s.createCalculatedMeasure(body), '/calculated-measures'),
  put((s) => s.updateCalculatedMeasure('m1', {}), '/calculated-measures/m1', {}),
  remove((s) => s.deleteCalculatedMeasure('m1'), '/calculated-measures/m1'),
  get((s) => s.getSavedQueries({ search: 'x' }), '/saved-queries', { search: 'x' }),
  get((s) => s.getSavedQuery('q1'), '/saved-queries/q1'),
  post((s) => s.createSavedQuery(body), '/saved-queries'),
  put((s) => s.updateSavedQuery('q1', {}), '/saved-queries/q1', {}),
  remove((s) => s.deleteSavedQuery('q1'), '/saved-queries/q1'),
  get((s) => s.runSavedQuery('q1'), '/saved-queries/q1/run'),
  post((s) => s.explore(body), '/explorer/run'),
  get((s) => s.getDashboards(), '/dashboards'),
  get((s) => s.getDashboard('d1'), '/dashboards/d1'),
  post((s) => s.createDashboard(body), '/dashboards'),
  put((s) => s.updateDashboard('d1', {}), '/dashboards/d1', {}),
  remove((s) => s.deleteDashboard('d1'), '/dashboards/d1'),
  put((s) => s.saveLayout('d1', []), '/dashboards/d1/layout', { layout: [] }),
  get((s) => s.getDashboardData('d1'), '/dashboards/d1/data'),
  post((s) => s.addWidget('d1', body), '/dashboards/d1/widgets'),
  put((s) => s.updateWidget('w1', {}), '/widgets/w1', {}),
  remove((s) => s.deleteWidget('w1'), '/widgets/w1'),
  get(
    (s) =>
      s.getWidgetData('w1', {
        period: { from: '2026-01-01', to: '' },
        filters: [
          { field: 'f', operator: 'eq', value: 'v' },
          { field: 'g', operator: 'empty', value: null },
        ],
        drill: [
          { dimension: 'd', value: 'x' },
          { dimension: 'e', value: null },
        ],
      } as never),
    '/widgets/w1/data',
    {
      'period[from]': '2026-01-01',
      'filters[0][field]': 'f',
      'filters[0][value]': 'v',
      'filters[1][operator]': 'empty',
      'drill[0][value]': 'x',
      'drill[1][dimension]': 'e',
    },
  ),
  get((s) => s.getMembers(), '/members'),
  get((s) => s.getShares('dashboard' as never, 'd1'), '/shares', {
    resource_type: 'dashboard',
    resource_id: 'd1',
  }),
  post((s) => s.share(body), '/shares'),
  remove((s) => s.unshare('s1'), '/shares/s1'),
  get((s) => s.getSnapshots('dashboard' as never, 'd1'), '/snapshots', {
    source_type: 'dashboard',
    source_id: 'd1',
  }),
  post((s) => s.takeSnapshot('dashboard' as never, 'd1'), '/snapshots', {
    source_type: 'dashboard',
    source_id: 'd1',
  }),
  get((s) => s.getSnapshot('n1'), '/snapshots/n1'),
  get((s) => s.compareSnapshot('n1'), '/snapshots/n1/compare'),
  remove((s) => s.deleteSnapshot('n1'), '/snapshots/n1'),
]);
