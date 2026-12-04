import { describe, expect, it } from 'vitest';
import { ConsFxRate, ConsMatrix, ConsNode } from '@core';
import {
  accountKey,
  apiProblem,
  buildOwnershipTree,
  canExecute,
  canFinalize,
  canPostJournal,
  canReopen,
  checkKey,
  checksProgress,
  descendantIds,
  effectiveOwnership,
  enumKey,
  errorKey,
  exportFilename,
  flattenOwnershipTree,
  fxRateGrid,
  fxRatesComplete,
  fxRatesPayload,
  groupMatrixRows,
  isJournalLineValid,
  journalBalance,
  lotPreview,
  mappingsPayload,
  matrixColumnKey,
  matrixRowsOutOfBalance,
  nciShare,
  problemKey,
  reconTone,
  sumDecimals,
  toMinor,
  wizardStepIndex,
} from './group-consolidation.util';

const node = (id: string, parent: string | null, over: Partial<ConsNode> = {}): ConsNode => ({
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
  has_package: false,
  package_source: null,
  package_balanced: null,
  ...over,
});

describe('translation keys', () => {
  it('builds the keys the API seeds', () => {
    expect(enumKey('METHOD', 'full_100')).toBe('CONS.ENUM.METHOD.FULL_100');
    expect(enumKey('PHASE', 'phase_2_upi_inventory')).toBe('CONS.ENUM.PHASE.PHASE_2_UPI_INVENTORY');
    expect(checkKey('missing_package')).toBe('CONS.CHECK.MISSING_PACKAGE');
    expect(errorKey('perimeter_finalized')).toBe('CONS.ERR.PERIMETER_FINALIZED');
    expect(accountKey('1100')).toBe('CONS.ACC.1100');
  });

  it('names the fixed matrix columns and leaves the entity columns to their label', () => {
    expect(matrixColumnKey({ key: 'aggregate', type: 'aggregate' })).toBe('CONS.COL.AGGREGATE');
    expect(matrixColumnKey({ key: 'gaap', type: 'gaap' })).toBe('CONS.COL.GAAP');
    expect(matrixColumnKey({ key: 'phase_1', type: 'phase_1' })).toBe('CONS.COL.PHASE_1');
    expect(matrixColumnKey({ key: 'phase_2', type: 'phase_2' })).toBe('CONS.COL.PHASE_2');
    expect(matrixColumnKey({ key: 'phase_3', type: 'phase_3' })).toBe('CONS.COL.PHASE_3');
    expect(matrixColumnKey({ key: 'final', type: 'final' })).toBe('CONS.COL.FINAL');
    expect(matrixColumnKey({ key: 'n_1', type: 'entity', node_id: '1' })).toBeNull();
  });

  it('turns an API problem into the key of its error code or the generic key', () => {
    const coded = apiProblem({ error: { code: 'tree_cycle', detail: 'cycle' } });
    expect(coded).toEqual({ detail: 'cycle', code: 'tree_cycle' });
    expect(problemKey(coded)).toBe('CONS.ERR.TREE_CYCLE');
    expect(problemKey(apiProblem(new Error('boom')))).toBe('CONS.UI.GENERIC_ERROR');
  });
});

describe('decimal strings', () => {
  it('sums on integer minor units, so 0.1 + 0.2 is exactly 0.3', () => {
    expect(sumDecimals(['0.1', '0.2'])).toBe('0.3000');
    expect(toMinor('12.3456')).toBe(123456);
    expect(sumDecimals(['100', '-100.0001', null, undefined, ''])).toBe('-0.0001');
  });
});

