import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { I18nService, PermissionsService } from '@core';
import { SignatureRequestService } from '@core/services/signature-request.service';
import { environment } from '@env';
import { provideNzIcons } from 'ng-zorro-antd/icon';
import { NzMessageService } from 'ng-zorro-antd/message';
import { NzModalService } from 'ng-zorro-antd/modal';
import { Observable } from 'rxjs';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { icons } from '../../../icons-provider';
import { act, col, cols, progressCol, rf, req } from './resource-config.helpers';
import { ResourcePanelComponent } from './resource-panel.component';
import { ResourceAction, ResourcePanelConfig } from './resource-panel.types';

const CONFIG: ResourcePanelConfig = {
  id: 'waves',
  titleKey: 'RES.P.waves',
  module: 'inventory',
  detailPath: '/inventory/waves/{id}',
  list: { path: '/inventory/waves', columns: [...cols('wave_number'), col('status', 'tag')] },
  create: act('POST', 'RES.A.new_wave', '/inventory/waves', { fields: [req(rf.text('notes'))] }),
  rowActions: [act('POST', 'RES.ACTION.CANCEL', '/inventory/waves/{id}/cancel', { confirm: true })],
  toolbar: [act('POST', 'RES.A.run_abc', '/inventory/abc-classification/run')],
};

