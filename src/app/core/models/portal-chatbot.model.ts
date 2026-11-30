/** Conversational portal AI bot (Mod 307): wire models of the chat widget API and of the customer care console API. */

export type ChatLocale = 'it-CH' | 'de-CH' | 'fr-CH' | 'en' | 'it-IT';
export type ChatPartyRole = 'customer' | 'supplier' | 'guest';
export type ChatChannel = 'portal' | 'web' | 'whatsapp' | 'telegram';
export type ChatSessionStatus = 'active' | 'awaiting_user' | 'handed_off' | 'resolved' | 'closed';
export type ChatSenderType = 'user' | 'assistant' | 'system' | 'human_agent';
export type ChatGuardrailStatus = 'verified' | 'corrected' | 'blocked';
export type ChatToolOutcome =
  'allowed' | 'denied_unauthorized' | 'denied_injection' | 'executed' | 'failed';
export type ChatHandoffTrigger =
  | 'negative_sentiment'
  | 'explicit_request'
  | 'complex_query'
  | 'guardrail_escalation'
  | 'tool_failure';
export type ChatHandoffStatus = 'queued' | 'assigned' | 'in_progress' | 'resolved';
export type ChatHandoffPriority = 'urgent' | 'high' | 'normal' | 'low';
export type ChatCardType =
  | 'invoice_card'
  | 'order_shipment_card'
  | 'payment_link_card'
  | 'stock_availability_card'
  | 'ticket_created_card'
  | 'appointment_card'
  | 'rag_citation_card';
export type ChatKnowledgeSourceType = 'manual' | 'warranty' | 'faq' | 'document';
export type ChatPaymentMethod = 'twint' | 'pagopa' | 'card';
export type ChatTone = 'professional' | 'friendly' | 'formal';

export interface PortalChatEnvelope<T> {
  success?: boolean;
  message?: string;
  data: T;
  meta?: PortalChatPageMeta;
}

export interface PortalChatPageMeta {
  current_page: number;
  per_page: number;
  total: number;
  last_page: number;
}

// --- Chat widget ---

/** Where the widget is mounted: the signed-in customer, the signed-in supplier or an anonymous visitor. */
export type ChatEntrance =
  | { mode: 'portal' }
  | { mode: 'supplier'; supplierToken: string }
  | { mode: 'public'; publicKey: string };

export interface ChatWidgetConfig {
  channel: ChatChannel;
  enabled_locales: ChatLocale[];
  default_locale: ChatLocale;
  persona: { name?: string; tone?: ChatTone };
  widget_appearance: ChatWidgetAppearance;
}

export interface ChatWidgetAppearance {
  primary_color?: string;
  position?: 'bottom-right' | 'bottom-left';
  launcher_label?: string;
}

export interface ChatSession {
  id: string;
  channel: ChatChannel;
  party_role: ChatPartyRole;
  locale: ChatLocale;
  status: ChatSessionStatus;
  sentiment_score: number | null;
  started_at: string | null;
  last_activity_at: string | null;
  rating: number | null;
}

export interface ChatCitation {
  chunk_id: string;
  source_type: ChatKnowledgeSourceType;
  document_title: string;
  section: string | null;
  page: string | null;
  excerpt: string;
}

export interface ChatOrderLine {
  description: string;
  quantity: number;
  unit_price: number;
}

export interface ChatShipment {
  ddt_number: string;
  carrier: string | null;
  tracking_number: string | null;
  tracking_url: string | null;
  shipping_status: string;
  shipped_at: string | null;
  delivered_at: string | null;
}

export interface ChatTimelineStep {
  step: 'confirmed' | 'shipped' | 'delivered';
  done: boolean;
}

export interface ChatOrderCardPayload {
  kind: 'sales_order' | 'purchase_order';
  order_number: string;
  date: string | null;
  status: string;
  fulfillment_status: string;
  currency: string;
  total: number;
  eta: string | null;
  lines: ChatOrderLine[];
  shipment: ChatShipment | null;
  timeline: ChatTimelineStep[];
}

