import { HttpErrorResponse } from '@angular/common/http';
import { describe, expect, it } from 'vitest';
import { BsiBalance, BsiParserConfig, BsiPreviewLine, BsiProfile, BsiRule } from '@core';
import {
  amountTone,
  applyNumberFormat,
  applySuggested,
  assignColumn,
  balanceBannerOf,
  blankRuleDraft,
  cleanParserConfig,
  columnTitles,
  delimiterKeyOf,
  delimiterValueOf,
  draftOfLine,
  draftOfRule,
  draftPayloadOf,
  errorText,
  escapeRegex,
  extensionOf,
  failureOf,
  fieldOfColumn,
  fileRefusal,
  formatOfFileName,
  highlightSegments,
  isLineImportable,
  isRuleDraftValid,
  isRuleNameKey,
  isTabularFile,
  lineErrorText,
  lineInTab,
  manualSamplesOf,
  mappingsOfTexts,
  mappingTextsOf,
  mergeOverride,
  missingMappingFields,
  numberFormatIdOf,
  overrideIssue,
  overridesList,
  parseProfileDocument,
  profileCodeOf,
  profileDescription,
  ruleDisplayName,
  rulePayloadOf,
  ruleTestRequestOf,
  tabCount,
  testSamplesOf,
  warningText,
  withDefaults,
} from './bank-import.util';

function line(changes: Partial<BsiPreviewLine> = {}): BsiPreviewLine {
  return {
    line_number: 1,
    booking_date: '2028-03-01',
    value_date: null,
    amount: '-10.00',
    currency: 'CHF',
    original_amount: null,
    original_currency: null,
    exchange_rate: null,
    fee_amount: null,
    description: 'Payment INV-2028-001',
    structured_remittance: null,
    external_tx_ref: 'REF1',
    counterparty_name: 'ACME AG',
    counterparty_iban: null,
    deduplication_hash: null,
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
    ...changes,
  };
}

const translate = (key: string, params?: Record<string, string | number>) =>
  params ? `${key}|${JSON.stringify(params)}` : key;

describe('files', () => {
  it('reads the extension in lower case', () => {
    expect(extensionOf('Statement.MT940')).toBe('mt940');
    expect(extensionOf('noextension')).toBe('');
  });

  it('refuses unknown extensions, empty files and files over the limit', () => {
    expect(fileRefusal({ name: 'a.pdf', size: 10 })).toBe('extension');
    expect(fileRefusal({ name: 'a.csv', size: 0 })).toBe('empty');
    expect(fileRefusal({ name: 'a.csv', size: 21 * 1024 * 1024 })).toBe('size');
    expect(fileRefusal({ name: 'a.csv', size: 1024 })).toBeNull();
    expect(fileRefusal({ name: 'a.csv', size: 2000 }, 1000)).toBe('size');
  });

  it.each([
    ['a.sta', 'mt940'],
    ['a.940', 'mt940'],
    ['a.mt942', 'mt942'],
    ['a.bai', 'bai2'],
    ['a.qfx', 'ofx'],
    ['a.qif', 'qif'],
    ['a.tsv', 'csv'],
    ['a.ods', 'xlsx'],
    ['a.xyz', 'auto'],
  ])('maps %s to the format %s', (name, format) => {
    expect(formatOfFileName(name)).toBe(format);
  });

  it('tells tabular files, a profile format wins over the extension', () => {
    expect(isTabularFile('a.csv')).toBe(true);
    expect(isTabularFile('a.mt940')).toBe(false);
    expect(isTabularFile('a.txt', 'mt940')).toBe(false);
    expect(isTabularFile('a.dat', 'csv')).toBe(true);
  });
});

