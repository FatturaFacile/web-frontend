import { HttpErrorResponse } from '@angular/common/http';
import {
  ChatCardType,
  ChatChannel,
  ChatHandoffPriority,
  ChatHandoffStatus,
  ChatHandoffTrigger,
  ChatKnowledgeSourceType,
  ChatLocale,
  ChatMessage,
  ChatPartyRole,
  ChatPaymentMethod,
  ChatToolOutcome,
  ChatTone,
} from '@core';

/** Module key of the permission and feature rules. */
export const PORTAL_CHATBOT_MODULE = 'portal_chatbot';

/** The five locales of the bot, in the order the language switcher shows them. */
export const CHAT_LOCALES: readonly ChatLocale[] = ['it-CH', 'de-CH', 'fr-CH', 'en', 'it-IT'];
/** The four languages of the knowledge base. */
export const CHAT_KB_LANGUAGES = ['it', 'de', 'fr', 'en'] as const;
export const CHAT_CHANNELS: readonly ChatChannel[] = ['portal', 'web', 'whatsapp', 'telegram'];
export const CHAT_ROLES: readonly ChatPartyRole[] = ['customer', 'supplier', 'guest'];
export const CHAT_TONES: readonly ChatTone[] = ['professional', 'friendly', 'formal'];
export const CHAT_PAYMENT_METHODS: readonly ChatPaymentMethod[] = ['twint', 'pagopa', 'card'];
export const CHAT_CARD_TYPES: readonly ChatCardType[] = [
  'invoice_card',
  'order_shipment_card',
  'payment_link_card',
  'stock_availability_card',
  'ticket_created_card',
  'appointment_card',
  'rag_citation_card',
];
export const CHAT_HANDOFF_STATUSES: readonly ChatHandoffStatus[] = [
  'queued',
  'assigned',
  'in_progress',
  'resolved',
];
export const CHAT_HANDOFF_PRIORITIES: readonly ChatHandoffPriority[] = [
  'urgent',
  'high',
  'normal',
  'low',
];
export const CHAT_HANDOFF_TRIGGERS: readonly ChatHandoffTrigger[] = [
  'negative_sentiment',
  'explicit_request',
  'complex_query',
  'guardrail_escalation',
  'tool_failure',
];
export const CHAT_TOOL_OUTCOMES: readonly ChatToolOutcome[] = [
  'allowed',
  'denied_unauthorized',
  'denied_injection',
  'executed',
  'failed',
];
export const CHAT_KNOWLEDGE_SOURCES: readonly ChatKnowledgeSourceType[] = [
  'manual',
  'warranty',
  'faq',
  'document',
];
export const CHAT_TOOLS: readonly string[] = [
  'get_order_and_shipment_status',
  'check_item_stock_and_pricing',
  'get_account_statement_and_invoices',
  'create_support_or_rma_ticket',
  'book_service_or_sales_appointment',
  'search_technical_docs_and_faqs',
];
export const CHAT_BUSINESS_DAYS: readonly number[] = [1, 2, 3, 4, 5, 6, 7];

/** Milliseconds between two polls of the live conversation (customer widget and operator desk). */
export const CHAT_POLL_INTERVAL_MS = 4000;
/** Longest message the API accepts. */
export const CHAT_MAX_MESSAGE_LENGTH = 4000;

/** Language of a locale: `it-CH` and `it-IT` speak Italian. */
export function languageOf(locale: ChatLocale): 'it' | 'de' | 'fr' | 'en' {
  return locale.slice(0, 2) as 'it' | 'de' | 'fr' | 'en';
}

/** Message of a failed request: the first validation error, the problem detail or the message of the API. */
export function apiErrorMessage(error: unknown): string | null {
  if (!(error instanceof HttpErrorResponse)) {
    return null;
  }
  const body = error.error as {
    message?: string;
    detail?: string;
    errors?: Record<string, string[]>;
  } | null;
  const first = body?.errors ? Object.values(body.errors).flat()[0] : undefined;

  return first ?? body?.detail ?? body?.message ?? null;
}

/** Highest sequence number of a conversation, 0 for an empty one. */
export function lastSequence(messages: readonly ChatMessage[]): number {
  return messages.reduce((highest, message) => Math.max(highest, message.sequence), 0);
}

/** Adds the new messages to the conversation: by sequence number, oldest first, no duplicates. */
export function mergeMessages<T extends ChatMessage>(
  current: readonly T[],
  incoming: readonly T[],
): T[] {
  const bySequence = new Map<number, T>();
  for (const message of [...current, ...incoming]) {
    bySequence.set(message.sequence, message);
  }

  return [...bySequence.values()].sort((a, b) => a.sequence - b.sequence);
}

export type SentimentTone = 'negative' | 'neutral' | 'positive';

/** Traffic light of a sentiment score from -1 to +1. */
export function sentimentTone(score: number | null): SentimentTone {
  if (score === null) {
    return 'neutral';
  }
  if (score <= -0.25) {
    return 'negative';
  }

  return score >= 0.25 ? 'positive' : 'neutral';
}

export function sentimentColor(score: number | null): string {
  return { negative: 'red', neutral: 'default', positive: 'green' }[sentimentTone(score)];
}

export function priorityColor(priority: ChatHandoffPriority): string {
  return { urgent: 'red', high: 'orange', normal: 'blue', low: 'default' }[priority];
}

export function outcomeColor(outcome: ChatToolOutcome): string {
  return {
    allowed: 'blue',
    executed: 'green',
    failed: 'red',
    denied_injection: 'magenta',
    denied_unauthorized: 'orange',
  }[outcome];
}

/** Minutes left to the SLA target (negative when the target has passed); null without a target. */
export function slaMinutesLeft(slaDueAt: string | null, now: Date = new Date()): number | null {
  if (!slaDueAt) {
    return null;
  }

  return Math.round((new Date(slaDueAt).getTime() - now.getTime()) / 60_000);
}

/** The URL when it is an absolute http(s) link, otherwise null: tracking links come from carriers and are never trusted blindly. */
export function safeUrl(url: string | null | undefined): string | null {
  if (!url) {
    return null;
  }
  try {
    const parsed = new URL(url);
    return parsed.protocol === 'https:' || parsed.protocol === 'http:' ? parsed.toString() : null;
  } catch {
    return null;
  }
}

/** Amount with the currency of the document, in the language of the interface. */
export function formatMoney(amount: number, currency: string, language: string): string {
  try {
    return new Intl.NumberFormat(language, { style: 'currency', currency }).format(amount);
  } catch {
    return `${currency} ${amount.toFixed(2)}`;
  }
}

/** `2027-01-19 10:00` as a date the user reads in their language. */
export function formatSlot(slot: string, language: string): string {
  const parsed = new Date(slot.replace(' ', 'T'));

  return Number.isNaN(parsed.getTime())
    ? slot
    : parsed.toLocaleString(language, { dateStyle: 'medium', timeStyle: 'short' });
}

/** Opens a signed or hosted page in a new tab without giving it a handle on the opener. */
export function openExternal(url: string): void {
  const safe = safeUrl(url);
  if (safe) {
    window.open(safe, '_blank', 'noopener,noreferrer');
  }
}

/** Stable key of a value for `@for` tracking. */
export function cardKey(index: number, type: ChatCardType): string {
  return `${type}-${index}`;
}

export const CHAT_DEFAULT_COLOR = '#1677ff';

/** A `#rrggbb` colour, or the default one for anything else (the value comes from the company settings). */
export function safeColor(value: string | undefined): string {
  return value && /^#[0-9a-fA-F]{6}$/.test(value) ? value : CHAT_DEFAULT_COLOR;
}
