import { JobCostSankey } from '@core';
import { describe, expect, it } from 'vitest';
import {
  DEFAULT_SANKEY_OPTIONS,
  layoutSankey,
  nodeLabel,
  relatedLinkIds,
  SANKEY_COLUMN,
} from './job-cost-sankey.util';
import { sankeyFixture } from './job-cost.testing';

const translate = (key: string): string => `T(${key})`;

describe('layoutSankey', () => {
  it('assigns the columns by node type', () => {
    const layout = layoutSankey(sankeyFixture(), translate);
    const column = (id: string): number =>
      layout.nodes.find((node) => node.id === id)?.column ?? -1;

    expect(SANKEY_COLUMN).toEqual({ pool: 0, driver: 1, job: 2 });
    expect(column('pool:p1')).toBe(0);
    expect(column('pool:ind')).toBe(0);
    expect(column('driver:hours')).toBe(1);
    expect(column('job:j1')).toBe(2);
  });

  it('drops the flows without amount and the nodes left without flows', () => {
    const layout = layoutSankey(sankeyFixture(), translate);

    expect(layout.links.map((link) => link.id)).toEqual([
      'pool:p1->driver:hours',
      'pool:ind->driver:hours',
      'driver:hours->job:j1',
      'driver:hours->job:j2',
    ]);
    expect(layout.nodes.map((node) => node.id)).not.toContain('job:j3');
    expect(layout.nodes).toHaveLength(5);
  });

  it('ignores links to unknown nodes, negative amounts and backwards flows', () => {
    const sankey: JobCostSankey = {
      nodes: sankeyFixture().nodes,
      links: [
        { source: 'pool:p1', target: 'ghost', value: '10.00' },
        { source: 'pool:p1', target: 'driver:hours', value: '-5.00' },
        { source: 'job:j1', target: 'pool:p1', value: '5.00' },
        { source: 'pool:p1', target: 'driver:hours', value: 'abc' },
      ],
    };

    expect(layoutSankey(sankey, translate)).toMatchObject({ nodes: [], links: [] });
  });

  it('conserves the totals from the pools to the jobs', () => {
    const layout = layoutSankey(sankeyFixture(), translate);

    expect(layout.totalIn).toBe('150.00');
    expect(layout.totalOut).toBe('150.00');
    expect(layout.conserved).toBe(true);
    expect(layout.nodes.find((node) => node.id === 'driver:hours')?.value).toBe('150.00');
    expect(layout.nodes.find((node) => node.id === 'job:j1')?.value).toBe('90.00');
  });

  it('flags a diagram where the jobs receive less than the pools hand out', () => {
    const sankey = sankeyFixture();
    sankey.links[2] = { source: 'driver:hours', target: 'job:j1', value: '80.00' };
    const layout = layoutSankey(sankey, translate);

    expect(layout.totalOut).toBe('140.00');
    expect(layout.conserved).toBe(false);
  });

  it('resolves the labels: data for pools and jobs, translation keys for drivers and indirect labour', () => {
    const layout = layoutSankey(sankeyFixture(), translate);
    const label = (id: string): string => layout.nodes.find((node) => node.id === id)?.label ?? '';

    expect(label('pool:p1')).toBe('Workshop');
    expect(label('pool:ind')).toBe('T(JOBCOST.V.POOL.INDIRECT_LABOR)');
    expect(label('driver:hours')).toBe('T(JOBCOST.V.DRIVER.direct_labor_hours)');
    expect(label('job:j2')).toBe('J-2 Beta');
    expect(
      nodeLabel({ id: 'x', type: 'job', label: null, label_key: null, tier: null }, translate),
    ).toBe('x');
  });

  it('sizes nodes with one scale and keeps everything inside the viewBox', () => {
    const layout = layoutSankey(sankeyFixture(), translate);
    const height = (id: string): number => layout.nodes.find((node) => node.id === id)?.height ?? 0;

    expect(height('pool:p1') / height('pool:ind')).toBeCloseTo(2, 1);
    expect(height('job:j1') / height('job:j2')).toBeCloseTo(1.5, 1);
    for (const node of layout.nodes) {
      expect(node.y).toBeGreaterThanOrEqual(DEFAULT_SANKEY_OPTIONS.marginY);
      expect(node.y + node.height).toBeLessThanOrEqual(DEFAULT_SANKEY_OPTIONS.height);
      expect(node.x + node.width).toBeLessThanOrEqual(DEFAULT_SANKEY_OPTIONS.width);
    }
    const thick = layout.links.find((link) => link.id === 'pool:p1->driver:hours');
    const thin = layout.links.find((link) => link.id === 'pool:ind->driver:hours');
    expect((thick?.thickness ?? 0) / (thin?.thickness ?? 1)).toBeCloseTo(2, 1);
    for (const link of layout.links) {
      expect(link.path).toMatch(/^M[\d.]+,[\d.]+ C/);
    }
  });

  it('returns an empty layout for an empty payload', () => {
    expect(layoutSankey({ nodes: [], links: [] }, translate)).toMatchObject({
      nodes: [],
      links: [],
      totalIn: '0.00',
      conserved: true,
    });
  });
});

describe('relatedLinkIds', () => {
  const layout = layoutSankey(sankeyFixture(), translate);

  it('lights up what feeds and what leaves a flow', () => {
    expect([...relatedLinkIds(layout, 'pool:p1->driver:hours')].sort()).toEqual([
      'driver:hours->job:j1',
      'driver:hours->job:j2',
      'pool:p1->driver:hours',
    ]);
  });

  it('lights up every flow through a node', () => {
    expect(relatedLinkIds(layout, 'driver:hours').size).toBe(4);
    expect([...relatedLinkIds(layout, 'job:j1')].sort()).toEqual([
      'driver:hours->job:j1',
      'pool:ind->driver:hours',
      'pool:p1->driver:hours',
    ]);
  });

  it('is empty for an unknown id', () => {
    expect(relatedLinkIds(layout, 'nothing').size).toBe(0);
  });
});
