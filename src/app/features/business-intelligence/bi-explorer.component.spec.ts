import { signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { ActivatedRoute, convertToParamMap } from '@angular/router';
import {
  BiDataset,
  BiQueryOutcome,
  BiSavedQuery,
  BusinessIntelligenceApiService,
  I18nService,
  TranslateService,
} from '@core';
import { NzMessageService } from 'ng-zorro-antd/message';
import { provideNzIcons } from 'ng-zorro-antd/icon';
import { of, throwError } from 'rxjs';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { icons } from '../../icons-provider';
import { BiExplorerComponent } from './bi-explorer.component';

const DATASETS: BiDataset[] = [
  {
    key: 'invoices',
    label: 'Invoices',
    description: 'Sales invoices',
    supports_period: true,
    dimensions: [
      { key: 'issue_date', label: 'Issue Date', type: 'date', operators: ['eq', 'between', 'is_null'], granularities: ['month', 'year'] },
      { key: 'status', label: 'Status', type: 'string', operators: ['eq', 'in', 'not_null'], granularities: [] },
      { key: 'amount_band', label: 'Amount Band', type: 'number', operators: ['gt', 'between'], granularities: [] },
      { key: 'is_paid', label: 'Paid', type: 'boolean', operators: ['eq'], granularities: [] },
    ],
    measures: [{ key: 'total_amount', label: 'Total Amount', unit: 'currency' }],
    calculated_measures: [{ key: 'avg_amount', label: 'Avg Amount', unit: 'currency' }],
  } as unknown as BiDataset,
];

const OUTCOME: BiQueryOutcome = {
  result: {
    columns: [
      { key: 'status', label: 'Status', kind: 'dimension' },
      { key: 'total_amount', label: 'Total Amount', kind: 'measure', unit: 'currency' },
    ],
    rows: [{ status: 'paid', total_amount: 1200 }],
    meta: { truncated: true, row_limit: 100 },
  },
  pivot: null,
} as unknown as BiQueryOutcome;

describe('BiExplorerComponent', () => {
  let fixture: ComponentFixture<BiExplorerComponent>;
  let component: BiExplorerComponent;
  let apiMock: {
    getDatasets: ReturnType<typeof vi.fn>;
    explore: ReturnType<typeof vi.fn>;
    createSavedQuery: ReturnType<typeof vi.fn>;
    getSavedQuery: ReturnType<typeof vi.fn>;
  };
  let messageMock: { success: ReturnType<typeof vi.fn>; error: ReturnType<typeof vi.fn> };
  let queryParamId: string | null = null;

  beforeEach(() => {
    queryParamId = null;
    apiMock = {
      getDatasets: vi.fn().mockReturnValue(of({ data: DATASETS })),
      explore: vi.fn().mockReturnValue(of({ data: OUTCOME })),
      createSavedQuery: vi.fn().mockReturnValue(of({ data: {} })),
      getSavedQuery: vi.fn(),
    };
    messageMock = { success: vi.fn(), error: vi.fn() };

    TestBed.configureTestingModule({
      imports: [BiExplorerComponent],
      providers: [
        provideNzIcons(icons),
        { provide: BusinessIntelligenceApiService, useValue: apiMock },
        { provide: NzMessageService, useValue: messageMock },
        { provide: TranslateService, useValue: { instant: (k: string) => k, translate: (k: string) => k, currentLanguage: signal('en') } },
        { provide: I18nService, useValue: { currentLanguage: signal('en'), translate: (k: string) => k, instant: (k: string) => k } },
        {
          provide: ActivatedRoute,
          useValue: {
            snapshot: {
              get queryParamMap() {
                return convertToParamMap(queryParamId ? { query: queryParamId } : {});
              },
            },
          },
        },
      ],
    });
  });

  function create(): void {
    fixture = TestBed.createComponent(BiExplorerComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
  }

  it('loads datasets on init and handles dataset selection and reset', () => {
    create();
    expect(component.datasets()).toEqual(DATASETS);
    expect(component.canRun()).toBe(false);

    component.onDataset('invoices');
    expect(component.dataset()?.key).toBe('invoices');
    component.dimensions.set(['issue_date', 'status']);
    component.setGranularity('issue_date', 'month');
    expect(component.granularity()).toEqual({ issue_date: 'month' });
    component.setGranularity('issue_date', null);
    expect(component.granularity()).toEqual({});

    component.measures.set(['total_amount']);
    component.calculated.set(['avg_amount']);
    expect(component.canRun()).toBe(true);
    expect(component.measureOptions().map((m) => m.key)).toEqual(['total_amount', 'avg_amount']);

    component.onDataset(null);
    expect(component.dimensions()).toEqual([]);
    expect(component.measures()).toEqual([]);
    expect(component.canRun()).toBe(false);
  });

  it('builds spec with typed filters, period, granularity, and pivot layout', () => {
    create();
    component.onDataset('invoices');
    component.dimensions.set(['issue_date', 'status']);
    component.setGranularity('issue_date', 'year');
    component.measures.set(['total_amount']);
    component.period.set('this_year');

    component.addFilter();
    component.patchFilter(0, { field: 'issue_date', operator: 'is_null', value: '' });
    component.addFilter();
    component.patchFilter(1, { field: 'status', operator: 'in', value: 'paid, open' });
    component.addFilter();
    component.patchFilter(2, { field: 'amount_band', operator: 'between', value: '10, 50' });
    component.addFilter();
    component.patchFilter(3, { field: 'is_paid', operator: 'eq', value: 'true' });
    component.addFilter();
    component.patchFilter(4, { field: null, operator: null, value: '' }); // incomplete -> skipped
    component.addFilter();
    component.patchFilter(5, { field: 'status', operator: 'eq', value: '   ' }); // blank -> skipped
    component.addFilter();
    component.patchFilter(6, { field: 'status', operator: 'eq', value: 'x' });
    component.removeFilter(6);

    expect(component.operatorsOf('status')).toEqual(['eq', 'in', 'not_null']);
    expect(component.operatorsOf(null)).toEqual([]);
    expect(component.needsValue('is_null')).toBe(false);
    expect(component.needsValue('eq')).toBe(true);
    expect(component.valueHint('between')).toBe('BI.HINT_BETWEEN');
    expect(component.valueHint('in')).toBe('BI.HINT_LIST');
    expect(component.valueHint('eq')).toBe('BI.FILTER_VALUE');
    expect(component.dimensionLabel('status')).toBe('Status');
    expect(component.operatorLabel('eq')).toBeTruthy();

    const spec = component.spec();
    expect(spec.dimensions).toEqual(['issue_date:year', 'status']);
    expect(spec.period).toEqual({ preset: 'this_year' });
    expect(spec.filters).toEqual([
      { field: 'issue_date', operator: 'is_null' },
      { field: 'status', operator: 'in', value: ['paid', 'open'] },
      { field: 'amount_band', operator: 'between', value: [10, 50] },
      { field: 'is_paid', operator: 'eq', value: true },
    ]);

    expect(component.pivot()).toBeNull();
    component.pivotRows.set(['status']);
    component.pivotColumns.set(['issue_date']);
    expect(component.pivot()).toEqual({ rows: ['status'], columns: ['issue_date'], values: ['total_amount'] });
    component.pivotValues.set(['total_amount']);
    expect(component.pivot()?.values).toEqual(['total_amount']);
  });

  it('runs query, saves query, and handles API errors', () => {
    create();
    component.run(); // cannot run yet
    expect(apiMock.explore).not.toHaveBeenCalled();

    component.save(); // no dataset yet
    expect(apiMock.createSavedQuery).not.toHaveBeenCalled();

    component.onDataset('invoices');
    component.measures.set(['total_amount']);
    component.run();
    expect(apiMock.explore).toHaveBeenCalledTimes(1);
    expect(component.outcome()).toEqual(OUTCOME);
    expect(component.running()).toBe(false);

    apiMock.explore.mockReturnValueOnce(throwError(() => ({ error: { message: 'Explore failed' } })));
    component.run();
    expect(messageMock.error).toHaveBeenCalled();

    // Also render a pivot outcome and non-truncated result with null dimension cell
    const pivotOutcome: BiQueryOutcome = {
      result: {
        columns: [
          { key: 'status', label: 'Status', kind: 'dimension' },
          { key: 'total_amount', label: 'Total Amount', kind: 'measure', unit: 'currency' },
        ],
        rows: [{ status: null, total_amount: 500 }],
        meta: { truncated: false, row_limit: 100 },
      },
      pivot: {
        row_dimensions: [{ key: 'status', label: 'Status' }],
        column_dimensions: [],
        columns: [],
        values: [{ key: 'total_amount', label: 'Total Amount', unit: 'currency' }],
        rows: [{ members: ['paid'], cells: [], totals: { total_amount: 500 } }],
        column_totals: [],
        grand_totals: { total_amount: 500 },
      },
    } as unknown as BiQueryOutcome;
    apiMock.explore.mockReturnValueOnce(of({ data: pivotOutcome }));
    component.run();
    fixture.detectChanges();
    expect(component.outcome()?.pivot).not.toBeNull();

    component.name.set('My Query');
    component.description.set('   ');
    component.saveVisible.set(true);
    component.save();
    expect(apiMock.createSavedQuery).toHaveBeenCalled();
    expect(component.saveVisible()).toBe(false);
    expect(messageMock.success).toHaveBeenCalledWith('BI.QUERY_SAVED');

    apiMock.createSavedQuery.mockReturnValueOnce(throwError(() => new Error('Save fail')));
    component.save();
    expect(messageMock.error).toHaveBeenCalled();
  });

  it('loads saved query from route query param and handles dataset/query load errors', () => {
    queryParamId = 'q-1';
    const saved: BiSavedQuery = {
      id: 'q-1',
      name: 'Saved',
      description: 'Desc',
      dataset: 'invoices',
      spec: {
        dimensions: ['issue_date:month', 'status'],
        measures: ['total_amount'],
        filters: [{ field: 'status', operator: 'in', value: ['paid', 'open'] }],
        period: { preset: 'last_month' },
      },
      calculated_measures: ['avg_amount'],
      pivot: { rows: ['status'], columns: [], values: ['total_amount'] },
      visibility: 'private',
      snapshot_frequency: 'weekly',
    } as unknown as BiSavedQuery;
    apiMock.getSavedQuery.mockReturnValue(of({ data: saved }));

    create();
    expect(apiMock.getSavedQuery).toHaveBeenCalledWith('q-1');
    expect(component.datasetKey()).toBe('invoices');
    expect(component.granularity()).toEqual({ issue_date: 'month' });
    expect(component.name()).toBe('Saved');
    expect(apiMock.explore).toHaveBeenCalledTimes(1);

    apiMock.getDatasets.mockReturnValueOnce(throwError(() => new Error('Net err')));
    component.ngOnInit();
    expect(messageMock.error).toHaveBeenCalled();

    apiMock.getSavedQuery.mockReturnValueOnce(throwError(() => new Error('Query err')));
    component.ngOnInit();
    expect(messageMock.error).toHaveBeenCalled();
  });
});