describe('refusals of the API', () => {
  const problem = (error: unknown) => new HttpErrorResponse({ status: 422, error });

  it('keeps the code, the context and the message of a problem', () => {
    const outcome = failureOf(
      problem({
        code: 'balance_mismatch',
        detail: 'x',
        context: { discrepancy: '1.50', skip: null },
      }),
    );
    expect(outcome).toEqual({
      ok: false,
      code: 'balance_mismatch',
      message: 'x',
      context: { discrepancy: '1.50' },
    });
  });

  it('falls back to the first validation message', () => {
    const outcome = failureOf(problem({ errors: { file: ['The file is required.'] } }));
    expect(outcome.code).toBeNull();
    expect(outcome.message).toBe('The file is required.');
  });

  it('shows the dictionary text of the code with the context as parameters', () => {
    const text = errorText(
      { ok: false, code: 'balance_mismatch', message: 'm', context: { discrepancy: 2 } },
      translate,
    );
    expect(text).toBe('BANK_IMPORT.ERR.balance_mismatch|{"discrepancy":2}');
  });

  it('uses the message of the API when the dictionary has no text for the code', () => {
    const text = errorText(
      { ok: false, code: 'new_code', message: 'Localised', context: {} },
      (key) => key,
    );
    expect(text).toBe('Localised');
  });

  it('uses the generic text when there is nothing else', () => {
    expect(errorText({ ok: false, code: null, message: null, context: {} }, (key) => key)).toBe(
      'BANK_IMPORT.HINT.UNKNOWN_ERROR',
    );
  });

  it('renders line errors and warnings with their detail', () => {
    expect(
      lineErrorText({ code: 'tabular_column_not_found', detail: 'Booking' }, translate),
    ).toContain('BANK_IMPORT.ERR.tabular_column_not_found');
    expect(lineErrorText({ code: 'x', detail: 'd' }, (key) => key)).toBe('x: d');
    expect(warningText({ code: 'statement_gap', detail: null }, translate)).toContain(
      'BANK_IMPORT.WARN.statement_gap',
    );
  });
});

describe('names that are dictionary keys', () => {
  it('translates the names of system rules only', () => {
    expect(isRuleNameKey('BANK_IMPORT.RULE.BANK_FEES')).toBe(true);
    expect(isRuleNameKey('My rule')).toBe(false);
    expect(ruleDisplayName('BANK_IMPORT.RULE.BANK_FEES', () => 'Bank fees')).toBe('Bank fees');
    expect(ruleDisplayName('My rule', () => 'x')).toBe('My rule');
  });

  it('shows the dictionary description of a system preset', () => {
    const preset = { is_system_preset: true, description: null, code: 'VISECA' } as BsiProfile;
    const own = { is_system_preset: false, description: 'Mine', code: 'X' } as BsiProfile;
    expect(profileDescription(preset, () => 'Visa card')).toBe('Visa card');
    expect(profileDescription(preset, (key) => key)).toBe('');
    expect(profileDescription(own, () => 'no')).toBe('Mine');
  });
});

describe('number formats and delimiters', () => {
  it('finds the preset of a pair of separators', () => {
    expect(numberFormatIdOf('.', "'")).toBe('swiss');
    expect(numberFormatIdOf(',', '.')).toBe('european');
    expect(numberFormatIdOf('.', ',')).toBe('us');
    expect(numberFormatIdOf(',', null)).toBe('plain_comma');
    expect(numberFormatIdOf('.', '')).toBe('plain_dot');
    expect(numberFormatIdOf(';', '#')).toBeNull();
  });

  it('applies a preset to the config', () => {
    const config = applyNumberFormat({ decimal_separator: ',' }, 'swiss');
    expect(config.decimal_separator).toBe('.');
    expect(config.thousands_separator).toBe("'");
    expect(applyNumberFormat({ decimal_separator: ',' }, 'unknown')).toEqual({
      decimal_separator: ',',
    });
  });

  it('maps delimiters to the dictionary ids and back', () => {
    expect(delimiterKeyOf(';')).toBe('semicolon');
    expect(delimiterKeyOf('\t')).toBe('tab');
    expect(delimiterKeyOf('auto')).toBe('auto');
    expect(delimiterKeyOf('#')).toBe('auto');
    expect(delimiterValueOf('pipe')).toBe('|');
  });
});

