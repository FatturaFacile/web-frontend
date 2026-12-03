import { HttpErrorResponse } from '@angular/common/http';
import {
  ApprovalCardState,
  CalendarProvider,
  CalendarSyncFlag,
  CollaborationPlatform,
} from './models/collaboration-workspace.models';

/** Permission modules of the API: the personal links and calendars of every member, the workspace hub for administrators. */
export const COLLABORATION_PERSONAL_MODULE = 'collaboration_personal';
export const COLLABORATION_WORKSPACE_MODULE = 'collaboration_workspace';

/** Where the browser lands after the consent of a provider; the page posts the code to the API. */
export const OAUTH_CALLBACK_PATH = '/integrations/collaboration/oauth-callback';

/** What the callback page needs to remember across the redirect to the provider. */
export const OAUTH_PENDING_KEY = 'collaboration-workspace.oauth-pending';

export interface PendingOAuth {
  platform: CollaborationPlatform;
  purpose: 'workspace' | 'identity';
  state: string;
}

/** The segment of the API routes for a platform. */
export function platformSlug(platform: CollaborationPlatform): 'teams' | 'slack' | 'google' {
  switch (platform) {
    case 'microsoft_teams_entra_graph':
      return 'teams';
    case 'slack_app':
      return 'slack';
    default:
      return 'google';
  }
}

/** Font Awesome class of the platform logo. */
export function platformIcon(platform: CollaborationPlatform): string {
  switch (platform) {
    case 'microsoft_teams_entra_graph':
      return 'fa-brands fa-microsoft';
    case 'slack_app':
      return 'fa-brands fa-slack';
    default:
      return 'fa-brands fa-google';
  }
}

/** The platform whose account the calendar of a provider is reached with. */
export function providerPlatform(provider: CalendarProvider): CollaborationPlatform {
  return provider === 'microsoft_graph_outlook' ? 'microsoft_teams_entra_graph' : 'google_workspace';
}

export function platformProvider(platform: CollaborationPlatform): CalendarProvider | null {
  switch (platform) {
    case 'microsoft_teams_entra_graph':
      return 'microsoft_graph_outlook';
    case 'google_workspace':
      return 'google_calendar';
    default:
      return null;
  }
}

/** Ant Design colour of the tag of a card state. */
export function cardStateColor(state: ApprovalCardState): string {
  switch (state) {
    case 'approved_in_chat':
      return 'green';
    case 'rejected_in_chat':
      return 'red';
    case 'expired':
      return 'default';
    default:
      return 'gold';
  }
}

/** Translation key suffix of a calendar sync flag (sync_crm_meetings becomes CRM_MEETINGS). */
export function syncFlagKey(flag: CalendarSyncFlag): string {
  return flag.replace(/^sync_/, '').toUpperCase();
}

/** The message of the API problem, or the fallback when the call failed without one. */
export function apiErrorText(error: unknown, fallback: string): string {
  if (error instanceof HttpErrorResponse) {
    const body = error.error as { detail?: unknown; message?: unknown } | null;
    for (const candidate of [body?.detail, body?.message]) {
      if (typeof candidate === 'string' && candidate !== '') {
        return candidate;
      }
    }
  }
  return fallback;
}
