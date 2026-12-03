import { describe, expect, it } from 'vitest';
import { MfcKpis, MfcNode, MfcParetoEntry, MfcSettlementPlan, MfcWipRow } from '@core';
import {
  apiProblem,
  buildTree,
  canArchive,
  canFreeze,
  canSettleOrder,
  cleanFilters,
  comparePlans,
  compositionOf,
  expandableIds,
  exportFilename,
  flattenTree,
  ledgerActualTotal,
  ledgerPlannedTotal,
  paretoGeometry,
  paretoSort,
  rootItems,
  toNumber,
  varianceClass,
  varianceKpis,
  waterfallGeometry,
  waterfallLabelKey,
  waterfallSteps,
  wipDepartments,
  wipRowsOf,
  wipTotalsOf,
} from './manufacturing-costing.util';

const node = (over: Partial<MfcNode> & { id: string }): MfcNode => ({
  root_item_id: 'root',
  parent_node_id: null,
  node_type: 'item',
  level: 0,
  sequence: 0,
  item_id: null,
  bom_id: null,
  routing_id: null,
  subcontracting_phase_id: null,
  cost_center_id: null,
  label: over.id,
  quantity_per_parent: 1,
  scrap_factor: 0,
  component_material_cost: 0,
  direct_labor_cost: 0,
  machine_run_and_setup_cost: 0,
  subcontracting_cost: 0,
  manufacturing_overhead_surcharge: 0,
  co_product_by_product_credit: 0,
  total_standard_unit_cost: 0,
  extended_cost: 0,
  ...over,
});

const nodes: MfcNode[] = [
  node({ id: 'bike', total_standard_unit_cost: 100 }),
  node({ id: 'frame', parent_node_id: 'bike', level: 1, sequence: 2 }),
  node({ id: 'wheel', parent_node_id: 'bike', level: 1, sequence: 1 }),
  node({ id: 'weld', parent_node_id: 'frame', level: 2, node_type: 'operation' }),
  node({ id: 'other', root_item_id: 'root-2', item_id: 'root-2' }),
];

describe('toNumber and varianceClass', () => {
  it('reads decimal strings and treats missing or malformed values as zero', () => {
    expect(toNumber('12.5000')).toBe(12.5);
    expect(toNumber(7)).toBe(7);
    expect(toNumber(null)).toBe(0);
    expect(toNumber(undefined)).toBe(0);
    expect(toNumber('')).toBe(0);
    expect(toNumber('abc')).toBe(0);
  });

  it('classifies a variance: positive is unfavorable, negative favorable', () => {
    expect(varianceClass(5)).toBe('unfavorable');
    expect(varianceClass(-5)).toBe('favorable');
    expect(varianceClass(0)).toBe('neutral');
  });
});

describe('rollup tree', () => {
  it('builds the hierarchy from the flat nodes, children in sequence order, and every root', () => {
    const tree = buildTree(nodes);

    expect(tree.map((t) => t.node.id)).toEqual(['bike', 'other']);
    expect(tree[0]?.children.map((c) => c.node.id)).toEqual(['wheel', 'frame']);
    expect(tree[0]?.children[1]?.children.map((c) => c.node.id)).toEqual(['weld']);
  });

  it('keeps only the tree of a root item', () => {
    expect(buildTree(nodes, 'root').map((t) => t.node.id)).toEqual(['bike']);
    expect(buildTree(nodes, 'root-2').map((t) => t.node.id)).toEqual(['other']);
  });

  it('treats a node whose parent is missing as a root and never loops on a cycle', () => {
    const orphan = [node({ id: 'a', parent_node_id: 'missing' })];
    const cycle = [
      node({ id: 'x', parent_node_id: 'y', level: 0 }),
      node({ id: 'y', parent_node_id: 'x', level: 1 }),
    ];

    expect(buildTree(orphan).map((t) => t.node.id)).toEqual(['a']);
    expect(() => buildTree(cycle)).not.toThrow();
  });

  it('lists the root items with their standard unit cost', () => {
    expect(rootItems(nodes)).toEqual([
      { itemId: 'root', label: 'bike', total: 100 },
      { itemId: 'root-2', label: 'other', total: 0 },
    ]);
  });

  it('flattens only the rows whose ancestors are expanded and reports the depth', () => {
    const tree = buildTree(nodes, 'root');

    expect(flattenTree(tree, new Set()).map((r) => r.node.id)).toEqual(['bike']);
    expect(flattenTree(tree, new Set(['bike'])).map((r) => [r.node.id, r.depth])).toEqual([
      ['bike', 0],
      ['wheel', 1],
      ['frame', 1],
    ]);

    const open = flattenTree(tree, new Set(expandableIds(tree)));
    expect(open.map((r) => r.node.id)).toEqual(['bike', 'wheel', 'frame', 'weld']);
    expect(open.find((r) => r.node.id === 'frame')?.hasChildren).toBe(true);
    expect(open.find((r) => r.node.id === 'wheel')?.hasChildren).toBe(false);
    expect(open.find((r) => r.node.id === 'weld')?.depth).toBe(2);
  });

  it('lists the ids that can be expanded', () => {
    expect(expandableIds(buildTree(nodes, 'root'))).toEqual(['bike', 'frame']);
  });
});

