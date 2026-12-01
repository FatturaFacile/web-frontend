import { HttpErrorResponse } from '@angular/common/http';
import { TestBed } from '@angular/core/testing';
import {
  BankImportApiService,
  BsiBatch,
  BsiCommitRequest,
  BsiPreview,
  BsiProfile,
  importFormData,
} from '@core';
import { of, throwError } from 'rxjs';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import {
  BankImportBatchesStore,
  BankImportProfilesStore,
  BankImportRulesStore,
  BankImportWizardStore,
} from './bank-import.stores';

const wrap = <T>(data: T) => of({ success: true, message: 'ok', data });
const problem = (code: string, status = 422, context: Record<string, unknown> = {}) =>
  throwError(() => new HttpErrorResponse({ status, error: { code, detail: 'detail', context } }));

const csv = () => new File(['a;b\n1;2'], 'statement.csv', { type: 'text/csv' });

const profile = (changes: Partial<BsiProfile> = {}): BsiProfile => ({
  id: 'p-1',
  bank_account_id: null,
  code: 'ZKB',
  name: 'ZKB',
  description: null,
  provider_type: 'bank',
  file_format: 'csv',
  is_system_preset: false,
  is_active: true,
  parser_config: { delimiter: ';', column_mappings: { booking_date: 'Date', amount: 'Amount' } },
  ...changes,
});

const preview = (changes: Partial<BsiPreview> = {}): BsiPreview => ({
  batch: {
    file_name: 'statement.csv',
    file_hash_sha256: 'x',
    file_format: 'csv',
    statement_number: null,
    account_iban: null,
    account_matches: true,
    currency: 'CHF',
    currency_matches: true,
    period_from: null,
    period_to: null,
  },
  balance: {
    status: 'verified',
    verified: true,
    opening_balance: '0.00',
    closing_balance: '10.00',
    calculated_closing_balance: '10.00',
    discrepancy: '0.00',
  },
  totals: {
    all: 2,
    ready: 2,
    duplicates: 0,
    direct_gl: 0,
    ignored: 0,
    matched_refs: 0,
    errors: 0,
    importable: 2,
  },
  warnings: [],
  lines: [],
  ...changes,
});

