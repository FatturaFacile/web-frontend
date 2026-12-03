import { ComponentFixture, TestBed } from '@angular/core/testing';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { provideNzIcons } from 'ng-zorro-antd/icon';
import { TranslateService } from '@core';
import { icons } from '../../../icons-provider';
import { integration } from '../collaboration-workspace.fixtures';
import { CollaborationIntegration } from '../models/collaboration-workspace.models';
import { WorkspaceConnectionCardComponent } from './workspace-connection-card.component';

const translateSpy = {
  translate: vi.fn().mockImplementation((key: string) => key),
  instant: vi.fn().mockImplementation((key: string) => key),
};

describe('WorkspaceConnectionCardComponent', () => {
  let fixture: ComponentFixture<WorkspaceConnectionCardComponent>;

  const text = (): string => (fixture.nativeElement as HTMLElement).textContent ?? '';
  const query = (testId: string): HTMLElement | null => (fixture.nativeElement as HTMLElement).querySelector(`[data-testid="${testId}"]`);

  beforeEach(async () => {
    vi.clearAllMocks();
    await TestBed.configureTestingModule({
      imports: [WorkspaceConnectionCardComponent],
      providers: [{ provide: TranslateService, useValue: translateSpy }, provideNzIcons(icons)],
    }).compileComponents();
    fixture = TestBed.createComponent(WorkspaceConnectionCardComponent);
  });

  function render(inputs: { integration?: CollaborationIntegration | null; configured?: boolean; platform?: string }): void {
    fixture.componentRef.setInput('platform', inputs.platform ?? 'slack_app');
    fixture.componentRef.setInput('integration', inputs.integration ?? null);
    fixture.componentRef.setInput('configured', inputs.configured ?? true);
    fixture.detectChanges();
  }

  it('offers to connect a platform the company has not connected yet', () => {
    render({});

    expect(text()).toContain('COLLAB_WS_UI.STATUS.NOT_CONNECTED');
    expect(query('connection-connect')).not.toBeNull();
    expect(query('connection-disconnect')).toBeNull();
  });

  it('emits the platform when the administrator clicks connect', () => {
    render({ platform: 'microsoft_teams_entra_graph' });
    const connect = vi.fn();
    fixture.componentInstance.connect.subscribe(connect);

    query('connection-connect')?.click();

    expect(connect).toHaveBeenCalledWith('microsoft_teams_entra_graph');
  });

  it('disables connect and says why when the operator did not configure the provider', () => {
    render({ configured: false });

    expect(query('connection-not-configured')).not.toBeNull();
    expect((query('connection-connect') as HTMLButtonElement).disabled).toBe(true);
  });

  it('shows a connected workspace with its external id and a healthy status', () => {
    render({ integration: integration() });

    expect(text()).toContain('COLLAB_WS_UI.STATUS.CONNECTED');
    expect(text()).toContain('Acme Slack');
    expect(text()).toContain('T0123');
    expect(query('connection-connect')).toBeNull();
    expect(query('connection-health')).not.toBeNull();
  });

  it('flags a failing connection with the error of the last health check', () => {
    render({ integration: integration({ last_health_status: 'failing', last_health_error: 'invalid_auth' }) });

    expect(text()).toContain('COLLAB_WS_UI.STATUS.FAILING');
    expect(query('connection-error')?.textContent).toContain('invalid_auth');
  });

  it('shows the alerts channel selector for chat platforms only', () => {
    render({ integration: integration() });
    expect(query('connection-channel')).not.toBeNull();

    fixture = TestBed.createComponent(WorkspaceConnectionCardComponent);
    render({ platform: 'google_workspace', integration: integration({ platform_type: 'google_workspace' }) });
    expect(query('connection-channel')).toBeNull();
  });

  it('asks for confirmation before it emits the disconnect', () => {
    const current = integration();
    render({ integration: current });
    const disconnect = vi.fn();
    fixture.componentInstance.disconnect.subscribe(disconnect);

    query('connection-disconnect')?.click();
    fixture.detectChanges();
    expect(disconnect).not.toHaveBeenCalled();

    (fixture.componentInstance as unknown as { confirmDisconnect(): void }).confirmDisconnect();
    expect(disconnect).toHaveBeenCalledWith(current);
  });

  it('emits the health check of the workspace', () => {
    const current = integration();
    render({ integration: current });
    const check = vi.fn();
    fixture.componentInstance.healthCheck.subscribe(check);

    query('connection-health')?.click();

    expect(check).toHaveBeenCalledWith(current);
  });
});