export interface ChatInvoiceCardPayload {
  invoice_id: string;
  invoice_number: string;
  date: string | null;
  due_date: string | null;
  currency: string;
  total: number;
  balance: number;
  payment_status: string;
  is_open: boolean;
  download_url: string | null;
  payment_methods: ChatPaymentMethod[];
}

export interface ChatPaymentCardPayload {
  invoice_id: string;
  invoice_number: string;
  amount: number;
  currency: string;
  methods: ChatPaymentMethod[];
}

export interface ChatStockCardPayload {
  sku: string;
  name: string;
  unit_measure: string;
  currency: string;
  unit_price: number;
  price_kind: 'price_list' | 'list';
  list_price: number;
  discount_percent: number | null;
  available_qty: number | null;
  tracked: boolean;
  in_stock: boolean | null;
}

export interface ChatTicketCardPayload {
  ticket_id: string;
  ticket_number: string;
  subject: string;
  category: string;
  priority: string;
  sla_due_at: string | null;
  related: { type: string; id: string; number: string } | null;
  portal_path: string;
}

export interface ChatAppointmentCardPayload {
  appointment_id?: string;
  appointment_number?: string;
  title?: string;
  starts_at?: string;
  ends_at?: string;
  slots: string[];
}

export interface ChatCitationCardPayload {
  citations: ChatCitation[];
}

export type ChatCard =
  | { type: 'order_shipment_card'; payload: ChatOrderCardPayload }
  | { type: 'invoice_card'; payload: ChatInvoiceCardPayload }
  | { type: 'payment_link_card'; payload: ChatPaymentCardPayload }
  | { type: 'stock_availability_card'; payload: ChatStockCardPayload }
  | { type: 'ticket_created_card'; payload: ChatTicketCardPayload }
  | { type: 'appointment_card'; payload: ChatAppointmentCardPayload }
  | { type: 'rag_citation_card'; payload: ChatCitationCardPayload };

export interface ChatMessage {
  id: string;
  sequence: number;
  sender_type: ChatSenderType;
  content: string;
  locale: ChatLocale | null;
  cards: ChatCard[];
  citations: ChatCitation[];
  guardrail_status: ChatGuardrailStatus;
  created_at: string | null;
}

export interface ChatHandoffState {
  status: ChatHandoffStatus;
  operator_assigned: boolean;
}

export interface ChatTurnPayload {
  session: ChatSession;
  messages: ChatMessage[];
  handoff: ChatHandoffState | null;
}

export interface ChatStartPayload {
  session: ChatSession;
  access_token: string | null;
  messages: ChatMessage[];
}

export interface ChatDownloadLink {
  url: string;
  expires_in_minutes: number;
}

export interface ChatPaymentIntent {
  invoice_id: string;
  provider: string;
  payment_method: ChatPaymentMethod | null;
  amount: string;
  currency: string;
  url: string;
}

// --- Customer care console ---

export interface ChatbotHandoffSummary {
  category: string;
  intent: string;
  trigger: ChatHandoffTrigger;
  verified_entities: string[];
  sentiment_trajectory: number[];
  sentiment_latest: number | null;
  actions_taken: string[];
  turns: number;
  party_role?: ChatPartyRole;
  account_id?: string | null;
  locale?: ChatLocale;
  channel?: ChatChannel;
}

export interface ChatbotHandoff {
  id: string;
  session_id: string;
  trigger_reason: ChatHandoffTrigger;
  status: ChatHandoffStatus;
  priority: ChatHandoffPriority;
  queue: string;
  assigned_user_id: string | null;
  helpdesk_ticket_id: string | null;
  sentiment_score: number | null;
  summary: ChatbotHandoffSummary;
  sla_due_at: string | null;
  claimed_at: string | null;
  resolved_at: string | null;
  resolution_note: string | null;
  created_at: string | null;
}

