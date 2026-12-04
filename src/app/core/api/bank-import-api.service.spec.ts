import { HttpErrorResponse, provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { environment } from '@env';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { BsiOverride, BsiProfileDocument } from '../models';
import { BankImportApiService, importFormData, inspectFormData } from './bank-import-api.service';

describe('BankImportApiService', () => {
  let service: BankImportApiService;
  let httpTesting: HttpTestingController;
  const base = `${environment.apiBaseUrl}/treasury`;
  const file = new File(['a;b'], 'statement.csv', { type: 'text/csv' });

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [BankImportApiService, provideHttpClient(), provideHttpClientTesting()],
    });
    service = TestBed.inject(BankImportApiService);
    httpTesting = TestBed.inject(HttpTestingController);
  });

  afterEach(() => {
    httpTesting.verify();
  });

  const envelope = <T>(data: T) => ({ success: true, message: 'ok', data });

  it('loads the meta', () => {
    let received: unknown = null;
    service.getMeta().subscribe((res) => (received = res.data));
    const req = httpTesting.expectOne(`${base}/bank-statements/meta`);
    expect(req.request.method).toBe('GET');
    req.flush(envelope({ max_file_kb: 20480 }));
    expect(received).toEqual({ max_file_kb: 20480 });
  });

  it('inspects a file with the reader settings as a JSON string', () => {
    service.inspect(file, { delimiter: ';' }).subscribe();
    const req = httpTesting.expectOne(`${base}/bank-statements/inspect`);
    expect(req.request.method).toBe('POST');
    const body = req.request.body as FormData;
    expect(body.get('file')).toBeInstanceOf(File);
    expect(body.get('parser_config')).toBe('{"delimiter":";"}');
    req.flush(envelope({}));
  });

  it('posts the preview as multipart', () => {
    service
      .preview({ file, bank_account_id: 'acc-1', profile_id: 'p-1', format: 'auto' })
      .subscribe();
    const req = httpTesting.expectOne(`${base}/bank-statements/preview`);
    expect(req.request.method).toBe('POST');
    const body = req.request.body as FormData;
    expect(body.get('bank_account_id')).toBe('acc-1');
    expect(body.get('profile_id')).toBe('p-1');
    expect(body.get('format')).toBe('auto');
    expect(body.has('overrides')).toBe(false);
    req.flush(envelope({}));
  });

  it('posts the commit with the overrides and the confirmations', () => {
    const overrides: BsiOverride[] = [{ line_number: 3, posting_mode: 'ignored' }];
    service
      .commit({
        file,
        bank_account_id: 'acc-1',
        overrides,
        allow_balance_discrepancy: true,
        allow_account_mismatch: false,
      })
      .subscribe();
    const req = httpTesting.expectOne(`${base}/bank-statements/commit`);
    const body = req.request.body as FormData;
    expect(body.get('overrides')).toBe(JSON.stringify(overrides));
    expect(body.get('allow_balance_discrepancy')).toBe('1');
    expect(body.get('allow_account_mismatch')).toBe('0');
    req.flush(envelope({}), { status: 201, statusText: 'Created' });
  });

  it('unwraps the problem of a refused commit (RFC 7807)', () => {
    let failure: HttpErrorResponse | null = null;
    service.commit({ file, bank_account_id: 'acc-1' }).subscribe({
      error: (error: HttpErrorResponse) => (failure = error),
    });
    httpTesting
      .expectOne(`${base}/bank-statements/commit`)
      .flush(
        { code: 'balance_mismatch', detail: 'x', context: { discrepancy: '1.00' } },
        {
          status: 422,
          statusText: 'Unprocessable',
          headers: { 'Content-Type': 'application/problem+json' },
        },
      );
    const error = failure as HttpErrorResponse | null;
    expect(error?.status).toBe(422);
    expect((error?.error as { code: string }).code).toBe('balance_mismatch');
  });

  it('lists the profiles with the filters', () => {
    service.listProfiles({ provider_type: 'bank', active: true }).subscribe();
    const req = httpTesting.expectOne((r) => r.url === `${base}/bank-import-profiles`);
    expect(req.request.method).toBe('GET');
    expect(req.request.params.get('provider_type')).toBe('bank');
    expect(req.request.params.get('active')).toBe('1');
    req.flush(envelope([]));
  });

  const cases: [string, string, string, () => void, unknown?][] = [
    ['getProfile', 'GET', 'bank-import-profiles/p1', () => service.getProfile('p1').subscribe()],
    [
      'createProfile',
      'POST',
      'bank-import-profiles',
      () =>
        service
          .createProfile({
            code: 'X',
            name: 'X',
            provider_type: 'bank',
            file_format: 'csv',
            parser_config: {},
          })
          .subscribe(),
    ],
    [
      'updateProfile',
      'PUT',
      'bank-import-profiles/p1',
      () =>
        service
          .updateProfile('p1', {
            code: 'X',
            name: 'X',
            provider_type: 'bank',
            file_format: 'csv',
            parser_config: {},
          })
          .subscribe(),
    ],
    [
      'deleteProfile',
      'DELETE',
      'bank-import-profiles/p1',
      () => service.deleteProfile('p1').subscribe(),
    ],
    [
      'cloneProfile',
      'POST',
      'bank-import-profiles/p1/clone',
      () => service.cloneProfile('p1', { name: 'Copy' }).subscribe(),
      { name: 'Copy' },
    ],
    [
      'exportProfile',
      'GET',
      'bank-import-profiles/p1/export',
      () => service.exportProfile('p1').subscribe(),
    ],
    [
      'createRule',
      'POST',
      'bank-regex-rules',
      () =>
        service
          .createRule({ name: 'n', match_field: 'any', pattern: 'x', action_type: 'ignore_line' })
          .subscribe(),
    ],
    [
      'updateRule',
      'PUT',
      'bank-regex-rules/r1',
      () => service.updateRule('r1', { is_active: false }).subscribe(),
      { is_active: false },
    ],
    ['deleteRule', 'DELETE', 'bank-regex-rules/r1', () => service.deleteRule('r1').subscribe()],
    [
      'reorderRules',
      'POST',
      'bank-regex-rules/reorder',
      () => service.reorderRules(['a', 'b']).subscribe(),
      { ids: ['a', 'b'] },
    ],
    [
      'learnRule',
      'POST',
      'bank-regex-rules/learn',
      () => service.learnRule({ line_id: 'l1' }).subscribe(),
      { line_id: 'l1' },
    ],
    ['getBatch', 'GET', 'bank-import-batches/b1', () => service.getBatch('b1').subscribe()],
  ];

  it.each(cases)('%s calls %s %s', (_name, method, path, call, body) => {
    call();
    const req = httpTesting.expectOne(`${base}/${path}`);
    expect(req.request.method).toBe(method);
    if (body !== undefined) {
      expect(req.request.body).toEqual(body);
    }
    req.flush(envelope(null));
  });

  it('imports a profile document as the JSON body', () => {
    const document: BsiProfileDocument = {
      version: 1,
      profile: {
        code: 'X',
        name: 'X',
        description: null,
        provider_type: 'bank',
        file_format: 'csv',
        parser_config: {},
      },
      rules: [],
    };
    service.importProfile(document).subscribe();
    const req = httpTesting.expectOne(`${base}/bank-import-profiles/import`);
    expect(req.request.method).toBe('POST');
    expect(req.request.body).toEqual(document);
    req.flush(envelope(null), { status: 201, statusText: 'Created' });
  });

  it('lists the rules of a profile', () => {
    service.listRules({ profile_id: 'p1', active: true }).subscribe();
    const req = httpTesting.expectOne((r) => r.url === `${base}/bank-regex-rules`);
    expect(req.request.params.get('profile_id')).toBe('p1');
    expect(req.request.params.get('active')).toBe('1');
    req.flush(envelope([]));
  });

  it('tests a draft rule against samples; an invalid pattern is a 200 answer', () => {
    let valid: boolean | null = null;
    service
      .testRule({
        rule: { match_field: 'description', pattern: '(', action_type: 'ignore_line' },
        samples: [{ index: 1, description: 'x' }],
      })
      .subscribe((res) => (valid = res.data.valid));
    const req = httpTesting.expectOne(`${base}/bank-regex-rules/test`);
    expect(req.request.method).toBe('POST');
    req.flush(envelope({ valid: false, error: 'regex_invalid', error_detail: null, results: [] }));
    expect(valid).toBe(false);
  });

  it('pages the batches and their lines', () => {
    service.listBatches({ status: 'imported', page: 2, per_page: 20 }).subscribe();
    const batches = httpTesting.expectOne((r) => r.url === `${base}/bank-import-batches`);
    expect(batches.request.params.get('status')).toBe('imported');
    expect(batches.request.params.get('page')).toBe('2');
    batches.flush({
      ...envelope([]),
      meta: { current_page: 2, per_page: 20, total: 0, last_page: 1 },
    });

    service.listBatchLines('b1', { reconciliation_status: 'pending' }).subscribe();
    const lines = httpTesting.expectOne((r) => r.url === `${base}/bank-import-batches/b1/lines`);
    expect(lines.request.params.get('reconciliation_status')).toBe('pending');
    lines.flush({
      ...envelope([]),
      meta: { current_page: 1, per_page: 20, total: 0, last_page: 1 },
    });
  });

  describe('form data', () => {
    it('leaves out the optional parts that are empty', () => {
      const form = importFormData({ file, bank_account_id: 'acc-1' });
      expect(form.has('profile_id')).toBe(false);
      expect(form.has('parser_config')).toBe(false);
      expect(form.has('balance_tolerance')).toBe(false);
      expect(form.has('allow_balance_discrepancy')).toBe(false);
    });

    it('serialises the parser config and the tolerance', () => {
      const form = importFormData({
        file,
        bank_account_id: 'acc-1',
        parser_config: { header_row_index: 2 },
        balance_tolerance: '0.01',
      });
      expect(form.get('parser_config')).toBe('{"header_row_index":2}');
      expect(form.get('balance_tolerance')).toBe('0.01');
    });

    it('sends no reader settings to inspect when none are given', () => {
      expect(inspectFormData(file).has('parser_config')).toBe(false);
    });
  });
});