describe('parser config', () => {
  it('completes a partial config with the defaults and copies the nested values', () => {
    const source: BsiParserConfig = {
      delimiter: ';',
      column_mappings: { amount: 'Amount' },
      currency: null,
    };
    const config = withDefaults(source);
    expect(config.delimiter).toBe(';');
    expect(config.encoding).toBe('auto');
    expect(config.column_mappings).toEqual({ amount: 'Amount' });
    expect(config.column_mappings).not.toBe(source.column_mappings);
  });

  it('cleans blank settings and empty mappings before they are sent', () => {
    const cleaned = cleanParserConfig({
      currency: 'chf ',
      opening_balance_cell: ' ',
      column_mappings: { booking_date: 'Date', amount: '' },
    });
    expect(cleaned.currency).toBe('CHF');
    expect(cleaned.opening_balance_cell).toBeNull();
    expect(cleaned.column_mappings).toEqual({ booking_date: 'Date' });
  });

  it('applies the suggested mapping', () => {
    const config = applySuggested(
      { header_row_index: 0, date_format: 'auto' },
      { header_row_index: 3, date_format: 'dd.MM.yyyy', column_mappings: { amount: 'Amount' } },
    );
    expect(config.header_row_index).toBe(3);
    expect(config.date_format).toBe('dd.MM.yyyy');
    expect(config.column_mappings).toEqual({ amount: 'Amount' });
    expect(applySuggested({ header_row_index: 1 }, null)).toEqual({ header_row_index: 1 });
  });

  it('names the statement fields still unmapped for each amount mode', () => {
    expect(missingMappingFields({ amount_mode: 'single_signed', column_mappings: {} })).toEqual([
      'booking_date',
      'amount',
    ]);
    expect(
      missingMappingFields({
        amount_mode: 'separate_debit_credit',
        column_mappings: { booking_date: 'D', debit_amount: 'Dr' },
      }),
    ).toEqual(['credit_amount']);
    expect(
      missingMappingFields({
        amount_mode: 'sign_column',
        column_mappings: { booking_date: 'D', amount: 'A' },
      }),
    ).toEqual(['sign']);
    expect(
      missingMappingFields({
        amount_mode: 'single_signed',
        column_mappings: { booking_date: 0, amount: 2 },
      }),
    ).toEqual([]);
  });
});

describe('column mapper', () => {
  const rows = [
    ['Title row'],
    ['Date', 'Text', '', 'Amount'],
    ['01.03.2028', 'Coffee', 'x', '-3.50'],
  ];

  it('takes the titles from the header row and numbers the empty ones', () => {
    expect(columnTitles(rows, 1)).toEqual(['Date', 'Text', '#3', 'Amount']);
    expect(columnTitles(rows, -1)).toEqual(['#1', '#2', '#3', '#4']);
  });

  it('finds the field of a column by title, alternative title or index', () => {
    const titles = columnTitles(rows, 1);
    expect(fieldOfColumn({ booking_date: 'Date' }, titles, 0)).toBe('booking_date');
    expect(fieldOfColumn({ amount: 'Betrag|Amount' }, titles, 3)).toBe('amount');
    expect(fieldOfColumn({ description: 1 }, titles, 1)).toBe('description');
    expect(fieldOfColumn({ amount: 'Betrag' }, titles, 3)).toBeNull();
  });

  it('maps a column by header title, or by index without a header', () => {
    const titles = columnTitles(rows, 1);
    expect(assignColumn({}, 'amount', 3, titles, 1)).toEqual({ amount: 'Amount' });
    expect(assignColumn({}, 'amount', 3, columnTitles(rows, -1), -1)).toEqual({ amount: 3 });
  });

  it('keeps one column per field and one field per column', () => {
    const titles = columnTitles(rows, 1);
    const first = assignColumn({}, 'booking_date', 0, titles, 1);
    const moved = assignColumn(first, 'booking_date', 1, titles, 1);
    expect(moved).toEqual({ booking_date: 'Text' });
    const replaced = assignColumn(moved, 'description', 1, titles, 1);
    expect(replaced).toEqual({ description: 'Text' });
    expect(assignColumn(replaced, null, 1, titles, 1)).toEqual({});
  });

  it('round trips the mapping texts of the profile form', () => {
    const mappings = { booking_date: 'Date|Datum', amount: 3 } as const;
    const texts = mappingTextsOf(mappings);
    expect(texts).toEqual({ booking_date: 'Date|Datum', amount: '3' });
    expect(mappingsOfTexts({ ...texts, description: ' ' })).toEqual(mappings);
  });
});