describe('cost composition', () => {
  it('computes the shares of the cost parts and the net cost after the credit', () => {
    const composition = compositionOf({
      component_material_cost: 60,
      direct_labor_cost: 20,
      machine_run_and_setup_cost: 10,
      subcontracting_cost: 0,
      manufacturing_overhead_surcharge: 10,
      co_product_by_product_credit: -5,
    });

    expect(composition.gross).toBe(100);
    expect(composition.credit).toBe(5);
    expect(composition.net).toBe(95);
    expect(composition.segments.map((s) => [s.key, s.percent])).toEqual([
      ['material', 60],
      ['labor', 20],
      ['machine', 10],
      ['subcontracting', 0],
      ['overhead', 10],
    ]);
  });

  it('has no share when the cost is zero', () => {
    const composition = compositionOf(node({ id: 'zero' }));

    expect(composition.gross).toBe(0);
    expect(composition.segments.every((s) => s.percent === 0)).toBe(true);
  });
});

describe('waterfall', () => {
  const steps = [
    { key: 'standard_cost', type: 'total' as const, value: 100 },
    { key: 'material_price_variance', type: 'delta' as const, value: 10 },
    { key: 'labor_rate_variance', type: 'delta' as const, value: -4 },
    { key: 'scrap_yield_variance', type: 'delta' as const, value: 0 },
    { key: 'actual_cost', type: 'total' as const, value: 106 },
  ];

  it('floats the deltas from the running total and colors them by sign', () => {
    const geometry = waterfallGeometry(steps, 800, 300);
    const bars = Object.fromEntries(geometry.bars.map((b) => [b.key, b]));

    expect(bars['standard_cost']?.from).toBe(0);
    expect(bars['standard_cost']?.to).toBe(100);
    expect(bars['material_price_variance']?.from).toBe(100);
    expect(bars['material_price_variance']?.to).toBe(110);
    expect(bars['labor_rate_variance']?.from).toBe(110);
    expect(bars['labor_rate_variance']?.to).toBe(106);
    expect(bars['standard_cost']?.tone).toBe('total');
    expect(bars['material_price_variance']?.tone).toBe('unfavorable');
    expect(bars['labor_rate_variance']?.tone).toBe('favorable');
    expect(bars['scrap_yield_variance']?.tone).toBe('neutral');
    expect(bars['actual_cost']?.tone).toBe('total');
  });

  it('draws a taller bar for a larger amount and the bars inside the plot', () => {
    const geometry = waterfallGeometry(steps, 800, 300);
    const bars = Object.fromEntries(geometry.bars.map((b) => [b.key, b]));

    expect(bars['standard_cost']!.height).toBeGreaterThan(bars['material_price_variance']!.height);
    expect(bars['material_price_variance']!.height).toBeGreaterThan(
      bars['labor_rate_variance']!.height,
    );

    for (const bar of geometry.bars) {
      expect(bar.x).toBeGreaterThanOrEqual(geometry.plotLeft);
      expect(bar.x + bar.width).toBeLessThanOrEqual(geometry.plotRight);
      expect(bar.y).toBeGreaterThanOrEqual(0);
      expect(bar.y + bar.height).toBeLessThanOrEqual(300);
    }
  });

  it('survives an empty list and only zero amounts', () => {
    expect(waterfallGeometry([], 800, 300).bars).toEqual([]);
    expect(
      waterfallGeometry([{ key: 'standard_cost', type: 'total', value: 0 }], 800, 300).bars[0]
        ?.height,
    ).toBe(0);
  });

  it('extends a bar below the zero line when the running total turns negative', () => {
    const geometry = waterfallGeometry(
      [
        { key: 'standard_cost', type: 'total', value: 10 },
        { key: 'material_price_variance', type: 'delta', value: -30 },
      ],
      800,
      300,
    );

    expect(geometry.bars[1]!.y + geometry.bars[1]!.height).toBeGreaterThan(geometry.zeroY);
    expect(geometry.bars[1]!.y).toBeLessThan(geometry.zeroY);
  });

  it('labels the totals with their own keys and the steps with the variance keys', () => {
    expect(waterfallLabelKey('standard_cost')).toBe(
      'manufacturing.costing.waterfall.standard_cost',
    );
    expect(waterfallLabelKey('actual_cost')).toBe('manufacturing.costing.waterfall.actual_cost');
    expect(waterfallLabelKey('labor_rate_variance')).toBe(
      'manufacturing.costing.variance.labor_rate_variance',
    );
  });

  it('converts the decimal strings of a report waterfall to numbers', () => {
    expect(waterfallSteps([{ key: 'standard_cost', type: 'total', value: '1250.5000' }])).toEqual([
      { key: 'standard_cost', type: 'total', value: 1250.5 },
    ]);
  });
});

