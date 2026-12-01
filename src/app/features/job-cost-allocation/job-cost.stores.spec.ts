import { HttpErrorResponse } from '@angular/common/http';
import { TestBed } from '@angular/core/testing';
import { JobCostAllocationApiService, JobCostJob } from '@core';
import { of, throwError } from 'rxjs';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import {
  JobCostPoolsStore,
  JobCostSimulationStore,
  JobCostStatementStore,
  JobCostWeightsStore,
} from './job-cost.stores';
import {
  envelope,
  poolFixture,
  previewFixture,
  runFixture,
  statementLines,
} from './job-cost.testing';

const problem = (detail: string, code = 'rule_violation'): HttpErrorResponse =>
  new HttpErrorResponse({ status: 422, error: { detail, code } });

const job = (id: string): JobCostJob => ({
  id,
  number: `J-${id}`,
  name: `Job ${id}`,
  customer_id: null,
  project_manager_id: null,
  status: 'active',
  type: null,
});

describe('job cost allocation stores', () => {
  const api = {
    getLookups: vi.fn(),
    listJobs: vi.fn(),
    listPools: vi.fn(),
    getPool: vi.fn(),
    savePool: vi.fn(),
    deletePool: vi.fn(),
    listDriverWeights: vi.fn(),
    saveDriverWeights: vi.fn(),
    listRuns: vi.fn(),
    simulate: vi.fn(),
    getRun: vi.fn(),
    getRunPreview: vi.fn(),
    getReconciliation: vi.fn(),
    consolidate: vi.fn(),
    reverse: vi.fn(),
    getStatement: vi.fn(),
    getWipValuation: vi.fn(),
    exportWipValuation: vi.fn(),
  };

  beforeEach(() => {
    vi.resetAllMocks();
    TestBed.configureTestingModule({
      providers: [
        { provide: JobCostAllocationApiService, useValue: api },
        JobCostPoolsStore,
        JobCostWeightsStore,
        JobCostSimulationStore,
        JobCostStatementStore,
      ],
    });
  });

  describe('JobCostSimulationStore', () => {
    it('starts without a run and cannot consolidate or reverse', () => {
      const store = TestBed.inject(JobCostSimulationStore);

      expect(store.current()).toBeNull();
      expect(store.status()).toBeNull();
      expect(store.canConsolidate()).toBe(false);
      expect(store.canReverse()).toBe(false);
      expect(store.matrix()).toEqual([]);
    });

    it('simulates a draft run of the chosen period and exposes the preview', async () => {
      api.simulate.mockReturnValue(envelope(runFixture()));
      const store = TestBed.inject(JobCostSimulationStore);
      store.setPeriod(2026, 3);

      const outcome = await store.simulate('what if');

      expect(api.simulate).toHaveBeenCalledWith({ year: 2026, month: 3, notes: 'what if' });
      expect(outcome.ok).toBe(true);
      expect(store.status()).toBe('draft_simulation');
      expect(store.isDraft()).toBe(true);
      expect(store.canConsolidate()).toBe(true);
      expect(store.canReverse()).toBe(false);
      expect(store.runs().map((run) => run.id)).toEqual(['r1']);
      expect(store.simulating()).toBe(false);
    });

    it('builds the pool x job matrix with the indirect labour row and the translated warnings', async () => {
      api.simulate.mockReturnValue(envelope(runFixture()));
      const store = TestBed.inject(JobCostSimulationStore);

      await store.simulate();

      expect(store.matrix().map((row) => row.indirectLabor)).toEqual([false, true]);
      expect(store.indirectLaborPool()?.code).toBe('INDIRECT_LABOR');
      expect(store.warningKeys()).toEqual(['JOBCOST.ERR.NO_ELIGIBLE_JOBS']);
      expect(store.matrix()[1].warningKeys).toEqual(['JOBCOST.ERR.OVERBOOKED_HOURS']);
      expect(store.reconciliation()).toHaveLength(1);
      expect(store.overbookedCount()).toBe(0);
    });

    it('keeps the previous run and exposes the localised problem when the simulation fails', async () => {
      api.simulate.mockReturnValue(throwError(() => problem('Period is locked', 'period_locked')));
      const store = TestBed.inject(JobCostSimulationStore);

      const outcome = await store.simulate();

      expect(outcome.ok).toBe(false);
      expect(outcome.problem).toEqual({
        code: 'period_locked',
        detail: 'Period is locked',
        fields: [],
      });
      expect(store.error()?.detail).toBe('Period is locked');
      expect(store.current()).toBeNull();
      expect(store.simulating()).toBe(false);
    });

    it('consolidates a draft: the run becomes consolidated, keeps its preview and can be reversed', async () => {
      api.simulate.mockReturnValue(envelope(runFixture()));
      api.consolidate.mockReturnValue(
        envelope(
          runFixture({
            status: 'consolidated',
            journal_reference: 'JCA-2026-03',
            preview: undefined,
          }),
        ),
      );
      const store = TestBed.inject(JobCostSimulationStore);
      await store.simulate();

      const outcome = await store.consolidate();

      expect(api.consolidate).toHaveBeenCalledWith('r1');
      expect(outcome.ok).toBe(true);
      expect(store.status()).toBe('consolidated');
      expect(store.isConsolidated()).toBe(true);
      expect(store.preview()).not.toBeNull();
      expect(store.canConsolidate()).toBe(false);
      expect(store.canReverse()).toBe(true);
      expect(store.runs()[0].journal_reference).toBe('JCA-2026-03');
      expect(store.consolidating()).toBe(false);
    });

    it('does not consolidate without a draft run', async () => {
      const store = TestBed.inject(JobCostSimulationStore);

      expect((await store.consolidate()).ok).toBe(false);
      expect(api.consolidate).not.toHaveBeenCalled();
    });

    it('keeps the draft when the consolidation is refused', async () => {
      api.simulate.mockReturnValue(envelope(runFixture()));
      api.consolidate.mockReturnValue(
        throwError(() => problem('Unallocated pools', 'unallocated')),
      );
      const store = TestBed.inject(JobCostSimulationStore);
      await store.simulate();

      const outcome = await store.consolidate();

      expect(outcome.ok).toBe(false);
      expect(store.status()).toBe('draft_simulation');
      expect(store.error()?.code).toBe('unallocated');
      expect(store.canConsolidate()).toBe(true);
    });

    it('reverses a consolidated run only with a reason of at least three characters', async () => {
      api.getRun.mockReturnValue(envelope(runFixture({ status: 'consolidated' })));
      api.reverse.mockReturnValue(
        envelope(
          runFixture({
            status: 'reversed',
            reversal_reason: 'Wrong payroll',
            reversal_reference: 'REV-1',
            preview: undefined,
          }),
        ),
      );
      const store = TestBed.inject(JobCostSimulationStore);
      await store.select('r1');
      expect(store.canReverse()).toBe(true);

      expect((await store.reverse('  ab ')).ok).toBe(false);
      expect(api.reverse).not.toHaveBeenCalled();

      const outcome = await store.reverse('Wrong payroll');

      expect(api.reverse).toHaveBeenCalledWith('r1', 'Wrong payroll');
      expect(outcome.ok).toBe(true);
      expect(store.status()).toBe('reversed');
      expect(store.isReversed()).toBe(true);
      expect(store.canReverse()).toBe(false);
      expect(store.canConsolidate()).toBe(false);
      expect(store.preview()).not.toBeNull();
    });

    it('does not reverse a draft', async () => {
      api.simulate.mockReturnValue(envelope(runFixture()));
      const store = TestBed.inject(JobCostSimulationStore);
      await store.simulate();

      expect((await store.reverse('valid reason')).ok).toBe(false);
      expect(api.reverse).not.toHaveBeenCalled();
    });

    it('opens a run of the history and follows its period', async () => {
      api.getRun.mockReturnValue(
        envelope(runFixture({ id: 'r9', period_year: 2025, period_month: 11 })),
      );
      const store = TestBed.inject(JobCostSimulationStore);

      await store.select('r9');

      expect(store.current()?.id).toBe('r9');
      expect(store.year()).toBe(2025);
      expect(store.month()).toBe(11);
    });

    it('loads the run history and reports a load failure', async () => {
      api.listRuns.mockReturnValueOnce(
        of({
          success: true,
          message: 'ok',
          data: [runFixture()],
          meta: { current_page: 1, per_page: 24, total: 1, last_page: 1 },
        }),
      );
      const store = TestBed.inject(JobCostSimulationStore);

      await store.loadRuns();
      expect(store.runs()).toHaveLength(1);
      expect(store.meta()?.total).toBe(1);

      api.listRuns.mockReturnValueOnce(throwError(() => problem('Server down')));
      await store.loadRuns();
      expect(store.error()?.detail).toBe('Server down');
      expect(store.loadingRuns()).toBe(false);

      store.clearError();
      expect(store.error()).toBeNull();
    });

    it('counts the overbooked employees of the reconciliation', async () => {
      const preview = previewFixture();
      preview.reconciliation = [
        { ...preview.reconciliation[0], overbooked_hours: '3.50' },
        { ...preview.reconciliation[0], employee_id: 'e2' },
      ];
      api.simulate.mockReturnValue(envelope(runFixture({ preview })));
      const store = TestBed.inject(JobCostSimulationStore);

      await store.simulate();

      expect(store.overbookedCount()).toBe(1);
    });
  });

  describe('JobCostWeightsStore', () => {
    const open = async (): Promise<InstanceType<typeof JobCostWeightsStore>> => {
      api.listJobs.mockReturnValue(envelope([job('a'), job('b'), job('c')]));
      api.listDriverWeights.mockReturnValue(
        envelope([{ project_id: 'a', raw_base_value: '10.00', weight_percentage: '100.000000' }]),
      );
      const store = TestBed.inject(JobCostWeightsStore);
      await store.open(poolFixture(), 2026, 3);
      return store;
    };

    it('loads the jobs of the period with the saved bases', async () => {
      const store = await open();

      expect(api.listJobs).toHaveBeenCalledWith(2026, 3);
      expect(api.listDriverWeights).toHaveBeenCalledWith('pool-1', 2026, 3);
      expect(store.inputs().map((input) => input.raw_base_value)).toEqual(['10.00', '', '']);
      expect(store.manual()).toBe(true);
    });

    it('normalises live to exactly 100% and enables the save only then', async () => {
      const store = await open();
      expect(store.valid()).toBe(true);

      store.setBase('a', '');
      expect(store.valid()).toBe(false);
      expect(store.canSave()).toBe(false);
      expect(store.normalised().total_percentage).toBe('0.000000');

      store.setBase('a', '1');
      store.setBase('b', '1');
      store.setBase('c', '1');
      expect(store.valid()).toBe(true);
      expect(store.normalised().total_percentage).toBe('100.000000');
      expect(store.weightOf().get('a')).toBe('33.333334');
      expect(store.canSave()).toBe(true);

      store.setBase('b', 'abc');
      expect(store.canSave()).toBe(false);
    });

    it('saves the typed bases for the period through the API', async () => {
      const store = await open();
      api.saveDriverWeights.mockReturnValue(
        envelope({ weights: [], total_percentage: '100.000000', is_normalised: true }),
      );
      store.setBase('a', '3');
      store.setBase('b', '1,5');

      const outcome = await store.save();

      expect(outcome.ok).toBe(true);
      expect(api.saveDriverWeights).toHaveBeenCalledWith('pool-1', 2026, 3, [
        { project_id: 'a', raw_base_value: '3' },
        { project_id: 'b', raw_base_value: '1.5' },
        { project_id: 'c', raw_base_value: '0' },
      ]);
      expect(store.saved()).toBe(true);
      expect(store.saving()).toBe(false);
    });

    it('refuses to save weights that do not add up to 100% and surfaces an API refusal', async () => {
      const store = await open();
      store.setBase('a', '');
      expect((await store.save()).ok).toBe(false);
      expect(api.saveDriverWeights).not.toHaveBeenCalled();

      store.setBase('a', '2');
      api.saveDriverWeights.mockReturnValue(throwError(() => problem('Driver is not manual')));
      const outcome = await store.save();

      expect(outcome.ok).toBe(false);
      expect(store.error()?.detail).toBe('Driver is not manual');
      expect(store.saved()).toBe(false);
    });

    it('reloads the bases when the period changes', async () => {
      const store = await open();
      api.listJobs.mockReturnValue(envelope([job('z')]));
      api.listDriverWeights.mockReturnValue(envelope([]));

      await store.setPeriod(2026, 4);

      expect(store.month()).toBe(4);
      expect(store.inputs()).toEqual([{ project_id: 'z', raw_base_value: '' }]);
    });
  });

  describe('JobCostPoolsStore', () => {
    it('loads the pools with the lookups and splits them by tier', async () => {
      api.listPools.mockReturnValue(
        envelope([poolFixture(), poolFixture({ id: 'pool-2', cost_tier: 'general_admin' })]),
      );
      api.getLookups.mockReturnValue(
        envelope({
          cost_centers: [],
          drivers: [],
          cost_tiers: ['industrial_overhead', 'general_admin'],
        }),
      );
      const store = TestBed.inject(JobCostPoolsStore);

      await store.load();

      expect(store.items()).toHaveLength(2);
      expect(store.industrial().map((pool) => pool.id)).toEqual(['pool-1']);
      expect(store.administrative().map((pool) => pool.id)).toEqual(['pool-2']);
      expect(store.lookups()?.cost_tiers).toHaveLength(2);
    });

    it('creates, updates and removes a pool', async () => {
      api.listPools.mockReturnValue(envelope([poolFixture()]));
      api.getLookups.mockReturnValue(envelope({ cost_centers: [], drivers: [], cost_tiers: [] }));
      const store = TestBed.inject(JobCostPoolsStore);
      await store.load();

      api.savePool.mockReturnValueOnce(envelope(poolFixture({ id: 'pool-9', code: 'NEW' })));
      expect((await store.save({ code: 'NEW' }, null)).ok).toBe(true);
      expect(api.savePool).toHaveBeenLastCalledWith({ code: 'NEW' }, null);
      expect(store.items()[0].id).toBe('pool-9');

      api.savePool.mockReturnValueOnce(envelope(poolFixture({ name: 'Renamed' })));
      await store.save({ name: 'Renamed' }, 'pool-1');
      expect(store.items().find((pool) => pool.id === 'pool-1')?.name).toBe('Renamed');
      expect(store.items()).toHaveLength(2);

      api.deletePool.mockReturnValue(envelope(null));
      expect((await store.remove('pool-9')).ok).toBe(true);
      expect(store.items().map((pool) => pool.id)).toEqual(['pool-1']);
      expect(store.saving()).toBe(false);
    });

    it('returns the problem of a refused save and keeps the list', async () => {
      api.savePool.mockReturnValue(throwError(() => problem('Code already used', 'duplicate')));
      const store = TestBed.inject(JobCostPoolsStore);

      const outcome = await store.save({ code: 'X' }, null);

      expect(outcome.ok).toBe(false);
      expect(outcome.problem?.code).toBe('duplicate');
      expect(store.items()).toEqual([]);
      expect(store.saving()).toBe(false);
    });
  });

  describe('JobCostStatementStore', () => {
    const statement = {
      period: { from: '2026-01', to: '2026-03' },
      rows: [
        {
          project_id: 'p2',
          project_number: 'J-2',
          project_name: 'Beta',
          customer_id: null,
          project_manager_id: null,
          status: 'closed',
          lines: statementLines(),
        },
        {
          project_id: 'p1',
          project_number: 'J-1',
          project_name: 'Alpha',
          customer_id: null,
          project_manager_id: null,
          status: 'active',
          lines: statementLines(),
        },
      ],
      totals: statementLines(),
    };

    it('loads the statement with the filters and collects the job orders and statuses', async () => {
      api.getStatement.mockReturnValue(envelope(statement));
      const store = TestBed.inject(JobCostStatementStore);

      await store.load({ period_from: '2026-01', period_to: '2026-03' });

      expect(api.getStatement).toHaveBeenCalledWith({
        period_from: '2026-01',
        period_to: '2026-03',
      });
      expect(store.rows()).toHaveLength(2);
      expect(store.totals()?.revenue.standard).toBe('1000.00');
      expect(store.knownJobs().map((row) => row.project_number)).toEqual(['J-1', 'J-2']);
      expect(store.statuses()).toEqual(['active', 'closed']);
    });

    it('reports a failed load without losing the previous statement', async () => {
      api.getStatement.mockReturnValueOnce(envelope(statement));
      const store = TestBed.inject(JobCostStatementStore);
      await store.load();

      api.getStatement.mockReturnValueOnce(throwError(() => problem('No permission')));
      await store.load({ status: 'x' });

      expect(store.error()?.detail).toBe('No permission');
      expect(store.rows()).toHaveLength(2);
      expect(store.loading()).toBe(false);
    });

    it('exports the WIP valuation of the chosen year as a file', async () => {
      const blob = new Blob(['a;b']);
      api.exportWipValuation.mockReturnValue(of(blob));
      const store = TestBed.inject(JobCostStatementStore);
      store.setWipYear(2025);

      const outcome = await store.exportWip('csv');

      expect(api.exportWipValuation).toHaveBeenCalledWith(2025, 'csv');
      expect(outcome.value).toBe(blob);
      expect(store.exporting()).toBe(false);
    });

    it('surfaces a failed export and loads the json valuation preview', async () => {
      api.exportWipValuation.mockReturnValue(throwError(() => problem('Nothing to export')));
      const store = TestBed.inject(JobCostStatementStore);

      const outcome = await store.exportWip('xlsx');
      expect(outcome.ok).toBe(false);
      expect(store.error()?.detail).toBe('Nothing to export');

      api.getWipValuation.mockReturnValue(
        envelope({
          year: 2026,
          framework: 'oic_23',
          rows: [],
          totals: { wip_valuation: '10.00', general_admin: '1.00' },
        }),
      );
      await store.loadWip();
      expect(store.wip()?.framework).toBe('oic_23');
    });
  });
});