describe('highlightSegments', () => {
  it('splits the text around the match', () => {
    expect(highlightSegments('Payment INV-001 thanks', 8, 7)).toEqual([
      { text: 'Payment ', hit: false },
      { text: 'INV-001', hit: true },
      { text: ' thanks', hit: false },
    ]);
  });

  it('drops the empty parts', () => {
    expect(highlightSegments('INV-001', 0, 7)).toEqual([{ text: 'INV-001', hit: true }]);
  });

  it('counts characters, not UTF-16 units', () => {
    const segments = highlightSegments('\u{1F4B0} Zahlung', 2, 7);
    expect(segments).toEqual([
      { text: '\u{1F4B0} ', hit: false },
      { text: 'Zahlung', hit: true },
    ]);
  });

  it('shows the plain text when nothing matched or the offsets are outside', () => {
    expect(highlightSegments('abc', null, null)).toEqual([{ text: 'abc', hit: false }]);
    expect(highlightSegments('abc', 5, 2)).toEqual([{ text: 'abc', hit: false }]);
    expect(highlightSegments('abc', 1, 0)).toEqual([{ text: 'abc', hit: false }]);
    expect(highlightSegments(null, 0, 1)).toEqual([]);
  });

  it('clamps a match that runs past the end', () => {
    expect(highlightSegments('abc', 1, 10)).toEqual([
      { text: 'a', hit: false },
      { text: 'bc', hit: true },
    ]);
  });
});

describe('balance banner', () => {
  const balance = (changes: Partial<BsiBalance>): BsiBalance => ({
    status: 'verified',
    verified: true,
    opening_balance: '100.00',
    closing_balance: '90.00',
    calculated_closing_balance: '90.00',
    discrepancy: '0.00',
    ...changes,
  });

  it('is green when the balance is verified', () => {
    expect(balanceBannerOf(balance({}))).toEqual({
      kind: 'verified',
      alertType: 'success',
      needsConfirmation: false,
      discrepancy: null,
    });
  });

  it('is red with the discrepancy, which needs the confirmation, on a mismatch', () => {
    const state = balanceBannerOf(
      balance({ status: 'mismatch', verified: false, discrepancy: '1.25' }),
    );
    expect(state).toEqual({
      kind: 'mismatch',
      alertType: 'error',
      needsConfirmation: true,
      discrepancy: '1.25',
    });
  });

  it('is informative when the balance cannot be verified', () => {
    const state = balanceBannerOf(balance({ status: 'not_verifiable', verified: null }));
    expect(state?.alertType).toBe('info');
    expect(state?.needsConfirmation).toBe(false);
    expect(balanceBannerOf(null)).toBeNull();
  });
});

describe('preview lines', () => {
  const ready = line();
  const duplicate = line({ line_number: 2, is_duplicate: true });
  const broken = line({ line_number: 3, errors: [{ code: 'invalid_date', detail: null }] });
  const direct = line({
    line_number: 4,
    posting_mode: 'direct_gl',
    extracted_invoice_ref: 'INV-1',
  });
  const lines = [ready, duplicate, broken, direct];

  it('filters by tab', () => {
    const numbers = (tab: Parameters<typeof lineInTab>[1]) =>
      lines
        .filter((candidate) => lineInTab(candidate, tab))
        .map((candidate) => candidate.line_number);
    expect(numbers('all')).toEqual([1, 2, 3, 4]);
    expect(numbers('ready')).toEqual([1, 4]);
    expect(numbers('duplicates')).toEqual([2]);
    expect(numbers('direct_gl')).toEqual([4]);
    expect(numbers('matched_refs')).toEqual([4]);
    expect(numbers('errors')).toEqual([3]);
  });

  it('never lets a duplicate or an errored line be imported', () => {
    expect(isLineImportable(ready)).toBe(true);
    expect(isLineImportable(duplicate)).toBe(false);
    expect(isLineImportable(broken)).toBe(false);
  });

  it('reads the counters of the tabs from the totals', () => {
    const totals = {
      all: 9,
      ready: 5,
      duplicates: 2,
      direct_gl: 1,
      ignored: 0,
      matched_refs: 3,
      errors: 2,
      importable: 5,
    };
    expect(tabCount(totals, 'all')).toBe(9);
    expect(tabCount(totals, 'duplicates')).toBe(2);
    expect(tabCount(totals, 'errors')).toBe(2);
    expect(tabCount(null, 'ready')).toBe(0);
  });

  it('colours the amounts by sign', () => {
    expect(amountTone('-1.00')).toBe('negative');
    expect(amountTone('2')).toBe('positive');
    expect(amountTone('0.00')).toBe('zero');
    expect(amountTone(null)).toBe('zero');
  });
});

