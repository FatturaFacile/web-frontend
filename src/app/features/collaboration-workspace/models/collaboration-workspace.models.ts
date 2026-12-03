/** Platforms a company connects (Mod 120): Microsoft Teams / Outlook through Entra ID and Graph, the Slack app and Google Workspace. */
export type CollaborationPlatform = 'microsoft_teams_entra_graph' | 'slack_app' | 'google_workspace';

/** Whether the consent connects the workspace of the company (administrators) or links a personal account. */
export type CollaborationOAuthPurpose = 'workspace' | 'identity';

export type CalendarProvider = 'microsoft_graph_outlook' | 'google_calendar';

export type CalendarSyncDirection = 'bi_directional' | 'erp_to_calendar_only';

export type ApprovalCardState = 'pending_action' | 'approved_in_chat' | 'rejected_in_chat' | 'expired';

export type CollaborationHealthStatus = 'healthy' | 'failing';

export const COLLABORATION_PLATFORMS: readonly CollaborationPlatform[] = [
  'microsoft_teams_entra_graph',
  'slack_app',
  'google_workspace',
];

export const CHAT_PLATFORMS: readonly CollaborationPlatform[] = ['microsoft_teams_entra_graph', 'slack_app'];

export const CALENDAR_PROVIDERS: readonly CalendarProvider[] = ['microsoft_graph_outlook', 'google_calendar'];

export const CALENDAR_SYNC_DIRECTIONS: readonly CalendarSyncDirection[] = ['bi_directional', 'erp_to_calendar_only'];

export const APPROVAL_CARD_STATES: readonly ApprovalCardState[] = [
  'pending_action',
  'approved_in_chat',
  'rejected_in_chat',
  'expired',
];

/** The kinds of ERP records a calendar binding can receive, each with the flag of the binding that switches it on. */
export const CALENDAR_SYNC_FLAGS = [
  'sync_crm_meetings',
  'sync_field_service_visits',
  'sync_approved_leaves',
  'sync_tax_deadlines',
] as const;

export type CalendarSyncFlag = (typeof CALENDAR_SYNC_FLAGS)[number];

/** A connected Teams tenant, Slack workspace or Google Workspace domain; the tokens never leave the server. */
export interface CollaborationIntegration {
  id: string;
  platform_type: CollaborationPlatform;
  external_tenant_or_workspace_id: string;
  external_workspace_name: string | null;
  default_alerts_channel_id: string | null;
  bot_user_id: string | null;
  is_active: boolean;
  has_credentials: boolean;
  connected_by_user_id: string | null;
  last_health_check_at: string | null;
  last_health_status: CollaborationHealthStatus | null;
  last_health_error: string | null;
  created_at: string | null;
}

/** The link of the signed-in user with a personal account. */
export interface CollaborationIdentity {
  id: string;
  platform_type: CollaborationPlatform;
  external_user_id: string;
  external_email: string | null;
  has_calendar_access: boolean;
  verified_at: string | null;
}

export interface CalendarBinding {
  id: string;
  user_id: string;
  provider: CalendarProvider;
  external_calendar_id: string;
  external_calendar_name: string | null;
  sync_direction: CalendarSyncDirection;
  sync_crm_meetings: boolean;
  sync_field_service_visits: boolean;
  sync_approved_leaves: boolean;
  sync_tax_deadlines: boolean;
  last_synced_at: string | null;
  last_sync_error: string | null;
  created_at: string | null;
}

export interface CalendarBindingPayload {
  provider: CalendarProvider;
  external_calendar_id: string;
  external_calendar_name?: string;
  sync_direction: CalendarSyncDirection;
  sync_crm_meetings: boolean;
  sync_field_service_visits: boolean;
  sync_approved_leaves: boolean;
  sync_tax_deadlines: boolean;
}

export type CalendarBindingChanges = Partial<Pick<CalendarBindingPayload, 'sync_direction' | CalendarSyncFlag>>;

export interface ProviderCalendar {
  id: string;
  name: string;
}

export interface CollaborationStatus {
  integrations: CollaborationIntegration[];
  identities: CollaborationIdentity[];
  calendar_bindings: CalendarBinding[];
  /** Whether the operator of the platform configured the application of each provider at all. */
  platforms: Record<CollaborationPlatform, { configured: boolean }>;
}

export interface OAuthAuthorizeUrl {
  authorize_url: string;
  state: string;
  redirect_uri: string;
}

export interface OAuthCallbackPayload {
  code: string;
  state: string;
  purpose: CollaborationOAuthPurpose;
}

export interface OAuthCallbackResult {
  purpose: CollaborationOAuthPurpose;
  integration?: CollaborationIntegration;
  identity?: CollaborationIdentity;
}

export interface ChatChannel {
  id: string;
  name: string;
}

export interface CalendarSyncReport {
  pushed: number;
  removed: number;
  pulled: number;
  echoes: number;
  failed: number;
  error: string | null;
}

export interface CalendarSyncResult {
  binding: CalendarBinding;
  report: CalendarSyncReport | null;
}

/** One line of the delivery log of the approval cards. */
export interface ApprovalCardDelivery {
  id: string;
  approval_instance_id: string;
  approval_step_id: string | null;
  recipient_user_id: string;
  recipient_name: string | null;
  platform_type: CollaborationPlatform;
  card_state: ApprovalCardState;
  action_comment: string | null;
  actioned_at: string | null;
  expires_at: string | null;
  created_at: string | null;
}

export interface ApprovalDeliveryFilter {
  platform_type?: CollaborationPlatform;
  card_state?: ApprovalCardState;
  recipient_user_id?: string;
  from?: string;
  to?: string;
  page?: number;
  per_page?: number;
}
