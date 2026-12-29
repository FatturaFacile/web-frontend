import { CommunicationChannelType } from './communication.model';

export type CommunicationConversationStatus = 'open' | 'pending' | 'resolved' | 'closed';
export type CommunicationCampaignStatus = 'draft' | 'scheduled' | 'sending' | 'completed' | 'cancelled';
export type CommunicationCampaignPurpose = 'marketing' | 'newsletter' | 'service';
/** A campaign goes to a CRM segment or to its own recipient list. */
export type CommunicationCampaignAudienceSource = 'segment' | 'list';
export type CommunicationRecipientStatus = 'pending' | 'sent' | 'failed' | 'suppressed';

export interface CommunicationConversationMessage {
  id: string;
  conversation_id: string;
  direction: 'inbound' | 'outbound';
  channel: CommunicationChannelType;
  sender_address: string | null;
  sender_user_id: string | null;
  body: string;
  delivery_log_id: string | null;
  delivery_status: 'sent' | 'simulated' | 'failed' | null;
  occurred_at: string;
}

export interface CommunicationConversation {
  id: string;
  channel: CommunicationChannelType;
  counterparty_address: string;
  counterparty_name: string | null;
  contact_id: string | null;
  subject: string | null;
  status: CommunicationConversationStatus;
  assigned_to: string | null;
  assigned_at: string | null;
  unread_count: number;
  last_message_at: string | null;
  resolved_at: string | null;
  messages?: CommunicationConversationMessage[];
  created_at: string;
}

export interface CommunicationConversationFilterParams {
  status?: CommunicationConversationStatus;
  channel?: CommunicationChannelType;
  assigned_to?: string;
  unread?: boolean;
  page?: number;
  per_page?: number;
}

/** API `InboundMessageRequest`. */
export interface CommunicationInboundMessageRequest {
  channel: CommunicationChannelType;
  address: string;
  name?: string | null;
  subject?: string | null;
  body: string;
  received_at?: string | null;
}

export interface CommunicationCampaign {
  id: string;
  name: string;
  channel: CommunicationChannelType;
  purpose: CommunicationCampaignPurpose;
  segment_id: string | null;
  audience_source?: CommunicationCampaignAudienceSource;
  subject: string | null;
  body: string;
  status: CommunicationCampaignStatus;
  scheduled_at: string | null;
  started_at: string | null;
  completed_at: string | null;
  recipients_count: number;
  sent_count: number;
  failed_count: number;
  suppressed_count: number;
  created_at: string;
  updated_at: string;
}

/** API `CampaignRequest`. */
export interface CommunicationCampaignRequest {
  name: string;
  channel: CommunicationChannelType;
  purpose?: CommunicationCampaignPurpose;
  segment_id?: string | null;
  subject?: string | null;
  body: string;
}

/** API `CampaignListInput`: CSV text or cells copied from a spreadsheet. */
export interface CommunicationCampaignListInput {
  text: string;
  email_column?: string | null;
}

export interface CommunicationCampaignList {
  columns: { name: string; header: string }[];
  email_column: string;
  count: number;
  /** The first recipients, one value per column. */
  sample: string[][];
  invalid_count: number;
  issues: { line: number; reason: string; value: string }[];
  duplicates: number;
}

export interface CommunicationCampaignMessage {
  position: number;
  total: number;
  address: string;
  subject: string;
  body: string;
  suppression_reason: string | null;
  empty_fields: string[];
}

export interface CommunicationCampaignPreview {
  total: number;
  deliverable: number;
  suppressed: Record<string, number>;
}

export interface CommunicationCampaignRecipient {
  id: string;
  contact_id: string | null;
  lead_id: string | null;
  address: string | null;
  status: CommunicationRecipientStatus;
  suppression_reason: string | null;
  delivery_log_id: string | null;
  error: string | null;
  sent_at: string | null;
}

export interface CommunicationContactPreference {
  channel: CommunicationChannelType;
  is_opted_out: boolean;
  reason: string | null;
  changed_at: string | null;
  marketing_consent: 'granted' | 'withdrawn' | null;
  can_receive_marketing: boolean;
}

/** API `ContactPreferenceRequest`. */
export interface CommunicationContactPreferenceRequest {
  channel: CommunicationChannelType;
  is_opted_out: boolean;
  reason?: string | null;
}

/** Member of the company a conversation can be assigned to. */
export interface CommunicationAssignee {
  id: string;
  name: string;
}
