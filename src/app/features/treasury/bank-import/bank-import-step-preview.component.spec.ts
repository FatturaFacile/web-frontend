import { HttpErrorResponse } from '@angular/common/http';
import { signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { en_US, provideNzI18n } from 'ng-zorro-antd/i18n';
import { provideNzIcons } from 'ng-zorro-antd/icon';
import { NzMessageService } from 'ng-zorro-antd/message';
import { of, throwError } from 'rxjs';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import {
  AccountingApiService,
  BankImportApiService,
  BsiBatch,
  BsiMeta,
  BsiPostingMode,
  BsiPreview,
  BsiPreviewLine,
  I18nService,
  TreasuryApiService,
} from '@core';
import { icons } from '../../../icons-provider';
import { BankImportWizardStore } from './bank-import.stores';
import { PreviewTab, RuleDraft } from './bank-import.util';
import { BankImportStepPreviewComponent } from './bank-import-step-preview.component';

interface PreviewComponentAccess {
  tab: ReturnType<typeof signal<PreviewTab>>;
  editing: ReturnType<typeof signal<BsiPreviewLine | null>>;
  draftMode: ReturnType<typeof signal<BsiPostingMode>>;
  draftGl: ReturnType<typeof signal<string | null>>;
  draftRemember: ReturnType<typeof signal<boolean>>;
  mismatchDialog: ReturnType<typeof signal<boolean>>;
  ruleDraft: ReturnType<typeof signal<RuleDraft | null>>;
  banner: () => ReturnType<typeof import('./bank-import.util').balanceBannerOf>;
  tabOptions: () => { value: PreviewTab; label: string }[];
  shown: () => BsiPreviewLine[];
  samples: () => ReturnType<typeof import('./bank-import.util').testSamplesOf>;
  overrideBlocked: () => boolean;
  canCommit: () => boolean;
  trackLine: (index: number, line: BsiPreviewLine) => number;
  statusColor: (status: BsiBatch['status']) => string;
  onTab: (value: string | number) => void;
  tone: (line: BsiPreviewLine) => string;
  num: (value: string | number | null) => number;
  importable: (line: BsiPreviewLine) => boolean;
  errorMessage: (error: { code: string; detail: string | null }) => string;
  warningMessage: (warning: { code: string; detail: string | null }) => string;
  balanceText: (kind: string) => string;
  refresh: () => void;
  clearOverrides: () => void;
  openOverride: (line: BsiPreviewLine) => void;
  applyOverride: () => Promise<void>;
  resetOverride: (line: BsiPreviewLine) => Promise<void>;
  createRuleFromLine: (line: BsiPreviewLine) => void;
  onRuleSaved: () => Promise<void>;
  confirm: () => Promise<void>;
  confirmMismatch: () => Promise<void>;
}

const wrap = <T>(data: T) => of({ success: true, message: 'ok', data });

const apiError = (code: string, status = 422) =>
  throwError(() => new HttpErrorResponse({ status, error: { code, detail: 'error', context: {} } }));

const makeCsvFile = (name = 'statement.csv'): File =>
  new File(['Date;Description;Amount\n2026-01-01;Coffee;-5.00'], name, { type: 'text/csv' });

const makeMeta = (): BsiMeta =>
  ({
    max_file_kb: 5120,
    regex: { max_pattern_length: 256, flags: 'i', max_samples: 500 },
    date_formats: ['auto', 'dd.MM.yyyy'],
    number_formats: [{ id: 'ch_apostrophe', decimal_separator: '.', thousands_separator: "'" }],
  }) as unknown as BsiMeta;

const makeLine = (overrides: Partial<BsiPreviewLine> = {}): BsiPreviewLine => ({
  line_number: 1,
  booking_date: '2026-01-10',
  value_date: '2026-01-10',
  amount: '150.00',
  currency: 'CHF',
  original_amount: null,
  original_currency: null,
  exchange_rate: null,
  fee_amount: null,
  description: 'Payment Invoice 2026-001',
  structured_remittance: null,
  external_tx_ref: 'TX-1',
  counterparty_name: 'ACME SA',
  counterparty_iban: 'CH9300762011623852957',
  deduplication_hash: 'hash-1',
  is_duplicate: false,
  errors: [],
  matched_rule_id: null,
  rule_matches: [],
  extracted_invoice_ref: null,
  extracted_qr_scor_ref: null,
  extracted_customer_code: null,
  classification: null,
  posting_mode: 'reconciliation_queue',
  target_gl_account_id: null,
  overridden: false,
  ...overrides,
});

const makePreview = (overrides: Partial<BsiPreview> = {}): BsiPreview => ({
  batch: {
    file_name: 'statement.csv',
    file_hash_sha256: 'abc123',
    file_format: 'csv',
    statement_number: 'ST-001',
    account_iban: 'CH9300762011623852957',
    account_matches: true,
    currency: 'CHF',
    currency_matches: true,
    period_from: '2026-01-01',
    period_to: '2026-01-31',
    ...overrides.batch,
  },
  balance: {
    status: 'verified',
    verified: true,
    opening_balance: '1000.00',
    closing_balance: '1150.00',
    calculated_closing_balance: '1150.00',
    discrepancy: null,
    ...overrides.balance,
  },
  totals: {
    all: 1,
    ready: 1,
    duplicates: 0,
    direct_gl: 0,
    ignored: 0,
    matched_refs: 0,
    errors: 0,
    importable: 1,
    ...overrides.totals,
  },
  warnings: overrides.warnings ?? [],
  lines: overrides.lines ?? [makeLine()],
});

const makeBatch = (overrides: Partial<BsiBatch> = {}): BsiBatch => ({
  id: 'batch-1',
  bank_account_id: 'acc-1',
  bank_account: { id: 'acc-1', bank_name: 'UBS', iban: 'CH9300762011623852957' },
  bank_import_profile_id: null,
  profile: null,
  bank_statement_id: 'stmt-1',
  file_name: 'statement.csv',
  file_hash_sha256: 'abc123',
  file_format: 'csv',
  statement_number: 'ST-001',
  period_from: '2026-01-01',
  period_to: '2026-01-31',
  opening_balance: '1000.00',
  closing_balance: '1150.00',
  calculated_closing_balance: '1150.00',
  balance_verified: true,
  balance_discrepancy: null,
  currency: 'CHF',
  total_lines: 5,
  imported_lines_count: 4,
  duplicate_lines_count: 1,
  error_lines_count: 0,
  status: 'imported',
  warnings: [],
  imported_by: 'user-1',
  imported_at: '2026-01-31T12:00:00Z',
  ...overrides,
});

describe('BankImportStepPreviewComponent', () => {
  let fixture: ComponentFixture<BankImportStepPreviewComponent>;
  let wizard: InstanceType<typeof BankImportWizardStore>;
  let bankImportApi: {
    getMeta: ReturnType<typeof vi.fn>;
    preview: ReturnType<typeof vi.fn>;
    commit: ReturnType<typeof vi.fn>;
  };
  let messageService: { success: ReturnType<typeof vi.fn>; error: ReturnType<typeof vi.fn> };
  let i18nService: {
    translate: ReturnType<typeof vi.fn>;
    currentLanguage: ReturnType<typeof signal<string>>;
  };

  const comp = (): PreviewComponentAccess =>
    fixture.componentInstance as unknown as PreviewComponentAccess;

  const root = (): HTMLElement => fixture.nativeElement as HTMLElement;

  const setupWizardReady = (): void => {
    wizard.setFile(makeCsvFile());
    wizard.setBankAccount('acc-1');
  };

  beforeEach(() => {
    bankImportApi = {
      getMeta: vi.fn().mockReturnValue(wrap(makeMeta())),
      preview: vi.fn().mockReturnValue(wrap(makePreview())),
      commit: vi.fn().mockReturnValue(wrap(makeBatch())),
    };
    messageService = {
      success: vi.fn(),
      error: vi.fn(),
    };
    i18nService = {
      translate: vi.fn((key: string) => key),
      currentLanguage: signal('en'),
    };

    TestBed.configureTestingModule({
      imports: [BankImportStepPreviewComponent],
      providers: [
        provideRouter([]),
        provideNzIcons(icons),
        provideNzI18n(en_US),
        { provide: BankImportApiService, useValue: bankImportApi },
        {
          provide: TreasuryApiService,
          useValue: {
            getBankAccounts: vi.fn().mockReturnValue(
              wrap([
                {
                  id: 'acc-1',
                  bank_name: 'UBS',
                  iban: 'CH9300762011623852957',
                  currency: 'CHF',
                },
              ]),
            ),
          },
        },
        {
          provide: AccountingApiService,
          useValue: {
            getAccounts: vi.fn().mockReturnValue(
              wrap([
                {
                  id: 'gl-1',
                  code: '6500',
                  name: 'Bank Fees',
                  is_active: true,
                },
              ]),
            ),
          },
        },
        { provide: NzMessageService, useValue: messageService },
        { provide: I18nService, useValue: i18nService },
      ],
    });

    wizard = TestBed.inject(BankImportWizardStore);
    wizard.reset();
    fixture = TestBed.createComponent(BankImportStepPreviewComponent);
  });

  describe('initialization', () => {
    it('loads lookup data and runs preview on init when no preview exists', async () => {
      setupWizardReady();
      fixture.detectChanges();
      await fixture.whenStable();
      fixture.detectChanges();

      expect(bankImportApi.getMeta).toHaveBeenCalledTimes(1);
      expect(bankImportApi.preview).toHaveBeenCalledTimes(1);
      expect(root().querySelector('[data-test="batch-info"]')).not.toBeNull();
    });

    it('skips runPreview on init when preview is already loaded and not stale', async () => {
      setupWizardReady();
      await wizard.runPreview();
      bankImportApi.preview.mockClear();

      fixture.detectChanges();
      await fixture.whenStable();

      expect(bankImportApi.preview).not.toHaveBeenCalled();
    });

    it('re-runs preview on init when preview is stale', async () => {
      setupWizardReady();
      await wizard.runPreview();
      wizard.markStale();
      bankImportApi.preview.mockClear();

      fixture.detectChanges();
      await fixture.whenStable();

      expect(bankImportApi.preview).toHaveBeenCalledTimes(1);
    });

    it('skips runPreview on init when batch is already committed and renders commit result', async () => {
      setupWizardReady();
      await wizard.commit();
      bankImportApi.preview.mockClear();

      fixture.detectChanges();
      await fixture.whenStable();
      fixture.detectChanges();

      expect(bankImportApi.preview).not.toHaveBeenCalled();
      expect(root().querySelector('[data-test="commit-result"]')).not.toBeNull();
      expect(root().querySelector('[data-test="link-reconciliation"]')).not.toBeNull();
      expect(root().querySelector('[data-test="link-batch"]')).not.toBeNull();

      const resetSpy = vi.spyOn(wizard, 'reset');
      root().querySelector<HTMLButtonElement>('[data-test="new-import"]')?.click();
      expect(resetSpy).toHaveBeenCalledTimes(1);
    });

    it('renders empty preview hint when preview is null and neither busy nor errored', () => {
      fixture.detectChanges();
      expect(root().textContent).toContain('BANK_IMPORT.EMPTY.PREVIEW');
    });
  });

  describe('balance banner, batch metadata, warnings, and stale state', () => {
    it('renders verified balance banner and verified tag', async () => {
      setupWizardReady();
      fixture.detectChanges();
      await fixture.whenStable();
      fixture.detectChanges();

      const bannerEl = root().querySelector('[data-test="balance-banner"]');
      expect(bannerEl?.getAttribute('data-state')).toBe('verified');
      expect(root().querySelector('[data-test="balance-verified"]')).not.toBeNull();
      expect(root().querySelector('[data-test="allow-discrepancy"]')).toBeNull();
    });

    it('renders mismatch balance banner and allows confirming discrepancy', async () => {
      bankImportApi.preview.mockReturnValue(
        wrap(
          makePreview({
            balance: {
              status: 'mismatch',
              verified: false,
              opening_balance: '1000.00',
              closing_balance: '1200.00',
              calculated_closing_balance: '1150.00',
              discrepancy: '50.00',
            },
          }),
        ),
      );
      setupWizardReady();
      fixture.detectChanges();
      await fixture.whenStable();
      fixture.detectChanges();

      expect(root().querySelector('[data-test="balance-banner"]')?.getAttribute('data-state')).toBe(
        'mismatch',
      );
      expect(root().querySelector('[data-test="allow-discrepancy"]')).not.toBeNull();
      expect(comp().canCommit()).toBe(false);

      wizard.setAllowBalanceDiscrepancy(true);
      fixture.detectChanges();
      expect(comp().canCommit()).toBe(true);
    });

    it('handles mismatch with null discrepancy and null balance fields in balanceText', async () => {
      expect(comp().balanceText('verified')).toBe('');

      bankImportApi.preview.mockReturnValue(
        wrap(
          makePreview({
            batch: {
              file_name: 'raw.csv',
              file_hash_sha256: 'hash',
              file_format: 'csv',
              statement_number: null,
              account_iban: null,
              account_matches: false,
              currency: null,
              currency_matches: false,
              period_from: null,
              period_to: null,
            },
            balance: {
              status: 'mismatch',
              verified: false,
              opening_balance: null,
              closing_balance: null,
              calculated_closing_balance: null,
              discrepancy: null,
            },
            warnings: [{ code: 'unknown_warning', detail: 'Custom warning detail' }],
          }),
        ),
      );
      setupWizardReady();
      fixture.detectChanges();
      await fixture.whenStable();
      fixture.detectChanges();

      expect(root().querySelector('[data-test="account-mismatch"]')).not.toBeNull();
      expect(root().querySelector('[data-test="currency-mismatch"]')).not.toBeNull();
      expect(root().querySelectorAll('[data-test="warning"]').length).toBe(1);
      expect(comp().balanceText('mismatch')).toBe('BANK_IMPORT.HINT.BALANCE_MISMATCH');
      expect(i18nService.translate).toHaveBeenCalledWith('BANK_IMPORT.HINT.BALANCE_MISMATCH', {
        opening: '',
        closing: '',
        calculated: '',
        discrepancy: '',
      });
    });

    it('renders stale alert when preview becomes stale and refreshes on click', async () => {
      setupWizardReady();
      fixture.detectChanges();
      await fixture.whenStable();
      fixture.detectChanges();

      wizard.markStale();
      fixture.detectChanges();

      expect(root().querySelector('[data-test="stale"]')).not.toBeNull();
      expect(comp().canCommit()).toBe(false);

      bankImportApi.preview.mockClear();
      root().querySelector<HTMLButtonElement>('[data-test="refresh"]')?.click();
      await fixture.whenStable();
      expect(bankImportApi.preview).toHaveBeenCalledTimes(1);
    });

    it('renders clear-overrides button when overrides exist and clears them on click', async () => {
      setupWizardReady();
      fixture.detectChanges();
      await fixture.whenStable();
      fixture.detectChanges();

      expect(root().querySelector('[data-test="clear-overrides"]')).toBeNull();

      wizard.setOverride({ line_number: 1, posting_mode: 'ignored' });
      fixture.detectChanges();

      const clearBtn = root().querySelector<HTMLButtonElement>('[data-test="clear-overrides"]');
      expect(clearBtn).not.toBeNull();

      bankImportApi.preview.mockClear();
      clearBtn?.click();
      await fixture.whenStable();

      expect(wizard.overridesCount()).toBe(0);
      expect(bankImportApi.preview).toHaveBeenCalledTimes(1);
    });
  });

  describe('tabs, helpers, and grid rendering', () => {
    it('filters lines across tabs and falls back to all for unknown tab values', async () => {
      const lines: BsiPreviewLine[] = [
        makeLine({ line_number: 1, posting_mode: 'reconciliation_queue', amount: '100.00' }),
        makeLine({
          line_number: 2,
          is_duplicate: true,
          amount: '-25.50',
          fee_amount: '1.50',
          posting_mode: 'ignored',
        }),
        makeLine({
          line_number: 3,
          posting_mode: 'direct_gl',
          target_gl_account_id: 'gl-1',
          overridden: true,
          extracted_invoice_ref: 'INV-1',
          extracted_qr_scor_ref: 'RF18539007547034',
          extracted_customer_code: 'CUST-1',
          rule_matches: [
            {
              rule_id: 'r-1',
              name: 'Fee Rule',
              action_type: 'extract_bank_fee',
              matched_text: 'FEE',
              extracted: null,
            },
          ],
        }),
        makeLine({
          line_number: 4,
          amount: null,
          errors: [{ code: 'invalid_date', detail: 'bad date' }],
        }),
      ];
      bankImportApi.preview.mockReturnValue(
        wrap(
          makePreview({
            totals: {
              all: 4,
              ready: 2,
              duplicates: 1,
              direct_gl: 1,
              ignored: 1,
              matched_refs: 1,
              errors: 1,
              importable: 2,
            },
            lines,
          }),
        ),
      );
      setupWizardReady();
      fixture.detectChanges();
      await fixture.whenStable();
      fixture.detectChanges();

      expect(comp().tabOptions().length).toBe(6);
      expect(comp().shown().length).toBe(4);

      comp().onTab('duplicates');
      expect(comp().tab()).toBe('duplicates');
      expect(comp().shown().map((l) => l.line_number)).toEqual([2]);

      comp().onTab('errors');
      expect(comp().shown().map((l) => l.line_number)).toEqual([4]);

      comp().onTab('nonexistent');
      expect(comp().tab()).toBe('all');
      expect(comp().shown().length).toBe(4);

      expect(comp().trackLine(0, lines[2])).toBe(3);
      expect(comp().tone(lines[0])).toBe('positive');
      expect(comp().tone(lines[1])).toBe('negative');
      expect(comp().num('12.34')).toBe(12.34);
      expect(comp().importable(lines[0])).toBe(true);
      expect(comp().importable(lines[1])).toBe(false);
      expect(comp().importable(lines[3])).toBe(false);
      expect(comp().errorMessage({ code: 'invalid_date', detail: 'bad date' })).toBeTruthy();
      expect(comp().warningMessage({ code: 'w1', detail: 'warn' })).toBeTruthy();
      expect(comp().statusColor('imported')).toBeTruthy();
    });

    it('renders empty lines message when shown() is empty', async () => {
      bankImportApi.preview.mockReturnValue(
        wrap(
          makePreview({
            totals: {
              all: 0,
              ready: 0,
              duplicates: 0,
              direct_gl: 0,
              ignored: 0,
              matched_refs: 0,
              errors: 0,
              importable: 0,
            },
            lines: [],
          }),
        ),
      );
      setupWizardReady();
      fixture.detectChanges();
      await fixture.whenStable();
      fixture.detectChanges();

      expect(root().querySelector('[data-test="no-lines"]')).not.toBeNull();
      expect(comp().canCommit()).toBe(false);
    });
  });

  describe('override modal and rule creation', () => {
    beforeEach(async () => {
      setupWizardReady();
      fixture.detectChanges();
      await fixture.whenStable();
      fixture.detectChanges();
    });

    it('opens override modal, validates overrideBlocked, and applies direct_gl override', async () => {
      const line = makeLine({ line_number: 1, posting_mode: 'reconciliation_queue' });
      expect(comp().overrideBlocked()).toBe(true);

      comp().openOverride(line);
      expect(comp().editing()).toEqual(line);
      expect(comp().draftMode()).toBe('reconciliation_queue');
      expect(comp().overrideBlocked()).toBe(false);

      comp().draftMode.set('direct_gl');
      comp().draftGl.set(null);
      expect(comp().overrideBlocked()).toBe(true);

      comp().draftGl.set('gl-1');
      comp().draftRemember.set(true);
      expect(comp().overrideBlocked()).toBe(false);

      bankImportApi.preview.mockClear();
      await comp().applyOverride();

      expect(comp().editing()).toBeNull();
      expect(wizard.overrides()[1]).toEqual({
        line_number: 1,
        posting_mode: 'direct_gl',
        target_gl_account_id: 'gl-1',
        remember: true,
      });
      expect(bankImportApi.preview).toHaveBeenCalledTimes(1);
    });

    it('opens override prefilled from existing override and clears target_gl_account_id for non-direct_gl', async () => {
      const line = makeLine({ line_number: 1, posting_mode: 'direct_gl', target_gl_account_id: 'gl-1' });
      wizard.setOverride({
        line_number: 1,
        posting_mode: 'ignored',
        target_gl_account_id: 'gl-1',
        remember: true,
      });

      comp().openOverride(line);
      expect(comp().draftMode()).toBe('ignored');
      expect(comp().draftGl()).toBe('gl-1');
      expect(comp().draftRemember()).toBe(true);

      await comp().applyOverride();
      expect(wizard.overrides()[1]).toEqual({
        line_number: 1,
        posting_mode: 'ignored',
        target_gl_account_id: null,
        remember: true,
      });
    });

    it('returns early in applyOverride when editing() is null', async () => {
      bankImportApi.preview.mockClear();
      await comp().applyOverride();
      expect(bankImportApi.preview).not.toHaveBeenCalled();
    });

    it('resets an existing override and refreshes preview', async () => {
      const line = makeLine({ line_number: 1 });
      wizard.setOverride({ line_number: 1, posting_mode: 'ignored' });
      comp().openOverride(line);

      bankImportApi.preview.mockClear();
      await comp().resetOverride(line);

      expect(comp().editing()).toBeNull();
      expect(wizard.overrides()[1]).toBeUndefined();
      expect(bankImportApi.preview).toHaveBeenCalledTimes(1);
    });

    it('creates a rule draft from a line and refreshes preview on rule saved', async () => {
      const line = makeLine({ line_number: 1, description: 'SWISSCOM AG' });
      comp().openOverride(line);
      comp().createRuleFromLine(line);

      expect(comp().editing()).toBeNull();
      expect(comp().ruleDraft()).not.toBeNull();
      expect(comp().samples().length).toBe(1);

      bankImportApi.preview.mockClear();
      await comp().onRuleSaved();

      expect(comp().ruleDraft()).toBeNull();
      expect(messageService.success).toHaveBeenCalledWith('BANK_IMPORT.MSG.rule_saved');
      expect(bankImportApi.preview).toHaveBeenCalledTimes(1);
    });
  });

  describe('commit and mismatch confirmation', () => {
    it('commits directly when account and currency match and shows success toast', async () => {
      setupWizardReady();
      fixture.detectChanges();
      await fixture.whenStable();
      fixture.detectChanges();

      await comp().confirm();

      expect(comp().mismatchDialog()).toBe(false);
      expect(bankImportApi.commit).toHaveBeenCalledTimes(1);
      expect(messageService.success).toHaveBeenCalledWith('BANK_IMPORT.MSG.imported');
    });

    it('opens mismatch dialog when account_matches is false and commits after confirmMismatch', async () => {
      bankImportApi.preview.mockReturnValue(
        wrap(
          makePreview({
            batch: {
              file_name: 'statement.csv',
              file_hash_sha256: 'abc',
              file_format: 'csv',
              statement_number: null,
              account_iban: 'CH00OTHER',
              account_matches: false,
              currency: 'CHF',
              currency_matches: true,
              period_from: null,
              period_to: null,
            },
          }),
        ),
      );
      setupWizardReady();
      fixture.detectChanges();
      await fixture.whenStable();
      fixture.detectChanges();

      await comp().confirm();
      expect(comp().mismatchDialog()).toBe(true);
      expect(bankImportApi.commit).not.toHaveBeenCalled();

      await comp().confirmMismatch();
      expect(comp().mismatchDialog()).toBe(false);
      expect(wizard.allowAccountMismatch()).toBe(true);
      expect(bankImportApi.commit).toHaveBeenCalledTimes(1);
      expect(messageService.success).toHaveBeenCalledWith('BANK_IMPORT.MSG.imported');
    });

    it('opens mismatch dialog when currency_matches is false', async () => {
      bankImportApi.preview.mockReturnValue(
        wrap(
          makePreview({
            batch: {
              file_name: 'statement.csv',
              file_hash_sha256: 'abc',
              file_format: 'csv',
              statement_number: null,
              account_iban: 'CH9300762011623852957',
              account_matches: true,
              currency: 'EUR',
              currency_matches: false,
              period_from: null,
              period_to: null,
            },
          }),
        ),
      );
      setupWizardReady();
      fixture.detectChanges();
      await fixture.whenStable();
      fixture.detectChanges();

      await comp().confirm();
      expect(comp().mismatchDialog()).toBe(true);
      expect(bankImportApi.commit).not.toHaveBeenCalled();
    });

    it('does not show success toast when commit fails', async () => {
      bankImportApi.commit.mockReturnValue(apiError('commit_failed'));
      setupWizardReady();
      fixture.detectChanges();
      await fixture.whenStable();
      fixture.detectChanges();

      await comp().confirm();

      expect(bankImportApi.commit).toHaveBeenCalledTimes(1);
      expect(messageService.success).not.toHaveBeenCalled();
      expect(wizard.problem()?.code).toBe('commit_failed');
    });
  });
});