describe('BankImportWizardStore', () => {
  let api: Record<string, ReturnType<typeof vi.fn>>;
  let store: InstanceType<typeof BankImportWizardStore>;

  beforeEach(() => {
    api = {
      inspect: vi.fn(),
      preview: vi.fn().mockReturnValue(wrap(preview())),
      commit: vi.fn(),
    };
    TestBed.configureTestingModule({
      providers: [{ provide: BankImportApiService, useValue: api }],
    });
    store = TestBed.inject(BankImportWizardStore);
    store.reset();
  });

  describe('steps', () => {
    it('starts at the source and stays inside the four steps', () => {
      expect(store.step()).toBe(0);
      store.back();
      expect(store.step()).toBe(0);
      store.next();
      store.next();
      store.next();
      store.next();
      expect(store.step()).toBe(3);
      store.goTo(1);
      expect(store.step()).toBe(1);
      store.goTo(99);
      expect(store.step()).toBe(3);
    });

    it('is ready to leave the source once a valid file and an account are chosen', () => {
      expect(store.sourceReady()).toBe(false);
      store.setFile(csv());
      expect(store.sourceReady()).toBe(false);
      store.setBankAccount('acc-1');
      expect(store.sourceReady()).toBe(true);
      store.setFile(new File(['x'], 'statement.pdf'));
      expect(store.sourceReady()).toBe(false);
    });

    it('needs the column mapper for spreadsheets only', () => {
      store.setFile(csv());
      expect(store.isTabular()).toBe(true);
      store.setFile(new File(['x'], 'statement.mt940'));
      expect(store.isTabular()).toBe(false);
      expect(store.mappingMissing()).toEqual([]);
    });

    it('guesses the format from the file name and forgets the work of the previous file', () => {
      store.setFile(csv());
      store.setOverride({ line_number: 1, posting_mode: 'ignored' });
      expect(store.format()).toBe('csv');
      store.setFile(new File(['x'], 'statement.sta'));
      expect(store.format()).toBe('mt940');
      expect(store.overridesCount()).toBe(0);
      expect(store.preview()).toBeNull();
    });
  });

  describe('profile and reader settings', () => {
    it('uses the settings of the chosen profile until the user changes them', () => {
      store.setFile(csv());
      store.selectProfile(profile());
      expect(store.parserConfig()).toBeNull();
      expect(store.effectiveConfig().delimiter).toBe(';');
      store.patchConfig({ skip_footer_rows: 2 });
      expect(store.parserConfig()?.skip_footer_rows).toBe(2);
      expect(store.parserConfig()?.column_mappings).toEqual({
        booking_date: 'Date',
        amount: 'Amount',
      });
    });

    it('lists the statement fields that are still unmapped', () => {
      store.setFile(csv());
      store.patchConfig({ column_mappings: { booking_date: 'Date' } });
      expect(store.mappingMissing()).toEqual(['amount']);
    });

    it('inspects the file and starts the mapper from the suggestion when there is no profile', async () => {
      api['inspect'].mockReturnValue(
        wrap({
          format: 'csv',
          tabular: true,
          delimiter: ';',
          encoding: 'UTF-8',
          total_rows: 3,
          column_count: 2,
          rows: [['Date', 'Amount']],
          suggested: {
            header_row_index: 0,
            date_format: 'iso',
            column_mappings: { booking_date: 'Date', amount: 'Amount' },
          },
        }),
      );
      store.setFile(csv());
      const outcome = await store.runInspect();

      expect(outcome.ok).toBe(true);
      expect(store.inspect()?.total_rows).toBe(3);
      expect(store.parserConfig()?.column_mappings).toEqual({
        booking_date: 'Date',
        amount: 'Amount',
      });
      expect(store.mappingMissing()).toEqual([]);
    });

    it('auto-maps on request and keeps the mapping of a profile otherwise', async () => {
      api['inspect'].mockReturnValue(
        wrap({
          format: 'csv',
          tabular: true,
          delimiter: ';',
          encoding: 'UTF-8',
          total_rows: 1,
          column_count: 2,
          rows: [['Date', 'Amount']],
          suggested: {
            header_row_index: 2,
            date_format: null,
            column_mappings: { amount: 'Amount' },
          },
        }),
      );
      store.setFile(csv());
      store.selectProfile(profile());
      await store.runInspect();
      expect(store.parserConfig()).toBeNull();

      store.autoMap();
      expect(store.parserConfig()?.header_row_index).toBe(2);
      expect(store.parserConfig()?.column_mappings).toEqual({ amount: 'Amount' });
    });

    it('keeps the refusal of an unreadable file', async () => {
      api['inspect'].mockReturnValue(problem('csv_unreadable'));
      store.setFile(csv());
      const outcome = await store.runInspect();
      expect(outcome.ok).toBe(false);
      expect(store.problem()?.code).toBe('csv_unreadable');
      expect(store.inspect()).toBeNull();
      expect(store.inspectBusy()).toBe(false);
    });
  });

  describe('overrides', () => {
    beforeEach(() => {
      store.setFile(csv());
      store.setBankAccount('acc-1');
    });

    it('keeps one override per line and merges the changes', () => {
      store.setOverride({
        line_number: 4,
        posting_mode: 'direct_gl',
        target_gl_account_id: 'gl-1',
      });
      store.setOverride({ line_number: 4, remember: true });
      store.setOverride({ line_number: 2, posting_mode: 'ignored' });

      expect(store.overridesCount()).toBe(2);
      expect(store.overrides()[4]).toEqual({
        line_number: 4,
        posting_mode: 'direct_gl',
        target_gl_account_id: 'gl-1',
        remember: true,
      });
    });

    it('removes an override and all of them', () => {
      store.setOverride({ line_number: 4, posting_mode: 'ignored' });
      store.setOverride({ line_number: 5, posting_mode: 'ignored' });
      store.clearOverride(4);
      expect(Object.keys(store.overrides())).toEqual(['5']);
      store.clearOverrides();
      expect(store.overridesCount()).toBe(0);
    });

    it('sends the overrides ordered by line with the preview request', async () => {
      store.setOverride({ line_number: 9, posting_mode: 'ignored' });
      store.setOverride({ line_number: 3, posting_mode: 'ignored' });
      await store.runPreview();

      const request = api['preview'].mock.calls[0][0] as {
        overrides: { line_number: number }[];
        bank_account_id: string;
      };
      expect(request.bank_account_id).toBe('acc-1');
      expect(request.overrides.map((override) => override.line_number)).toEqual([3, 9]);
      expect(store.previewStale()).toBe(false);
    });

    it('marks the preview stale when something it depends on changes', async () => {
      await store.runPreview();
      expect(store.previewStale()).toBe(false);
      store.setOverride({ line_number: 1, posting_mode: 'ignored' });
      expect(store.previewStale()).toBe(true);
      await store.runPreview();
      store.patchConfig({ skip_footer_rows: 1 });
      expect(store.previewStale()).toBe(true);
    });
  });

  describe('preview and commit', () => {
    beforeEach(() => {
      store.setFile(csv());
      store.setBankAccount('acc-1');
    });

    it('sends the reader settings only when the user changed them', () => {
      store.selectProfile(profile());
      expect(store.previewRequest()?.parser_config).toBeNull();
      expect(store.previewRequest()?.profile_id).toBe('p-1');
      store.patchConfig({ delimiter: ',' });
      expect(store.previewRequest()?.parser_config?.delimiter).toBe(',');
    });

    it('does nothing without a file or an account', async () => {
      store.reset();
      expect((await store.runPreview()).ok).toBe(true);
      expect(api['preview']).not.toHaveBeenCalled();
      expect(store.commitRequest()).toBeNull();
    });

    it('keeps the preview and its importable count', async () => {
      await store.runPreview();
      expect(store.importable()).toBe(2);
      expect(store.preview()?.balance.status).toBe('verified');
    });

    it('keeps the refusal of a preview', async () => {
      api['preview'].mockReturnValue(problem('multiple_accounts_in_file'));
      const outcome = await store.runPreview();
      expect(outcome.code).toBe('multiple_accounts_in_file');
      expect(store.previewBusy()).toBe(false);
    });

    it('builds the commit body with the overrides and the confirmations', () => {
      store.setOverride({ line_number: 7, posting_mode: 'ignored' });
      store.setAllowBalanceDiscrepancy(true);
      store.setAllowAccountMismatch(true);
      store.setBalanceTolerance('0.05');

      const request = store.commitRequest();
      expect(request?.allow_balance_discrepancy).toBe(true);
      expect(request?.allow_account_mismatch).toBe(true);

      const form = importFormData(request as BsiCommitRequest);
      expect(form.get('bank_account_id')).toBe('acc-1');
      expect(form.get('overrides')).toBe(
        JSON.stringify([{ line_number: 7, posting_mode: 'ignored' }]),
      );
      expect(form.get('allow_balance_discrepancy')).toBe('1');
      expect(form.get('allow_account_mismatch')).toBe('1');
      expect(form.get('balance_tolerance')).toBe('0.05');
      expect((form.get('file') as File).name).toBe('statement.csv');
    });

    it('stores the imported batch', async () => {
      const batch = { id: 'b-1', status: 'imported', imported_lines_count: 2 } as BsiBatch;
      api['commit'].mockReturnValue(wrap(batch));
      const outcome = await store.commit();
      expect(outcome.ok).toBe(true);
      expect(store.committed()?.id).toBe('b-1');
      expect(store.commitBusy()).toBe(false);
    });

    it('keeps the refusal of the commit with its context', async () => {
      api['commit'].mockReturnValue(problem('balance_mismatch', 422, { discrepancy: '1.00' }));
      const outcome = await store.commit();
      expect(outcome.ok).toBe(false);
      expect(outcome.code).toBe('balance_mismatch');
      expect(outcome.context).toEqual({ discrepancy: '1.00' });
      expect(store.committed()).toBeNull();
    });

    it('starts over after a reset', () => {
      store.setOverride({ line_number: 1, posting_mode: 'ignored' });
      store.reset();
      expect(store.file()).toBeNull();
      expect(store.step()).toBe(0);
      expect(store.overridesCount()).toBe(0);
    });
  });
});

