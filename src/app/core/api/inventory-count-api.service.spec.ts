import { expect } from 'vitest';
import { ApiCase, apiCaseBuilders, describeApiCases } from '../../../testing/api-cases';
import { InventoryCountApiService } from './inventory-count-api.service';

type Case = ApiCase<InventoryCountApiService>;

const { get, post, put, remove } = apiCaseBuilders<InventoryCountApiService>('/inventory');

const body = {} as never;

/** An endpoint whose `{ data }` envelope is unwrapped by the service. */
const one = (request: Case): Case => ({ ...request, expected: { id: 'x' } });
/** A list endpoint that emits the rows only. */
const many = (request: Case): Case => ({
  ...request,
  reply: { data: [{ id: 'x' }] },
  expected: [{ id: 'x' }],
});

describeApiCases('InventoryCountApiService', InventoryCountApiService, [
  one(get((s) => s.getPolicy(), '/count-policy')),
  one(put((s) => s.updatePolicy(body), '/count-policy')),
  many(get((s) => s.listAbcRuns(), '/abc-runs')),
  one(post((s) => s.runAbc(body), '/abc-runs')),
  one(get((s) => s.getAbcRun('a1'), '/abc-runs/a1')),
  many(get((s) => s.listAbcOverrides(), '/abc-overrides')),
  one(post((s) => s.createAbcOverride(body), '/abc-overrides')),
  many(get((s) => s.listPlans('w1'), '/cycle-count-plans', { warehouse_id: 'w1' })),
  one(post((s) => s.createPlan(body), '/cycle-count-plans')),
  one(put((s) => s.updatePlan('p1', body), '/cycle-count-plans/p1')),
  remove((s) => s.deletePlan('p1'), '/cycle-count-plans/p1'),
  one(post((s) => s.runPlan('p1'), '/cycle-count-plans/p1/run', {})),
  post((s) => s.runDuePlans(), '/cycle-count-plans/run-due', {}),
  many(post((s) => s.generatePlans(body), '/cycle-count-plans/generate')),
  {
    ...get((s) => s.listSessions(), '/counts'),
    reply: { data: [{ id: 'x' }] },
    expected: expect.objectContaining({ data: [{ id: 'x' }] }),
  },
  one(post((s) => s.createSession(body), '/counts')),
  one(get((s) => s.getSession('n1'), '/counts/n1')),
  get((s) => s.getSheet('n1', true), '/counts/n1/sheet', { pending: '1' }),
  one(get((s) => s.getVariance('n1'), '/counts/n1/variance')),
  many(get((s) => s.getEvents('n1'), '/counts/n1/events')),
  post((s) => s.recount('n1', ['l1']), '/counts/n1/recount', { line_ids: ['l1'] }),
  post((s) => s.reconcile('n1'), '/counts/n1/reconcile', {}),
  one(post((s) => s.cancel('n1'), '/counts/n1/cancel', {})),
  one(post((s) => s.freeze('n1'), '/counts/n1/freeze', {})),
  one(post((s) => s.unfreeze('n1', 'why'), '/counts/n1/unfreeze', { reason: 'why' })),
  one(post((s) => s.assign('n1', body), '/counts/n1/assign')),
  one(post((s) => s.approve('n1', 1), '/counts/n1/approvals/1/approve', {})),
  one(post((s) => s.approve('n1', 2, 'ok'), '/counts/n1/approvals/2/approve', { notes: 'ok' })),
  one(post((s) => s.reject('n1', 1, 'no'), '/counts/n1/approvals/1/reject', { reason: 'no' })),
]);
