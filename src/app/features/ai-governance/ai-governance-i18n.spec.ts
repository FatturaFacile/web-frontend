import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import {
  hasSeededDictionaries,
  SEEDED_LANGUAGES,
  seededDictionaries,
} from '../../../testing/seeded-dictionaries';

const FEATURE_DIR = __dirname;

/** Keys written in full in the sources of the feature (templates and code, not the specs). */
function literalKeys(): string[] {
  const keys = new Set<string>();

  for (const file of readdirSync(FEATURE_DIR)) {
    if (!file.endsWith('.ts') || file.endsWith('.spec.ts') || file.endsWith('.testing.ts')) {
      continue;
    }

    for (const match of readFileSync(join(FEATURE_DIR, file), 'utf8').matchAll(
      /(?:AI_GOV\.|NAV\.AI_GOVERNANCE)[A-Z0-9_]*/g,
    )) {
      keys.add(match[0]);
    }
  }

  return [...keys].filter((key) => !key.endsWith('_') && !key.endsWith('.'));
}

/** Keys that the templates build from a value (see ai-governance.utils.ts and the region options). */
function familyKeys(): string[] {
  const families: Record<string, string[]> = {
    SENSITIVITY_: ['PUBLIC', 'INTERNAL', 'CONFIDENTIAL', 'RESTRICTED_HR_HEALTH_LEGAL'],
    FEATURE_: ['OCR', 'COPILOT', 'EMAIL_DRAFTING', 'RAG', 'ACCOUNTING_ASSISTANT', 'ALL'],
    PROVIDER_: [
      'OLLAMA',
      'VLLM',
      'AZURE_OPENAI_CH_NORTH',
      'VERTEX_AI_EU',
      'ANTHROPIC_EU',
      'OPENAI_ZDR',
    ],
    REGION_: ['CH', 'EU', 'US', 'GLOBAL'],
    MODE_: ['STRICT', 'BALANCED', 'AUDIT_ONLY', 'STRICT_HINT', 'BALANCED_HINT', 'AUDIT_ONLY_HINT'],
    ACTION_: ['NONE', 'ACCOUNTING', 'TAX', 'HR'],
    STATUS_: [
      'COMPLETED',
      'BLOCKED_BUDGET',
      'BLOCKED_OPT_OUT',
      'BLOCKED_SOVEREIGNTY_POLICY',
      'PENDING_HITL_APPROVAL',
      'HITL_APPROVED',
      'HITL_REJECTED',
      'ERROR',
    ],
    HITL_: ['NOT_REQUIRED', 'PENDING', 'APPROVED', 'REJECTED'],
    SUBJECT_: ['USER', 'CUSTOMER', 'SUPPLIER', 'EMPLOYEE'],
    LEVEL_: ['USER', 'DEPARTMENT', 'FEATURE', 'TENANT'],
    BUDGET_STATE_: ['OK', 'WARNING', 'EXCEEDED'],
    PII_: [
      'IBAN',
      'AVS',
      'UID',
      'CF',
      'PIVA',
      'EMAIL',
      'PHONE',
      'CARD',
      'DOB',
      'IP',
      'ADDR',
      'PER',
      'ORG',
    ],
  };

  return Object.entries(families).flatMap(([prefix, names]) =>
    names.map((name) => `AI_GOV.${prefix}${name}`),
  );
}

describe('AI governance translations', () => {
  it('finds the keys of the feature', () => {
    expect(literalKeys()).toContain('AI_GOV.TITLE');
    expect(literalKeys().length).toBeGreaterThan(80);
  });

  it.skipIf(!hasSeededDictionaries)(
    'has every key in it, en, de and fr with a non-empty text',
    () => {
      const keys = [...new Set([...literalKeys(), ...familyKeys()])];

      for (const language of SEEDED_LANGUAGES) {
        const dictionary = seededDictionaries[language] ?? {};
        const missing = keys.filter((key) => (dictionary[key] ?? '').trim() === '');

        expect(missing, `${language} is missing: ${missing.join(', ')}`).toEqual([]);
      }
    },
  );

  it.skipIf(!hasSeededDictionaries)('uses the same placeholders in every language', () => {
    const placeholders = (text: string): string =>
      [...text.matchAll(/\{(\w+)\}/g)]
        .map((match) => match[1])
        .sort()
        .join(',');

    for (const key of [...new Set([...literalKeys(), ...familyKeys()])]) {
      const variants = new Set(
        SEEDED_LANGUAGES.map((language) => placeholders(seededDictionaries[language]?.[key] ?? '')),
      );

      expect(variants.size, `${key} has different placeholders per language`).toBe(1);
    }
  });
});
