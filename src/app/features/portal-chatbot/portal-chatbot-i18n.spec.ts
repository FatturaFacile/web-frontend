import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import {
  hasSeededDictionaries,
  SEEDED_LANGUAGES,
  seededDictionaries,
} from '../../../testing/seeded-dictionaries';
import {
  CHAT_CHANNELS,
  CHAT_HANDOFF_PRIORITIES,
  CHAT_HANDOFF_STATUSES,
  CHAT_HANDOFF_TRIGGERS,
  CHAT_KB_LANGUAGES,
  CHAT_KNOWLEDGE_SOURCES,
  CHAT_LOCALES,
  CHAT_PAYMENT_METHODS,
  CHAT_ROLES,
  CHAT_TONES,
  CHAT_TOOL_OUTCOMES,
  CHAT_TOOLS,
} from './portal-chatbot.util';

/** Prefixes the code completes with a value: derivedKeys() lists the full keys. */
const DYNAMIC_PREFIXES = [
  'portalChatbot.card.order.step',
  'portalChatbot.channel',
  'portalChatbot.guardrail',
  'portalChatbot.handoffStatus',
  'portalChatbot.handoffTrigger',
  'portalChatbot.language',
  'portalChatbot.locale',
  'portalChatbot.paymentMethod',
  'portalChatbot.priority',
  'portalChatbot.role',
  'portalChatbot.sender',
  'portalChatbot.sourceType',
  'portalChatbot.status',
  'portalChatbot.ticketCategory',
  'portalChatbot.ticketPriority',
  'portalChatbot.tone',
  'portalChatbot.tool',
  'portalChatbot.toolOutcome',
];

function sources(): string[] {
  return readdirSync(__dirname).filter(
    (file) => file.endsWith('.ts') && !file.endsWith('.spec.ts') && !file.endsWith('.fixtures.ts'),
  );
}

function literalKeys(): string[] {
  const keys = new Set<string>();

  for (const file of sources()) {
    for (const match of readFileSync(join(__dirname, file), 'utf8').matchAll(
      /\bportalChatbot\.[A-Za-z0-9_.]*[A-Za-z0-9_]/g,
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
    ...values('portalChatbot.card.order.step', ['confirmed', 'shipped', 'delivered']),
    ...values('portalChatbot.channel', CHAT_CHANNELS),
    ...values('portalChatbot.guardrail', ['verified', 'corrected', 'blocked']),
    ...values('portalChatbot.handoffStatus', CHAT_HANDOFF_STATUSES),
    ...values('portalChatbot.handoffTrigger', CHAT_HANDOFF_TRIGGERS),
    ...values('portalChatbot.language', CHAT_KB_LANGUAGES),
    ...values('portalChatbot.locale', CHAT_LOCALES),
    ...values('portalChatbot.paymentMethod', CHAT_PAYMENT_METHODS),
    ...values('portalChatbot.priority', CHAT_HANDOFF_PRIORITIES),
    ...values('portalChatbot.role', CHAT_ROLES),
    ...values('portalChatbot.sender', ['user', 'assistant', 'system', 'human_agent']),
    ...values('portalChatbot.sourceType', CHAT_KNOWLEDGE_SOURCES),
    ...values('portalChatbot.status', [
      'confirmed',
      'processing',
      'shipped',
      'delivered',
      'cancelled',
      'completed',
      'unpaid',
      'partial',
      'paid',
      'overdue',
    ]),
    ...values('portalChatbot.ticketCategory', [
      'inquiry',
      'invoice_dispute',
      'defective_goods',
      'rma_return',
    ]),
    ...values('portalChatbot.ticketPriority', ['low', 'medium', 'high', 'urgent']),
    ...values('portalChatbot.tone', CHAT_TONES),
    ...values('portalChatbot.tool', CHAT_TOOLS),
    ...values('portalChatbot.toolOutcome', CHAT_TOOL_OUTCOMES),
    'NAV.PORTAL_CHATBOT',
    'NAV.PORTAL_CHATBOT_CONSOLE',
    'NAV.PORTAL_CHATBOT_CONFIG',
    'PAGE_TITLE.PORTAL_CHATBOT_CONSOLE',
    'PAGE_TITLE.PORTAL_CHATBOT_CONFIG',
    'PAGE_TITLE.PORTAL_CHATBOT_EMBED',
  ];
}

describe('portal chatbot translations', () => {
  it('finds the keys of the feature', () => {
    expect(literalKeys()).toContain('portalChatbot.widget.title');
    expect(literalKeys()).toContain('portalChatbot.console.title');
    expect(literalKeys().length).toBeGreaterThan(80);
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