describe('overrides', () => {
  it('merges the changes of a line and drops an override that changes nothing', () => {
    const first = mergeOverride({}, { line_number: 2, posting_mode: 'ignored' });
    const second = mergeOverride(first, { line_number: 2, remember: true });
    expect(second[2]).toEqual({ line_number: 2, posting_mode: 'ignored', remember: true });
    expect(mergeOverride({}, { line_number: 5 })).toEqual({});
  });

  it('lists the overrides by line', () => {
    const map = mergeOverride(mergeOverride({}, { line_number: 9, posting_mode: 'ignored' }), {
      line_number: 3,
      posting_mode: 'direct_gl',
      target_gl_account_id: 'gl-1',
    });
    expect(overridesList(map).map((override) => override.line_number)).toEqual([3, 9]);
  });

  it('asks for the account of a direct posting, except for bank fees', () => {
    expect(overrideIssue({ posting_mode: 'direct_gl', target_gl_account_id: null }, line())).toBe(
      'gl_required',
    );
    expect(
      overrideIssue({ posting_mode: 'direct_gl', target_gl_account_id: 'gl' }, line()),
    ).toBeNull();
    expect(
      overrideIssue({ posting_mode: 'ignored', target_gl_account_id: null }, line()),
    ).toBeNull();
    const fee = line({
      rule_matches: [
        {
          rule_id: 'r',
          name: 'n',
          action_type: 'extract_bank_fee',
          matched_text: null,
          extracted: null,
        },
      ],
    });
    expect(
      overrideIssue({ posting_mode: 'direct_gl', target_gl_account_id: null }, fee),
    ).toBeNull();
  });
});

