import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { CollaborationIntegrationService } from './collaboration-integration.service';

const envelope = (data: unknown) => ({ success: true, message: '', data });

describe('CollaborationIntegrationService', () => {
  let service: CollaborationIntegrationService;
  let http: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [CollaborationIntegrationService, provideHttpClient(), provideHttpClientTesting()],
    });
    service = TestBed.inject(CollaborationIntegrationService);
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => http.verify());

  it('loads the status of the integration', () => {
    service.getStatus().subscribe((response) => expect(response.data.integrations).toEqual([]));

    const req = http.expectOne((r) => r.url.endsWith('/collaboration/status'));
    expect(req.request.method).toBe('GET');
    req.flush(envelope({ integrations: [], identities: [], calendar_bindings: [], platforms: {} }));
  });

  it('asks the authorize URL of the platform with the purpose, using the route segment of the platform', () => {
    service.getAuthorizeUrl('microsoft_teams_entra_graph', 'workspace').subscribe();
    const teams = http.expectOne((r) => r.url.endsWith('/collaboration/oauth/teams/authorize-url'));
    expect(teams.request.method).toBe('POST');
    expect(teams.request.body).toEqual({ purpose: 'workspace' });
    teams.flush(envelope({ authorize_url: 'https://login.example', state: 's', redirect_uri: 'https://app/cb' }));

    service.getAuthorizeUrl('google_workspace', 'identity').subscribe();
    const google = http.expectOne((r) => r.url.endsWith('/collaboration/oauth/google/authorize-url'));
    expect(google.request.body).toEqual({ purpose: 'identity' });
    google.flush(envelope({}));
  });

  it('posts the code and the state of the consent to the callback', () => {
    service.completeOAuth('slack_app', { code: 'abc', state: 'xyz', purpose: 'workspace' }).subscribe();

    const req = http.expectOne((r) => r.url.endsWith('/collaboration/oauth/slack/callback'));
    expect(req.request.method).toBe('POST');
    expect(req.request.body).toEqual({ code: 'abc', state: 'xyz', purpose: 'workspace' });
    req.flush(envelope({ purpose: 'workspace' }));
  });

  it('links and unlinks a personal identity', () => {
    service.linkIdentity('slack_app', 'code', 'state').subscribe();
    const link = http.expectOne((r) => r.url.endsWith('/collaboration/identity/link'));
    expect(link.request.method).toBe('POST');
    expect(link.request.body).toEqual({ platform: 'slack', code: 'code', state: 'state' });
    link.flush(envelope({}));

    service.unlinkIdentity('microsoft_teams_entra_graph').subscribe();
    const unlink = http.expectOne((r) => r.url.endsWith('/collaboration/identity/unlink/teams'));
    expect(unlink.request.method).toBe('DELETE');
    unlink.flush(envelope(null));
  });

  it('updates, checks and disconnects a workspace and lists its channels', () => {
    service.updateIntegration('i1', { default_alerts_channel_id: 'C1' }).subscribe();
    const update = http.expectOne((r) => r.url.endsWith('/collaboration/integrations/i1'));
    expect(update.request.method).toBe('PATCH');
    expect(update.request.body).toEqual({ default_alerts_channel_id: 'C1' });
    update.flush(envelope({}));

    service.getChannels('i1').subscribe((response) => expect(response.data).toEqual([{ id: 'C1', name: '#general' }]));
    http.expectOne((r) => r.url.endsWith('/collaboration/integrations/i1/channels')).flush(envelope([{ id: 'C1', name: '#general' }]));

    service.checkHealth('i1').subscribe();
    const health = http.expectOne((r) => r.url.endsWith('/collaboration/integrations/i1/health-check'));
    expect(health.request.method).toBe('POST');
    health.flush(envelope({}));

    service.disconnect('i1').subscribe();
    const remove = http.expectOne((r) => r.url.endsWith('/collaboration/integrations/i1') && r.method === 'DELETE');
    remove.flush(envelope(null));
  });

  it('manages the calendar bindings and triggers a manual sync', () => {
    service.getProviderCalendars('google_calendar').subscribe();
    http.expectOne((r) => r.url.endsWith('/collaboration/calendar-providers/google_calendar/calendars')).flush(envelope([]));

    service
      .createBinding({
        provider: 'microsoft_graph_outlook',
        external_calendar_id: 'cal-1',
        sync_direction: 'erp_to_calendar_only',
        sync_crm_meetings: true,
        sync_field_service_visits: false,
        sync_approved_leaves: true,
        sync_tax_deadlines: false,
      })
      .subscribe();
    const create = http.expectOne((r) => r.url.endsWith('/collaboration/calendar-bindings') && r.method === 'POST');
    expect(create.request.body).toMatchObject({ provider: 'microsoft_graph_outlook', sync_approved_leaves: true });
    create.flush(envelope({}));

    service.updateBinding('b1', { sync_tax_deadlines: true }).subscribe();
    const update = http.expectOne((r) => r.url.endsWith('/collaboration/calendar-bindings/b1') && r.method === 'PATCH');
    expect(update.request.body).toEqual({ sync_tax_deadlines: true });
    update.flush(envelope({}));

    service.syncNow('b1').subscribe();
    const sync = http.expectOne((r) => r.url.endsWith('/collaboration/calendar-bindings/b1/sync-now'));
    expect(sync.request.method).toBe('POST');
    sync.flush(envelope({}));

    service.deleteBinding('b1').subscribe();
    http.expectOne((r) => r.url.endsWith('/collaboration/calendar-bindings/b1') && r.method === 'DELETE').flush(envelope(null));
  });

  it('filters the delivery log of the approval cards', () => {
    service.getDeliveries({ platform_type: 'slack_app', card_state: 'approved_in_chat', page: 2 }).subscribe();

    const req = http.expectOne((r) => r.url.endsWith('/collaboration/deliveries'));
    expect(req.request.params.get('platform_type')).toBe('slack_app');
    expect(req.request.params.get('card_state')).toBe('approved_in_chat');
    expect(req.request.params.get('page')).toBe('2');
    req.flush({ success: true, message: '', data: [], meta: { current_page: 2, last_page: 2, per_page: 25, total: 30 } });
  });
});
