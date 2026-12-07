import { DatePipe } from '@angular/common';
import { Component, computed, input, output } from '@angular/core';
import { NzAlertModule } from 'ng-zorro-antd/alert';
import { NzButtonModule } from 'ng-zorro-antd/button';
import { NzCardModule } from 'ng-zorro-antd/card';
import { NzDescriptionsModule } from 'ng-zorro-antd/descriptions';
import { NzModalModule } from 'ng-zorro-antd/modal';
import { NzSelectModule } from 'ng-zorro-antd/select';
import { NzTagModule } from 'ng-zorro-antd/tag';
import { FormsModule } from '@angular/forms';
import { TranslatePipe } from '@shared';
import { platformIcon } from '../collaboration-workspace.util';
import { ChatChannel, CollaborationIntegration, CollaborationPlatform } from '../models/collaboration-workspace.models';

/** The connection card of one platform in the workspace hub: status, workspace, alerts channel, health and the connect / disconnect actions. */
@Component({
  selector: 'app-workspace-connection-card',
  imports: [
    DatePipe,
    FormsModule,
    TranslatePipe,
    NzAlertModule,
    NzButtonModule,
    NzCardModule,
    NzDescriptionsModule,
    NzModalModule,
    NzSelectModule,
    NzTagModule,
  ],
  template: `
    <nz-card [nzTitle]="titleTpl" [nzExtra]="statusTpl" data-testid="connection-card">
      <ng-template #titleTpl>
        <i [class]="icon()" aria-hidden="true"></i>
        {{ 'COLLAB_WS_UI.PLATFORM.' + platform().toUpperCase() | translate }}
      </ng-template>
      <ng-template #statusTpl>
        @if (integration(); as current) {
          <nz-tag [nzColor]="current.last_health_status === 'failing' ? 'red' : 'green'" data-testid="connection-status">
            {{ (current.last_health_status === 'failing' ? 'COLLAB_WS_UI.STATUS.FAILING' : 'COLLAB_WS_UI.STATUS.CONNECTED') | translate }}
          </nz-tag>
        } @else {
          <nz-tag data-testid="connection-status">{{ 'COLLAB_WS_UI.STATUS.NOT_CONNECTED' | translate }}</nz-tag>
        }
      </ng-template>

      <p class="description">{{ 'COLLAB_WS_UI.PLATFORM_DESC.' + platform().toUpperCase() | translate }}</p>

      @if (!configured()) {
        <nz-alert nzType="warning" nzShowIcon [nzMessage]="'COLLAB_WS_UI.HUB.NOT_CONFIGURED' | translate" data-testid="connection-not-configured" />
      }

      @if (integration(); as current) {
        <nz-descriptions nzSize="small" [nzColumn]="1">
          <nz-descriptions-item [nzTitle]="'COLLAB_WS_UI.HUB.WORKSPACE' | translate">
            {{ current.external_workspace_name || current.external_tenant_or_workspace_id }}
          </nz-descriptions-item>
          <nz-descriptions-item [nzTitle]="'COLLAB_WS_UI.HUB.EXTERNAL_ID' | translate"><code>{{ current.external_tenant_or_workspace_id }}</code></nz-descriptions-item>
          <nz-descriptions-item [nzTitle]="'COLLAB_WS_UI.HUB.LAST_CHECK' | translate">
            {{ current.last_health_check_at ? (current.last_health_check_at | date: 'short') : ('COLLAB_WS_UI.HUB.NEVER' | translate) }}
          </nz-descriptions-item>
        </nz-descriptions>

        @if (current.last_health_error) {
          <nz-alert nzType="error" nzShowIcon [nzMessage]="current.last_health_error" data-testid="connection-error" />
        }

        @if (isChat()) {
          <div class="channel">
            <label [htmlFor]="'connection-channel-' + current.id">{{ 'COLLAB_WS_UI.HUB.ALERTS_CHANNEL' | translate }}</label>
            <nz-select
              [nzId]="'connection-channel-' + current.id"
              class="channel-select"
              nzAllowClear
              nzShowSearch
              [nzPlaceHolder]="'COLLAB_WS_UI.HUB.ALERTS_CHANNEL_PLACEHOLDER' | translate"
              [ngModel]="current.default_alerts_channel_id"
              (ngModelChange)="channelChange.emit({ integration: current, channelId: $event })"
              (nzOpenChange)="$event && channelsRequested.emit(current)"
              data-testid="connection-channel"
            >
              @for (channel of channels(); track channel.id) {
                <nz-option [nzValue]="channel.id" [nzLabel]="channel.name"></nz-option>
              }
              @if (current.default_alerts_channel_id && !hasChannel()) {
                <nz-option [nzValue]="current.default_alerts_channel_id" [nzLabel]="current.default_alerts_channel_id"></nz-option>
              }
            </nz-select>
          </div>
        }
      }

      <div class="actions">
        @if (integration(); as current) {
          <button nz-button type="button" [nzLoading]="busy()" (click)="healthCheck.emit(current)" data-testid="connection-health">
            {{ 'COLLAB_WS_UI.HUB.CHECK_HEALTH' | translate }}
          </button>
          <button nz-button nzDanger type="button" (click)="confirmOpen = true" data-testid="connection-disconnect">
            {{ 'COLLAB_WS_UI.HUB.DISCONNECT' | translate }}
          </button>
        } @else {
          <button nz-button nzType="primary" type="button" [disabled]="!configured()" [nzLoading]="busy()" (click)="connect.emit(platform())" data-testid="connection-connect">
            {{ 'COLLAB_WS_UI.HUB.CONNECT' | translate }}
          </button>
        }
      </div>
    </nz-card>

    <nz-modal
      [(nzVisible)]="confirmOpen"
      [nzTitle]="'COLLAB_WS_UI.HUB.DISCONNECT_TITLE' | translate"
      [nzOkText]="'COLLAB_WS_UI.HUB.DISCONNECT' | translate"
      [nzCancelText]="'COLLAB_WS_UI.COMMON.CANCEL' | translate"
      nzOkDanger
      (nzOnOk)="confirmDisconnect()"
      (nzOnCancel)="confirmOpen = false"
    >
      <ng-container *nzModalContent>
        <p data-testid="disconnect-warning">{{ 'COLLAB_WS_UI.HUB.DISCONNECT_WARNING' | translate }}</p>
      </ng-container>
    </nz-modal>
  `,
  styles: `
    .description {
      color: var(--ant-color-text-secondary, #666);
      min-height: 44px;
    }
    .channel {
      margin: 12px 0;
    }
    .channel-select {
      display: block;
      width: 100%;
      margin-top: 4px;
    }
    .actions {
      display: flex;
      gap: 8px;
      margin-top: 12px;
    }
  `,
})
export class WorkspaceConnectionCardComponent {
  readonly platform = input.required<CollaborationPlatform>();
  readonly integration = input<CollaborationIntegration | null>(null);
  readonly configured = input(true);
  readonly channels = input<readonly ChatChannel[]>([]);
  readonly busy = input(false);

  readonly connect = output<CollaborationPlatform>();
  readonly disconnect = output<CollaborationIntegration>();
  readonly healthCheck = output<CollaborationIntegration>();
  readonly channelsRequested = output<CollaborationIntegration>();
  readonly channelChange = output<{ integration: CollaborationIntegration; channelId: string | null }>();

  protected confirmOpen = false;

  protected readonly icon = computed(() => platformIcon(this.platform()));
  protected readonly isChat = computed(() => this.platform() !== 'google_workspace');
  protected readonly hasChannel = computed(() => {
    const selected = this.integration()?.default_alerts_channel_id;
    return selected ? this.channels().some((channel) => channel.id === selected) : true;
  });

  protected confirmDisconnect(): void {
    const current = this.integration();
    this.confirmOpen = false;
    if (current) {
      this.disconnect.emit(current);
    }
  }
}
