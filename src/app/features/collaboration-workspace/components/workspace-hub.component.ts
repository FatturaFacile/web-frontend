import { Component, inject, input, output, signal } from '@angular/core';
import { NzMessageService } from 'ng-zorro-antd/message';
import { TranslateService } from '@core';
import { CollaborationIntegrationService } from '../data-access/collaboration-integration.service';
import { apiErrorText, OAUTH_PENDING_KEY, PendingOAuth } from '../collaboration-workspace.util';
import {
  ChatChannel,
  COLLABORATION_PLATFORMS,
  CollaborationIntegration,
  CollaborationPlatform,
  CollaborationStatus,
} from '../models/collaboration-workspace.models';
import { WorkspaceConnectionCardComponent } from './workspace-connection-card.component';

/** The workspace hub for administrators: one connection card per platform (Microsoft Teams / Entra, Slack, Google Workspace). */
@Component({
  selector: 'app-workspace-hub',
  imports: [WorkspaceConnectionCardComponent],
  template: `
    <div class="grid">
      @for (platform of platforms; track platform) {
        <app-workspace-connection-card
          [platform]="platform"
          [integration]="integrationOf(platform)"
          [configured]="status()?.platforms?.[platform]?.configured ?? false"
          [channels]="channelsOf(platform)"
          [busy]="busy() === platform"
          (connect)="connect($event)"
          (disconnect)="disconnect($event)"
          (healthCheck)="checkHealth($event)"
          (channelsRequested)="loadChannels($event)"
          (channelChange)="saveChannel($event.integration, $event.channelId)"
        />
      }
    </div>
  `,
  styles: `
    .grid {
      display: grid;
      grid-template-columns: repeat(auto-fit, minmax(320px, 1fr));
      gap: 16px;
    }
  `,
})
export class WorkspaceHubComponent {
  private readonly api = inject(CollaborationIntegrationService);
  private readonly message = inject(NzMessageService);
  private readonly translate = inject(TranslateService);

  readonly status = input<CollaborationStatus | null>(null);
  readonly changed = output<void>();

  protected readonly platforms = COLLABORATION_PLATFORMS;
  protected readonly busy = signal<CollaborationPlatform | null>(null);
  private readonly channels = signal<Record<string, readonly ChatChannel[]>>({});

  protected integrationOf(platform: CollaborationPlatform): CollaborationIntegration | null {
    return this.status()?.integrations.find((integration) => integration.platform_type === platform) ?? null;
  }

  protected channelsOf(platform: CollaborationPlatform): readonly ChatChannel[] {
    return this.channels()[platform] ?? [];
  }

  /** Sends the administrator to the consent page of the provider; the callback page finishes the connection. */
  protected connect(platform: CollaborationPlatform): void {
    this.busy.set(platform);
    this.api.getAuthorizeUrl(platform, 'workspace').subscribe({
      next: (response) => {
        const pending: PendingOAuth = { platform, purpose: 'workspace', state: response.data.state };
        sessionStorage.setItem(OAUTH_PENDING_KEY, JSON.stringify(pending));
        window.location.assign(response.data.authorize_url);
      },
      error: (error: unknown) => {
        this.busy.set(null);
        this.message.error(apiErrorText(error, this.translate.instant('COLLAB_WS_UI.HUB.CONNECT_FAILED')));
      },
    });
  }

  protected disconnect(integration: CollaborationIntegration): void {
    this.busy.set(integration.platform_type);
    this.api.disconnect(integration.id).subscribe({
      next: () => {
        this.busy.set(null);
        this.message.success(this.translate.instant('COLLAB_WS_UI.HUB.DISCONNECTED'));
        this.changed.emit();
      },
      error: (error: unknown) => {
        this.busy.set(null);
        this.message.error(apiErrorText(error, this.translate.instant('COLLAB_WS_UI.COMMON.ERROR')));
      },
    });
  }

  protected checkHealth(integration: CollaborationIntegration): void {
    this.busy.set(integration.platform_type);
    this.api.checkHealth(integration.id).subscribe({
      next: (response) => {
        this.busy.set(null);
        if (response.data.last_health_status === 'healthy') {
          this.message.success(this.translate.instant('COLLAB_WS_UI.HUB.HEALTH_OK'));
        } else {
          this.message.warning(this.translate.instant('COLLAB_WS_UI.HUB.HEALTH_FAILING'));
        }
        this.changed.emit();
      },
      error: (error: unknown) => {
        this.busy.set(null);
        this.message.error(apiErrorText(error, this.translate.instant('COLLAB_WS_UI.COMMON.ERROR')));
      },
    });
  }

  protected loadChannels(integration: CollaborationIntegration): void {
    if (this.channels()[integration.platform_type]) {
      return;
    }
    this.api.getChannels(integration.id).subscribe({
      next: (response) => this.channels.update((current) => ({ ...current, [integration.platform_type]: response.data })),
      error: (error: unknown) => this.message.error(apiErrorText(error, this.translate.instant('COLLAB_WS_UI.HUB.CHANNELS_FAILED'))),
    });
  }

  protected saveChannel(integration: CollaborationIntegration, channelId: string | null): void {
    this.api.updateIntegration(integration.id, { default_alerts_channel_id: channelId }).subscribe({
      next: () => {
        this.message.success(this.translate.instant('COLLAB_WS_UI.HUB.CHANNEL_SAVED'));
        this.changed.emit();
      },
      error: (error: unknown) => this.message.error(apiErrorText(error, this.translate.instant('COLLAB_WS_UI.COMMON.ERROR'))),
    });
  }
}
