import { HttpErrorResponse } from '@angular/common/http';
import { describe, expect, it } from 'vitest';
import {
  apiErrorText,
  cardStateColor,
  platformIcon,
  platformProvider,
  platformSlug,
  providerPlatform,
  syncFlagKey,
} from './collaboration-workspace.util';

describe('collaboration workspace util', () => {
  it('maps a platform to the segment of the API routes', () => {
    expect(platformSlug('microsoft_teams_entra_graph')).toBe('teams');
    expect(platformSlug('slack_app')).toBe('slack');
    expect(platformSlug('google_workspace')).toBe('google');
  });

  it('maps a calendar provider to the platform whose account reaches it, and back', () => {
    expect(providerPlatform('microsoft_graph_outlook')).toBe('microsoft_teams_entra_graph');
    expect(providerPlatform('google_calendar')).toBe('google_workspace');
    expect(platformProvider('microsoft_teams_entra_graph')).toBe('microsoft_graph_outlook');
    expect(platformProvider('google_workspace')).toBe('google_calendar');
    expect(platformProvider('slack_app')).toBeNull();
  });

  it('gives every platform a logo', () => {
    expect(platformIcon('slack_app')).toContain('slack');
    expect(platformIcon('microsoft_teams_entra_graph')).toContain('microsoft');
    expect(platformIcon('google_workspace')).toContain('google');
  });

  it('colours the tag of each card state', () => {
    expect(cardStateColor('pending_action')).toBe('gold');
    expect(cardStateColor('approved_in_chat')).toBe('green');
    expect(cardStateColor('rejected_in_chat')).toBe('red');
    expect(cardStateColor('expired')).toBe('default');
  });

  it('turns a sync flag into the suffix of its translation key', () => {
    expect(syncFlagKey('sync_crm_meetings')).toBe('CRM_MEETINGS');
    expect(syncFlagKey('sync_approved_leaves')).toBe('APPROVED_LEAVES');
  });

  it('reads the detail of an RFC 7807 problem, then the message, then the fallback', () => {
    expect(apiErrorText(new HttpErrorResponse({ error: { detail: 'Detail', message: 'Message' } }), 'fallback')).toBe('Detail');
    expect(apiErrorText(new HttpErrorResponse({ error: { message: 'Message' } }), 'fallback')).toBe('Message');
    expect(apiErrorText(new HttpErrorResponse({ error: null }), 'fallback')).toBe('fallback');
    expect(apiErrorText(new Error('boom'), 'fallback')).toBe('fallback');
  });
});