describe('pareto', () => {
  const entries: MfcParetoEntry[] = [
    { key: 'b', label: 'B', value: '20.0000', cumulative_percentage: '0' },
    { key: 'a', label: 'A', value: '-60.0000', cumulative_percentage: '0' },
    { key: 'c', label: 'C', value: '20.0000', cumulative_percentage: '0' },
  ];

  it('sorts by absolute amount and recomputes the cumulative percentage', () => {
    const sorted = paretoSort(entries);

    expect(sorted.map((e) => e.key)).toEqual(['a', 'b', 'c']);
    expect(sorted.map((e) => e.cumulativePercentage)).toEqual([60, 80, 100]);
    expect(sorted[0]?.value).toBe(-60);
    expect(sorted[0]?.absolute).toBe(60);
  });

  it('has a zero cumulative percentage when every amount is zero', () => {
    expect(
      paretoSort([{ key: 'z', label: 'Z', value: '0', cumulative_percentage: '0' }])[0]
        ?.cumulativePercentage,
    ).toBe(0);
  });

  it('builds a bar per entry, a cumulative line that ends at 100 percent and colors by sign', () => {
    const geometry = paretoGeometry(entries, 800, 300);

    expect(geometry.bars.map((b) => b.key)).toEqual(['a', 'b', 'c']);
    expect(geometry.bars[0]?.tone).toBe('favorable');
    expect(geometry.bars[1]?.tone).toBe('unfavorable');
    expect(geometry.bars[0]!.height).toBeGreaterThan(geometry.bars[1]!.height);
    expect(geometry.linePoints.split(' ')).toHaveLength(3);
    expect(geometry.bars[2]!.pointY).toBeCloseTo(geometry.percentTicks[4]!.y, 5);
    expect(geometry.percentTicks.map((t) => t.value)).toEqual([0, 25, 50, 75, 100]);
  });

  it('survives an empty list', () => {
    const geometry = paretoGeometry([], 800, 300);

    expect(geometry.bars).toEqual([]);
    expect(geometry.linePoints).toBe('');
  });
});

describe('report figures', () => {
  const kpis: MfcKpis = {
    orders_count: '4',
    standard_cost: '1000.0000',
    actual_cost: '1060.0000',
    total_variance: '60.0000',
    unfavorable_variance: '90.0000',
    favorable_variance: '-30.0000',
    material_variance: '40.0000',
    conversion_variance: '20.0000',
    wip_balance: '555.5000',
  };

  it('prepares the four KPI cards', () => {
    expect(varianceKpis(kpis)).toEqual({
      total: { value: 60, tone: 'unfavorable' },
      favorable: 30,
      unfavorable: 90,
      material: 40,
      conversion: 20,
      wip: 555.5,
      ordersCount: 4,
    });
  });

  it('flags a favorable total', () => {
    expect(varianceKpis({ ...kpis, total_variance: '-5.0000' }).total.tone).toBe('favorable');
  });

  const row = (over: Partial<MfcWipRow>): MfcWipRow => ({
    production_order_id: 'o',
    order_number: 'PO',
    item_code: 'I',
    item_name: 'Item',
    department_code: 'ASM',
    status: 'in_progress',
    wip_balance: '0',
    direct_production_cost: '0',
    absorbed_industrial_overhead: '0',
    excluded_non_production_cost: '0',
    production_cost: '0',
    write_down: '0',
    valuation: '0',
    ...over,
  });

  it('filters the WIP rows by department and sums the totals of the rows shown', () => {
    const rows = [
      row({
        production_order_id: '1',
        department_code: 'ASM',
        direct_production_cost: '100.5',
        valuation: '90',
      }),
      row({
        production_order_id: '2',
        department_code: 'PNT',
        direct_production_cost: '50',
        valuation: '40',
      }),
      row({
        production_order_id: '3',
        department_code: 'ASM',
        direct_production_cost: '10',
        valuation: '9',
      }),
    ];

    expect(wipRowsOf(rows, null)).toHaveLength(3);
    expect(wipRowsOf(rows, 'ASM').map((r) => r.production_order_id)).toEqual(['1', '3']);
    expect(wipDepartments(rows)).toEqual(['ASM', 'PNT']);
    expect(wipTotalsOf(wipRowsOf(rows, 'ASM')).direct_production_cost).toBe('110.5000');
    expect(wipTotalsOf(wipRowsOf(rows, 'ASM')).valuation).toBe('99.0000');
    expect(wipTotalsOf([]).valuation).toBe('0.0000');
  });

  it('removes the empty filters and names an export file', () => {
    expect(
      cleanFilters({ from: '', to: null, item_id: 'i', fiscal_year: 2027, category: undefined }),
    ).toEqual({
      item_id: 'i',
      fiscal_year: 2027,
    });
    expect(exportFilename('wip', 'xlsx', 'swiss_co_fer17')).toBe(
      'manufacturing-costing-wip-swiss_co_fer17.xlsx',
    );
    expect(exportFilename('variance', 'csv', null)).toBe('manufacturing-costing-variance.csv');
  });
});

