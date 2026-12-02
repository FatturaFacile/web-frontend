import { HttpErrorResponse } from '@angular/common/http';
import { describe, expect, it } from 'vitest';
import { RcCenterNode } from '@core';
import {
  amountOf,
  blankToNull,
  centerTypeColor,
  dateParam,
  descendantIds,
  flattenTree,
  rcErrorKey,
  rcFailureOf,
  resultColor,
  toTreeNodes,
  transferAmount,
  yearPeriod,
} from './responsibility-centers.util';

function node(id: string, children: RcCenterNode[] = []): RcCenterNode {
  return {
    id,
    parent_id: null,
    company_id: null,
    analytical_cost_center_id: null,
    code: id.toUpperCase(),
    name: `Center ${id}`,
    description: null,
    center_type: 'COST',
    manager_user_id: null,
    manager_name: null,
    currency: 'CHF',
    invested_capital: '0.00',
    internal_transfer_pricing_rule: 'STANDARD_COST',
    internal_markup_pct: '0.0000',
    is_active: true,
    valid_from: null,
    valid_to: null,
    children,
  };
}

describe('responsibility centers util', () => {
  const tree = [node('a', [node('b', [node('c')]), node('d')]), node('e')];

  it('builds the error key of a problem code', () => {
    expect(rcErrorKey('center_cycle')).toBe('rc.error.center_cycle');
    expect(rcErrorKey(null)).toBe('rc.error.generic');
  });

  it('turns a failed call into an outcome with the code and the field errors', () => {
    const error = new HttpErrorResponse({
      status: 422,
      error: { code: 'same_center_transfer', errors: { to_center_id: ['different'] } },
    });
    const outcome = rcFailureOf(error);
    expect(outcome.ok).toBe(false);
    expect(outcome.errorKey).toBe('rc.error.same_center_transfer');
    expect(outcome.errors['to_center_id']).toEqual(['different']);
    expect(outcome.detail).toBe('different');
    expect(rcFailureOf(new Error('x')).errorKey).toBe('rc.error.generic');
  });

  it('formats dates and the year period', () => {
    expect(dateParam(new Date(2028, 0, 5))).toBe('2028-01-05');
    expect(yearPeriod(new Date(2028, 5, 30))).toEqual({ from: '2028-01-01', to: '2028-06-30' });
  });

  it('parses amounts without NaN', () => {
    expect(amountOf('12.50')).toBe(12.5);
    expect(amountOf(null)).toBe(0);
    expect(amountOf('abc')).toBe(0);
    expect(blankToNull('  ')).toBeNull();
    expect(blankToNull(' x ')).toBe('x');
  });

  it('prices an internal transfer by the rule', () => {
    expect(transferAmount('STANDARD_COST', 10, 12.5, 0, null)).toBe(125);
    expect(transferAmount('COST_PLUS', 10, 12.5, 8, null)).toBe(135);
    expect(transferAmount('TRANSFER_PRICE', 10, 12.5, 0, 15)).toBe(150);
    expect(transferAmount('TRANSFER_PRICE', 10, 12.5, 0, null)).toBe(0);
  });

  it('colours the center types and the results', () => {
    expect(centerTypeColor('PROFIT')).toBe('green');
    expect(centerTypeColor('INVESTMENT')).toBe('purple');
    expect(resultColor('-1.00')).toBe('#cf1322');
    expect(resultColor('5.00')).toBe('#3f8600');
  });

  it('maps the tree to NG-ZORRO nodes, flattens it and finds the descendants', () => {
    const nodes = toTreeNodes(tree);
    expect(nodes.map((entry) => entry.key)).toEqual(['a', 'e']);
    expect(nodes[0].children?.[0].children?.[0].isLeaf).toBe(true);
    expect(nodes[0].title).toBe('A · Center a');
    expect(flattenTree(tree).map((entry) => entry.id)).toEqual(['a', 'b', 'c', 'd', 'e']);
    expect([...descendantIds(tree, 'b')].sort()).toEqual(['b', 'c']);
    expect([...descendantIds(tree, 'a')].sort()).toEqual(['a', 'b', 'c', 'd']);
  });
});