describe('ResourcePanelComponent', () => {
  let fixture: ComponentFixture<ResourcePanelComponent>;
  let http: HttpTestingController;
  const base = environment.apiBaseUrl;
  let canWrite = true;

  beforeEach(() => {
    canWrite = true;
    TestBed.configureTestingModule({
      imports: [ResourcePanelComponent],
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        provideNzIcons(icons),
        { provide: I18nService, useValue: { translate: (key: string) => key } },
        { provide: PermissionsService, useValue: { canWrite: () => canWrite } },
      ],
    });
    http = TestBed.inject(HttpTestingController);
    fixture = TestBed.createComponent(ResourcePanelComponent);
    fixture.componentRef.setInput('config', CONFIG);
  });

  afterEach(() => http.verify());

  const flushList = () => {
    fixture.detectChanges();
    const req = http.expectOne((r) => r.url === `${base}/inventory/waves`);
    expect(req.request.params.get('page')).toBe('1');
    req.flush({ data: [{ id: 'w1', wave_number: 'W-1', status: 'open' }], meta: { total: 1 } });
    fixture.detectChanges();
  };

  it('loads the list and renders the rows', () => {
    flushList();
    const text = (fixture.nativeElement as HTMLElement).textContent ?? '';
    expect(text).toContain('W-1');
    expect(fixture.nativeElement.querySelector('button.app-icon-action i.fa-plus')).not.toBeNull();
    expect(text).toContain('RES.A.run_abc');
  });

  it('hides write actions without write permission', () => {
    canWrite = false;
    flushList();
    const text = (fixture.nativeElement as HTMLElement).textContent ?? '';
    expect(text).not.toContain('RES.A.new_wave');
    expect(text).not.toContain('RES.A.run_abc');
    expect(text).not.toContain('RES.ACTION.CANCEL');
  });

  it('runs a toolbar action without a form and reloads', () => {
    flushList();
    const panel = fixture.componentInstance as unknown as { run: (a: unknown) => void };
    panel.run(CONFIG.toolbar![0]);
    const post = http.expectOne(`${base}/inventory/abc-classification/run`);
    expect(post.request.method).toBe('POST');
    post.flush({ data: {} });
    http.expectOne((r) => r.url === `${base}/inventory/waves`).flush({ data: [], meta: { total: 0 } });
  });

  it('shows the rule a 422 refused instead of the generic invalid-data message', () => {
    flushList();
    const errSpy = vi.spyOn(TestBed.inject(NzMessageService), 'error');
    const panel = fixture.componentInstance as unknown as { run: (a: unknown) => void };

    panel.run(CONFIG.toolbar![0]);
    http.expectOne(`${base}/inventory/abc-classification/run`).flush(
      { message: 'The given data was invalid.', errors: { approval: ['Nobody can approve level 1.'] } },
      { status: 422, statusText: 'Unprocessable Entity' },
    );

    expect(errSpy).toHaveBeenCalledWith('Nobody can approve level 1.');
  });

  it('does not call any list endpoint for a toolbar-only panel and still runs its actions', () => {
    const toolbarOnly: ResourcePanelConfig = {
      id: 'imports',
      titleKey: 'RES.P.imports',
      module: 'associations',
      list: { path: '', columns: [] },
      toolbar: [act('GET', 'RES.A.view_import', '/associations/registry-imports/{id}', { fields: [req(rf.uuid('id'))] })],
    };
    fixture.componentRef.setInput('config', toolbarOnly);
    fixture.detectChanges();
    http.expectNone(() => true);
    expect((fixture.nativeElement as HTMLElement).textContent).toContain('RES.A.view_import');
    expect((fixture.nativeElement as HTMLElement).textContent).toContain('RES.TOOLBAR_ONLY');
  });

  it('opens the detail of a row through the detail path', () => {
    flushList();
    const panel = fixture.componentInstance as unknown as { view: (r: unknown) => void };
    panel.view({ id: 'w1' });
    const get = http.expectOne(`${base}/inventory/waves/w1`);
    expect(get.request.method).toBe('GET');
    get.flush({ data: { id: 'w1', status: 'open' } });
  });

  it('offers a scope-bound field only while the scope selector holds one of its values', () => {
    const action = act('POST', 'RES.A.add_code', '/customs/master-data/{type}', {
      fields: [req(rf.text('code')), req(rf.text('tariff_code', { scopeValues: ['statistical-keys'] }))],
    });
    const panel = fixture.componentInstance as unknown as {
      scopeValue: { set: (v: string | null) => void };
      form: { set: (v: unknown) => void };
      formFields: () => { key: string }[];
    };
    panel.form.set({ action, row: null });
    panel.scopeValue.set('countries');
    expect(panel.formFields().map((f) => f.key)).toEqual(['code']);
    panel.scopeValue.set('statistical-keys');
    expect(panel.formFields().map((f) => f.key)).toEqual(['code', 'tariff_code']);
  });

  it('handles filters, pagination, and list error notifications (403, 404, 409, 500)', () => {
    const msg = TestBed.inject(NzMessageService);
    const errSpy = vi.spyOn(msg, 'error').mockImplementation(() => ({}) as never);

    const scopedConfig: ResourcePanelConfig = {
      id: 'scoped',
      titleKey: 'RES.P.scoped',
      module: 'inventory',
      list: {
        path: '/inventory/items/{scope_id}',
        columns: [
          col('created_at', 'datetime'),
          col('due_date', 'date'),
          col('meta_obj'),
          col('empty_col'),
        ],
        scope: { key: 'scope_id', labelKey: 'RES.SCOPE', options: ['a', 'b'] },
        filters: [
          { key: 'status', labelKey: 'RES.STATUS', type: 'select', options: ['open'], defaultValue: 'open' },
          { key: 'warehouse', labelKey: 'RES.WH', type: 'select', lookup: 'warehouses' },
        ],
      },
      rowLink: { labelKey: 'RES.OPEN', route: '/items/{id}' },
    };

    fixture.componentRef.setInput('config', scopedConfig);
    fixture.detectChanges();

    // Lookup for warehouse filter
    const lookupReq = http.expectOne((r) => r.url.includes('/warehouses'));
    lookupReq.flush({ data: [{ id: 'wh1', name: 'Main' }] });

    const panel = fixture.componentInstance as unknown as {
      setScope: (v: string | null) => void;
      setFilter: (k: string, v: unknown) => void;
      onQueryParams: (p: { pageIndex: number; pageSize: number }) => void;
      filterOptions: (f: unknown) => unknown[];
      cellText: (row: Record<string, unknown>, c: { key: string; type?: string }) => string;
      cellValue: (row: Record<string, unknown>, c: { key: string }) => unknown;
      linkOf: (row: Record<string, unknown>) => string;
      rowKey: (i: number, row: Record<string, unknown>) => string;
    };

    // Before scope is set, ready() is false -> no list call
    http.expectNone((r) => r.url.includes('/inventory/items'));

    expect(panel.filterOptions(scopedConfig.list.filters![0])).toEqual([{ value: 'open', label: 'Open' }]);
    expect(panel.filterOptions(scopedConfig.list.filters![1])).toEqual([{ value: 'wh1', label: 'Main' }]);

    panel.setScope('a');
    http.expectOne(`${base}/inventory/items/a?status=open&page=1&per_page=20`).flush({
      data: [{ id: 'i1', created_at: '2026-01-01T10:20:30Z', due_date: '2026-02-01T00:00:00Z', meta_obj: { x: 1 } }],
      meta: { total: 1 },
    });

    panel.setFilter('status', 'closed');
    http.expectOne(`${base}/inventory/items/a?status=closed&page=1&per_page=20`).flush(
      { message: 'Forbidden' },
      { status: 403, statusText: 'Forbidden' },
    );
    expect(errSpy).toHaveBeenCalledWith('RES.ERR.FORBIDDEN');

    panel.onQueryParams({ pageIndex: 2, pageSize: 50 });
    http.expectOne(`${base}/inventory/items/a?status=closed&page=2&per_page=50`).flush(
      { message: 'Not Found' },
      { status: 404, statusText: 'Not Found' },
    );
    expect(errSpy).toHaveBeenCalledWith('Not Found');

    panel.onQueryParams({ pageIndex: 2, pageSize: 50 }); // unchanged -> no request
    http.expectNone((r) => r.url.includes('/inventory/items'));

    panel.setScope('b');
    http.expectOne(`${base}/inventory/items/b?status=closed&page=1&per_page=50`).flush(
      {},
      { status: 409, statusText: 'Conflict' },
    );
    expect(errSpy).toHaveBeenCalledWith('RES.ERR.CONFLICT');

    const row = { id: 'i1', created_at: '2026-01-01T10:20:30Z', due_date: '2026-02-01T00:00:00Z', meta_obj: { x: 1 } };
    expect(panel.cellText(row, { key: 'created_at', type: 'datetime' })).toBe('2026-01-01 10:20');
    expect(panel.cellText(row, { key: 'due_date', type: 'date' })).toBe('2026-02-01');
    expect(panel.cellText(row, { key: 'meta_obj' })).toBe('{"x":1}');
    expect(panel.cellText(row, { key: 'empty_col' })).toBe('');
    expect(panel.cellValue(row, { key: 'meta_obj' })).toEqual({ x: 1 });
    expect(panel.linkOf(row)).toBe('/items/i1');
    expect(panel.rowKey(3, {})).toBe('3');
  });

  it('asks for the confirmation of an action with a form before sending it', () => {
    flushList();
    const confirmSpy = vi
      .spyOn(NzModalService.prototype, 'confirm')
      .mockImplementation(() => ({}) as never);
    const panel = fixture.componentInstance as unknown as {
      run: (a: ResourceAction, r?: Record<string, unknown> | null) => void;
      saveFn: () => (body: Record<string, unknown>) => Observable<unknown>;
    };
    const next = vi.fn();
    const complete = vi.fn();
    panel.run(
      act('POST', 'RES.ACTION.CANCEL', '/inventory/waves/{id}/cancel', {
        confirm: true,
        fields: [req(rf.text('reason'))],
      }),
      { id: 'w1' },
    );
    expect(confirmSpy).not.toHaveBeenCalled();

    panel.saveFn()({ reason: 'late' }).subscribe({ next, complete });
    (confirmSpy.mock.calls[0][0]?.nzOnCancel as () => void)();
    http.expectNone(`${base}/inventory/waves/w1/cancel`);
    expect(next).not.toHaveBeenCalled();
    expect(complete).toHaveBeenCalledTimes(1);

    panel.saveFn()({ reason: 'late' }).subscribe({ next });
    (confirmSpy.mock.calls[1][0]?.nzOnOk as () => void)();
    const sent = http.expectOne(`${base}/inventory/waves/w1/cancel`);
    expect(sent.request.body).toEqual({ reason: 'late' });
    sent.flush({ data: {} });
    expect(next).toHaveBeenCalledTimes(1);
    confirmSpy.mockRestore();
  });

  it('handles confirm actions, signable actions, downloads, printLabel, and form save', () => {
    const msg = TestBed.inject(NzMessageService);
    const sig = TestBed.inject(SignatureRequestService);
    vi.spyOn(msg, 'success').mockImplementation(() => ({}) as never);
    const errSpy = vi.spyOn(msg, 'error').mockImplementation(() => ({}) as never);
    const sigSpy = vi.spyOn(sig, 'open').mockImplementation(() => undefined);
    const confirmSpy = vi.spyOn(NzModalService.prototype, 'confirm').mockImplementation((opts) => {
      if (opts && typeof opts.nzOnOk === 'function') {
        (opts.nzOnOk as () => void)();
      }
      return {} as never;
    });

    flushList();

    const panel = fixture.componentInstance as unknown as {
      run: (a: ResourceAction, r?: Record<string, unknown> | null) => void;
      saveFn: () => (body: Record<string, unknown>) => { subscribe: (cb: (r: unknown) => void) => void };
      onSaved: (res: unknown) => void;
    };

    // Confirm action
    panel.run(CONFIG.rowActions![0], { id: 'w1' });
    http.expectOne(`${base}/inventory/waves/w1/cancel`).flush({ data: {} });
    http.expectOne((r) => r.url === `${base}/inventory/waves`).flush({ data: [], meta: { total: 0 } });

    // Signable action
    const signAction: ResourceAction = {
      key: 'sign',
      labelKey: 'RES.A.sign',
      method: 'POST',
      path: '/sign',
      signable: 'purchase_order',
      signableFields: { label: 'wave_number', amount: 'total', currency: 'currency' },
    };
    panel.run(signAction, { id: 'w1', wave_number: 'W-1', total: 100, currency: 'CHF' });
    expect(sigSpy).toHaveBeenCalledWith({
      signableType: 'purchase_order',
      signableId: 'w1',
      label: 'W-1',
      amount: '100',
      currency: 'CHF',
    });

    // Download action
    const createUrlSpy = vi.spyOn(URL, 'createObjectURL').mockReturnValue('blob:mock');
    const revokeUrlSpy = vi.spyOn(URL, 'revokeObjectURL').mockImplementation(() => undefined);
    const clickSpy = vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => undefined);
    const dlAction: ResourceAction = {
      key: 'export_pdf',
      labelKey: 'RES.A.export',
      method: 'GET',
      path: '/inventory/waves/{id}/pdf',
      download: true,
    };
    panel.run(dlAction, { id: 'w1' });
    http.expectOne(`${base}/inventory/waves/w1/pdf`).flush(new Blob(['pdf']));
    http.expectOne((r) => r.url === `${base}/inventory/waves`).flush({ data: [], meta: { total: 0 } });
    expect(createUrlSpy).toHaveBeenCalled();
    expect(clickSpy).toHaveBeenCalled();
    expect(revokeUrlSpy).toHaveBeenCalledWith('blob:mock');
    createUrlSpy.mockRestore();
    revokeUrlSpy.mockRestore();
    clickSpy.mockRestore();

    // Print label action (invalid payload triggers error)
    const printAction: ResourceAction = {
      key: 'print_output_label',
      labelKey: 'RES.A.print',
      method: 'GET',
      path: '/inventory/waves/{id}/label',
      printLabel: true,
    };
    panel.run(printAction, { id: 'w1' });
    http.expectOne(`${base}/inventory/waves/w1/label`).flush({ data: {} });
    http.expectOne((r) => r.url === `${base}/inventory/waves`).flush({ data: [], meta: { total: 0 } });
    expect(errSpy).toHaveBeenCalledWith('RES.ERR.REQUEST_FAILED');

    // Form action -> saveFn & onSaved
    const createAction = { ...CONFIG.create!, showResult: true };
    panel.run(createAction);
    panel.saveFn()({ notes: 'hello' }).subscribe(() => undefined);
    http.expectOne(`${base}/inventory/waves`).flush({ data: { id: 'w2' } });
    panel.onSaved({ id: 'w2' });
    http.expectOne((r) => r.url === `${base}/inventory/waves`).flush({ data: [], meta: { total: 0 } });

    // Report mode + prefill + 500 error without message + view without detailPath
    const reportConfig: ResourcePanelConfig = {
      id: 'rep',
      titleKey: 'RES.P.rep',
      module: 'inventory',
      list: { path: '/inventory/report', columns: [], report: true },
      toolbar: [
        {
          key: 'update_rep',
          labelKey: 'RES.A.upd',
          method: 'POST',
          path: '/inventory/report',
          prefill: true,
          fields: [req(rf.text('notes'))],
        },
      ],
    };
    fixture.componentRef.setInput('config', reportConfig);
    fixture.detectChanges();
    (panel as unknown as { load: () => void }).load();
    http.expectOne(`${base}/inventory/report`).flush({ data: { notes: 'existing' } });
    panel.run(reportConfig.toolbar![0]);
    (panel as unknown as { view: (r: Record<string, unknown>) => void }).view({ id: 'x' });

    // Trigger 500 error without error.message
    (panel as unknown as { load: () => void }).load();
    http.expectOne(`${base}/inventory/report`).flush('Server error', { status: 500, statusText: 'Error' });
    expect(errSpy).toHaveBeenCalledWith('RES.ERR.REQUEST_FAILED');

    confirmSpy.mockRestore();
  });
});

