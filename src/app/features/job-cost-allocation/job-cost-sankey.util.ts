import { JobCostSankey, JobCostSankeyNode, JobCostSankeyNodeType, JobCostTier } from '@core';
import { formatScaled, parseScaled } from './job-cost.util';

/** Column of every node type: pools (and the indirect labour) on the left, drivers in the middle, job orders on the right. */
export const SANKEY_COLUMN: Readonly<Record<JobCostSankeyNodeType, 0 | 1 | 2>> = {
  pool: 0,
  driver: 1,
  job: 2,
};

export interface SankeyOptions {
  width: number;
  height: number;
  nodeWidth: number;
  nodePadding: number;
  /** Horizontal room kept free at the left and right edge for the labels. */
  marginX: number;
  marginY: number;
  minNodeHeight: number;
}

export const DEFAULT_SANKEY_OPTIONS: SankeyOptions = {
  width: 960,
  height: 420,
  nodeWidth: 14,
  nodePadding: 10,
  marginX: 150,
  marginY: 12,
  minNodeHeight: 3,
};

export interface SankeyNodeLayout {
  id: string;
  type: JobCostSankeyNodeType;
  column: 0 | 1 | 2;
  /** Resolved text of the node (data label, or the translated `label_key`). */
  label: string;
  tier: JobCostTier | null;
  /** Amount flowing through the node, decimal string with two decimals. */
  value: string;
  x: number;
  y: number;
  width: number;
  height: number;
}

export interface SankeyLinkLayout {
  id: string;
  source: string;
  target: string;
  /** Amount of the flow, decimal string with two decimals. */
  value: string;
  /** Centre line of the ribbon (cubic Bézier); stroke it with `thickness`. */
  path: string;
  thickness: number;
}

export interface SankeyLayout {
  width: number;
  height: number;
  nodes: SankeyNodeLayout[];
  links: SankeyLinkLayout[];
  /** Total entering the diagram (pool -> driver links) and total leaving it (driver -> job links), decimal strings. */
  totalIn: string;
  totalOut: string;
  /** Whether what leaves the pools arrives on the jobs (conservation of the amounts). */
  conserved: boolean;
}

export const EMPTY_SANKEY_LAYOUT: SankeyLayout = {
  width: DEFAULT_SANKEY_OPTIONS.width,
  height: DEFAULT_SANKEY_OPTIONS.height,
  nodes: [],
  links: [],
  totalIn: '0.00',
  totalOut: '0.00',
  conserved: true,
};

interface WorkNode {
  node: JobCostSankeyNode;
  column: 0 | 1 | 2;
  incoming: number;
  outgoing: number;
  value: bigint;
  y: number;
  height: number;
  inOffset: number;
  outOffset: number;
}

interface WorkLink {
  index: number;
  source: WorkNode;
  target: WorkNode;
  value: bigint;
}

/** Resolves the text of a node: pools and jobs carry their label as data, drivers and the indirect labour pool a translation key. */
export function nodeLabel(node: JobCostSankeyNode, translate: (key: string) => string): string {
  if (node.label_key !== null && node.label_key !== '') {
    return translate(node.label_key);
  }
  return node.label ?? node.id;
}

/**
 * Pure layout of the Sankey payload of the API: drops the flows without a positive amount and the nodes left without flows, assigns the columns
 * (pool 0, driver 1, job 2), sizes every node by the amount flowing through it with one scale shared by the three columns, stacks the nodes
 * of a column from the top and routes every flow as a Bézier ribbon whose thickness is proportional to its amount.
 */
