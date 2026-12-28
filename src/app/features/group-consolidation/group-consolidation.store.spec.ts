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
      dictionary: vi.fn(() => of(env({ companies: [{ id: 'c1', name: 'Co 1' }], standards: [] }))),
      deletePerimeter: vi.fn(() => of(env(null))),
      createNode: vi.fn(() => of(env(node('c', 'a')))),
      updateNode: vi.fn(() => of(env(node('b', 'a')))),
      fxRates: vi.fn(() => of(env([{ currency: 'EUR', closing_rate: '0.95' }]))),
      saveFxRates: vi.fn(() => of(env([{ currency: 'EUR', closing_rate: '0.96' }]))),
      mappings: vi.fn(() => of(env([{ source_code: '1000', target_code: '1100' }]))),
      saveMappings: vi.fn(() => of(env([{ source_code: '1000', target_code: '1100' }]))),
      coaPresets: vi.fn(() => of(env([{ code: 'FER30' }]))),
      getPackage: vi.fn(() => of(env({ id: 'k1', node_id: 'a', lines: [] }))),
      extractPackage: vi.fn(() => of(env({ id: 'k2', node_id: 'a', lines: [] }))),
      deletePackage: vi.fn(() => of(env(null))),
      translation: vi.fn(() => of(env([{ node_id: 'b', cta: '10.00' }]))),
      journals: vi.fn(() => of(env([{ id: 'j1' }]))),
      journal: vi.fn(() => of(env({ id: 'j1', lines: [] }))),
      createJournal: vi.fn(() => of(env({ id: 'j2' }))),
      deleteJournal: vi.fn(() => of(env(null))),
      reconciliation: vi.fn(() => of(env({ pairs: [] }))),
      lots: vi.fn(() => of(env([{ id: 'lot1' }]))),
      createLot: vi.fn(() => of(env({ id: 'lot2' }))),
      updateLot: vi.fn(() => of(env({ id: 'lot1' }))),
      deleteLot: vi.fn(() => of(env(null))),
      importLots: vi.fn(() => of(env([{ id: 'lot2' }]))),
      calculateLots: vi.fn(() => of(env({ total_upi: '500.00' }))),
      goodwill: vi.fn(() => of(env([{ node_id: 'b', amount: '100.00' }]))),
      recordImpairment: vi.fn(() => of(env({ ok: true }))),
      statements: vi.fn(() => of(env({ balance_sheet: [] }))),
      auditTrail: vi.fn(() => of(env([{ id: 'aud1' }]))),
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

  it('loads dictionary once and exposes internalCompanies', async () => {
    await store.loadDictionary();
    await store.loadDictionary();

    expect(api['dictionary']).toHaveBeenCalledTimes(1);
    expect(store.internalCompanies()).toHaveLength(1);
  });

  it('deletes a perimeter and reloads list', async () => {
    expect(await store.deletePerimeter('p1')).toBe(true);
    expect(api['deletePerimeter']).toHaveBeenCalledWith('p1');
    expect(api['listPerimeters']).toHaveBeenCalled();
  });

  it('handles openPerimeter failure and ownershipTree fallback', async () => {
    api['getPerimeter'].mockReturnValueOnce(throwError(() => new Error('not found')));
    expect(await store.openPerimeter('missing')).toBe(false);
    expect(store.perimeterId()).toBeNull();

    api['ownershipTree'].mockReturnValueOnce(throwError(() => new Error('tree err')));
    expect(await store.openPerimeter('p1')).toBe(false);
    expect(store.nodes()).toHaveLength(2);
    expect(store.tree()).toHaveLength(1);
  });

  it('manages nodes, fx rates, mappings, presets, and packages', async () => {
    expect(await store.saveNode(null, {} as never)).toBe(false);
    expect(await store.saveFxRates([])).toBe(false);
    expect(await store.saveMappings([])).toBe(false);
    await store.loadFxRates();
    await store.loadMappings();

    await store.openPerimeter('p1');
    expect(await store.saveNode(null, {} as never)).toBe(true);
    expect(await store.saveNode('b', {} as never)).toBe(true);

    await store.loadFxRates();
    expect(store.fxRates()).toHaveLength(1);
    expect(await store.saveFxRates([])).toBe(true);

    await store.loadMappings();
    expect(store.mappings()).toHaveLength(1);
    expect(await store.saveMappings([])).toBe(true);

    await store.loadCoaPresets();
    expect(store.coaPresets()).toHaveLength(1);

    await store.loadPackage('a');
    expect(store.activePackage()?.id).toBe('k1');
    expect(await store.extractPackage('a')).toBe(true);
    expect(store.activePackage()?.id).toBe('k2');
    expect(await store.deletePackage('a')).toBe(true);
    expect(store.activePackage()).toBeNull();
  });

  it('manages translation, journals, reconciliation, lots, goodwill, matrix, statements, audit', async () => {
    await store.loadValidation();
    expect(await store.finalize()).toBe(false);
    expect(await store.reopen()).toBe(false);
    await store.loadTranslation();
    await store.loadJournals();
    expect(await store.postJournal({} as never)).toBe(false);
    await store.loadReconciliation();
    await store.loadLots();
    expect(await store.saveLot(null, {} as never)).toBe(false);
    expect(await store.importLots()).toBe(false);
    expect(await store.calculateLots()).toBe(false);
    await store.loadGoodwill();
    expect(await store.recordImpairment('b', '10', 'test')).toBe(false);
    await store.loadStatements();
    await store.loadAudit();
    expect(await store.exportFile('xlsx')).toBe(false);

    await store.openPerimeter('p1');

    await store.loadTranslation();
    expect(store.translation()).toHaveLength(1);

    await store.loadJournals('elimination' as never);
    expect(store.journals()).toHaveLength(1);
    await store.openJournal('j1');
    expect(store.journalDetail()?.id).toBe('j1');
    await store.openJournal(null);
    expect(store.journalDetail()).toBeNull();
    expect(await store.postJournal({} as never)).toBe(true);
    expect(await store.deleteJournal('j1')).toBe(true);

    await store.loadReconciliation();
    expect(store.reconciliation()).not.toBeNull();

    await store.loadLots();
    expect(store.lots()).toHaveLength(1);
    expect(await store.saveLot(null, {} as never)).toBe(true);
    expect(await store.saveLot('lot1', {} as never)).toBe(true);
    expect(await store.calculateLots()).toBe(true);
    expect(store.calculation()).not.toBeNull();
    expect(await store.importLots()).toBe(true);
    expect(store.calculation()).toBeNull();
    expect(await store.deleteLot('lot1')).toBe(true);

    await store.loadGoodwill();
    expect(store.goodwill()).toHaveLength(1);
    expect(await store.recordImpairment('b', '50.00', 'impairment')).toBe(true);

    await store.loadMatrix();
    expect(store.matrix()).not.toBeNull();
    await store.loadStatements();
    expect(store.statements()).not.toBeNull();
    await store.loadAudit();
    expect(store.audit()).toHaveLength(1);
  });

  it('handles null-perimeter guards and API error branches across all actions', async () => {
    expect(await store.loadNodes()).toBe(false);
    expect(await store.refreshPerimeter()).toBe(false);

    api['dictionary'].mockReturnValueOnce(throwError(() => new Error('e')));
    await store.loadDictionary();
    expect(store.dictionary()).toBeNull();

    api['listPerimeters'].mockReturnValueOnce(throwError(() => new Error('e')));
    await store.loadPerimeters();
    expect(store.error()).toBe('CONS.UI.GENERIC_ERROR');

    api['deletePerimeter'].mockReturnValueOnce(throwError(() => new Error('e')));
    expect(await store.deletePerimeter('p1')).toBe(false);

    await store.openPerimeter('p1');
    api['listNodes'].mockReturnValueOnce(throwError(() => new Error('e')));
    expect(await store.loadNodes()).toBe(false);

    api['getPerimeter'].mockReturnValueOnce(throwError(() => new Error('e')));
    expect(await store.refreshPerimeter()).toBe(false);

    api['fxRates'].mockReturnValueOnce(throwError(() => new Error('e')));
    await store.loadFxRates();
    api['saveFxRates'].mockReturnValueOnce(throwError(() => new Error('e')));
    expect(await store.saveFxRates([])).toBe(false);

    api['mappings'].mockReturnValueOnce(throwError(() => new Error('e')));
    await store.loadMappings();
    api['saveMappings'].mockReturnValueOnce(throwError(() => new Error('e')));
    expect(await store.saveMappings([])).toBe(false);

    api['coaPresets'].mockReturnValueOnce(throwError(() => new Error('e')));
    await store.loadCoaPresets();

    api['getPackage'].mockReturnValueOnce(throwError(() => new Error('e')));
    await store.loadPackage('a');
    api['importPackage'].mockReturnValueOnce(throwError(() => new Error('e')));
    expect(await store.importPackage('a', new File(['x'], 'a.csv'))).toBe(false);
    api['extractPackage'].mockReturnValueOnce(throwError(() => new Error('e')));
    expect(await store.extractPackage('a')).toBe(false);
    api['deletePackage'].mockReturnValueOnce(throwError(() => new Error('e')));
    expect(await store.deletePackage('a')).toBe(false);

    api['validation'].mockReturnValueOnce(throwError(() => new Error('e')));
    await store.loadValidation();
    api['execute'].mockReturnValueOnce(throwError(() => new Error('e')));
    expect(await store.execute(true)).toBe(false);
    api['finalize'].mockReturnValueOnce(throwError(() => new Error('e')));
    expect(await store.finalize()).toBe(false);
    api['reopen'].mockReturnValueOnce(throwError(() => new Error('e')));
    expect(await store.reopen()).toBe(false);

    api['translation'].mockReturnValueOnce(throwError(() => new Error('e')));
    await store.loadTranslation();
    api['journals'].mockReturnValueOnce(throwError(() => new Error('e')));
    await store.loadJournals();
    api['journal'].mockReturnValueOnce(throwError(() => new Error('e')));
    await store.openJournal('j1');
    api['reconciliation'].mockReturnValueOnce(throwError(() => new Error('e')));
    await store.loadReconciliation();
    api['lots'].mockReturnValueOnce(throwError(() => new Error('e')));
    await store.loadLots();
    api['calculateLots'].mockReturnValueOnce(throwError(() => new Error('e')));
    expect(await store.calculateLots()).toBe(false);
    api['goodwill'].mockReturnValueOnce(throwError(() => new Error('e')));
    await store.loadGoodwill();
    api['matrix'].mockReturnValueOnce(throwError(() => new Error('e')));
    await store.loadMatrix();
    api['matrixCell'].mockReturnValueOnce(throwError(() => new Error('e')));
    await store.openCell('1100');
    api['statements'].mockReturnValueOnce(throwError(() => new Error('e')));
    await store.loadStatements();
    api['auditTrail'].mockReturnValueOnce(throwError(() => new Error('e')));
    await store.loadAudit();
    api['exportFile'].mockReturnValueOnce(throwError(() => new Error('e')));
    expect(await store.exportFile('xbrl')).toBe(false);
  });
});
