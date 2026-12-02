import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import {
  hasSeededDictionaries,
  SEEDED_LANGUAGES,
  seededDictionaries,
} from '../../../testing/seeded-dictionaries';
import { DISCLOSURE_FIELDS, FX_ENUMS } from './fx-treasury.util';

/** Backend FxHedgingException codes: the client translates them as FXH.ERR.<code>. */
const ERROR_CODES = [
  'generic',
  'account_mapping_missing',
  'account_not_found',
  'allocation_amount_invalid',
  'allocation_exceeds_contract',
  'allocation_exceeds_item',
  'allocation_not_found',
  'allocation_not_open',
  'bank_account_not_found',
  'collar_bounds_invalid',
  'company_not_found',
  'contract_code_taken',
  'contract_dates_invalid',
  'contract_fully_settled',
  'contract_has_settlements',
  'contract_not_allocatable',
  'contract_not_cancellable',
  'contract_not_draft',
  'contract_not_editable',
  'contract_not_expirable',
  'contract_not_found',
  'contract_not_settleable',
  'contract_not_valuable',
  'coupon_amount_required',
  'coupon_frequency_invalid',
  'currencies_must_differ',
  'entry_not_balanced',
  'entry_not_found',
  'fiscal_period_unavailable',
  'header_currency_mismatch',
  'hedge_documentation_required',
  'holding_closed',
  'holding_not_found',
  'intercompany_account_missing',
  'isin_invalid',
  'item_currency_mismatch',
  'item_not_found',
  'item_not_open',
  'ledger_posting_failed',
  'liquidation_already_posted',
  'liquidation_before_last_movement',
  'liquidation_nothing_to_settle',
  'notional_not_positive',
  'participant_already_in_pool',
  'participant_band_invalid',
  'participant_currency_mismatch',
  'participant_has_history',
  'participant_is_master_account',
  'participant_not_found',
  'pool_closed',
  'pool_code_taken',
  'pool_currency_locked',
  'pool_not_activatable',
  'pool_not_active',
  'pool_not_found',
  'pool_without_participants',
  'price_required',
  'quantity_and_price_required',
  'quantity_exceeds_holding',
  'quarter_invalid',
  'rate_not_found',
  'rate_not_positive',
  'rate_same_currency',
  'rate_source_not_importable',
  'rate_unavailable',
  'safe_harbour_breach_blocked',
  'settlement_amount_invalid',
  'settlement_exceeds_contract',
  'speculative_cannot_be_allocated',
  'strike_required',
  'swap_needs_spot',
  'sweep_already_executed',
  'sweep_date_before_last_movement',
  'target_balance_invalid',
  'tenant_missing',
  'unsupported_jurisdiction',
];

/** Keys the code completes with a value at run time (the listed derived keys cover them). */
const DYNAMIC_PREFIXES = ['FXH.ENUM.', 'FXH.ERR.', 'FXH.REPORT.FIELD.', 'FXH.MSG.'];

/** Message keys built from an action name: FXH.MSG.CONTRACT_<ACTION> and FXH.MSG.POOL_<ACTION>. */
const ACTION_MESSAGES = [
  'FXH.MSG.CONTRACT_ACTIVATE',
  'FXH.MSG.CONTRACT_CANCEL',
  'FXH.MSG.CONTRACT_EXPIRE',
  'FXH.MSG.POOL_ACTIVATE',
  'FXH.MSG.POOL_SUSPEND',
  'FXH.MSG.POOL_CLOSE',
];

function sources(): string[] {
  return readdirSync(__dirname).filter(
    (file) => file.endsWith('.ts') && !file.endsWith('.spec.ts'),
  );
}

function literalKeys(): string[] {
  const keys = new Set<string>();
  for (const file of sources()) {
    const text = readFileSync(join(__dirname, file), 'utf8');
    for (const match of text.matchAll(
      /['"`]((?:FXH|NAV\.FX_TREASURY|PAGE_TITLE\.FX_TREASURY)[A-Za-z0-9_.]*[A-Za-z0-9_])['"`]/g,
    )) {
      keys.add(match[1]);
    }
  }

  return [...keys].filter((key) => !DYNAMIC_PREFIXES.some((prefix) => key === prefix.slice(0, -1)));
}

function derivedKeys(): string[] {
  const enums = Object.entries(FX_ENUMS).flatMap(([name, values]) =>
    values.map((value) => `FXH.ENUM.${name}.${value}`),
  );

  return [
    ...enums,
    ...ERROR_CODES.map((code) => `FXH.ERR.${code}`),
    ...DISCLOSURE_FIELDS.map((field) => `FXH.REPORT.FIELD.${field}`),
    ...ACTION_MESSAGES,
  ];
}

describe('fx treasury translations', () => {
  it('finds the keys of the workspace', () => {
    expect(literalKeys()).toContain('FXH.TITLE');
    expect(literalKeys()).toContain('FXH.RISK.NET_EXPOSURE');
    expect(literalKeys().length).toBeGreaterThan(150);
  });

  it('never writes a text, or a fallback, in the sources', () => {
    for (const file of sources()) {
      expect(readFileSync(join(__dirname, file), 'utf8'), file).not.toMatch(/translateOr\(/);
    }
  });

  it.skipIf(!hasSeededDictionaries)(
    'has every key in it, en, de and fr with a non-empty text',
    () => {
      const keys = [
        ...new Set([
          ...literalKeys().filter((key) => !key.endsWith('.')),
          ...derivedKeys(),
          'NAV.FX_TREASURY',
          'PAGE_TITLE.FX_TREASURY',
        ]),
      ];

      for (const language of SEEDED_LANGUAGES) {
        const dictionary = seededDictionaries[language] ?? {};
        const missing = keys.filter((key) => (dictionary[key] ?? '').trim() === '');

        expect(missing, `${language} is missing: ${missing.join(', ')}`).toEqual([]);
      }
    },
  );
});
