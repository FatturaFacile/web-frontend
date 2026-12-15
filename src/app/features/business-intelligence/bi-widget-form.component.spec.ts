import { HttpErrorResponse } from '@angular/common/http';
import { ComponentRef } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { en_US, provideNzI18n } from 'ng-zorro-antd/i18n';
import { provideNzIcons } from 'ng-zorro-antd/icon';
import { NzMessageService } from 'ng-zorro-antd/message';
import { of, Subject, throwError } from 'rxjs';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import {
  BiDataset,
  BiResponse,
  BiSavedQuery,
  BiWidget,
  BusinessIntelligenceApiService,
  TranslateService,
} from '@core';
import { icons } from '../../icons-provider';
import { BiWidgetFormComponent } from './bi-widget-form.component';

const wrapResponse = <T>(data: T): BiResponse<T> => ({ data });

const salesDataset: BiDataset = {
  key: 'sales',
  label: 'Sales',
  description: 'Sales dataset',
  module: 'invoicing',
  supports_period: true,
  period_dimension: 'date',
  dimensions: [
    { key: 'date', label: 'Date', type: 'date', operators: ['between'], granularities: ['month', 'year'] },
    { key: 'customer', label: 'Customer', type: 'string', operators: ['eq'], granularities: [] },
    { key: 'country', label: 'Country', type: 'string', operators: ['eq'], granularities: [] },
  ],
  measures: [
    { key: 'net_amount', label: 'Net amount', unit: 'currency' },
    { key: 'margin', label: 'Margin', unit: 'currency' },
  ],
  calculated_measures: [
    { key: 'margin_pct', label: 'Margin %', unit: 'percent', formula: 'margin / net_amount' },
  ],
};

const minimalDataset: BiDataset = {
  key: 'inventory',
  label: 'Inventory',
  description: 'Inventory dataset',
  module: 'inventory',
  supports_period: false,
  period_dimension: null,
  dimensions: [
    { key: 'warehouse', label: 'Warehouse', type: 'string', operators: ['eq'], granularities: [] },
  ],
  measures: [{ key: 'qty', label: 'Quantity', unit: 'quantity' }],
  calculated_measures: [],
};

const savedQuery: BiSavedQuery = {
  id: 'q1',
  owner_id: 'u1',
  owner_name: 'Anna',
  is_owner: true,
  can_edit: true,
  name: 'Revenue by customer',
  description: null,
  dataset: 'sales',
  spec: { dimensions: ['customer'], measures: ['net_amount'] },
  calculated_measures: [],
  pivot: null,
  visibility: 'private',
  snapshot_frequency: null,
  next_snapshot_on: null,
  created_at: '2026-11-01T10:00:00Z',
  updated_at: '2026-11-10T10:00:00Z',
};

const inlineWidget: BiWidget = {
  id: 'w1',
  dashboard_id: 'd1',
  saved_query_id: null,
  title: 'Sales by customer',
  widget_type: 'bar',
  dataset: 'sales',
  spec: { dimensions: ['customer'], measures: ['net_amount'] },
  calculated_measures: ['margin_pct'],
  config: { drill_path: ['customer'] },
  layout: { x: 2, y: 3, w: 8, h: 5 },
};

const queryWidget: BiWidget = {
  id: 'w2',
  dashboard_id: 'd1',
  saved_query_id: 'q1',
  title: 'Saved query widget',
  widget_type: 'table',
  dataset: null,
  spec: null,
  calculated_measures: [],
  config: {},
  layout: { x: 1, y: 2, w: 12, h: 6 },
};

