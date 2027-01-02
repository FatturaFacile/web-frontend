import { apiCaseBuilders, describeApiCases } from '../../../testing/api-cases';
import { PlanningApiService } from './planning-api.service';

const { get, post, put, remove } = apiCaseBuilders<PlanningApiService>('/planning');

const body = {} as never;

describeApiCases('PlanningApiService routes', PlanningApiService, [
  get((s) => s.getDashboard('s1'), '/dashboard', { scenario_id: 's1' }),
  get((s) => s.getScenarios(), '/scenarios'),
  get((s) => s.getScenario('s1'), '/scenarios/s1'),
  post((s) => s.createScenario(body), '/scenarios'),
  put((s) => s.updateScenario('s1', {}), '/scenarios/s1', {}),
  remove((s) => s.deleteScenario('s1'), '/scenarios/s1'),
  post((s) => s.copyScenario('s1', body), '/scenarios/s1/copy'),
  get((s) => s.compareScenarios('s1', 's2'), '/scenarios/compare', {
    base_id: 's1',
    other_id: 's2',
  }),
  post((s) => s.submitScenario('s1'), '/scenarios/s1/submit', {}),
  post((s) => s.approveScenario('s1'), '/scenarios/s1/approve', {}),
  post((s) => s.rejectScenario('s1', body), '/scenarios/s1/reject'),
  post((s) => s.lockScenario('s1'), '/scenarios/s1/lock', {}),
  post((s) => s.publishScenario('s1'), '/scenarios/s1/publish', {}),
  get((s) => s.getPublications(), '/publications'),
  get((s) => s.getLines('s1', { item_code: 'A' }), '/scenarios/s1/lines', { item_code: 'A' }),
  post((s) => s.saveLine('s1', body), '/scenarios/s1/lines'),
  put((s) => s.updateLine('l1', {}), '/lines/l1', {}),
  remove((s) => s.deleteLine('l1'), '/lines/l1'),
  post((s) => s.importForecasts('s1', true), '/scenarios/s1/import-forecasts', { overwrite: true }),
  get((s) => s.getBalance('s1'), '/scenarios/s1/balance', { carry_over: '1' }),
  get((s) => s.getBalance('s1', false), '/scenarios/s1/balance', { carry_over: '0' }),
  get((s) => s.getCapacity('s1'), '/scenarios/s1/capacity'),
  get((s) => s.getConstraints('s1'), '/scenarios/s1/constraints', { per_page: '100' }),
  post((s) => s.saveConstraint('s1', body), '/scenarios/s1/constraints'),
  remove((s) => s.deleteConstraint('c1'), '/constraints/c1'),
  get((s) => s.getResources(), '/resources', { per_page: '100' }),
  get((s) => s.getResource('r1'), '/resources/r1'),
  post((s) => s.createResource(body), '/resources'),
  put((s) => s.updateResource('r1', {}), '/resources/r1', {}),
  remove((s) => s.deleteResource('r1'), '/resources/r1'),
  post((s) => s.createRate('r1', body), '/resources/r1/rates'),
  put((s) => s.updateRate('a1', {}), '/rates/a1', {}),
  remove((s) => s.deleteRate('a1'), '/rates/a1'),
]);
