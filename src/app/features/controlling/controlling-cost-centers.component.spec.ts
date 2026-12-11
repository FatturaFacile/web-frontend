import { TestBed } from '@angular/core/testing';
import { provideNzIcons } from 'ng-zorro-antd/icon';
import { NzMessageService } from 'ng-zorro-antd/message';
import { of, throwError } from 'rxjs';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { ControllingApiService, TranslateService } from '@core';
import { icons } from '../../icons-provider';
import { ControllingFilters } from './controlling-filters.service';
import { ControllingCostCentersComponent } from './controlling-cost-centers.component';

interface Node {
  id: string;
  code: string;
  name: string;
  center_type: string;
  children: Node[];
  own: { revenue: string; direct_costs: string; allocations_in: string; allocations_out: string; net_result: string };
  rollup: { revenue: string; direct_costs: string; allocations_in: string; allocations_out: string; net_result: string };
}

interface Internals {
  loading: () => boolean;
  tree: () => Node[];
  expanded: () => Set<string>;
  jobPnls: () => { job_id: string }[];
  rules: () => unknown[];
  runs: () => unknown[];
  preview: { (): unknown; set: (value: unknown) => void };
  month: { (): number; set: (value: number) => void };
  visibleRows: () => { node: Node; depth: number }[];
  figures: (row: { node: Node; depth: number }) => { net_result: string };
  name: (id: string) => string;
  toggle: (id: string) => void;
  clamp: (value: number) => number;
  runPreview: () => void;
  post: () => void;
  reverse: (runId: string) => void;
}

const ownAmounts: Record<string, string> = { prod: '100', sales: '200', hq: '300' };
const rollupAmounts: Record<string, string> = { prod: '1100', sales: '1200', hq: '1300' };

const node = (id: string, children: Node[] = []): Node => ({
  id,
  code: id.toUpperCase(),
  name: `Centre ${id}`,
  center_type: 'cost',
  children,
  own: {
    revenue: '0',
    direct_costs: '0',
    allocations_in: '0',
    allocations_out: '0',
    net_result: ownAmounts[id] ?? '10',
  },
  rollup: {
    revenue: '0',
    direct_costs: '0',
    allocations_in: '0',
    allocations_out: '0',
    net_result: rollupAmounts[id] ?? '110',
  },
});