describe('rule drafts', () => {
  const rule: BsiRule = {
    id: 'r1',
    bank_import_profile_id: 'p1',
    priority: 20,
    name: 'Invoices',
    is_active: true,
    stop_on_match: true,
    match_field: 'reference',
    pattern: 'INV-(\\d+)',
    conditions: { direction: 'credit', min_amount: '10', max_amount: null, currency: 'chf' },
    action_type: 'extract_invoice_ref',
    extraction_group: 1,
    target_gl_account_id: null,
    tax_code_id: null,
    booking_template: null,
    learned_from_count: 0,
    is_learned: false,
    is_system: false,
  };

  it('reads a rule into the form and writes it back', () => {
    const draft = draftOfRule(rule);
    expect(draft.extraction_group).toBe('1');
    expect(draft.min_amount).toBe(10);
    const payload = rulePayloadOf(draft, 'p1');
    expect(payload).toMatchObject({
      bank_import_profile_id: 'p1',
      name: 'Invoices',
      match_field: 'reference',
      pattern: 'INV-(\\d+)',
      extraction_group: 1,
      stop_on_match: true,
      priority: 20,
    });
    expect(payload.conditions).toEqual({
      direction: 'credit',
      min_amount: 10,
      max_amount: null,
      currency: 'CHF',
    });
  });

  it('sends a named group as text and no conditions when there are none', () => {
    const draft = { ...blankRuleDraft(), name: 'n', pattern: 'x', extraction_group: 'ref' };
    const fragment = draftPayloadOf(draft);
    expect(fragment.extraction_group).toBe('ref');
    expect(fragment.conditions).toBeNull();
    expect(fragment.booking_template).toBeNull();
  });

  it('books a bank expense through the booking template', () => {
    const draft = {
      ...blankRuleDraft(),
      name: 'Fees',
      pattern: 'FEE',
      action_type: 'direct_gl_posting' as const,
      bank_expense: true,
    };
    expect(draftPayloadOf(draft).booking_template).toEqual({ category: 'bank_expense' });
    expect(isRuleDraftValid(draft)).toBe(true);
    expect(isRuleDraftValid({ ...draft, bank_expense: false })).toBe(false);
    expect(isRuleDraftValid({ ...draft, bank_expense: false, target_gl_account_id: 'gl' })).toBe(
      true,
    );
    expect(isRuleDraftValid({ ...draft, pattern: ' ' })).toBe(false);
  });

  it('starts a draft from a line of the preview', () => {
    const draft = draftOfLine(
      line({
        counterparty_name: 'ACME (AG)',
        posting_mode: 'direct_gl',
        target_gl_account_id: 'gl-1',
      }),
    );
    expect(draft.match_field).toBe('counterparty_name');
    expect(draft.pattern).toBe('ACME \\(AG\\)');
    expect(draft.action_type).toBe('direct_gl_posting');
    expect(draft.target_gl_account_id).toBe('gl-1');
    expect(draft.direction).toBe('debit');
  });

  it('escapes the characters of a regular expression', () => {
    expect(escapeRegex('a.b*c?(d)[e]{f}|g^h$i\\j/k')).toBe(
      'a\\.b\\*c\\?\\(d\\)\\[e\\]\\{f\\}\\|g\\^h\\$i\\\\j\\/k',
    );
  });
});

describe('live tester request', () => {
  it('takes the samples from the lines of the preview, capped at the maximum', () => {
    const many = Array.from({ length: 600 }, (_, index) => line({ line_number: index + 1 }));
    const samples = testSamplesOf(many);
    expect(samples).toHaveLength(500);
    expect(samples[0]).toMatchObject({
      index: 1,
      description: 'Payment INV-2028-001',
      reference: 'REF1',
      currency: 'CHF',
    });
    expect(testSamplesOf(many, 3)).toHaveLength(3);
  });

  it('builds the request only when there is a pattern and something to test', () => {
    const samples = testSamplesOf([line()]);
    expect(ruleTestRequestOf(blankRuleDraft(), samples)).toBeNull();
    const draft = { ...blankRuleDraft(), pattern: 'INV-\\d+' };
    expect(ruleTestRequestOf(draft, [])).toBeNull();
    const request = ruleTestRequestOf(draft, samples);
    expect(request?.rule.pattern).toBe('INV-\\d+');
    expect(request?.samples).toHaveLength(1);
  });

  it('reads sample texts typed by hand, one per line', () => {
    expect(manualSamplesOf('a\r\n\n b \nc')).toEqual([
      { index: 1, description: 'a' },
      { index: 2, description: 'b' },
      { index: 3, description: 'c' },
    ]);
    expect(manualSamplesOf('a\nb\nc', 2)).toHaveLength(2);
  });
});

describe('profile documents', () => {
  it('builds the code of a profile from its name', () => {
    expect(profileCodeOf('Zürcher Kantonalbank 2028')).toBe('ZURCHER_KANTONALBANK_2028');
    expect(profileCodeOf('***')).toBe('PROFILE');
    expect(profileCodeOf('My bank', 'COPY')).toBe('MY_BANK_COPY');
  });

  it('reads an exported profile and refuses anything else', () => {
    const text = JSON.stringify({
      version: 1,
      profile: {
        code: 'X',
        name: 'X',
        provider_type: 'bank',
        file_format: 'csv',
        parser_config: {},
      },
    });
    expect(parseProfileDocument(text)?.rules).toEqual([]);
    expect(parseProfileDocument('not json')).toBeNull();
    expect(parseProfileDocument('{"version":"1"}')).toBeNull();
    expect(parseProfileDocument('[]')).toBeNull();
  });
});
