import { TestBed } from '@angular/core/testing';
import { IaBabMatrix, IaCostCenter, IaRun, IndustrialAccountingApiService } from '@core';
import { of, throwError } from 'rxjs';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { apiDetail, IndustrialAccountingStore } from './industrial-accounting.store';

const run = (over: Partial<IaRun> = {}): IaRun => ({
  id: 'run-1',
  period_year: 2027,
  period_month: 1,
  accounting_standard: 'IT_OIC13',
  allocation_method: 'STEP_DOWN',
  status: 'SIMULATED',
  step_down_allocations: null,
  kalkulatorische_adjustments: null,
  analytical_journal_entries_count: 0,
  closed_at: null,
  ...over,
});

const matrixOf = (r: IaRun): IaBabMatrix => ({ run: r, columns: [], rows: [], transfers: [] });

const center = (
  id: string,
  category: IaCostCenter['category'],
  parent: string | null = null,
): IaCostCenter => ({ id, code: id, name: id, category, parent_id: parent }) as IaCostCenter;

describe('IndustrialAccountingStore', () => {
  let api: Record<string, ReturnType<typeof vi.fn>>;

  const store = () => TestBed.inject(IndustrialAccountingStore);

  beforeEach(() => {
    api = {
      simulate: vi.fn(() => of({ data: run() })),
      closePeriod: vi.fn(() => of({ data: run({ status: 'CLOSED' }) })),
      getMatrix: vi.fn((id: string) => of({ data: matrixOf(run({ id })) })),
      listRuns: vi.fn(() =>
        of({ data: [run({ id: 'x', allocation_method: 'RECIPROCAL_MATRIX' }), run({ id: 'y' })] }),
      ),
      listCostCenters: vi.fn(() =>
        of({ data: [center('M', 'AuxiliaryService'), center('P1', 'ProductionDirect', 'M')] }),
      ),
      saveCostCenter: vi.fn(() => of({ data: center('M', 'AuxiliaryService') })),
      deleteCostCenter: vi.fn(() => of({ data: null })),
      getVariances: vi.fn(() => of({ data: { run_id: 'r', totals: {}, centers: [] } })),
      getSankey: vi.fn(() =>
        throwError(() => ({ error: { detail: 'No BAB run found for the period.' } })),
      ),
      computeAbc: vi.fn(() => of({ data: [] })),
      listCalculations: vi.fn(() =>
        of({
          data: [
            { id: '1', is_low_volume_margin_erosion: true },
            { id: '2', is_low_volume_margin_erosion: false },
          ],
        }),
      ),
      exportValuation: vi.fn(() => of(new Blob(['x']))),
    };
    TestBed.configureTestingModule({
      providers: [
        IndustrialAccountingStore,
        { provide: IndustrialAccountingApiService, useValue: api },
      ],
    });
  });

  it('simulates the run of the selected period, standard and method and loads its BAB sheet', async () => {
    const s = store();
    s.setPeriod(2027, 3);
    s.setStandard('CH_BAB_FER');
    s.setMethod('RECIPROCAL_MATRIX');

    await s.simulate();

    expect(api['simulate']).toHaveBeenCalledWith({
      period_year: 2027,
      period_month: 3,
      accounting_standard: 'CH_BAB_FER',
      allocation_method: 'RECIPROCAL_MATRIX',
      collect_from_erp: true,
    });
    expect(api['getMatrix']).toHaveBeenCalledWith('run-1');
    expect(s.matrix()?.run.id).toBe('run-1');
    expect(s.isClosed()).toBe(false);
  });

  it('closes the period and marks the run as closed', async () => {
    api['getMatrix'].mockReturnValueOnce(of({ data: matrixOf(run({ status: 'CLOSED' })) }));
    const s = store();

    expect(await s.closePeriod()).toBe(true);
    expect(s.run()?.status).toBe('CLOSED');
    expect(s.isClosed()).toBe(true);
  });

  it('loads the sheet of the run that matches the standard and the method of the selection', async () => {
    const s = store();

    await s.loadLatestMatrix();

    expect(api['getMatrix']).toHaveBeenCalledWith('y');
  });

  it('keeps the detail the API reports as the error and clears the flag when the call ends', async () => {
    const s = store();

    await s.loadSankey();

    expect(s.error()).toBe('No BAB run found for the period.');
    expect(s.loading()).toBe(false);
    expect(s.sankey()).toBeNull();
    s.clearError();
    expect(s.error()).toBeNull();
  });

  it('falls back to the generic message key when the failure carries no detail', () => {
    expect(apiDetail({ status: 500 })).toBe('');
    expect(apiDetail({ error: { message: 'Boom' } })).toBe('Boom');
    expect(apiDetail(null)).toBe('');
  });

  it('derives the tree and the production and service centers', async () => {
    const s = store();

    await s.loadCenters();

    expect(s.centerTree().map((n) => [n.center.id, n.depth])).toEqual([
      ['M', 0],
      ['P1', 1],
    ]);
    expect(s.productionCenters().map((c) => c.id)).toEqual(['P1']);
    expect(s.serviceCenters().map((c) => c.id)).toEqual(['M']);
  });

  it('reloads the list after saving a cost center and drops a deleted one', async () => {
    const s = store();
    await s.loadCenters();

    expect(await s.saveCenter({ code: 'M', name: 'M', category: 'AuxiliaryService' }, 'M')).toBe(
      true,
    );
    expect(api['listCostCenters']).toHaveBeenCalledTimes(2);

    expect(await s.deleteCenter('P1')).toBe(true);
    expect(s.centers().map((c) => c.id)).toEqual(['M']);
  });

  it('counts the batches whose margin is eroded', async () => {
    const s = store();

    await s.loadCalculations();

    expect(s.erodingCount()).toBe(1);
  });

  it('downloads an export as a blob', async () => {
    const s = store();

    const blob = await s.exportValuation('csv');

    expect(blob).toBeInstanceOf(Blob);
    expect(api['exportValuation']).toHaveBeenCalledWith(s.year(), s.month(), s.standard(), 'csv');
  });
});