describe('ControllingCostCentersComponent', () => {
  const api = {
    getCostCenterTree: vi.fn(),
    getJobs: vi.fn(),
    getJobPnl: vi.fn(),
    getAllocationRules: vi.fn(),
    getAllocationRuns: vi.fn(),
    previewAllocation: vi.fn(),
    executeAllocation: vi.fn(),
    reverseAllocation: vi.fn(),
  };
  const message = { success: vi.fn(), error: vi.fn(), warning: vi.fn(), info: vi.fn() };
  const translate = { instant: vi.fn((key: string) => key), translate: vi.fn((key: string) => key) };

  const create = (): Internals => {
    const fixture = TestBed.createComponent(ControllingCostCentersComponent);
    fixture.detectChanges();
    return fixture.componentInstance as unknown as Internals;
  };

  beforeEach(async () => {
    vi.clearAllMocks();
    api.getCostCenterTree.mockReturnValue(of({ data: [node('hq', [node('prod', [node('line')])]), node('sales')] }));
    api.getJobs.mockReturnValue(of({ data: [{ id: 'job-1', code: 'J1' }, { id: 'job-2', code: 'J2' }] }));
    api.getJobPnl.mockImplementation((id: string) => of({ data: { job_id: id } }));
    api.getAllocationRules.mockReturnValue(of({ data: [{ id: 'r1' }] }));
    api.getAllocationRuns.mockReturnValue(of({ data: [{ id: 'run-1', status: 'posted' }] }));
    await TestBed.configureTestingModule({
      providers: [
        provideNzIcons(icons),
        { provide: ControllingApiService, useValue: api },
        { provide: NzMessageService, useValue: message },
        { provide: TranslateService, useValue: translate },
      ],
    }).compileComponents();
  });

  it('loads the tree, the job P&Ls, the rules and the runs, and opens the top level', () => {
    const component = create();

    expect(api.getCostCenterTree).toHaveBeenCalledWith(TestBed.inject(ControllingFilters).fiscalYear());
    expect(component.loading()).toBe(false);
    expect(component.jobPnls().map((pnl) => pnl.job_id)).toEqual(['job-1', 'job-2']);
    expect(component.rules()).toHaveLength(1);
    expect(component.runs()).toHaveLength(1);
    expect([...component.expanded()]).toEqual(['hq', 'sales']);
  });

  it('stops loading when the tree cannot be read', () => {
    api.getCostCenterTree.mockReturnValue(throwError(() => new Error('down')));

    expect(create().loading()).toBe(false);
  });

  it('shows the children of an expanded node only, one level deeper', () => {
    const component = create();

    expect(component.visibleRows().map((row) => [row.node.id, row.depth])).toEqual([
      ['hq', 0],
      ['prod', 1],
      ['sales', 0],
    ]);

    component.toggle('prod');
    expect(component.visibleRows().map((row) => row.node.id)).toEqual(['hq', 'prod', 'line', 'sales']);

    component.toggle('hq');
    expect(component.visibleRows().map((row) => row.node.id)).toEqual(['hq', 'sales']);
  });

  it('shows the roll-up of a collapsed parent and the own figures of an open parent or a leaf', () => {
    const component = create();
    const rows = component.visibleRows();
    const prod = rows.find((row) => row.node.id === 'prod')!;
    const sales = rows.find((row) => row.node.id === 'sales')!;
    const hq = rows.find((row) => row.node.id === 'hq')!;

    expect(component.figures(prod).net_result).toBe('1100');
    expect(component.figures(sales).net_result).toBe('200');
    expect(component.figures(hq).net_result).toBe('300');
  });

  it('names cost centers and jobs by code and shortens an unknown id', () => {
    const component = create();

    expect(component.name('prod')).toBe('PROD');
    expect(component.name('job-2')).toBe('J2');
    expect(component.name('0123456789abcdef')).toBe('01234567');
  });

  it('keeps the cost-consumed bar between 0 and 100 percent', () => {
    const component = create();

    expect(component.clamp(-5)).toBe(0);
    expect(component.clamp(42)).toBe(42);
    expect(component.clamp(180)).toBe(100);
  });

  it('previews the allocation of the chosen month', () => {
    api.previewAllocation.mockReturnValue(of({ data: { transfers: [{ amount: '10.00' }], total_allocated: '10.00' } }));
    const component = create();
    component.month.set(4);

    component.runPreview();

    expect(api.previewAllocation).toHaveBeenCalledWith(TestBed.inject(ControllingFilters).fiscalYear(), 4);
    expect(component.preview()).toEqual({ transfers: [{ amount: '10.00' }], total_allocated: '10.00' });
  });

  it('shows the validation message of a refused preview', () => {
    api.previewAllocation.mockReturnValue(throwError(() => ({ error: { message: 'No rules for the period' } })));

    create().runPreview();

    expect(message.error).toHaveBeenCalledWith('No rules for the period');
  });

  it('posts the run, drops the preview and reloads', () => {
    api.executeAllocation.mockReturnValue(of({}));
    const component = create();
    component.preview.set({ transfers: [{}] });

    component.post();

    expect(api.executeAllocation).toHaveBeenCalledWith(TestBed.inject(ControllingFilters).fiscalYear(), component.month());
    expect(message.success).toHaveBeenCalledWith('CONTROLLING.RUN_POSTED');
    expect(component.preview()).toBeNull();
    expect(api.getAllocationRuns).toHaveBeenCalledTimes(2);
  });

  it('reverses a run and reloads, or reports why it could not', () => {
    api.reverseAllocation.mockReturnValueOnce(of({})).mockReturnValueOnce(throwError(() => new Error('boom')));
    const component = create();

    component.reverse('run-1');
    expect(api.reverseAllocation).toHaveBeenCalledWith('run-1');
    expect(message.success).toHaveBeenCalledWith('CONTROLLING.RUN_REVERSED');

    component.reverse('run-1');
    expect(message.error).toHaveBeenCalledWith('CONTROLLING.ACTION_FAILED');
  });

  it('reports a failed post with the generic message', () => {
    api.executeAllocation.mockReturnValue(throwError(() => new Error('boom')));

    create().post();

    expect(message.error).toHaveBeenCalledWith('CONTROLLING.ACTION_FAILED');
  });
});
