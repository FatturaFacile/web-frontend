import { TestBed } from '@angular/core/testing';
import { of, throwError } from 'rxjs';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { ConsNode, ConsPerimeter, GroupConsolidationApiService } from '@core';
import { GroupConsolidationStore } from './group-consolidation.store';

const perimeter = (over: Partial<ConsPerimeter> = {}): ConsPerimeter => ({
  id: 'p1',
  code: 'FY2027',
  name: 'Group 2027',
  holding_tenant_id: 't1',
  presentation_currency: 'CHF',
  accounting_standard: 'swiss_gaap_fer_30',
  fiscal_year: 2027,
  period_start: '2027-01-01',
  period_end: '2027-12-31',
  status: 'draft',
  fx_tolerance: '1.00',
  in_transit_tolerance: '100.00',
  nodes_count: 2,
  executed_at: null,
  finalized_at: null,
  created_at: null,
  ...over,
});

const node = (id: string, parent: string | null, hasPackage = false): ConsNode => ({
  id,
  perimeter_id: 'p1',
  parent_node_id: parent,
  code: id,
  name: `Entity ${id}`,
  company_tenant_id: null,
  is_external: true,
  country: 'CH',
  functional_currency: 'CHF',
  direct_ownership_pct: '100',
  effective_ownership_pct: '100',
  nci_pct: '0',
  consolidation_method: 'full_100',
  acquisition_date: null,
  acquisition_cost: '0',
  net_equity_at_acquisition: '0',
  fair_value_stepup: '0',
  goodwill_policy: 'amortize',
  goodwill_amortization_years: 5,
  tax_rate_pct: '0',
  has_package: hasPackage,
  package_source: null,
  package_balanced: null,
});

const env = <T>(data: T, meta?: Record<string, unknown>) => ({
  success: true,
  message: '',
  data,
  meta,
});

