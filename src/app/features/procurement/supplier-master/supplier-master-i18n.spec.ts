import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import {
  ADDRESS_TYPES,
  AVS_STATUSES,
  BLOCK_ISSUE_CODES,
  BLOCK_MODES,
  CERTIFICATION_STATES,
  CONTACT_TYPES,
  DOCUMENT_TYPES,
  ESG_OPTION_VALUES,
  ESG_PILLARS,
  ESG_QUESTION_CODES,
  LOOKUP_STATUSES,
  MASTER_STATUSES,
  ONBOARDING_STATUSES,
  PENSION_FUND_TYPES,
  PO_STAGES,
  QR_REFERENCE_TYPES,
  RATING_COMPONENTS,
  RATING_TIERS,
  RATING_TRIGGERS,
  REGIMI_FISCALI,
  SUPPLIER_COUNTRIES,
  SUPPLIER_TYPES,
  SUVA_STATUSES,
  VERIFICATION_STATUSES,
  WITHHOLDING_REASON_CODES,
} from '@domain/procurement/supplier-master.models';
import { describe, expect, it } from 'vitest';
import {
  hasSeededDictionaries,
  SEEDED_LANGUAGES,
  seededDictionaries,
} from '../../../../testing/seeded-dictionaries';

const FEATURE_DIR = __dirname;
const PROCUREMENT_DIR = join(__dirname, '..');
const MENU_FILE = join(__dirname, '..', '..', '..', 'layout', 'sidebar', 'menu-sections.ts');

const FIELDS = [
  'country_code',
  'legal_name',
  'trade_name',
  'supplier_type',
  'currency',
  'payment_terms_code',
  'default_payment_method',
  'incoterms',
  'minimum_order_value',
  'lead_time_days',
  'uid_number',
  'legal_form',
  'legal_seat',
  'ch_vat_liable',
  'ch_vat_rate',
  'avs_status',
  'suva_number',
  'suva_status',
  'iban',
  'qr_reference_type',
  'bic',
  'clearing_number',
  'partita_iva',
  'codice_fiscale',
  'sdi_code',
  'pec_email',
  'regime_fiscale',
  'split_payment',
  'virtual_stamp_duty',
  'withholding_enabled',
  'withholding_rate',
  'withholding_taxable_base_percent',
  'withholding_reason_code',
  'pension_fund_enabled',
  'pension_fund_type',
  'pension_fund_rate',
  'qualification_status',
  'qualification_review_date',
  'qualification_notes',
];

/** Keys the API sends (validation, notification, questionnaire) and keys assembled from a domain list at runtime. */
function dynamicKeys(): string[] {
  const family = (prefix: string, codes: readonly string[]): string[] =>
    codes.map((code) => `supplier_master.${prefix}.${code}`);

  return [
    'supplier_master.validation.uid_invalid',
    'supplier_master.validation.iban_invalid',
    'supplier_master.validation.partita_iva_invalid',
    'supplier_master.validation.codice_fiscale_invalid',
    'supplier_master.validation.sdi_code_invalid',
    'supplier_master.validation.qr_reference_mismatch',
    'supplier_master.notification.expiryTitle',
    'supplier_master.notification.expiryBody',
    'supplier_master.esg.questionnaire.supplier_qualification',
    'supplier_master.cert.daysLeft',
    'supplier_master.cert.expiredAgo',
    'supplier_master.cert.expiresToday',
    'supplier_master.cert.noExpiry',
    'supplier_master.registry.export.csv',
    'supplier_master.registry.export.xlsx',
    'supplier_master.registry.export.pdf',
    'supplier_master.cert.dialog.add',
    'supplier_master.cert.dialog.edit',
    'supplier_master.cert.dialog.renew',
    ...['ok', 'warn', 'overridden', 'blocked'].map((s) => `supplier_master.eligibility.state.${s}`),
    ...family('country', SUPPLIER_COUNTRIES),
    ...family('status', MASTER_STATUSES),
    ...family('supplierType', SUPPLIER_TYPES),
    ...family('addressType', ADDRESS_TYPES),
    ...family('contactType', CONTACT_TYPES),
    ...family('tier', RATING_TIERS),
    ...family('certState', CERTIFICATION_STATES),
    ...family('verification', VERIFICATION_STATUSES),
    ...family('onboardingStatus', ONBOARDING_STATUSES),
    ...family('issue', BLOCK_ISSUE_CODES),
    ...family('blockMode', BLOCK_MODES),
    ...family('stage', PO_STAGES),
    ...family('lookup.status', LOOKUP_STATUSES),
    ...family('component', RATING_COMPONENTS),
    ...family('componentHint', RATING_COMPONENTS),
    ...family('trigger', RATING_TRIGGERS),
    ...family('avs', AVS_STATUSES),
    ...family('suva', SUVA_STATUSES),
    ...family('qrReference', QR_REFERENCE_TYPES),
    ...family('regime', REGIMI_FISCALI),
    ...family('reasonCode', WITHHOLDING_REASON_CODES),
    ...family('pensionFund', PENSION_FUND_TYPES),
    ...family('docType', DOCUMENT_TYPES),
    ...family('pillar', ESG_PILLARS),
    ...family('esg.question', ESG_QUESTION_CODES),
    ...family('esg.option', ESG_OPTION_VALUES),
    ...family('field', FIELDS),
  ];
}

/** Every key referenced by the feature files, the routes and the menu, plus the dynamic ones. */
function collectedKeys(): string[] {
  const keys = new Set<string>(dynamicKeys());
  const pattern = /supplier_master\.[A-Za-z0-9_.]+|(?:NAV|PAGE_TITLE)\.SUPPLIER_MASTER[A-Z_]*/g;

  const files = [
    ...readdirSync(FEATURE_DIR)
      .filter((file) => file.endsWith('.ts') && !file.endsWith('.spec.ts'))
      .map((file) => join(FEATURE_DIR, file)),
    join(PROCUREMENT_DIR, 'procurement.routes.ts'),
    MENU_FILE,
  ];

  for (const file of files) {
    for (const match of readFileSync(file, 'utf8').matchAll(pattern)) {
      keys.add(match[0]);
    }
  }

  return [...keys].filter((key) => !key.endsWith('.') && !key.endsWith('_'));
}

describe('Supplier master translations', () => {
  it('collects the keys of templates, helpers, routes and menu', () => {
    const keys = collectedKeys();

    expect(keys).toContain('NAV.SUPPLIER_MASTER');
    expect(keys).toContain('PAGE_TITLE.SUPPLIER_MASTER_SETTINGS');
    expect(keys).toContain('supplier_master.registry.title');
    expect(keys).toContain('supplier_master.esg.question.s_iso45001');
    expect(keys).toContain('supplier_master.regime.RF19');
    expect(keys).toContain('supplier_master.reasonCode.ZO');
    expect(keys).toContain('supplier_master.trigger.onboarding_decided');
    expect(keys.length).toBeGreaterThan(300);
  });

  it.skipIf(!hasSeededDictionaries)('has every key in it, en, de and fr with non-empty text', () => {
    for (const language of SEEDED_LANGUAGES) {
      const dictionary = seededDictionaries[language] ?? {};
      const missing = collectedKeys().filter((key) => (dictionary[key] ?? '').trim() === '');
      expect(missing, `${language} is missing: ${missing.join(', ')}`).toEqual([]);
    }
  });
});