export interface ChatbotOperatorMessage extends ChatMessage {
  sender_user_id: string | null;
  raw_content: string;
  guardrail_notes: ChatbotGuardrailNote[];
  sentiment_score: number | null;
  tokens_in: number;
  tokens_out: number;
  latency_ms: number;
}

export interface ChatbotGuardrailNote {
  type: string;
  found: string;
  expected: string | null;
}

export interface ChatbotToolCall {
  id: string;
  session_id: string;
  message_id: string | null;
  tool_name: string;
  arguments: Record<string, unknown>;
  stripped_arguments: string[];
  party_role: ChatPartyRole;
  context_account_id: string | null;
  outcome: ChatToolOutcome;
  latency_ms: number;
  result_hash: string | null;
  error: string | null;
  created_at: string | null;
}

export interface ChatbotParty {
  role: ChatPartyRole;
  id: string | null;
  name: string | null;
  email: string | null;
}

export interface ChatbotDossier {
  handoff: ChatbotHandoff;
  session: ChatSession;
  party: ChatbotParty;
  messages: ChatbotOperatorMessage[];
  tool_calls: ChatbotToolCall[];
}

export interface ChatbotHandoffFilters {
  status?: ChatHandoffStatus | '';
  priority?: ChatHandoffPriority | '';
  mine?: boolean;
  page?: number;
  per_page?: number;
}

export interface ChatbotBusinessWindow {
  days: number[];
  from: string;
  to: string;
}

export interface ChatbotChannelConfig {
  id: string;
  name: string;
  channel: ChatChannel;
  public_key: string;
  is_enabled: boolean;
  enabled_locales: ChatLocale[];
  default_locale: ChatLocale;
  persona: { name?: string; tone?: ChatTone };
  business_hours: { timezone?: string; windows?: ChatbotBusinessWindow[] };
  handoff_sentiment_threshold: number;
  max_fallback_turns: number;
  human_request_triggers: string[];
  rate_limit_per_minute: number;
  allowed_tools: Partial<Record<ChatPartyRole, string[]>>;
  widget_appearance: ChatWidgetAppearance;
  has_credentials: boolean;
  has_webhook_secret: boolean;
  webhook_path: string | null;
}

export interface ChatbotChannelPayload {
  name: string;
  channel: ChatChannel;
  is_enabled: boolean;
  enabled_locales: ChatLocale[];
  default_locale: ChatLocale;
  persona: { name: string; tone: ChatTone };
  business_hours: { timezone: string; windows: ChatbotBusinessWindow[] } | null;
  handoff_sentiment_threshold: number;
  max_fallback_turns: number;
  human_request_triggers: string[];
  rate_limit_per_minute: number;
  allowed_tools: Partial<Record<ChatPartyRole, string[]>>;
  widget_appearance: ChatWidgetAppearance;
  credentials?: Record<string, string> | null;
  webhook_secret?: string | null;
}

export interface ChatbotOptions {
  locales: ChatLocale[];
  channels: ChatChannel[];
  roles: ChatPartyRole[];
  tools: string[];
  tool_matrix: Record<ChatPartyRole, string[]>;
}

export interface ChatbotKnowledgeDocument {
  source_type: ChatKnowledgeSourceType;
  source_id: string | null;
  locale: 'it' | 'de' | 'fr' | 'en';
  title: string;
  chunks: number;
  indexed_at: string | null;
  is_global: boolean;
}

export interface ChatbotKnowledgeSection {
  section_ref?: string | null;
  page_ref?: string | null;
  content: string;
}

export interface ChatbotKnowledgePayload {
  source_type: ChatKnowledgeSourceType;
  source_id?: string | null;
  locale: 'it' | 'de' | 'fr' | 'en';
  title: string;
  content?: string | null;
  sections?: ChatbotKnowledgeSection[] | null;
}

export interface ChatbotKnowledgeStatus {
  documents: number;
  chunks: number;
  by_locale: Record<string, number>;
  last_indexed_at: string | null;
  vector_search: boolean;
}

export interface ChatbotReindexResult {
  chunks: number;
  embedded: number;
  vector_search: boolean;
}
