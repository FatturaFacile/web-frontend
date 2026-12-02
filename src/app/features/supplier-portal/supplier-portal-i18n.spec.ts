import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { ASN_STATUSES, PROPOSAL_STATUSES } from '@domain/supplier-portal/order-collaboration.models';
import {
  BLOCK_REASONS,
  CRITICALITIES,
  OVERRIDE_SCOPES,
  PORTAL_USER_ROLES,
  PORTAL_USER_STATUSES,
  VERIFICATION_STATUSES,
} from '@domain/supplier-portal/qualification.models';
import {
  ACCEPTANCE_SOURCES,
  ACTOR_TYPES,
  AGREEMENT_STATUSES,
  DOCUMENT_TYPES,
  FISCAL_REGIMES,
  FREQUENCIES,
  HISTORY_EVENTS,
  RUN_STATUSES,
  SDI_OUTCOMES,
  SDI_STATUSES,
  SOURCE_TYPES,
} from '@domain/supplier-portal/self-billing.models';
import { DASHBOARD_SORTS, KPI_KEYS, RATING_TIER_FILTERS, SNAPSHOT_TRIGGERS } from '@domain/supplier-portal/vendor-rating.models';
import { describe, expect, it } from 'vitest';
import { hasSeededDictionaries, SEEDED_LANGUAGES, seededDictionaries } from '../../../testing/seeded-dictionaries';
import {
  agreementStatusKey,
  asnStatusKey,
  blockReasonKey,
  criticalityKey,
  eventKey,
  kpiNameKey,
  kpiTooltipKey,
  overrideScopeKey,
  portalRoleKey,
  portalUserStatusKey,
  proposalStatusKey,
  runStatusKey,
  sdiStatusKey,
  tierKey,
  tierMeaningKey,
  triggerKey,
  verificationKey,
} from './shared/sp-labels';

const FEATURE_DIR = __dirname;
const MENU_FILE = join(__dirname, '..', '..', 'layout', 'sidebar', 'menu-sections.ts');
const KEY_PATTERN = /(?:SUPPLIER_QUALIFICATION|VENDOR_RATING|SUPPLIER_ORDERS|SELF_BILLING)\.[A-Za-z0-9_.]+/g;

/** The non-spec source files of the supplier portal back-office screens (the supplier-area folder belongs to the other app). */
function sourceFiles(dir: string): string[] {
  return readdirSync(dir).flatMap((entry) => {
    const path = join(dir, entry);
    if (statSync(path).isDirectory()) {
      return sourceFiles(path);
    }
    return path.endsWith('.ts') && !path.endsWith('.spec.ts') ? [path] : [];
  });
}

/** Keys assembled at runtime from a domain list, so a new status or event without a text fails here. */
function dynamicKeys(): string[] {
  return [
    ...VERIFICATION_STATUSES.map(verificationKey),
    ...['MISSING'].map((status) => verificationKey(status as 'APPROVED')),
    ...CRITICALITIES.map(criticalityKey),
    ...OVERRIDE_SCOPES.map(overrideScopeKey),
    ...PORTAL_USER_ROLES.map(portalRoleKey),
    ...PORTAL_USER_STATUSES.map(portalUserStatusKey),
    ...BLOCK_REASONS.map(blockReasonKey),
    ...RATING_TIER_FILTERS.flatMap((tier) => [tierKey(tier), tierMeaningKey(tier)]),
    ...KPI_KEYS.flatMap((kpi) => [kpiNameKey(kpi), kpiTooltipKey(kpi)]),
    ...SNAPSHOT_TRIGGERS.map(triggerKey),
    ...DASHBOARD_SORTS.map((sort) => `VENDOR_RATING.SORT.${sort.toUpperCase()}`),
    ...PROPOSAL_STATUSES.map(proposalStatusKey),
    ...ASN_STATUSES.map(asnStatusKey),
    ...AGREEMENT_STATUSES.map(agreementStatusKey),
    ...RUN_STATUSES.map(runStatusKey),
    ...[...SDI_STATUSES, ...SDI_OUTCOMES].map(sdiStatusKey),
    ...HISTORY_EVENTS.map(eventKey),
    ...FISCAL_REGIMES.map((regime) => `SELF_BILLING.REGIME.${regime}`),
    ...DOCUMENT_TYPES.map((type) => `SELF_BILLING.DOCUMENT_TYPE.${type}`),
    ...SOURCE_TYPES.map((type) => `SELF_BILLING.SOURCE_TYPE.${type}`),
    ...FREQUENCIES.map((frequency) => `SELF_BILLING.FREQUENCY.${frequency}`),
    ...ACCEPTANCE_SOURCES.map((source) => `SELF_BILLING.ACCEPTANCE_SOURCE.${source}`),
    ...ACTOR_TYPES.map((actor) => `SELF_BILLING.ACTOR_TYPE.${actor}`),
    ...['IT', 'DE', 'FR', 'EN'].map((language) => `SELF_BILLING.LANGUAGE.${language}`),
  ];
}

/** Every key written out in the back-office screens, the routes and the menu, plus the runtime ones. */
function collectedKeys(): string[] {
  const keys = new Set<string>(dynamicKeys());
  for (const file of [...sourceFiles(FEATURE_DIR).filter((path) => !path.includes('supplier-area')), MENU_FILE]) {
    for (const match of readFileSync(file, 'utf8').matchAll(KEY_PATTERN)) {
      keys.add(match[0]);
    }
  }
  // A key that ends with a dot or an underscore is the prefix of a runtime key, listed above.
  return [...keys].filter((key) => !key.endsWith('.') && !key.endsWith('_'));
}

describe('Supplier portal back-office translations', () => {
  it('collects the keys of the screens, the menu and the domain lists', () => {
    const keys = collectedKeys();

    expect(keys).toContain('VENDOR_RATING.PAGE.TITLE');
    expect(keys).toContain('SELF_BILLING.ACTION.GENERATE');
    expect(keys).toContain('SUPPLIER_ORDERS.PROPOSAL.NO_PROPOSALS');
    expect(keys).toContain('SUPPLIER_QUALIFICATION.OVERRIDE.GRANT');
    expect(keys).toContain('SELF_BILLING.RUN_STATUS.CANCELLED');
    expect(keys).toContain('VENDOR_RATING.TIER.BLOCKED.NAME');
    expect(keys.length).toBeGreaterThan(150);
  });

  it.skipIf(!hasSeededDictionaries)('has every key in it, en, de and fr with non-empty text', () => {
    for (const language of SEEDED_LANGUAGES) {
      const dictionary = seededDictionaries[language] ?? {};
      const missing = collectedKeys().filter((key) => (dictionary[key] ?? '').trim() === '');
      expect(missing, `${language} is missing: ${missing.join(', ')}`).toEqual([]);
    }
  });
});