describe('settlement', () => {
  const plan = (over: Partial<MfcSettlementPlan>): MfcSettlementPlan => ({
    production_order_id: 'o',
    order_number: 'PO',
    valuation_method: 'actual_cost',
    requested_method: 'actual_cost',
    output_quantity: '10',
    target_quantity: '10',
    actual: {},
    standard_for_output: '1000.0000',
    received_value: '0',
    wip_before: '1060.0000',
    residual_after_co_products: '1060.0000',
    actual_unit_cost: '106.000000',
    standard_unit_cost: '100.000000',
    finished_goods_value: '1060.0000',
    total_variance: '60.0000',
    co_products: [],
    variance_lines: [],
    variance_totals: {},
    identity_holds: true,
    ledger_id: null,
    journal_entry_id: null,
    preview: true,
    ...over,
  });

  it('compares the settlement under the two valuation methods', () => {
    const rows = comparePlans(
      plan({}),
      plan({ valuation_method: 'standard_cost', finished_goods_value: '1000.0000' }),
    );

    expect(rows.find((r) => r.key === 'finished_goods_value')).toEqual({
      key: 'finished_goods_value',
      actual: 1060,
      standard: 1000,
      delta: 60,
    });
    expect(rows.find((r) => r.key === 'total_variance')?.delta).toBe(0);
    expect(rows.map((r) => r.key)).toContain('residual_after_co_products');
  });

  it('allows the settlement of a completed order that is not settled yet', () => {
    expect(canSettleOrder('completed', false)).toBe(true);
    expect(canSettleOrder('completed', true)).toBe(false);
    expect(canSettleOrder('in_progress', false)).toBe(false);
    expect(canSettleOrder(null, false)).toBe(false);
  });

  it('allows freezing a simulated version and archiving a frozen one only', () => {
    expect(canFreeze('simulated')).toBe(true);
    expect(canFreeze('frozen_active')).toBe(false);
    expect(canArchive('frozen_active')).toBe(true);
    expect(canArchive('simulated')).toBe(false);
    expect(canArchive('archived')).toBe(false);
  });

  it('sums the planned and the actual cost of a ledger', () => {
    const ledger = {
      planned_material_cost: 100,
      planned_labor_cost: 20,
      planned_machine_cost: 10,
      planned_subcontracting_cost: 0,
      planned_overhead_cost: 5,
      actual_material_cost: 110,
      actual_labor_cost: 18,
      actual_machine_cost: 10,
      actual_subcontracting_cost: 0,
      applied_overhead_cost: 6,
    };

    expect(ledgerPlannedTotal(ledger)).toBe(135);
    expect(ledgerActualTotal(ledger)).toBe(144);
  });
});

describe('apiProblem', () => {
  it('reads the RFC 7807 detail, the code and the item path of a circular bill of materials', () => {
    expect(
      apiProblem({
        error: { detail: 'Circular BOM', code: 'circular_bom', context: { path: 'A → B → A' } },
      }),
    ).toEqual({ detail: 'Circular BOM', code: 'circular_bom', path: 'A → B → A' });
  });

  it('falls back to the message and to empty values', () => {
    expect(apiProblem({ error: { message: 'Boom' } })).toEqual({
      detail: 'Boom',
      code: null,
      path: null,
    });
    expect(apiProblem(null)).toEqual({ detail: '', code: null, path: null });
    expect(apiProblem(new Error('x'))).toEqual({ detail: '', code: null, path: null });
  });
});
