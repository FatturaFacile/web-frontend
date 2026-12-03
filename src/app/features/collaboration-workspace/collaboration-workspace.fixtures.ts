import {
  ApprovalCardDelivery,
  CalendarBinding,
  CollaborationIdentity,
  CollaborationIntegration,
  CollaborationStatus,
} from './models/collaboration-workspace.models';

export function integration(overrides: Partial<CollaborationIntegration> = {}): CollaborationIntegration {
  return {
    id: 'int-1',
    platform_type: 'slack_app',
    external_tenant_or_workspace_id: 'T0123',
    external_workspace_name: 'Acme Slack',
    default_alerts_channel_id: null,
    bot_user_id: 'U0BOT',
    is_active: true,
    has_credentials: true,
    connected_by_user_id: 'user-1',
    last_health_check_at: '2026-12-03T09:00:00Z',
    last_health_status: 'healthy',
    last_health_error: null,
    created_at: '2026-12-01T10:00:00Z',
    ...overrides,
  };
}

export function identity(overrides: Partial<CollaborationIdentity> = {}): CollaborationIdentity {
  return {
    id: 'ident-1',
    platform_type: 'microsoft_teams_entra_graph',
    external_user_id: 'aad-oid-1',
    external_email: 'anna@acme.example',
    has_calendar_access: true,
    verified_at: '2026-12-02T08:00:00Z',
    ...overrides,
  };
}

export function binding(overrides: Partial<CalendarBinding> = {}): CalendarBinding {
  return {
    id: 'bind-1',
    user_id: 'user-1',
    provider: 'microsoft_graph_outlook',
    external_calendar_id: 'cal-1',
    external_calendar_name: 'Calendar',
    sync_direction: 'bi_directional',
    sync_crm_meetings: true,
    sync_field_service_visits: true,
    sync_approved_leaves: false,
    sync_tax_deadlines: false,
    last_synced_at: '2026-12-03T09:15:00Z',
    last_sync_error: null,
    created_at: '2026-12-02T08:30:00Z',
    ...overrides,
  };
}

export function delivery(overrides: Partial<ApprovalCardDelivery> = {}): ApprovalCardDelivery {
  return {
    id: 'del-1',
    approval_instance_id: 'inst-1',
    approval_step_id: 'step-1',
    recipient_user_id: 'user-1',
    recipient_name: 'Anna Rossi',
    platform_type: 'slack_app',
    card_state: 'pending_action',
    action_comment: null,
    actioned_at: null,
    expires_at: '2026-12-06T09:00:00Z',
    created_at: '2026-12-03T09:00:00Z',
    ...overrides,
  };
}

export function status(overrides: Partial<CollaborationStatus> = {}): CollaborationStatus {
  return {
    integrations: [integration()],
    identities: [identity()],
    calendar_bindings: [binding()],
    platforms: {
      microsoft_teams_entra_graph: { configured: true },
      slack_app: { configured: true },
      google_workspace: { configured: false },
    },
    ...overrides,
  };
}