export function layoutSankey(
  sankey: JobCostSankey,
  translate: (key: string) => string,
  options: SankeyOptions = DEFAULT_SANKEY_OPTIONS,
): SankeyLayout {
  const byId = new Map<string, WorkNode>();
  for (const node of sankey.nodes) {
    byId.set(node.id, {
      node,
      column: SANKEY_COLUMN[node.type],
      incoming: 0,
      outgoing: 0,
      value: 0n,
      y: 0,
      height: 0,
      inOffset: 0,
      outOffset: 0,
    });
  }

  const links: WorkLink[] = [];
  sankey.links.forEach((link, index) => {
    const source = byId.get(link.source);
    const target = byId.get(link.target);
    const value = parseScaled(link.value, 2);
    if (source === undefined || target === undefined || value === null || value <= 0n) {
      return;
    }
    if (target.column <= source.column) {
      return;
    }
    links.push({ index, source, target, value });
    source.outgoing += 1;
    target.incoming += 1;
  });

  // Amount flowing through a node: the larger of what enters and what leaves it.
  const entering = new Map<WorkNode, bigint>();
  const leaving = new Map<WorkNode, bigint>();
  for (const link of links) {
    entering.set(link.target, (entering.get(link.target) ?? 0n) + link.value);
    leaving.set(link.source, (leaving.get(link.source) ?? 0n) + link.value);
  }
  const nodes = [...byId.values()].filter((work) => work.incoming + work.outgoing > 0);
  for (const work of nodes) {
    const inValue = entering.get(work) ?? 0n;
    const outValue = leaving.get(work) ?? 0n;
    work.value = inValue > outValue ? inValue : outValue;
  }

  const innerHeight = options.height - 2 * options.marginY;
  const columns: WorkNode[][] = [[], [], []];
  for (const work of nodes) {
    columns[work.column].push(work);
  }

  // One scale for the three columns: the tallest column (amounts plus padding) fills the height.
  let scale = Number.POSITIVE_INFINITY;
  for (const column of columns) {
    const total = column.reduce((sum, work) => sum + Number(work.value), 0);
    if (total > 0) {
      const room = innerHeight - options.nodePadding * Math.max(0, column.length - 1);
      scale = Math.min(scale, Math.max(room, 1) / total);
    }
  }
  if (!Number.isFinite(scale)) {
    scale = 0;
  }

  for (const column of columns) {
    let y = options.marginY;
    for (const work of column) {
      work.y = y;
      work.height = Math.max(options.minNodeHeight, Number(work.value) * scale);
      y += work.height + options.nodePadding;
    }
  }

  const columnX = (column: 0 | 1 | 2): number => {
    const usable = options.width - 2 * options.marginX - options.nodeWidth;
    return options.marginX + (usable * column) / 2;
  };

  // Ribbons of one node are stacked in the order of the node at the other end, so they do not cross needlessly.
  const outgoing = new Map<WorkNode, WorkLink[]>();
  const incoming = new Map<WorkNode, WorkLink[]>();
  for (const link of links) {
    outgoing.set(link.source, [...(outgoing.get(link.source) ?? []), link]);
    incoming.set(link.target, [...(incoming.get(link.target) ?? []), link]);
  }
  for (const list of outgoing.values()) {
    list.sort((a, b) => a.target.y - b.target.y || a.index - b.index);
  }
  for (const list of incoming.values()) {
    list.sort((a, b) => a.source.y - b.source.y || a.index - b.index);
  }

  const sourceY = new Map<WorkLink, number>();
  const targetY = new Map<WorkLink, number>();
  const thickness = new Map<WorkLink, number>();
  for (const link of links) {
    thickness.set(link, Math.max(1, Number(link.value) * scale));
  }
  for (const [work, list] of outgoing) {
    let offset = 0;
    for (const link of list) {
      const size = thickness.get(link) ?? 1;
      sourceY.set(link, work.y + offset + size / 2);
      offset += size;
    }
  }
  for (const [work, list] of incoming) {
    let offset = 0;
    for (const link of list) {
      const size = thickness.get(link) ?? 1;
      targetY.set(link, work.y + offset + size / 2);
      offset += size;
    }
  }

  const round = (value: number): number => Math.round(value * 100) / 100;
  const linkLayouts: SankeyLinkLayout[] = links.map((link) => {
    const x0 = columnX(link.source.column) + options.nodeWidth;
    const x1 = columnX(link.target.column);
    const middle = (x0 + x1) / 2;
    const y0 = sourceY.get(link) ?? link.source.y;
    const y1 = targetY.get(link) ?? link.target.y;
    return {
      id: `${link.source.node.id}->${link.target.node.id}`,
      source: link.source.node.id,
      target: link.target.node.id,
      value: formatScaled(link.value, 2),
      path: `M${round(x0)},${round(y0)} C${round(middle)},${round(y0)} ${round(middle)},${round(y1)} ${round(x1)},${round(y1)}`,
      thickness: round(thickness.get(link) ?? 1),
    };
  });

  const nodeLayouts: SankeyNodeLayout[] = nodes.map((work) => ({
    id: work.node.id,
    type: work.node.type,
    column: work.column,
    label: nodeLabel(work.node, translate),
    tier: work.node.tier,
    value: formatScaled(work.value, 2),
    x: round(columnX(work.column)),
    y: round(work.y),
    width: options.nodeWidth,
    height: round(work.height),
  }));

  const totalIn = links
    .filter((link) => link.source.column === 0)
    .reduce((sum, link) => sum + link.value, 0n);
  const totalOut = links
    .filter((link) => link.target.column === 2)
    .reduce((sum, link) => sum + link.value, 0n);

  return {
    width: options.width,
    height: options.height,
    nodes: nodeLayouts,
    links: linkLayouts,
    totalIn: formatScaled(totalIn, 2),
    totalOut: formatScaled(totalOut, 2),
    conserved: totalIn === totalOut,
  };
}

/**
 * Ids of the flows a hover on a node or on a flow lights up: the flow itself and everything that feeds it (upstream) or that it feeds
 * (downstream). `focus` is a node id or a link id.
 */
export function relatedLinkIds(layout: SankeyLayout, focus: string): Set<string> {
  const related = new Set<string>();
  const direct = layout.links.find((link) => link.id === focus);

  const walk = (start: string, direction: 'up' | 'down'): void => {
    const queue = [start];
    const seen = new Set<string>();
    while (queue.length > 0) {
      const current = queue.shift() as string;
      if (seen.has(current)) {
        continue;
      }
      seen.add(current);
      for (const link of layout.links) {
        const next = direction === 'down' ? link.source === current : link.target === current;
        if (next) {
          related.add(link.id);
          queue.push(direction === 'down' ? link.target : link.source);
        }
      }
    }
  };

  if (direct !== undefined) {
    related.add(direct.id);
    walk(direct.target, 'down');
    walk(direct.source, 'up');
  } else {
    walk(focus, 'down');
    walk(focus, 'up');
  }
  return related;
}