describe('ResourcePanelComponent progress column', () => {
  it('renders the hour-bank usage as a progress bar and caps it at 100%', () => {
    TestBed.configureTestingModule({
      imports: [ResourcePanelComponent],
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        provideNzIcons(icons),
        { provide: I18nService, useValue: { translate: (key: string) => key } },
        { provide: PermissionsService, useValue: { canWrite: () => false } },
      ],
    });
    const http = TestBed.inject(HttpTestingController);
    const fixture = TestBed.createComponent(ResourcePanelComponent);
    fixture.componentRef.setInput('config', {
      id: 'contracts',
      titleKey: 'RES.P.contracts',
      module: 'service',
      list: { path: '/esm/service-contracts', columns: [progressCol('consumed_hours', 'included_hours')] },
    } satisfies ResourcePanelConfig);
    fixture.detectChanges();
    http
      .expectOne((r) => r.url === `${environment.apiBaseUrl}/esm/service-contracts`)
      .flush({
        data: [
          { id: 'c1', consumed_hours: '2.50', included_hours: '10.00' },
          { id: 'c2', consumed_hours: '12.00', included_hours: '10.00' },
          { id: 'c3', consumed_hours: '1.00', included_hours: '0.00' },
        ],
        meta: { total: 3 },
      });
    fixture.detectChanges();

    const panel = fixture.componentInstance as unknown as {
      progressPercent: (row: Record<string, unknown>, column: { key: string; totalKey: string }) => number;
    };
    const column = { key: 'consumed_hours', totalKey: 'included_hours' };
    expect(panel.progressPercent({ consumed_hours: '2.50', included_hours: '10.00' }, column)).toBe(25);
    expect(panel.progressPercent({ consumed_hours: '12.00', included_hours: '10.00' }, column)).toBe(100);
    expect(panel.progressPercent({ consumed_hours: '1.00', included_hours: '0.00' }, column)).toBe(0);
    expect(fixture.nativeElement.querySelectorAll('nz-progress').length).toBe(3);
    http.verify();
  });
});
