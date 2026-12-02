import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import {
  hasSeededDictionaries,
  SEEDED_LANGUAGES,
  seededDictionaries,
} from '../../../testing/seeded-dictionaries';
import {
  CM_ACT_CATEGORIES,
  CM_COMPLIANCE_FLAGS,
  CM_CONNECTION_STATUSES,
  CM_DOWNLOAD_KINDS,
  CM_ENCRYPTIONS,
  CM_ENTITY_TYPES,
  CM_JURISDICTIONS,
  CM_LANGUAGES,
  CM_PRESERVATION_STATES,
  CM_PROVIDER_TYPES,
  CM_RECEIPT_TYPES,
  CM_ROLES,
  CM_SIGNATURE_STATUSES,
  CM_TRIAGE_STATUSES,
  CM_URGENCIES,
} from './certified-mail.util';

/** Prefixes the code completes with a value: derivedKeys() lists the full keys. */
const DYNAMIC_PREFIXES = [
  'certifiedMail.actCategory',
  'certifiedMail.compliance',
  'certifiedMail.connectionStatus',
  'certifiedMail.deadline.unit',
  'certifiedMail.encryption',
  'certifiedMail.entityType',
  'certifiedMail.jurisdiction',
  'certifiedMail.kpi',
  'certifiedMail.language',
  'certifiedMail.preservationState',
  'certifiedMail.proof.part',
  'certifiedMail.providerType',
  'certifiedMail.receiptType',
  'certifiedMail.role',
  'certifiedMail.signatureStatus',
  'certifiedMail.timeline',
  'certifiedMail.triageStatus',
  'certifiedMail.urgency',
];

/** Sources of the feature, not the specs and not the fixtures. */
function sources(): string[] {
  return readdirSync(__dirname).filter(
    (file) => file.endsWith('.ts') && !file.endsWith('.spec.ts') && !file.endsWith('.fixtures.ts'),
  );
}

function literalKeys(): string[] {
  const keys = new Set<string>();

  for (const file of sources()) {
    for (const match of readFileSync(join(__dirname, file), 'utf8').matchAll(
      /\bcertifiedMail\.[A-Za-z0-9_.]*[A-Za-z0-9_]/g,
    )) {
      keys.add(match[0]);
    }
  }

  return [...keys].filter((key) => !DYNAMIC_PREFIXES.includes(key));
}

function derivedKeys(): string[] {
  const values = (prefix: string, list: readonly string[]) =>
    list.map((value) => `${prefix}.${value}`);

  return [
    ...values('certifiedMail.actCategory', CM_ACT_CATEGORIES),
    ...values('certifiedMail.compliance', CM_COMPLIANCE_FLAGS),
    ...values('certifiedMail.connectionStatus', CM_CONNECTION_STATUSES),
    ...values('certifiedMail.deadline.unit', ['days', 'months']),
    ...values('certifiedMail.encryption', CM_ENCRYPTIONS),
    ...values('certifiedMail.entityType', CM_ENTITY_TYPES),
    ...values('certifiedMail.jurisdiction', CM_JURISDICTIONS),
    ...values(
      'certifiedMail.kpi',
      CM_URGENCIES.filter((level) => level !== 'expired_black'),
    ),
    ...values('certifiedMail.language', CM_LANGUAGES),
    ...values('certifiedMail.preservationState', CM_PRESERVATION_STATES),
    ...values('certifiedMail.proof.part', CM_DOWNLOAD_KINDS),
    ...values('certifiedMail.providerType', CM_PROVIDER_TYPES),
    ...values('certifiedMail.receiptType', CM_RECEIPT_TYPES),
    ...values('certifiedMail.role', CM_ROLES),
    ...values('certifiedMail.signatureStatus', CM_SIGNATURE_STATUSES),
    ...values('certifiedMail.timeline', ['accepted', 'delivered', 'read', 'failed', 'preserved']),
    ...values('certifiedMail.triageStatus', CM_TRIAGE_STATUSES),
    ...values('certifiedMail.urgency', CM_URGENCIES),
    'NAV.CERTIFIED_MAIL',
    'NAV.CERTIFIED_MAIL_INBOX',
    'NAV.CERTIFIED_MAIL_DEADLINES',
    'NAV.CERTIFIED_MAIL_ACCOUNTS',
    'NAV.CERTIFIED_MAIL_TEMPLATES',
    'PAGE_TITLE.CERTIFIED_MAIL_INBOX',
    'PAGE_TITLE.CERTIFIED_MAIL_DEADLINES',
    'PAGE_TITLE.CERTIFIED_MAIL_ACCOUNTS',
    'PAGE_TITLE.CERTIFIED_MAIL_TEMPLATES',
  ];
}

describe('certified mail translations', () => {
  it('finds the keys of the feature', () => {
    expect(literalKeys()).toContain('certifiedMail.inbox.title');
    expect(literalKeys()).toContain('certifiedMail.reply.send');
    expect(literalKeys().length).toBeGreaterThan(100);
  });

  it('never writes a text, or a fallback, in the sources', () => {
    for (const file of sources()) {
      expect(readFileSync(join(__dirname, file), 'utf8'), file).not.toMatch(/translateOr\(/);
    }
  });

  it.skipIf(!hasSeededDictionaries)(
    'has every key in it, en, de and fr with a non-empty text',
    () => {
      const keys = [...new Set([...literalKeys(), ...derivedKeys()])];

      for (const language of SEEDED_LANGUAGES) {
        const dictionary = seededDictionaries[language] ?? {};
        const missing = keys.filter((key) => (dictionary[key] ?? '').trim() === '');

        expect(missing, `${language} is missing: ${missing.join(', ')}`).toEqual([]);
      }
    },
  );
});
