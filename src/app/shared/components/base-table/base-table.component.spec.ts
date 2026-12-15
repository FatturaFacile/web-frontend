import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { describe, it, expect, beforeEach, vi } from 'vitest';
import { provideNzIcons } from 'ng-zorro-antd/icon';
import { of } from 'rxjs';
import { I18nService } from '@core/i18n';
import { GRID_EMPTY, GridModel, GridValue } from '@core/state/grid.model';
import { icons } from '../../../icons-provider';
import { BaseTableComponent } from './base-table.component';
import { TableColumnDef, TableQueryParams } from './table.models';

const exportXlsxMock = vi.fn<
  (columns: { header: string; values: unknown[] }[], fileName: string) => Promise<void>
>().mockResolvedValue(undefined);

vi.mock('../../utils/export-xlsx', () => ({
  exportXlsx: (...args: [{ header: string; values: unknown[] }[], string]) =>
    exportXlsxMock(...args),
}));

interface Row extends Record<string, unknown> {
  id: number;
  name: string;
}

const columns: TableColumnDef<Row>[] = [{ key: 'name', header: 'Name' }];
const rows = (n: number): Row[] => Array.from({ length: n }, (_, i) => ({ id: i, name: `Row ${i}` }));

describe('BaseTableComponent', () => {
  beforeEach(() => {
    globalThis.ResizeObserver ??= class {
      observe = vi.fn();
      unobserve = vi.fn();
      disconnect = vi.fn();
    };
    TestBed.configureTestingModule({
      providers: [
        provideNzIcons(icons),
        {
          provide: I18nService,
          useValue: { currentLanguage: signal('en'), translate: (k: string) => k },
        },
      ],
    });
  });

  function create(inputs: Record<string, unknown>) {
    const fixture = TestBed.createComponent(BaseTableComponent<Row>);
    for (const [k, v] of Object.entries(inputs)) fixture.componentRef.setInput(k, v);
    fixture.detectChanges();
    return fixture;
  }

  it('renders every row with a11y attributes in paginated mode', () => {
    const fixture = create({ data: rows(15), columns, total: 15, selectable: true });
    const trs = (fixture.nativeElement as HTMLElement).querySelectorAll('tr.table-row');
    expect(trs.length).toBe(15);
    expect(trs[0].getAttribute('role')).toBe('row');
    expect(trs[0].getAttribute('tabindex')).toBe('0');
    expect(trs[0].getAttribute('aria-selected')).toBe('false');
    expect((fixture.nativeElement as HTMLElement).querySelector('nz-pagination')).not.toBeNull();
  });

  it('emits rowClick on Enter and Space', () => {
    const fixture = create({ data: rows(2), columns, total: 2 });
    const clicked: Row[] = [];
    fixture.componentInstance.rowClick.subscribe((r) => clicked.push(r));
    const tr = (fixture.nativeElement as HTMLElement).querySelector('tr.table-row') as HTMLElement;
    tr.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true }));
    tr.dispatchEvent(new KeyboardEvent('keydown', { key: ' ', bubbles: true }));
    expect(clicked.length).toBe(2);
  });

  it('toggles aria-expanded on keyboard activation for expandable tables', () => {
    const fixture = create({ data: rows(1), columns, total: 1, expandable: true });
    const tr = (fixture.nativeElement as HTMLElement).querySelector('tr.table-row') as HTMLElement;
    expect(tr.getAttribute('aria-expanded')).toBe('false');
    tr.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true }));
    fixture.detectChanges();
    expect(tr.getAttribute('aria-expanded')).toBe('true');
  });

  it('virtual mode always sets both scroll axes and keeps the paginated scroll untouched', () => {
    const virtual = create({ data: rows(1), columns, virtualScroll: true, scroll: { y: '300px' } });
    expect(virtual.componentInstance.tableScroll()).toEqual({ x: '100%', y: '300px' });

    const paginated = create({ data: rows(1), columns, scroll: { x: '900px' } });
    expect(paginated.componentInstance.tableScroll()).toEqual({ x: '900px' });
  });

  it('virtual mode shares explicit column widths between header and body via colgroup', () => {
    const wide: TableColumnDef<Row>[] = [
      { key: 'id', header: 'Id', width: '120px' },
      { key: 'name', header: 'Name', width: '240px' },
    ];
    const fixture = create({ data: rows(50), columns: wide, virtualScroll: true });
    const widths = Array.from((fixture.nativeElement as HTMLElement).querySelectorAll('col')).map(
      (c) => (c as HTMLElement).style.width,
    );
    expect(widths).toContain('120px');
    expect(widths).toContain('240px');
  });

  it('virtual mode accepts 100,000 rows, hides pagination and renders only a window', () => {
    const fixture = create({
      data: rows(100_000),
      columns,
      virtualScroll: true,
      virtualItemSize: 44,
      virtualMaxBufferPx: 800,
    });
    const el = fixture.nativeElement as HTMLElement;
    expect(fixture.componentInstance.tableScroll()).toEqual({ x: '1200px', y: '480px' });
    expect(el.querySelector('nz-pagination')).toBeNull();
    expect(el.querySelectorAll('tr.table-row').length).toBeLessThan(1000);
  });

  it('handles selection (selectAll, selectItem, clearSelection, isAllSelected, isIndeterminate)', () => {
    const data = rows(3);
    const fixture = create({ data, columns, total: 3, selectable: true, selectedItems: [data[0]] });
    const comp = fixture.componentInstance;
    const emitted: Row[][] = [];
    comp.selectionChange.subscribe((s) => emitted.push(s));

    expect(comp.isAllSelected()).toBe(false);
    expect(comp.isIndeterminate()).toBe(true);
    expect(comp.isItemSelected(data[0])).toBe(true);
    expect(comp.isItemSelected(data[1])).toBe(false);

    comp.onSelectAll(true);
    expect(emitted[0].length).toBe(3);

    comp.onSelectAll(false);
    expect(emitted[1]).toEqual([]);

    comp.onSelectItem(data[1], true);
    expect(emitted[2]).toEqual([data[0], data[1]]);

    comp.onSelectItem(data[0], true); // already selected -> no emit
    expect(emitted.length).toBe(3);

    comp.onSelectItem(data[0], false);
    expect(emitted[3]).toEqual([]);

    comp.clearSelection();
    expect(emitted[4]).toEqual([]);

    fixture.componentRef.setInput('selectedItems', data);
    fixture.detectChanges();
    expect(comp.isAllSelected()).toBe(true);
    expect(comp.isIndeterminate()).toBe(false);

    fixture.componentRef.setInput('data', []);
    fixture.detectChanges();
    expect(comp.isAllSelected()).toBe(false);
    expect(comp.isIndeterminate()).toBe(false);
  });

  it('supports custom itemKey function, column visibility, density, and totalColumnCount', () => {
    const fixture = create({
      data: [{ id: 1, name: 'A' }],
      columns: [
        { key: 'name', header: 'Name', groupable: true },
        { key: 'id', header: 'ID', visible: false, groupable: false },
      ],
      selectable: true,
      expandable: true,
      itemKey: (item: Row) => `custom-${item.id}`,
    });
    const comp = fixture.componentInstance;

    expect(comp.getItemKey({ id: 7, name: 'X' })).toBe('custom-7');
    expect(comp.visibleColumns().map((c) => c.key)).toEqual(['name']);
    expect(comp.groupColumns().map((c) => c.key)).toEqual(['name']);
    expect(comp.totalColumnCount()).toBe(3); // 1 visible + selectable + expandable

    expect(comp.isColumnVisible('name')).toBe(true);
    comp.toggleColumnVisibility('name', false);
    expect(comp.isColumnVisible('name')).toBe(false);
    expect(comp.visibleColumns().length).toBe(0);
    comp.toggleColumnVisibility('name', true);
    expect(comp.isColumnVisible('name')).toBe(true);

    comp.setDensity('small');
    expect(comp.currentDensity()).toBe('small');
  });

  it('filters and sorts displayData locally and emits paramsChange', () => {
    interface RichRow extends Record<string, unknown> {
      id: number;
      name: string;
      amount: number | null;
      category?: string;
    }
    const richCols: TableColumnDef<RichRow>[] = [
      { key: 'name', header: 'Name', serverKey: 'full_name' },
      {
        key: 'amount',
        header: 'Amount',
        sortFn: (a, b) => (a.amount ?? 0) - (b.amount ?? 0),
        filterOptions: [{ label: 'Ten', value: '10' }],
      },
      { key: 'category', header: 'Category', filterable: false, valueGetter: (r) => r.category ?? '' },
    ];
    const richData: RichRow[] = [
      { id: 1, name: 'Beta', amount: 20, category: 'A' },
      { id: 2, name: 'Alpha', amount: 10, category: 'B' },
      { id: 3, name: 'Gamma', amount: null, category: 'A' },
    ];

    const fixture = TestBed.createComponent(BaseTableComponent<RichRow>);
    fixture.componentRef.setInput('data', richData);
    fixture.componentRef.setInput('columns', richCols);
    fixture.componentRef.setInput('total', 3);
    fixture.detectChanges();

    const comp = fixture.componentInstance;
    const paramsLog: TableQueryParams[] = [];
    comp.paramsChange.subscribe((p) => paramsLog.push(p));

    // Filter options
    expect(comp.filterOptions()['category']).toBeUndefined();
    expect(comp.filterOptions()['amount']).toEqual([{ label: 'Ten', value: '10' }]);
    expect(comp.filterOptions()['name'].map((o) => o.value)).toEqual(['Alpha', 'Beta', 'Gamma']);

    // Draft & apply filter
    comp.setFilterVisible('name', true);
    expect(comp.isFilterVisible('name')).toBe(true);
    comp.draft('name').text = '  al ';
    comp.toggleDraftValue('name', 'Alpha', true);
    comp.toggleDraftValue('name', 'Beta', true);
    comp.toggleDraftValue('name', 'Beta', false);
    comp.applyColumnFilter('name');
    expect(comp.isFilterVisible('name')).toBe(false);
    expect(comp.hasColumnFilter('name')).toBe(true);
    expect(comp.displayData().map((r) => r.name)).toEqual(['Alpha']);

    // Page change while filter is active (covers flatFilters in emitParamsChange)
    comp.onPageIndexChange(2);

    // Reset filter
    comp.resetColumnFilter('name');
    expect(comp.hasColumnFilter('name')).toBe(false);
    expect(comp.displayData().length).toBe(3);

    // Sort with default compareValues on numbers (covers numeric compareValues) and empty values
    const numCols: TableColumnDef<RichRow>[] = [
      { key: 'name', header: 'Name' },
      { key: 'amount', header: 'Amount' },
    ];
    fixture.componentRef.setInput('columns', numCols);
    fixture.componentRef.setInput('data', [
      ...richData,
      { id: 4, name: '', amount: null },
    ]);
    fixture.detectChanges();
    comp.onSortChange('amount', 'ascend');
    expect(comp.displayData()[0].amount).toBe(10);
    comp.onSortChange('name', 'ascend');
    expect(comp.displayData().at(-1)?.name).toBe('');
    fixture.componentRef.setInput('columns', richCols);
    fixture.componentRef.setInput('data', richData);
    fixture.detectChanges();

    // Sort with sortFn
    comp.onSortChange('amount', 'ascend');
    expect(comp.displayData().map((r) => r.id)).toEqual([3, 2, 1]);
    comp.onSortChange('amount', 'descend');
    expect(comp.displayData().map((r) => r.id)).toEqual([1, 2, 3]);

    // Sort with default compareValues & invalid order -> null
    comp.onSortChange('name', 'ascend');
    expect(comp.displayData().map((r) => r.name)).toEqual(['Alpha', 'Beta', 'Gamma']);
    comp.onSortChange('name', 'invalid');
    expect(comp.currentSort()).toBeNull();

    // Paging
    comp.onPageIndexChange(2);
    comp.onPageSizeChange(25);
    expect(paramsLog.at(-1)?.pageIndex).toBe(1);
    expect(paramsLog.at(-1)?.pageSize).toBe(25);
    expect(comp.serverKey('name')).toBe('full_name');
    expect(comp.serverKey('unknown')).toBe('unknown');
  });

  it('supports local grouping, collapsing groups, and virtualRows', () => {
    interface GroupRow extends Record<string, unknown> {
      id: number;
      name: string;
      group: string | null;
    }
    const gCols: TableColumnDef<GroupRow>[] = [
      { key: 'name', header: 'Name' },
      { key: 'group', header: 'Group', valueLabel: (v) => `Grp:${v}` },
    ];
    const gData: GroupRow[] = [
      { id: 1, name: 'A', group: 'X' },
      { id: 2, name: 'B', group: null },
      { id: 3, name: 'C', group: 'X' },
    ];
    const fixture = TestBed.createComponent(BaseTableComponent<GroupRow>);
    fixture.componentRef.setInput('data', gData);
    fixture.componentRef.setInput('columns', gCols);
    fixture.componentRef.setInput('virtualScroll', true);
    fixture.detectChanges();

    const comp = fixture.componentInstance;
    expect(comp.viewRows().every((r) => r.kind !== 'group')).toBe(true);

    comp.setGroupBy('group');
    const grouped = comp.viewRows();
    const groupHeaders = grouped.filter((r) => r.kind === 'group');
    expect(groupHeaders.length).toBe(2);
    expect(comp.groupLabelOf(gData[1], gCols[1])).toBe(GRID_EMPTY);

    comp.toggleGroup('X');
    expect(comp.collapsedGroups().has('X')).toBe(true);
    expect(comp.virtualRows().length).toBeLessThan(grouped.length);

    comp.toggleGroup('X');
    expect(comp.collapsedGroups().has('X')).toBe(false);

    expect(comp.rowTrack(grouped[0], 0)).toContain('group:');
    expect(comp.tableData().length).toBe(comp.virtualRows().length);
  });

  it('integrates with server-side GridModel and exports to xlsx', async () => {
    exportXlsxMock.mockClear();
    const gridData = rows(2);
    const mockGrid: GridModel<Row> = {
      items: signal(gridData),
      loading: signal(false),
      totalCount: signal(2),
      pageIndex: signal(1),
      pageSize: signal(15),
      groupSummary: signal<GridValue[]>([{ value: 'Row 0', count: 1 }]),
      collapsedGroups: signal<ReadonlySet<string>>(new Set()),
      setGroupBy: vi.fn(),
      toggleGroup: vi.fn(),
      loadValues: vi.fn().mockReturnValue(of<GridValue[]>([{ value: 'Row 0', count: 1 }, { value: null, count: 1 }])),
      loadAllRows: vi.fn().mockReturnValue(of(gridData)),
      onGridParams: vi.fn(),
    } as unknown as GridModel<Row>;

    const cols: TableColumnDef<Row>[] = [
      { key: 'name', header: 'COL.NAME', serverKey: 'srv_name', valueLabel: (v) => `L:${v}` },
      { key: 'id', header: 'COL.ID', exportable: false },
    ];
    const fixture = create({ grid: mockGrid, columns: cols, exportFileName: 'my-report' });
    const comp = fixture.componentInstance;

    expect(comp.rows()).toEqual(gridData);
    expect(comp.displayData()).toEqual(gridData);
    expect(comp.label('COL.NAME', 'Fallback')).toBe('Fallback');

    comp.setFilterVisible('name', true);
    expect(mockGrid.loadValues).toHaveBeenCalledWith('srv_name');
    expect(comp.filterOptions()['name']).toEqual([
      { label: 'L:Row 0 (1)', value: 'Row 0' },
      { label: '—', value: GRID_EMPTY },
    ]);

    comp.setGroupBy('name');
    expect(mockGrid.setGroupBy).toHaveBeenCalledWith('srv_name');
    comp.toggleGroup('Row 0');
    expect(mockGrid.toggleGroup).toHaveBeenCalledWith('Row 0');

    comp.onSortChange('name', 'ascend');
    expect(mockGrid.onGridParams).toHaveBeenCalled();

    await comp.exportToXlsx();
    expect(mockGrid.loadAllRows).toHaveBeenCalled();
    expect(exportXlsxMock).toHaveBeenCalledWith(
      [{ header: 'COL.NAME', values: ['Row 0', 'Row 1'] }],
      'my-report',
    );

    // Local export
    fixture.componentRef.setInput('grid', undefined);
    fixture.componentRef.setInput('data', gridData);
    fixture.detectChanges();
    await comp.exportToXlsx();
    expect(exportXlsxMock).toHaveBeenCalledTimes(2);
  });

  it('ignores onRowKeyActivate when target !== currentTarget', () => {
    const fixture = create({ data: rows(1), columns, total: 1 });
    const comp = fixture.componentInstance;
    const clicked: Row[] = [];
    comp.rowClick.subscribe((r) => clicked.push(r));

    const target = document.createElement('button');
    const currentTarget = document.createElement('tr');
    comp.onRowKeyActivate({ target, currentTarget, preventDefault: vi.fn() } as unknown as Event, rows(1)[0]);
    expect(clicked.length).toBe(0);
  });
});
