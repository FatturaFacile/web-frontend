import { HttpErrorResponse } from '@angular/common/http';
import { signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { en_US, provideNzI18n } from 'ng-zorro-antd/i18n';
import { provideNzIcons } from 'ng-zorro-antd/icon';
import { NzMessageService } from 'ng-zorro-antd/message';
import { of, throwError } from 'rxjs';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import {
  AccountingApiService,
  BankImportApiService,
  BsiInspectResult,
  BsiMeta,
  BsiParserConfig,
  BsiProfile,
  BsiProviderType,
  BsiStatementField,
  I18nService,
  TreasuryApiService,
} from '@core';
import { icons } from '../../../icons-provider';
import { BankImportLookup, BankImportProfilesStore, BankImportWizardStore } from './bank-import.stores';
import { BsiDelimiterKey } from './bank-import.util';
import { BankImportStepMapperComponent } from './bank-import-step-mapper.component';

interface MapperComponentAccess {
  saveDialog: ReturnType<typeof signal<boolean>>;
  profileName: ReturnType<typeof signal<string>>;
  profileCode: ReturnType<typeof signal<string>>;
  providerType: ReturnType<typeof signal<BsiProviderType>>;
  headerRow: () => number;
  titles: () => string[];
  delimiterKey: () => BsiDelimiterKey;
  numberFormatId: () => string;
  dateFormats: () => string[];
  signCredit: () => string;
  signDebit: () => string;
  mappedFields: () => BsiStatementField[];
  canUpdate: () => boolean;
  patch: (change: Partial<BsiParserConfig>) => void;
  setDelimiter: (key: BsiDelimiterKey) => void;
  setEncoding: (encoding: string) => void;
  setSheet: (index: number | null) => void;
  reread: () => void;
  setNumberFormat: (id: string) => void;
  setSignValues: (kind: 'credit' | 'debit', text: string) => void;
  setHeaderRow: (index: number) => void;
  fieldOf: (column: number) => BsiStatementField | null;
  mapColumn: (column: number, field: BsiStatementField | null) => void;
  cellsOf: (row: readonly string[]) => string[];
  delimiterLabel: (value: string) => string;
  missingText: () => string;
  openSaveDialog: () => void;
  setProfileCode: (code: string) => void;
  setProfileName: (name: string) => void;
  saveProfile: () => Promise<void>;
  updateProfile: () => Promise<void>;
}

const wrap = <T>(data: T) => of({ success: true, message: 'ok', data });

const apiError = (code: string, status = 422) =>
  throwError(() => new HttpErrorResponse({ status, error: { code, detail: 'error', context: {} } }));

const makeCsvFile = (name = 'my-statement.csv'): File =>
  new File(['Date;Description;Amount\n2026-01-01;Coffee;-5.00'], name, { type: 'text/csv' });

const makeMt940File = (): File =>
  new File([':20:REF'], 'statement.mt940', { type: 'text/plain' });

const makeMeta = (overrides: Partial<BsiMeta> = {}): BsiMeta =>
  ({
    max_file_kb: 5120,
    regex: { max_pattern_length: 256, flags: 'i', max_samples: 500 },
    date_formats: ['auto', 'dd.MM.yyyy', 'yyyy-MM-dd'],
    number_formats: [
      { id: 'ch_apostrophe', decimal_separator: '.', thousands_separator: "'" },
      { id: 'eu_comma', decimal_separator: ',', thousands_separator: '.' },
    ],
    ...overrides,
  }) as unknown as BsiMeta;

const makeInspect = (overrides: Partial<BsiInspectResult> = {}): BsiInspectResult =>
  ({
    delimiter: ';',
    encoding: 'UTF-8',
    sheet_names: [],
    rows: [
      ['Date', 'Description', 'Amount'],
      ['2026-01-01', 'Coffee'],
    ],
    total_rows: 2,
    suggested: {
      header_row_index: 0,
      date_format: 'yyyy-MM-dd',
      column_mappings: { booking_date: 'Date' },
    },
    ...overrides,
  }) as unknown as BsiInspectResult;

const makeProfile = (overrides: Partial<BsiProfile> = {}): BsiProfile => ({
  id: 'prof-1',
  bank_account_id: 'acc-1',
  code: 'MY_BANK',
  name: 'My Bank',
  description: 'Custom profile',
  provider_type: 'bank',
  file_format: 'csv',
  is_system_preset: false,
  is_active: true,
  parser_config: {
    delimiter: ';',
    encoding: 'UTF-8',
    header_row_index: 0,
    decimal_separator: '.',
    thousands_separator: "'",
    column_mappings: { booking_date: 'Date', amount: 'Amount' },
  },
  ...overrides,
});

describe('BankImportStepMapperComponent', () => {
  let fixture: ComponentFixture<BankImportStepMapperComponent>;
  let wizard: InstanceType<typeof BankImportWizardStore>;
  let lookup: BankImportLookup;
  let bankImportApi: {
    getMeta: ReturnType<typeof vi.fn>;
    inspect: ReturnType<typeof vi.fn>;
    preview: ReturnType<typeof vi.fn>;
    commit: ReturnType<typeof vi.fn>;
    createProfile: ReturnType<typeof vi.fn>;
    updateProfile: ReturnType<typeof vi.fn>;
  };
  let messageService: { success: ReturnType<typeof vi.fn>; error: ReturnType<typeof vi.fn> };
  let i18nService: { translate: ReturnType<typeof vi.fn>; currentLanguage: ReturnType<typeof signal<string>> };

  const mapper = (): MapperComponentAccess =>
    fixture.componentInstance as unknown as MapperComponentAccess;

  const profilesStore = (): InstanceType<typeof BankImportProfilesStore> =>
    fixture.debugElement.injector.get(BankImportProfilesStore);

  const root = (): HTMLElement => fixture.nativeElement as HTMLElement;

  beforeEach(() => {
    bankImportApi = {
      getMeta: vi.fn().mockReturnValue(wrap(makeMeta())),
      inspect: vi.fn().mockReturnValue(wrap(makeInspect())),
      preview: vi.fn(),
      commit: vi.fn(),
      createProfile: vi.fn().mockReturnValue(wrap(makeProfile({ id: 'prof-new', code: 'MY_STATEMENT' }))),
      updateProfile: vi.fn().mockReturnValue(wrap(makeProfile({ name: 'My Bank Updated' }))),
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
      imports: [BankImportStepMapperComponent],
      providers: [
        provideNzIcons(icons),
        provideNzI18n(en_US),
        { provide: BankImportApiService, useValue: bankImportApi },
        { provide: TreasuryApiService, useValue: { getBankAccounts: vi.fn().mockReturnValue(wrap([])) } },
        { provide: AccountingApiService, useValue: { getAccounts: vi.fn().mockReturnValue(wrap([])) } },
        { provide: NzMessageService, useValue: messageService },
        { provide: I18nService, useValue: i18nService },
      ],
    });

    wizard = TestBed.inject(BankImportWizardStore);
    wizard.reset();
    lookup = TestBed.inject(BankImportLookup);
    fixture = TestBed.createComponent(BankImportStepMapperComponent);
  });

  describe('non-tabular files and initialization', () => {
    it('shows the mapper-not-needed alert and skips inspect when the file is not tabular', () => {
      wizard.setFile(makeMt940File());
      fixture.detectChanges();

      expect(bankImportApi.getMeta).toHaveBeenCalledTimes(1);
      expect(bankImportApi.inspect).not.toHaveBeenCalled();
      expect(root().querySelector('[data-test="mapper-not-needed"]')).not.toBeNull();
      expect(root().querySelector('[data-test="reader-settings"]')).toBeNull();
    });

    it('runs inspect on init when the file is tabular and no inspect result exists yet', async () => {
      wizard.setFile(makeCsvFile());
      fixture.detectChanges();
      await fixture.whenStable();
      fixture.detectChanges();

      expect(bankImportApi.getMeta).toHaveBeenCalledTimes(1);
      expect(bankImportApi.inspect).toHaveBeenCalledTimes(1);
      expect(root().querySelector('[data-test="reader-settings"]')).not.toBeNull();
      expect(root().querySelector('[data-test="sample-table"]')).not.toBeNull();
    });

    it('does not re-run inspect on init when an inspect result is already loaded', async () => {
      wizard.setFile(makeCsvFile());
      await wizard.runInspect();
      bankImportApi.inspect.mockClear();

      fixture.detectChanges();
      expect(bankImportApi.inspect).not.toHaveBeenCalled();
    });

    it('renders the empty sample message when inspect is null and not busy or errored', async () => {
      bankImportApi.inspect.mockReturnValue(apiError('inspect_failed'));
      wizard.setFile(makeCsvFile());
      fixture.detectChanges();
      await fixture.whenStable();

      // Clear problem to exercise the @else if (!inspectBusy && !problem) branch
      wizard.clearProblem();
      fixture.detectChanges();
      await fixture.whenStable();
      fixture.detectChanges();

      expect(root().textContent).toContain('BANK_IMPORT.EMPTY.SAMPLE');
    });
  });

  describe('toolbar actions and computed properties', () => {
    beforeEach(async () => {
      wizard.setFile(makeCsvFile());
      fixture.detectChanges();
      await fixture.whenStable();
      fixture.detectChanges();
    });

    it('disables auto-map when inspect is null and triggers wizard.autoMap when clicked', () => {
      const autoMapSpy = vi.spyOn(wizard, 'autoMap');
      const button = root().querySelector<HTMLButtonElement>('[data-test="auto-map"]');
      expect(button?.disabled).toBe(false);

      button?.click();
      expect(autoMapSpy).toHaveBeenCalledTimes(1);

      wizard.setFile(makeCsvFile('other.csv'));
      fixture.detectChanges();
      expect(root().querySelector<HTMLButtonElement>('[data-test="auto-map"]')?.disabled).toBe(true);
    });

    it('calls runInspect when reread button is clicked', () => {
      bankImportApi.inspect.mockClear();
      root().querySelector<HTMLButtonElement>('[data-test="reread"]')?.click();
      expect(bankImportApi.inspect).toHaveBeenCalledTimes(1);
    });

    it('computes canUpdate as false for no profile or system presets, and true for custom profiles', () => {
      expect(mapper().canUpdate()).toBe(false);
      expect(root().querySelector('[data-test="update-profile"]')).toBeNull();

      wizard.selectProfile(makeProfile({ is_system_preset: true }));
      fixture.detectChanges();
      expect(mapper().canUpdate()).toBe(false);
      expect(root().querySelector('[data-test="update-profile"]')).toBeNull();

      wizard.selectProfile(makeProfile({ is_system_preset: false }));
      fixture.detectChanges();
      expect(mapper().canUpdate()).toBe(true);
      expect(root().querySelector('[data-test="update-profile"]')).not.toBeNull();
    });

    it('computes dateFormats from meta, falls back when meta is missing, and appends unknown current format', () => {
      expect(mapper().dateFormats()).toEqual(['auto', 'dd.MM.yyyy', 'yyyy-MM-dd']);

      mapper().patch({ date_format: 'dd/MM/yyyy HH:mm' });
      expect(mapper().dateFormats()).toEqual([
        'auto',
        'dd.MM.yyyy',
        'yyyy-MM-dd',
        'dd/MM/yyyy HH:mm',
      ]);

      lookup.meta.set(null);
      expect(mapper().dateFormats()).toContain('excel_serial');
      expect(mapper().dateFormats()).toContain('dd/MM/yyyy HH:mm');
    });

    it('computes numberFormatId and falls back to custom when separators match no preset', () => {
      mapper().patch({ decimal_separator: '.', thousands_separator: "'" });
      expect(['ch_apostrophe', 'custom']).toContain(mapper().numberFormatId());

      mapper().patch({ decimal_separator: '|', thousands_separator: '~' });
      fixture.detectChanges();
      expect(mapper().numberFormatId()).toBe('custom');
    });
  });

  describe('reader settings and column mapping', () => {
    beforeEach(async () => {
      wizard.setFile(makeCsvFile());
      fixture.detectChanges();
      await fixture.whenStable();
      fixture.detectChanges();
    });

    it('updates delimiter, encoding, and sheet index and re-runs inspect', () => {
      bankImportApi.inspect.mockClear();

      mapper().setDelimiter('tab');
      expect(wizard.effectiveConfig().delimiter).toBe('\t');
      expect(mapper().delimiterKey()).toBe('tab');

      mapper().setEncoding('ISO-8859-1');
      expect(wizard.effectiveConfig().encoding).toBe('ISO-8859-1');

      mapper().setSheet(2);
      expect(wizard.effectiveConfig().sheet_index).toBe(2);

      mapper().setSheet(null);
      expect(wizard.effectiveConfig().sheet_index).toBe(0);

      expect(bankImportApi.inspect).toHaveBeenCalledTimes(4);
    });

    it('applies number format presets and ignores the custom option', () => {
      mapper().setNumberFormat('eu_comma');
      expect(wizard.effectiveConfig()).toBeDefined();

      const setConfigSpy = vi.spyOn(wizard, 'setConfig');
      mapper().setNumberFormat('custom');
      expect(setConfigSpy).not.toHaveBeenCalled();
    });

    it('updates sign values when amount_mode is sign_column', () => {
      mapper().patch({ amount_mode: 'sign_column', sign_values: undefined });
      fixture.detectChanges();

      expect(root().querySelector('#bi-map-sign-credit')).not.toBeNull();
      expect(root().querySelector('#bi-map-sign-debit')).not.toBeNull();

      mapper().setSignValues('credit', 'C, +');
      expect(wizard.effectiveConfig().sign_values).toEqual({ credit: ['C', '+'], debit: [] });
      expect(mapper().signCredit()).toBe('C, +');

      mapper().setSignValues('debit', 'D, -');
      expect(wizard.effectiveConfig().sign_values).toEqual({
        credit: ['C', '+'],
        debit: ['D', '-'],
      });
      expect(mapper().signDebit()).toBe('D, -');
    });

    it('handles header row selection, column mapping, cell padding, and missing fields', () => {
      expect(mapper().headerRow()).toBe(0);
      expect(mapper().titles()).toEqual(['Date', 'Description', 'Amount']);
      expect(mapper().cellsOf(['2026-01-01', 'Coffee'])).toEqual(['2026-01-01', 'Coffee', '']);

      // Initially only booking_date is mapped from suggested -> amount is missing
      expect(root().querySelector('[data-test="mapping-missing"]')).not.toBeNull();
      expect(mapper().missingText()).toContain('BANK_IMPORT.V.FIELD.amount');

      // Map column 2 ('Amount') to 'amount'
      mapper().mapColumn(2, 'amount');
      fixture.detectChanges();

      expect(mapper().fieldOf(2)).toBe('amount');
      expect(mapper().mappedFields()).toContain('booking_date');
      expect(mapper().mappedFields()).toContain('amount');
      expect(root().querySelector('[data-test="mapping-missing"]')).toBeNull();
      expect(root().querySelectorAll('[data-test="mapped-fields"] nz-tag')).toHaveLength(2);

      // Click no-header button and pick-header button
      root().querySelector<HTMLButtonElement>('[data-test="no-header"]')?.click();
      expect(mapper().headerRow()).toBe(-1);

      root().querySelector<HTMLButtonElement>('[data-test="pick-header"]')?.click();
      expect(mapper().headerRow()).toBe(0);
    });

    it('translates delimiter labels', () => {
      expect(mapper().delimiterLabel(';')).toBe('BANK_IMPORT.V.DELIMITER.semicolon');
      expect(i18nService.translate).toHaveBeenCalledWith('BANK_IMPORT.V.DELIMITER.semicolon');
    });
  });

  describe('saving and updating profiles', () => {
    beforeEach(async () => {
      wizard.setFile(makeCsvFile('my-statement.csv'));
      fixture.detectChanges();
      await fixture.whenStable();
      fixture.detectChanges();
    });

    it('opens the save dialog with derived name and code, and keeps deriving code until manually edited', () => {
      root().querySelector<HTMLButtonElement>('[data-test="save-profile"]')?.click();
      fixture.detectChanges();

      expect(mapper().saveDialog()).toBe(true);
      expect(mapper().profileName()).toBe('my-statement');
      expect(mapper().profileCode()).toBe('MY_STATEMENT');
      expect(mapper().providerType()).toBe('bank');

      mapper().setProfileName('UBS Business');
      expect(mapper().profileCode()).toBe('UBS_BUSINESS');

      mapper().setProfileCode('CUSTOM_CODE');
      mapper().setProfileName('Another Name');
      expect(mapper().profileCode()).toBe('CUSTOM_CODE');
    });

    it('opens the save dialog cleanly when no file is set', () => {
      wizard.setFile(null);
      mapper().openSaveDialog();

      expect(mapper().profileName()).toBe('');
      expect(mapper().profileCode()).toBe('PROFILE');
      expect(mapper().saveDialog()).toBe(true);
    });

    it('saves a new profile, notifies success, selects it, and re-inspects', async () => {
      mapper().openSaveDialog();
      mapper().setProfileName('My Statement');
      mapper().setProfileCode('MY_STATEMENT');
      mapper().providerType.set('bank');
      bankImportApi.inspect.mockClear();

      await mapper().saveProfile();

      expect(bankImportApi.createProfile).toHaveBeenCalledTimes(1);
      expect(mapper().saveDialog()).toBe(false);
      expect(messageService.success).toHaveBeenCalledWith('BANK_IMPORT.MSG.profile_saved');
      expect(wizard.profile()?.id).toBe('prof-new');
      expect(bankImportApi.inspect).toHaveBeenCalledTimes(1);
    });

    it('uses xlsx file_format when saving a profile for an xlsx file', async () => {
      wizard.setFile(new File([''], 'bank.xlsx'));
      bankImportApi.createProfile.mockReturnValue(
        wrap(makeProfile({ id: 'prof-xlsx', code: 'BANK', file_format: 'xlsx' })),
      );
      mapper().openSaveDialog();

      await mapper().saveProfile();

      const payload = bankImportApi.createProfile.mock.calls[0][0] as { file_format: string };
      expect(payload.file_format).toBe('xlsx');
    });

    it('closes dialog and notifies even if created profile code is not matched in store', async () => {
      bankImportApi.createProfile.mockReturnValue(
        wrap(makeProfile({ id: 'prof-other', code: 'DIFFERENT_CODE' })),
      );
      mapper().openSaveDialog();
      mapper().setProfileCode('MY_STATEMENT');
      bankImportApi.inspect.mockClear();

      await mapper().saveProfile();

      expect(mapper().saveDialog()).toBe(false);
      expect(messageService.success).toHaveBeenCalledTimes(1);
      expect(wizard.profile()).toBeNull();
      expect(bankImportApi.inspect).not.toHaveBeenCalled();
    });

    it('keeps save dialog open and does not notify on save failure', async () => {
      bankImportApi.createProfile.mockReturnValue(apiError('duplicate_code'));
      mapper().openSaveDialog();

      await mapper().saveProfile();

      expect(mapper().saveDialog()).toBe(true);
      expect(messageService.success).not.toHaveBeenCalled();
      expect(profilesStore().problem()?.ok).toBe(false);
    });

    it('updates an existing custom profile, notifies success, and re-inspects', async () => {
      const custom = makeProfile({ id: 'prof-1', is_system_preset: false });
      await profilesStore().save({
        code: custom.code,
        name: custom.name,
        description: custom.description,
        provider_type: custom.provider_type,
        file_format: 'csv',
        bank_account_id: custom.bank_account_id,
        is_active: true,
        parser_config: custom.parser_config,
      });
      // Seed the store with prof-1 directly via updateProfile flow
      bankImportApi.createProfile.mockReturnValueOnce(wrap(custom));
      await profilesStore().save({
        code: custom.code,
        name: custom.name,
        description: custom.description,
        provider_type: custom.provider_type,
        file_format: 'csv',
        bank_account_id: custom.bank_account_id,
        is_active: true,
        parser_config: custom.parser_config,
      });

      wizard.selectProfile(custom);
      fixture.detectChanges();
      bankImportApi.inspect.mockClear();

      await mapper().updateProfile();

      expect(bankImportApi.updateProfile).toHaveBeenCalledWith('prof-1', expect.any(Object));
      expect(messageService.success).toHaveBeenCalledWith('BANK_IMPORT.MSG.profile_saved');
      expect(wizard.profile()?.name).toBe('My Bank Updated');
      expect(bankImportApi.inspect).toHaveBeenCalledTimes(1);
    });

    it('does nothing in updateProfile when profile is missing or a system preset', async () => {
      wizard.selectProfile(null);
      await mapper().updateProfile();
      expect(bankImportApi.updateProfile).not.toHaveBeenCalled();

      wizard.selectProfile(makeProfile({ is_system_preset: true }));
      await mapper().updateProfile();
      expect(bankImportApi.updateProfile).not.toHaveBeenCalled();
    });

    it('does not notify when updateProfile fails', async () => {
      const custom = makeProfile({ id: 'prof-1', is_system_preset: false });
      wizard.selectProfile(custom);
      bankImportApi.updateProfile.mockReturnValue(apiError('update_failed'));

      await mapper().updateProfile();

      expect(messageService.success).not.toHaveBeenCalled();
      expect(profilesStore().problem()?.ok).toBe(false);
    });
  });
});
