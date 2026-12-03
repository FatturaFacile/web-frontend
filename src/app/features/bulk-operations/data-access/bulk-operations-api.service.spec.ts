import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { environment } from '@env';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { CATALOG, META, operation, preview, upload } from '../testing/bulk-operations.fixtures';
import { BulkOperationsApi } from './bulk-operations-api.service';

const BASE = `${environment.apiBaseUrl}/bulk-operations`;

describe('BulkOperationsApi', () => {
  let api: BulkOperationsApi;
  let http: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting()],
    });
    api = TestBed.inject(BulkOperationsApi);
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => http.verify());

  it('GET /entities unwraps the catalog', () => {
    let result: unknown;
    api.getCatalog().subscribe((value) => (result = value));
    const req = http.expectOne(`${BASE}/entities`);
    expect(req.request.method).toBe('GET');
    req.flush({ success: true, data: CATALOG });
    expect(result).toEqual(CATALOG);
  });

  it('GET /entities/{entity}/template sends format, delimiter, bom and locale and reads a blob', () => {
    let result: Blob | undefined;
    api.downloadTemplate('customers', 'csv', ';', true, 'it').subscribe((blob) => (result = blob));
    const req = http.expectOne((r) => r.url === `${BASE}/entities/customers/template`);
    expect(req.request.method).toBe('GET');
    expect(req.request.responseType).toBe('blob');
    expect(req.request.params.get('format')).toBe('csv');
    expect(req.request.params.get('delimiter')).toBe(';');
    expect(req.request.params.get('bom')).toBe('1');
    expect(req.request.params.get('locale')).toBe('it');
    req.flush(new Blob(['a;b']));
    expect(result).toBeInstanceOf(Blob);
  });

  it('template download sends bom=0 when the BOM is off', () => {
    api.downloadTemplate('customers', 'xlsx', ',', false, 'de').subscribe();
    const req = http.expectOne((r) => r.url === `${BASE}/entities/customers/template`);
    expect(req.request.params.get('bom')).toBe('0');
    req.flush(new Blob());
  });

  it('POST /imports sends the file and entity as multipart form data', () => {
    const file = new File(['a;b'], 'customers.csv', { type: 'text/csv' });
    let result: unknown;
    api
      .uploadImport('customers', file, { delimiter: ';', encoding: 'UTF-8' })
      .subscribe((value) => (result = value));
    const req = http.expectOne(`${BASE}/imports`);
    expect(req.request.method).toBe('POST');
    const body = req.request.body as FormData;
    expect(body.get('entity')).toBe('customers');
    expect(body.get('file')).toBeInstanceOf(File);
    expect(body.get('delimiter')).toBe(';');
    expect(body.get('encoding')).toBe('UTF-8');
    req.flush({ success: true, data: upload() }, { status: 201, statusText: 'Created' });
    expect((result as { suggested_mapping: unknown }).suggested_mapping).toEqual(
      upload().suggested_mapping,
    );
  });

  it('POST /imports omits delimiter and encoding when they are not set', () => {
    api.uploadImport('customers', new File(['x'], 'c.csv')).subscribe();
    const req = http.expectOne(`${BASE}/imports`);
    const body = req.request.body as FormData;
    expect(body.has('delimiter')).toBe(false);
    expect(body.has('encoding')).toBe(false);
    req.flush({ success: true, data: upload() });
  });

  it('POST /imports/{id}/preview sends the options and unwraps the preview', () => {
    let result: unknown;
    api
      .previewImport('op-1', { mapping: { A: 'name' }, sample_size: 20, full_dry_run: true })
      .subscribe((value) => (result = value));
    const req = http.expectOne(`${BASE}/imports/op-1/preview`);
    expect(req.request.method).toBe('POST');
    expect(req.request.body).toEqual({
      mapping: { A: 'name' },
      sample_size: 20,
      full_dry_run: true,
    });
    req.flush({ success: true, data: preview() }, { status: 202, statusText: 'Accepted' });
    expect((result as { summary: { checked: number } }).summary.checked).toBe(3);
  });

  it('POST /imports/{id}/start sends the options', () => {
    let result: unknown;
    api
      .startImport('op-1', { mapping: { A: 'name' }, dedupe_key: 'vat', dedupe_strategy: 'skip' })
      .subscribe((value) => (result = value));
    const req = http.expectOne(`${BASE}/imports/op-1/start`);
    expect(req.request.method).toBe('POST');
    expect(req.request.body).toEqual({
      mapping: { A: 'name' },
      dedupe_key: 'vat',
      dedupe_strategy: 'skip',
    });
    req.flush({ success: true, data: operation({ status: 'processing' }) });
    expect((result as { status: string }).status).toBe('processing');
  });

  it('GET /operations sends the filters and the page and returns the pagination meta', () => {
    let result: { data: unknown[]; meta: { total: number } } | undefined;
    api
      .listOperations({ type: 'import', status: 'completed', entity_type: 'customers' }, 2, 25)
      .subscribe((value) => (result = value));
    const req = http.expectOne((r) => r.url === `${BASE}/operations`);
    expect(req.request.method).toBe('GET');
    expect(req.request.params.get('type')).toBe('import');
    expect(req.request.params.get('status')).toBe('completed');
    expect(req.request.params.get('entity_type')).toBe('customers');
    expect(req.request.params.get('page')).toBe('2');
    expect(req.request.params.get('per_page')).toBe('25');
    req.flush({ success: true, data: [operation()], meta: { ...META, total: 41 } });
    expect(result?.data).toHaveLength(1);
    expect(result?.meta.total).toBe(41);
  });

  it('GET /operations leaves empty filters out', () => {
    api.listOperations({ type: null, status: null, entity_type: null }).subscribe();
    const req = http.expectOne((r) => r.url === `${BASE}/operations`);
    expect(req.request.params.has('type')).toBe(false);
    expect(req.request.params.has('status')).toBe(false);
    expect(req.request.params.has('entity_type')).toBe(false);
    req.flush({ success: true, data: [] });
  });

  it('GET /operations/{id} unwraps the operation', () => {
    let result: unknown;
    api.getOperation('op-1').subscribe((value) => (result = value));
    http
      .expectOne(`${BASE}/operations/op-1`)
      .flush({ success: true, data: operation({ progress_percent: 40 }) });
    expect((result as { progress_percent: number }).progress_percent).toBe(40);
  });

  it('GET /operations/{id}/error-report reads a blob in the requested format', () => {
    api.downloadErrorReport('op-1', 'xlsx').subscribe();
    const req = http.expectOne((r) => r.url === `${BASE}/operations/op-1/error-report`);
    expect(req.request.responseType).toBe('blob');
    expect(req.request.params.get('format')).toBe('xlsx');
    req.flush(new Blob());
  });

  it('GET /operations/{id}/download reads a blob', () => {
    api.downloadOutput('op-1').subscribe();
    const req = http.expectOne(`${BASE}/operations/op-1/download`);
    expect(req.request.responseType).toBe('blob');
    req.flush(new Blob());
  });

  it('POST /operations/{id}/rollback returns the rolled back operation', () => {
    let result: unknown;
    api.rollback('op-1').subscribe((value) => (result = value));
    const req = http.expectOne(`${BASE}/operations/op-1/rollback`);
    expect(req.request.method).toBe('POST');
    req.flush({ success: true, data: operation({ status: 'rolled_back' }) });
    expect((result as { status: string }).status).toBe('rolled_back');
  });

  it('GET /operations/{id}/duplicates lists the flagged rows', () => {
    let result: unknown[] = [];
    api.listDuplicateReviews('op-1').subscribe((value) => (result = value));
    http.expectOne(`${BASE}/operations/op-1/duplicates`).flush({
      success: true,
      data: [
        {
          id: 'r-1',
          row_number: 4,
          status: 'pending',
          match_key: 'vat',
          matched_record_id: 'c-9',
          payload: {},
        },
      ],
    });
    expect(result).toHaveLength(1);
  });

  it('POST /operations/{id}/duplicates/{reviewId}/resolve sends the action', () => {
    let result: unknown;
    api.resolveDuplicateReview('op-1', 'r-1', 'keep_both').subscribe((value) => (result = value));
    const req = http.expectOne(`${BASE}/operations/op-1/duplicates/r-1/resolve`);
    expect(req.request.method).toBe('POST');
    expect(req.request.body).toEqual({ action: 'keep_both' });
    req.flush({
      success: true,
      data: {
        id: 'r-1',
        row_number: 4,
        status: 'kept',
        match_key: 'vat',
        matched_record_id: 'c-9',
        payload: {},
      },
    });
    expect((result as { status: string }).status).toBe('kept');
  });

  it('POST /exports sends the export request', () => {
    const body = {
      entity: 'customers',
      format: 'csv' as const,
      delimiter: ';',
      bom: true,
      columns: ['name'],
      filters: { is_active: true },
      search: 'ac',
    };
    let result: unknown;
    api.startExport(body).subscribe((value) => (result = value));
    const req = http.expectOne(`${BASE}/exports`);
    expect(req.request.method).toBe('POST');
    expect(req.request.body).toEqual(body);
    req.flush(
      { success: true, data: operation({ type: 'export' }) },
      { status: 202, statusText: 'Accepted' },
    );
    expect((result as { type: string }).type).toBe('export');
  });

  it('POST /bulk-updates/preview and POST /bulk-updates send the same body', () => {
    const body = {
      entity: 'customers',
      ids: ['c-1', 'c-2'],
      changes: [{ field: 'credit_limit', mode: 'increase_percent', value: 10 }],
    };
    let previewResult: unknown;
    api.previewBulkUpdate(body).subscribe((value) => (previewResult = value));
    const previewReq = http.expectOne(`${BASE}/bulk-updates/preview`);
    expect(previewReq.request.method).toBe('POST');
    expect(previewReq.request.body).toEqual(body);
    previewReq.flush({ success: true, data: { affected_count: 2, sample: [] } });
    expect((previewResult as { affected_count: number }).affected_count).toBe(2);

    api.startBulkUpdate(body).subscribe();
    const startReq = http.expectOne(`${BASE}/bulk-updates`);
    expect(startReq.request.method).toBe('POST');
    expect(startReq.request.body).toEqual(body);
    startReq.flush({ success: true, data: operation({ type: 'bulk_update' }) });
  });

  it('GET and PUT /data-quality/rules', () => {
    let rules: unknown;
    api.getRules('customers').subscribe((value) => (rules = value));
    const get = http.expectOne((r) => r.url === `${BASE}/data-quality/rules`);
    expect(get.request.method).toBe('GET');
    expect(get.request.params.get('entity')).toBe('customers');
    get.flush({ success: true, data: { rules: [] } });
    expect(rules).toEqual({ rules: [] });

    const body = {
      entity_type: 'customers',
      rules: [{ rule_type: 'integrity' as const, rule_code: 'vat_valid', is_enabled: false }],
    };
    api.saveRules(body).subscribe();
    const put = http.expectOne(`${BASE}/data-quality/rules`);
    expect(put.request.method).toBe('PUT');
    expect(put.request.body).toEqual(body);
    put.flush({ success: true, data: { rules: [] } });
  });

  it('GET /data-quality/audit sends the entity', () => {
    let result: unknown;
    api.runAudit('customers').subscribe((value) => (result = value));
    const req = http.expectOne((r) => r.url === `${BASE}/data-quality/audit`);
    expect(req.request.params.get('entity')).toBe('customers');
    req.flush({
      success: true,
      data: {
        entity: 'customers',
        total_records: 10,
        scanned_records: 10,
        score: 87.5,
        issues: [],
        duplicate_groups: [],
      },
    });
    expect((result as { score: number }).score).toBe(87.5);
  });

  it('GET /data-quality/duplicates sends entity, key and page and returns the meta', () => {
    let result: { data: unknown[]; meta: { last_page: number } } | undefined;
    api.listDuplicateGroups('customers', 'vat', 3).subscribe((value) => (result = value));
    const req = http.expectOne((r) => r.url === `${BASE}/data-quality/duplicates`);
    expect(req.request.params.get('entity')).toBe('customers');
    expect(req.request.params.get('key')).toBe('vat');
    expect(req.request.params.get('page')).toBe('3');
    req.flush({
      success: true,
      data: [{ key_code: 'vat', key_value: 'CHE1', records: [{ id: 'c-1' }, { id: 'c-2' }] }],
      meta: { ...META, last_page: 4 },
    });
    expect(result?.data).toHaveLength(1);
    expect(result?.meta.last_page).toBe(4);
  });

  it('POST /data-quality/merge sends the survivor, the duplicates and the field choices', () => {
    const body = {
      entity: 'customers',
      survivor_id: 'c-1',
      duplicate_ids: ['c-2'],
      field_choices: { name: 'c-2' },
    };
    let result: unknown;
    api.mergeDuplicates(body).subscribe((value) => (result = value));
    const req = http.expectOne(`${BASE}/data-quality/merge`);
    expect(req.request.method).toBe('POST');
    expect(req.request.body).toEqual(body);
    req.flush({ success: true, data: operation({ type: 'merge', status: 'completed' }) });
    expect((result as { type: string }).type).toBe('merge');
  });
});
