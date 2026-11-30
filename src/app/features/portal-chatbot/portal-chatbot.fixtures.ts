import {
  ChatMessage,
  ChatSession,
  ChatbotDossier,
  ChatbotHandoff,
  ChatbotOperatorMessage,
  ChatbotToolCall,
} from '@core';

export const session: ChatSession = {
  id: 's-1',
  party_role: 'customer',
  channel: 'portal',
  locale: 'en',
  status: 'active',
  sentiment_score: null,
  rating: null,
  started_at: '2027-01-18T09:00:00Z',
} as unknown as ChatSession;

export function chatMessage(sequence: number, overrides: Partial<ChatMessage> = {}): ChatMessage {
  return {
    id: `m-${sequence}`,
    sequence,
    sender_type: sequence % 2 === 0 ? 'assistant' : 'user',
    content: `message ${sequence}`,
    locale: 'en',
    cards: [],
    citations: [],
    guardrail_status: 'verified',
    created_at: '2027-01-18T09:00:00Z',
    ...overrides,
  };
}

export function operatorMessage(
  sequence: number,
  overrides: Partial<ChatbotOperatorMessage> = {},
): ChatbotOperatorMessage {
  return {
    ...chatMessage(sequence),
    sender_user_id: null,
    raw_content: `message ${sequence}`,
    guardrail_notes: [],
    sentiment_score: null,
    tokens_in: 0,
    tokens_out: 0,
    latency_ms: 0,
    ...overrides,
  };
}

export const handoff: ChatbotHandoff = {
  id: 'h-1',
  session_id: 's-1',
  trigger_reason: 'explicit_request',
  status: 'queued',
  priority: 'high',
  queue: 'customer_care',
  assigned_user_id: null,
  helpdesk_ticket_id: null,
  sentiment_score: -0.5,
  summary: {
    category: 'billing',
    intent: 'Question about an invoice',
    trigger: 'explicit_request',
    verified_entities: ['INV-2027-0001'],
    sentiment_trajectory: [-0.1, -0.5],
    sentiment_latest: -0.5,
    actions_taken: ['get_account_statement_and_invoices'],
    turns: 3,
  },
  sla_due_at: '2027-01-18T10:00:00Z',
  claimed_at: null,
  resolved_at: null,
  resolution_note: null,
  created_at: '2027-01-18T09:30:00Z',
};

export const toolCall: ChatbotToolCall = {
  id: 't-1',
  session_id: 's-1',
  message_id: 'm-2',
  tool_name: 'get_account_statement_and_invoices',
  arguments: {},
  stripped_arguments: ['account_id'],
  party_role: 'customer',
  context_account_id: 'c-1',
  outcome: 'denied_injection',
  latency_ms: 4,
  result_hash: null,
  error: null,
  created_at: '2027-01-18T09:01:00Z',
};

export const dossier: ChatbotDossier = {
  handoff,
  session,
  party: { role: 'customer', id: 'c-1', name: 'Rossi SA', email: 'info@rossi.example' },
  messages: [operatorMessage(1), operatorMessage(2)],
  tool_calls: [toolCall],
};

export function envelope<T>(data: T): { success: true; message: string; data: T; meta: null } {
  return { success: true, message: 'ok', data, meta: null };
}