describe('ownership', () => {
  it('multiplies the direct percentages along a holding chain', () => {
    expect(effectiveOwnership(['100', '80', '50'])).toBe('40.00');
    expect(effectiveOwnership(['100', '85'])).toBe('85.00');
    expect(nciShare('85.00')).toBe('15.00');
    expect(nciShare('100')).toBe('0.00');
  });

  it('builds the tree, flattens it and skips the children of a collapsed node', () => {
    const roots = buildOwnershipTree([
      node('c', 'b'),
      node('a', null),
      node('b', 'a'),
      node('d', 'a'),
      node('orphan', 'missing'),
    ]);

    expect(roots.map((root) => root.id)).toEqual(['a', 'orphan']);

    const rows = flattenOwnershipTree(roots);
    expect(rows.map((row) => [row.node.id, row.depth])).toEqual([
      ['a', 0],
      ['b', 1],
      ['c', 2],
      ['d', 1],
      ['orphan', 0],
    ]);
    expect(rows[0]).toMatchObject({ hasChildren: true, expanded: true });

    const collapsed = flattenOwnershipTree(roots, new Set(['b']));
    expect(collapsed.map((row) => row.node.id)).toEqual(['a', 'b', 'd', 'orphan']);
    expect(collapsed[1].expanded).toBe(false);
  });

  it('lists a node with all its descendants', () => {
    const roots = buildOwnershipTree([
      node('a', null),
      node('b', 'a'),
      node('c', 'b'),
      node('d', 'a'),
    ]);

    expect([...descendantIds(roots, 'b')].sort()).toEqual(['b', 'c']);
    expect(descendantIds(roots, 'zzz').size).toBe(0);
  });
});

describe('consolidation matrix', () => {
  const matrix: ConsMatrix = {
    columns: [
      { key: 'n_1', type: 'entity', node_id: '1', label: 'A', currency: 'CHF' },
      { key: 'aggregate', type: 'aggregate' },
      { key: 'gaap', type: 'gaap' },
      { key: 'phase_1', type: 'phase_1' },
      { key: 'phase_2', type: 'phase_2' },
      { key: 'phase_3', type: 'phase_3' },
      { key: 'final', type: 'final' },
    ],
    rows: [
      {
        account_code: '4000',
        account_name: 'Revenue',
        label_key: null,
        nature: 'revenue',
        section: 'revenue',
        cells: {
          n_1: '-100.0000',
          aggregate: '-100.0000',
          gaap: '0',
          phase_1: '10.0000',
          phase_2: '0',
          phase_3: '0',
          final: '-90.0000',
        },
      },
      {
        account_code: '1100',
        account_name: 'Receivables',
        label_key: null,
        nature: 'asset',
        section: 'assets',
        cells: {
          n_1: '50.0000',
          aggregate: '50.0000',
          gaap: '0',
          phase_1: '-10.0000',
          phase_2: '0',
          phase_3: '0',
          final: '40.0000',
        },
      },
      {
        account_code: '1000',
        account_name: 'Cash',
        label_key: null,
        nature: 'asset',
        section: 'assets',
        cells: {
          n_1: '50.0000',
          aggregate: '50.0000',
          gaap: '0',
          phase_1: '0',
          phase_2: '0',
          phase_3: '0',
          final: '50.0000',
        },
      },
    ],
    totals: {},
  };

  it('groups the rows by section in statutory order with the totals of every column', () => {
    const groups = groupMatrixRows(matrix);

    expect(groups.map((group) => group.section)).toEqual(['assets', 'revenue']);
    expect(groups[0].rows.map((row) => row.account_code)).toEqual(['1000', '1100']);
    expect(groups[0].totals['final']).toBe('90.0000');
    expect(groups[0].totals['phase_1']).toBe('-10.0000');
    expect(groups[1].totals['n_1']).toBe('-100.0000');
  });

  it('finds the rows whose final balance is not aggregate plus adjustments', () => {
    expect(matrixRowsOutOfBalance(matrix)).toEqual([]);

    const broken: ConsMatrix = {
      ...matrix,
      rows: [{ ...matrix.rows[0], cells: { ...matrix.rows[0].cells, final: '-80.0000' } }],
    };
    expect(matrixRowsOutOfBalance(broken).map((row) => row.account_code)).toEqual(['4000']);
  });
});