describe('BankImportRulesStore', () => {
  let api: Record<string, ReturnType<typeof vi.fn>>;
  let store: InstanceType<typeof BankImportRulesStore>;
  const rule = (id: string, priority: number) =>
    ({ id, priority, is_active: true, name: id }) as never;

  beforeEach(() => {
    api = {
      listRules: vi.fn().mockReturnValue(wrap([rule('b', 20), rule('a', 10)])),
      reorderRules: vi.fn().mockReturnValue(wrap([])),
      updateRule: vi.fn().mockReturnValue(wrap({})),
      deleteRule: vi.fn().mockReturnValue(wrap(null)),
    };
    TestBed.configureTestingModule({
      providers: [BankImportRulesStore, { provide: BankImportApiService, useValue: api }],
    });
    store = TestBed.inject(BankImportRulesStore);
  });

  it('lists the rules of a profile by priority, and the rules without a profile with `none`', async () => {
    await store.load('p-1');
    expect(api['listRules']).toHaveBeenCalledWith({ profile_id: 'p-1' });
    expect(store.rules().map((item) => item.id)).toEqual(['a', 'b']);

    await store.load(null);
    expect(api['listRules']).toHaveBeenLastCalledWith({ profile_id: 'none' });
  });

  it('restores the order when the API refuses the new one', async () => {
    await store.load('p-1');
    api['reorderRules'].mockReturnValue(problem('system_preset_readonly', 403));
    const outcome = await store.reorder(['b', 'a']);
    expect(outcome.code).toBe('system_preset_readonly');
    expect(store.rules().map((item) => item.id)).toEqual(['a', 'b']);
  });

  it('shows the new order at once and reloads it from the API', async () => {
    await store.load('p-1');
    api['listRules'].mockReturnValue(wrap([rule('b', 10), rule('a', 20)]));
    const outcome = await store.reorder(['b', 'a']);
    expect(outcome.ok).toBe(true);
    expect(api['reorderRules']).toHaveBeenCalledWith(['b', 'a']);
    expect(store.rules().map((item) => item.id)).toEqual(['b', 'a']);
  });

  it('enables and disables a rule', async () => {
    await store.load('p-1');
    const first = store.rules()[0];
    await store.toggle(first, false);
    expect(api['updateRule']).toHaveBeenCalledWith('a', { is_active: false });
    expect(store.rules()[0].is_active).toBe(false);
  });

  it('removes a deleted rule from the list', async () => {
    await store.load('p-1');
    await store.remove('a');
    expect(store.rules().map((item) => item.id)).toEqual(['b']);
  });
});