describe('BiWidgetFormComponent', () => {
  const api = {
    addWidget: vi.fn(),
    updateWidget: vi.fn(),
  };
  const message = {
    success: vi.fn(),
    error: vi.fn(),
  };
  const translate = {
    instant: vi.fn((key: string) => key),
    translate: vi.fn((key: string) => key),
  };

  let fixture: ComponentFixture<BiWidgetFormComponent>;
  let component: BiWidgetFormComponent;
  let componentRef: ComponentRef<BiWidgetFormComponent>;

  beforeEach(() => {
    vi.clearAllMocks();
    translate.instant.mockImplementation((key: string) => key);
    translate.translate.mockImplementation((key: string) => key);

    TestBed.configureTestingModule({
      providers: [
        provideNzIcons(icons),
        provideNzI18n(en_US),
        { provide: BusinessIntelligenceApiService, useValue: api },
        { provide: NzMessageService, useValue: message },
        { provide: TranslateService, useValue: translate },
      ],
    });

    fixture = TestBed.createComponent(BiWidgetFormComponent);
    component = fixture.componentInstance;
    componentRef = fixture.componentRef;
    componentRef.setInput('dashboardId', 'd1');
    componentRef.setInput('datasets', [salesDataset, minimalDataset]);
    componentRef.setInput('queries', [savedQuery]);
    fixture.detectChanges();
  });

  it('initializes with default values when creating a new widget', () => {
    expect(component.title()).toBe('');
    expect(component.type()).toBe('table');
    expect(component.source()).toBe('inline');
    expect(component.queryId()).toBeNull();
    expect(component.datasetKey()).toBeNull();
    expect(component.dimensions()).toEqual([]);
    expect(component.measures()).toEqual([]);
    expect(component.calculated()).toEqual([]);
    expect(component.drillPath()).toEqual([]);
    expect(component.x()).toBe(0);
    expect(component.y()).toBe(0);
    expect(component.w()).toBe(6);
    expect(component.h()).toBe(4);
    expect(component.saving()).toBe(false);
    expect(component.valid()).toBe(false);
  });

  it('populates form fields when an inline widget is provided and resets when cleared', () => {
    componentRef.setInput('widget', inlineWidget);
    fixture.detectChanges();

    expect(component.title()).toBe('Sales by customer');
    expect(component.type()).toBe('bar');
    expect(component.source()).toBe('inline');
    expect(component.queryId()).toBeNull();
    expect(component.datasetKey()).toBe('sales');
    expect(component.dimensions()).toEqual(['customer']);
    expect(component.measures()).toEqual(['net_amount']);
    expect(component.calculated()).toEqual(['margin_pct']);
    expect(component.drillPath()).toEqual(['customer']);
    expect(component.x()).toBe(2);
    expect(component.y()).toBe(3);
    expect(component.w()).toBe(8);
    expect(component.h()).toBe(5);
    expect(component.valid()).toBe(true);

    componentRef.setInput('widget', null);
    fixture.detectChanges();

    expect(component.title()).toBe('');
    expect(component.type()).toBe('table');
    expect(component.source()).toBe('inline');
    expect(component.datasetKey()).toBeNull();
    expect(component.x()).toBe(0);
    expect(component.w()).toBe(6);
  });

  it('populates form fields when a saved-query widget is provided', () => {
    componentRef.setInput('widget', queryWidget);
    fixture.detectChanges();

    expect(component.title()).toBe('Saved query widget');
    expect(component.type()).toBe('table');
    expect(component.source()).toBe('query');
    expect(component.queryId()).toBe('q1');
    expect(component.datasetKey()).toBeNull();
    expect(component.dimensions()).toEqual([]);
    expect(component.measures()).toEqual([]);
    expect(component.calculated()).toEqual([]);
    expect(component.drillPath()).toEqual([]);
    expect(component.x()).toBe(1);
    expect(component.y()).toBe(2);
    expect(component.w()).toBe(12);
    expect(component.h()).toBe(6);
    expect(component.valid()).toBe(true);
  });

  it('computes dataset and drillOptions excluding date dimensions for inline and query sources', () => {
    expect(component.dataset()).toBeUndefined();
    expect(component.drillOptions()).toEqual([]);

    component.source.set('inline');
    component.datasetKey.set('sales');
    fixture.detectChanges();
    expect(component.dataset()?.key).toBe('sales');
    expect(component.drillOptions().map((d) => d.key)).toEqual(['customer', 'country']);

    component.datasetKey.set('inventory');
    fixture.detectChanges();
    expect(component.drillOptions().map((d) => d.key)).toEqual(['warehouse']);

    component.source.set('query');
    component.queryId.set('missing-query');
    fixture.detectChanges();
    expect(component.drillOptions()).toEqual([]);

    component.queryId.set('q1');
    fixture.detectChanges();
    expect(component.drillOptions().map((d) => d.key)).toEqual(['customer', 'country']);
  });

  it('validates title, query source, and inline source with measures or calculated measures', () => {
    // Blank or whitespace title is always invalid
    component.title.set('   ');
    component.source.set('query');
    component.queryId.set('q1');
    expect(component.valid()).toBe(false);

    // Query source requires queryId
    component.title.set('Valid title');
    component.queryId.set(null);
    expect(component.valid()).toBe(false);

    component.queryId.set('q1');
    expect(component.valid()).toBe(true);

    // Inline source requires datasetKey and at least one measure or calculated measure
    component.source.set('inline');
    component.datasetKey.set(null);
    component.measures.set(['net_amount']);
    expect(component.valid()).toBe(false);

    component.datasetKey.set('sales');
    component.measures.set([]);
    component.calculated.set([]);
    expect(component.valid()).toBe(false);

    component.measures.set(['net_amount']);
    expect(component.valid()).toBe(true);

    component.measures.set([]);
    component.calculated.set(['margin_pct']);
    expect(component.valid()).toBe(true);
  });

  it('resets dimensions, measures, calculated measures, and drill path when onDataset is called', () => {
    component.datasetKey.set('sales');
    component.dimensions.set(['customer']);
    component.measures.set(['net_amount']);
    component.calculated.set(['margin_pct']);
    component.drillPath.set(['country']);

    component.onDataset('inventory');

    expect(component.datasetKey()).toBe('inventory');
    expect(component.dimensions()).toEqual([]);
    expect(component.measures()).toEqual([]);
    expect(component.calculated()).toEqual([]);
    expect(component.drillPath()).toEqual([]);
  });

  it('builds payload for query-backed and inline widgets', () => {
    // Query-backed new widget (no x/y in layout)
    component.title.set('  Query Widget  ');
    component.type.set('kpi');
    component.source.set('query');
    component.queryId.set('q1');
    component.drillPath.set(['customer']);
    component.w.set(4);
    component.h.set(2);

    expect(component.payload()).toEqual({
      title: 'Query Widget',
      widget_type: 'kpi',
      saved_query_id: 'q1',
      dataset: null,
      spec: null,
      calculated_measures: [],
      config: { drill_path: ['customer'] },
      layout: { w: 4, h: 2 },
    });

    // Inline existing widget (includes x/y in layout)
    componentRef.setInput('widget', inlineWidget);
    fixture.detectChanges();

    expect(component.payload()).toEqual({
      title: 'Sales by customer',
      widget_type: 'bar',
      saved_query_id: null,
      dataset: 'sales',
      spec: { dimensions: ['customer'], measures: ['net_amount'] },
      calculated_measures: ['margin_pct'],
      config: { drill_path: ['customer'] },
      layout: { x: 2, y: 3, w: 8, h: 5 },
    });
  });

  it('builds pivot config in payload only for inline pivot widgets with dimensions and values', () => {
    component.title.set('Pivot Widget');
    component.type.set('pivot');
    component.source.set('inline');
    component.datasetKey.set('sales');
    component.dimensions.set(['date:month', 'customer', 'country']);
    component.measures.set(['net_amount']);
    component.calculated.set(['margin_pct']);

    expect(component.payload().config).toEqual({
      drill_path: [],
      pivot: {
        rows: ['date'],
        columns: ['customer'],
        values: ['net_amount', 'margin_pct'],
      },
    });

    // Single dimension produces empty columns array
    component.dimensions.set(['date:year']);
    expect(component.payload().config).toEqual({
      drill_path: [],
      pivot: {
        rows: ['date'],
        columns: [],
        values: ['net_amount', 'margin_pct'],
      },
    });

    // No dimensions -> no pivot config
    component.dimensions.set([]);
    expect(component.payload().config).toEqual({ drill_path: [] });

    // Query source -> no pivot config even if dimensions/measures are set
    component.dimensions.set(['customer']);
    component.source.set('query');
    component.queryId.set('q1');
    expect(component.payload().config).toEqual({ drill_path: [] });
  });

  it('does not call API when save is invoked on an invalid form', () => {
    component.title.set('');
    component.save();

    expect(api.addWidget).not.toHaveBeenCalled();
    expect(api.updateWidget).not.toHaveBeenCalled();
    expect(component.saving()).toBe(false);
  });

  it('creates a new widget on save, tracks saving state, shows success message, and emits saved', () => {
    const response$ = new Subject<BiResponse<BiWidget>>();
    api.addWidget.mockReturnValue(response$.asObservable());
    const emitted: BiWidget[] = [];
    component.saved.subscribe((w) => emitted.push(w));

    component.title.set('New Sales Chart');
    component.type.set('line');
    component.source.set('inline');
    component.datasetKey.set('sales');
    component.measures.set(['net_amount']);

    component.save();

    expect(component.saving()).toBe(true);
    expect(api.addWidget).toHaveBeenCalledWith('d1', component.payload());
    expect(api.updateWidget).not.toHaveBeenCalled();

    response$.next(wrapResponse(inlineWidget));
    response$.complete();

    expect(component.saving()).toBe(false);
    expect(message.success).toHaveBeenCalledWith('BI.WIDGET_SAVED');
    expect(emitted).toEqual([inlineWidget]);
  });

  it('updates an existing widget on save and emits the updated widget', () => {
    const updated: BiWidget = { ...inlineWidget, title: 'Updated Title' };
    api.updateWidget.mockReturnValue(of(wrapResponse(updated)));
    const emitted: BiWidget[] = [];
    component.saved.subscribe((w) => emitted.push(w));

    componentRef.setInput('widget', inlineWidget);
    fixture.detectChanges();
    component.title.set('Updated Title');

    component.save();

    expect(component.saving()).toBe(false);
    expect(api.updateWidget).toHaveBeenCalledWith('w1', component.payload());
    expect(api.addWidget).not.toHaveBeenCalled();
    expect(message.success).toHaveBeenCalledWith('BI.WIDGET_SAVED');
    expect(emitted).toEqual([updated]);
  });

  it('handles Laravel 422 validation errors, HTTP summary errors, and generic errors on save', () => {
    const emitted: BiWidget[] = [];
    component.saved.subscribe((w) => emitted.push(w));

    component.title.set('Valid');
    component.source.set('query');
    component.queryId.set('q1');

    // 422 field validation error
    api.addWidget.mockReturnValue(
      throwError(() => new HttpErrorResponse({ status: 422, error: { errors: { title: ['Title already exists'] } } })),
    );
    component.save();
    expect(component.saving()).toBe(false);
    expect(message.error).toHaveBeenLastCalledWith('Title already exists');

    // HTTP error with summary message
    api.addWidget.mockReturnValue(
      throwError(() => new HttpErrorResponse({ status: 500, error: { message: 'Unexpected server error' } })),
    );
    component.save();
    expect(component.saving()).toBe(false);
    expect(message.error).toHaveBeenLastCalledWith('Unexpected server error');

    // Non-HTTP error falls back to BI.ACTION_ERROR
    api.addWidget.mockReturnValue(throwError(() => new Error('Network failure')));
    component.save();
    expect(component.saving()).toBe(false);
    expect(message.error).toHaveBeenLastCalledWith('BI.ACTION_ERROR');
    expect(emitted).toEqual([]);
  });

  it('submits the form via DOM submit event when valid', () => {
    api.addWidget.mockReturnValue(of(wrapResponse(queryWidget)));
    component.title.set('DOM Submit Widget');
    component.source.set('query');
    component.queryId.set('q1');
    fixture.detectChanges();

    const form = (fixture.nativeElement as HTMLElement).querySelector('form') as HTMLFormElement;
    form.dispatchEvent(new Event('submit'));
    fixture.detectChanges();

    expect(api.addWidget).toHaveBeenCalledTimes(1);
    expect(message.success).toHaveBeenCalledWith('BI.WIDGET_SAVED');
  });
});