describe('GroupConsolidationStore', () => {
  let api: Record<string, ReturnType<typeof vi.fn>>;
  let store: InstanceType<typeof GroupConsolidationStore>;

  beforeEach(() => {
    api = {
      getPerimeter: vi.fn(() => of(env(perimeter()))),
      listNodes: vi.fn(() => of(env([node('a', null, true), node('b', 'a', true)]))),
      ownershipTree: vi.fn(() =>
        of({
          ...env([
            { ...node('a', null, true), children: [{ ...node('b', 'a', true), children: [] }] },
          ]),
          meta: { valid: true, issues: [] },
        }),
      ),
      listPerimeters: vi.fn(() =>
        of({
          ...env([perimeter()]),
          meta: { current_page: 1, per_page: 20, total: 1, last_page: 1 },
        }),
      ),
      createPerimeter: vi.fn(() => of(env(perimeter()))),
      updatePerimeter: vi.fn(() => of(env(perimeter()))),
      execute: vi.fn(() =>
        of(
          env({
            perimeter: perimeter({ status: 'eliminated' }),
            journals_count: 7,
            totals: { upi: '1000.0000', dta: '200.0000', goodwill: '0', nci: '0', cta: '0' },
            warnings: [],
          }),
        ),
      ),
      finalize: vi.fn(() => of(env(perimeter({ status: 'finalized' })))),
      reopen: vi.fn(() => of(env(perimeter({ status: 'eliminated' })))),
      validation: vi.fn(() =>
        of(
          env({
            ready: false,
            checks: [
              { code: 'packages', severity: 'error', ok: false, node_id: null, params: {} },
              { code: 'tree', severity: 'error', ok: true, node_id: null, params: {} },
            ],
          }),
        ),
      ),
      importPackage: vi.fn(() => of(env({ id: 'k1', node_id: 'a', lines: [] }))),
      deleteNode: vi.fn(() => of(env(null))),
      matrix: vi.fn(() => of(env({ columns: [], rows: [], totals: {} }))),
      matrixCell: vi.fn(() =>
        of(
          env({
            account_code: '1100',
            column: 'final',
            amount: '1',
            entries: [],
            translation: null,
          }),
        ),
      ),
      exportFile: vi.fn(() => of(new Blob(['x']))),
      dictionary: vi.fn(() => of(env({ companies: [], standards: [] }))),
    };

    TestBed.configureTestingModule({
      providers: [
        GroupConsolidationStore,
        { provide: GroupConsolidationApiService, useValue: api },
      ],
    });
    store = TestBed.inject(GroupConsolidationStore);
  });

  it('opens a perimeter with its nodes and tree', async () => {
    expect(await store.openPerimeter('p1')).toBe(true);

    expect(store.perimeter()?.code).toBe('FY2027');
    expect(store.nodes()).toHaveLength(2);
    expect(store.tree()[0].children).toHaveLength(1);
    expect(store.treeValid()).toBe(true);
    expect(store.wizardStep()).toBe(2);
    expect(store.nodeNames().get('b')).toBe('Entity b');
  });

  it('does not reload the perimeter that is already open', async () => {
    await store.openPerimeter('p1');
    await store.openPerimeter('p1');

    expect(api['getPerimeter']).toHaveBeenCalledTimes(1);
  });

  it('keeps the translation key of the API error code when a call fails', async () => {
    api['createPerimeter'].mockReturnValueOnce(
      throwError(() => ({ error: { code: 'duplicate_code' } })),
    );

    expect(await store.savePerimeter(null, {} as never)).toBe(false);
    expect(store.error()).toBe('CONS.ERR.DUPLICATE_CODE');
    expect(store.saving()).toBe(false);

    api['createPerimeter'].mockReturnValueOnce(throwError(() => new Error('network')));
    await store.savePerimeter(null, {} as never);
    expect(store.error()).toBe('CONS.UI.GENERIC_ERROR');

    store.clearError();
    expect(store.error()).toBeNull();
  });

  it('updates an existing perimeter and reloads the list', async () => {
    expect(await store.savePerimeter('p1', {} as never)).toBe(true);

    expect(api['updatePerimeter']).toHaveBeenCalledWith('p1', {});
    expect(api['listPerimeters']).toHaveBeenCalled();
    expect(store.perimetersTotal()).toBe(1);
  });

  it('runs the consolidation, finalizes and reopens it', async () => {
    await store.openPerimeter('p1');

    expect(await store.execute()).toBe(true);
    expect(store.result()?.journals_count).toBe(7);
    expect(store.perimeter()?.status).toBe('eliminated');
    expect(store.locked()).toBe(false);

    expect(await store.finalize()).toBe(true);
    expect(store.locked()).toBe(true);

    expect(await store.reopen()).toBe(true);
    expect(store.result()).toBeNull();
    expect(store.locked()).toBe(false);
  });

  it('reports the progress of the validation checks', async () => {
    await store.openPerimeter('p1');
    await store.loadValidation();

    expect(store.progress()).toMatchObject({ passed: 1, total: 2, percent: 50, errors: 1 });
  });

  it('reloads the nodes and the perimeter after a node is deleted', async () => {
    await store.openPerimeter('p1');
    api['listNodes'].mockClear();

    expect(await store.deleteNode('b')).toBe(true);
    expect(api['listNodes']).toHaveBeenCalledTimes(1);
    expect(api['getPerimeter']).toHaveBeenCalledTimes(2);
  });

  it('imports a package and refreshes the nodes', async () => {
    await store.openPerimeter('p1');
    const file = new File(['a;b'], 'tb.csv');

    expect(await store.importPackage('a', file)).toBe(true);
    expect(api['importPackage']).toHaveBeenCalledWith('a', file);
    expect(store.activePackage()?.id).toBe('k1');
  });

  it('opens and closes the audit trail of a matrix cell', async () => {
    await store.openPerimeter('p1');
    await store.openCell('1100', 'final');
    expect(api['matrixCell']).toHaveBeenCalledWith('p1', '1100', 'final');
    expect(store.cell()?.account_code).toBe('1100');

    await store.openCell(null);
    expect(store.cell()).toBeNull();
  });

  it('does nothing on a perimeter call without an open perimeter', async () => {
    expect(await store.execute()).toBe(false);
    await store.loadMatrix();
    expect(api['matrix']).not.toHaveBeenCalled();
  });

  it('downloads the export file', async () => {
    const url = vi.fn(() => 'blob:x');
    vi.stubGlobal('URL', { createObjectURL: url, revokeObjectURL: vi.fn() });
    await store.openPerimeter('p1');

    expect(await store.exportFile('xlsx')).toBe(true);
    expect(api['exportFile']).toHaveBeenCalledWith('p1', 'xlsx');
    expect(url).toHaveBeenCalled();
    vi.unstubAllGlobals();
  });
});