describe('manual journal', () => {
  const line = (account: string, debit: string, credit: string) => ({
    account_code: account,
    node_id: null,
    debit,
    credit,
  });

  it('checks that debits equal credits on minor units', () => {
    const balanced = journalBalance([line('1100', '100.10', ''), line('2100', '', '100.10')]);
    expect(balanced).toEqual({
      debit: '100.1000',
      credit: '100.1000',
      difference: '0.0000',
      balanced: true,
    });

    const open = journalBalance([line('1100', '100', ''), line('2100', '', '99.99')]);
    expect(open.balanced).toBe(false);
    expect(open.difference).toBe('0.0100');
    expect(journalBalance([]).balanced).toBe(false);
  });

  it('accepts a line with an account and exactly one amount', () => {
    expect(isJournalLineValid(line('1100', '5', ''))).toBe(true);
    expect(isJournalLineValid(line('1100', '5', '5'))).toBe(false);
    expect(isJournalLineValid(line('1100', '', ''))).toBe(false);
    expect(isJournalLineValid(line('', '5', ''))).toBe(false);
  });

  it('posts only a described, balanced journal of valid lines', () => {
    const lines = [line('1100', '10', ''), line('2100', '', '10')];

    expect(canPostJournal('Adjustment', lines)).toBe(true);
    expect(canPostJournal(' ', lines)).toBe(false);
    expect(canPostJournal('Adjustment', [lines[0]])).toBe(false);
    expect(canPostJournal('Adjustment', [lines[0], line('2100', '', '9')])).toBe(false);
  });
});

describe('wizard and statuses', () => {
  it('derives the step from the status and the packages', () => {
    expect(wizardStepIndex({ status: 'draft' }, [])).toBe(0);
    expect(wizardStepIndex({ status: 'draft' }, [{ has_package: false }])).toBe(1);
    expect(
      wizardStepIndex({ status: 'draft' }, [{ has_package: true }, { has_package: false }]),
    ).toBe(1);
    expect(wizardStepIndex({ status: 'draft' }, [{ has_package: true }])).toBe(2);
    expect(wizardStepIndex({ status: 'translated' }, [{ has_package: true }])).toBe(2);
    expect(wizardStepIndex({ status: 'eliminated' }, [])).toBe(3);
    expect(wizardStepIndex({ status: 'finalized' }, [])).toBe(3);
  });

  it('counts the passed checks and the failures by severity', () => {
    const progress = checksProgress([
      { code: 'a', severity: 'error', ok: true, node_id: null, params: {} },
      { code: 'b', severity: 'error', ok: false, node_id: null, params: {} },
      { code: 'c', severity: 'warning', ok: false, node_id: null, params: {} },
      { code: 'd', severity: 'info', ok: true, node_id: null, params: {} },
    ]);

    expect(progress).toEqual({ passed: 2, total: 4, percent: 50, errors: 1, warnings: 1 });
    expect(checksProgress([]).percent).toBe(0);
  });

  it('allows the life cycle steps by status', () => {
    expect(canExecute('eliminated')).toBe(true);
    expect(canExecute('finalized')).toBe(false);
    expect(canFinalize('eliminated')).toBe(true);
    expect(canFinalize('draft')).toBe(false);
    expect(canReopen('finalized')).toBe(true);
    expect(canReopen('eliminated')).toBe(false);
    expect(reconTone('matched')).toBe('success');
    expect(reconTone('variance')).toBe('error');
  });
});

describe('FX rate grid', () => {
  const nodes = [
    node('hold', null),
    node('de', 'hold', { name: 'GmbH', functional_currency: 'EUR' }),
    node('it', 'hold', { name: 'Srl', functional_currency: 'EUR' }),
    node('us', 'hold', { name: 'Inc', functional_currency: 'USD' }),
  ];
  const stored: ConsFxRate[] = [
    {
      node_id: null,
      currency: 'EUR',
      rate_type: 'closing',
      rate: '0.9300',
      rate_date: '2027-12-31',
    },
    { node_id: 'de', currency: 'EUR', rate_type: 'historical', rate: '0.9500', rate_date: null },
  ];

  it('asks closing, average and opening per foreign currency and historical per foreign entity', () => {
    const rows = fxRateGrid(nodes, stored, 'CHF');

    expect(
      rows.filter((row) => row.node_id === null).map((row) => `${row.currency}:${row.rate_type}`),
    ).toEqual([
      'EUR:closing',
      'EUR:average',
      'EUR:opening',
      'USD:closing',
      'USD:average',
      'USD:opening',
    ]);
    expect(rows.filter((row) => row.node_id !== null).map((row) => row.node_id)).toEqual([
      'de',
      'it',
      'us',
    ]);
    expect(rows.find((row) => row.rate_type === 'closing' && row.currency === 'EUR')?.rate).toBe(
      '0.9300',
    );
    expect(rows.find((row) => row.node_id === 'it')?.rate).toBe('');
  });

  it('needs nothing when every entity reports in the presentation currency', () => {
    expect(fxRateGrid([node('a', null)], [], 'CHF')).toEqual([]);
  });

  it('sends only the filled rates and treats the opening rate as optional', () => {
    const rows = fxRateGrid([node('de', null, { functional_currency: 'EUR' })], [], 'CHF');

    expect(fxRatesComplete(rows)).toBe(false);

    const filled = rows.map((row) =>
      row.rate_type === 'opening' ? row : { ...row, rate: '0.93' },
    );
    expect(fxRatesComplete(filled)).toBe(true);
    expect(fxRatesPayload(filled).map((rate) => rate.rate_type)).toEqual([
      'closing',
      'average',
      'historical',
    ]);
  });
});