describe('BankImportProfilesStore', () => {
  let api: Record<string, ReturnType<typeof vi.fn>>;
  let store: InstanceType<typeof BankImportProfilesStore>;

  beforeEach(() => {
    api = {
      listProfiles: vi
        .fn()
        .mockReturnValue(
          wrap([profile({ id: 'a', is_system_preset: true }), profile({ id: 'b' })]),
        ),
      createProfile: vi.fn().mockReturnValue(wrap(profile({ id: 'c' }))),
      deleteProfile: vi.fn().mockReturnValue(wrap(null)),
      cloneProfile: vi.fn().mockReturnValue(wrap(profile({ id: 'd' }))),
    };
    TestBed.configureTestingModule({
      providers: [BankImportProfilesStore, { provide: BankImportApiService, useValue: api }],
    });
    store = TestBed.inject(BankImportProfilesStore);
  });

  it('separates the system presets from the profiles of the company', async () => {
    await store.load({ active: true });
    expect(api['listProfiles']).toHaveBeenCalledWith({ active: true });
    expect(store.presets().map((item) => item.id)).toEqual(['a']);
    expect(store.own().map((item) => item.id)).toEqual(['b']);
  });

  it('adds a created or cloned profile and drops a deleted one', async () => {
    await store.load();
    await store.save({
      code: 'C',
      name: 'C',
      provider_type: 'bank',
      file_format: 'csv',
      parser_config: {},
    });
    await store.clone('a');
    expect(store.profiles().map((item) => item.id)).toEqual(['a', 'b', 'c', 'd']);
    await store.remove('b');
    expect(store.profiles().map((item) => item.id)).toEqual(['a', 'c', 'd']);
  });

  it('keeps the refusal of a read only preset', async () => {
    api['deleteProfile'].mockReturnValue(problem('system_preset_readonly', 403));
    await store.load();
    const outcome = await store.remove('a');
    expect(outcome.code).toBe('system_preset_readonly');
    expect(store.profiles()).toHaveLength(2);
    expect(store.problem()?.code).toBe('system_preset_readonly');
  });
});

describe('BankImportBatchesStore', () => {
  const paged = <T>(data: T[], page = 1) =>
    of({
      success: true,
      message: 'ok',
      data,
      meta: { current_page: page, per_page: 20, total: 45, last_page: 3 },
    });
  let api: Record<string, ReturnType<typeof vi.fn>>;
  let store: InstanceType<typeof BankImportBatchesStore>;

  beforeEach(() => {
    api = {
      listBatches: vi.fn().mockReturnValue(paged([{ id: 'b1' }])),
      listBatchLines: vi.fn().mockReturnValue(paged([{ id: 'l1' }])),
    };
    TestBed.configureTestingModule({
      providers: [BankImportBatchesStore, { provide: BankImportApiService, useValue: api }],
    });
    store = TestBed.inject(BankImportBatchesStore);
  });

  it('goes back to the first page when a filter changes', async () => {
    await store.load({ page: 3 });
    await store.filter({ status: 'failed' });
    expect(api['listBatches']).toHaveBeenLastCalledWith({
      page: 1,
      per_page: 20,
      status: 'failed',
    });
    expect(store.meta()?.total).toBe(45);
  });

  it('loads the lines of the selected batch and clears them when it is closed', async () => {
    await store.select({ id: 'b1' } as BsiBatch);
    expect(api['listBatchLines']).toHaveBeenCalledWith('b1', { page: 1, per_page: 20 });
    expect(store.lines()).toHaveLength(1);

    await store.filterLines({ reconciliation_status: 'pending' });
    expect(api['listBatchLines']).toHaveBeenLastCalledWith('b1', {
      page: 1,
      per_page: 20,
      reconciliation_status: 'pending',
    });

    await store.select(null);
    expect(store.lines()).toEqual([]);
    expect(store.selected()).toBeNull();
  });
});