describe('mappings payload', () => {
  it('trims, drops incomplete rows and keeps the first of a duplicated entity and source account', () => {
    const result = mappingsPayload([
      {
        node_id: null,
        source_account_code: ' 1100 ',
        group_account_code: '1100',
        ic_tag: null,
        counterparty_node_id: null,
      },
      {
        node_id: null,
        source_account_code: '1100',
        group_account_code: '1200',
        ic_tag: null,
        counterparty_node_id: null,
      },
      {
        node_id: 'n1',
        source_account_code: '1100',
        group_account_code: '1100',
        ic_tag: 'ic_receivable',
        counterparty_node_id: 'n2',
      },
      {
        node_id: 'n1',
        source_account_code: '',
        group_account_code: '1100',
        ic_tag: null,
        counterparty_node_id: null,
      },
      {
        node_id: 'n1',
        source_account_code: '2000',
        group_account_code: ' ',
        ic_tag: null,
        counterparty_node_id: null,
      },
    ]);

    expect(result).toHaveLength(2);
    expect(result[0].source_account_code).toBe('1100');
    expect(result[0].group_account_code).toBe('1100');
    expect(result[1].ic_tag).toBe('ic_receivable');
  });
});

describe('lot preview', () => {
  it('eliminates the seller margin on the unsold inventory and books the deferred tax asset', () => {
    const preview = lotPreview({
      kind: 'inventory',
      remaining_quantity: '100',
      unit_transfer_price: '40',
      remaining_value: null,
      seller_margin_pct: '25',
      seller_carrying_value: null,
      buyer_tax_rate_pct: '20',
    });

    expect(preview).toEqual({
      value: '4000.0000',
      margin_pct: '25.00',
      upi: '1000.0000',
      dta: '200.0000',
    });
  });

  it('uses the typed value of a lot instead of quantity times price', () => {
    const preview = lotPreview({
      kind: 'inventory',
      remaining_quantity: '100',
      unit_transfer_price: '40',
      remaining_value: '2000',
      seller_margin_pct: '25',
      seller_carrying_value: null,
      buyer_tax_rate_pct: '20',
    });

    expect(preview.value).toBe('2000.0000');
    expect(preview.upi).toBe('500.0000');
  });

  it('derives the margin of a fixed asset from the gain over the seller carrying value', () => {
    const preview = lotPreview({
      kind: 'fixed_asset',
      remaining_quantity: '0',
      unit_transfer_price: '0',
      remaining_value: '1000',
      seller_margin_pct: '0',
      seller_carrying_value: '600',
      buyer_tax_rate_pct: '24',
    });

    expect(preview).toEqual({
      value: '1000.0000',
      margin_pct: '40.00',
      upi: '400.0000',
      dta: '96.0000',
    });
  });
});

describe('export file name', () => {
  it('names the Excel and XBRL files after the perimeter', () => {
    expect(exportFilename({ code: 'FY 2027/CH', fiscal_year: 2027 }, 'xlsx')).toBe(
      'consolidation-FY-2027-CH-2027.xlsx',
    );
    expect(exportFilename({ code: 'G1', fiscal_year: 2027 }, 'xbrl')).toBe(
      'consolidation-G1-2027.xml',
    );
  });
});
