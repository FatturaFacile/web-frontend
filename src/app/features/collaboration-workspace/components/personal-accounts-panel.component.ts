import { Component, computed, inject, input, output, signal } from '@angular/core';
import { NzButtonModule } from 'ng-zorro-antd/button';
import { NzMessageService } from 'ng-zorro-antd/message';
import { NzPopconfirmModule } from 'ng-zorro-antd/popconfirm';
import { NzTableModule } from 'ng-zorro-antd/table';
import { NzTagModule } from 'ng-zorro-antd/tag';
import { TranslateService } from '@core';
import { TranslatePipe } from '@shared';
import { CollaborationIntegrationService } from '../data-access/collaboration-integration.service';
import { apiErrorText, OAUTH_PENDING_KEY, PendingOAuth, platformIcon } from '../collaboration-workspace.util';
import {
  COLLABORATION_PLATFORMS,
  CollaborationIdentity,
  CollaborationIntegration,
  CollaborationPlatform,
} from '../models/collaboration-workspace.models';

interface AccountRow {
  platform: CollaborationPlatform;
  /** The company connected this platform, so the user can link an account. */
  available: boolean;
  identity: CollaborationIdentity | null;
}

/**
 * The personal Microsoft Teams, Slack and Google accounts of the user: linking one (OAuth2 / OpenID Connect) lets the user receive approval cards in a
 * one to one chat, preview records and ask the Copilot in the chat, and gives the calendar sync access to Outlook or Google.
 */
@Component({
  selector: 'app-personal-accounts-panel',
  imports: [NzButtonModule, NzPopconfirmModule, NzTableModule, NzTagModule, TranslatePipe],
  template: `
    <nz-table #table [nzData]="rows()" [nzShowPagination]="false" nzSize="small">
      <thead>
        <tr>
          <th>{{ 'COLLAB_WS_UI.ACCOUNTS.PLATFORM' | translate }}</th>
          <th>{{ 'COLLAB_WS_UI.ACCOUNTS.ACCOUNT' | translate }}</th>
          <th>{{ 'COLLAB_WS_UI.ACCOUNTS.STATUS' | translate }}</th>
          <th>{{ 'COLLAB_WS_UI.ACCOUNTS.ACTIONS' | translate }}</th>
        </tr>
      </thead>
      <tbody>
        @for (row of table.data; track row.platform) {
          <tr data-testid="account-row">
            <td><i [class]="iconOf(row.platform)" aria-hidden="true"></i> {{ 'COLLAB_WS_UI.PLATFORM.' + row.platform.toUpperCase() | translate }}</td>
            <td>{{ row.identity?.external_email || row.identity?.external_user_id || '—' }}</td>
            <td>
              @if (row.identity) {
                <nz-tag nzColor="green">{{ 'COLLAB_WS_UI.ACCOUNTS.LINKED' | translate }}</nz-tag>
              } @else if (row.available) {
                <nz-tag>{{ 'COLLAB_WS_UI.ACCOUNTS.NOT_LINKED' | translate }}</nz-tag>
              } @else {
                <nz-tag nzColor="orange" data-testid="account-unavailable">{{ 'COLLAB_WS_UI.ACCOUNTS.WORKSPACE_MISSING' | translate }}</nz-tag>
              }
            </td>
            <td>
              @if (row.identity) {
                <button
                  nz-button
                  nzDanger
                  nzSize="small"
                  type="button"
                  nz-popconfirm
                  [nzPopconfirmTitle]="'COLLAB_WS_UI.ACCOUNTS.CONFIRM_UNLINK' | translate"
                  (nzOnConfirm)="unlink(row.platform)"
                  data-testid="account-unlink"
                >
                  {{ 'COLLAB_WS_UI.ACCOUNTS.UNLINK' | translate }}
                </button>
              } @else {
                <button nz-button nzType="primary" nzSize="small" type="button" [disabled]="!row.available" [nzLoading]="busy() === row.platform" (click)="link(row.platform)" data-testid="account-link">
                  {{ 'COLLAB_WS_UI.ACCOUNTS.LINK' | translate }}
                </button>
              }
            </td>
          </tr>
        }
      </tbody>
    </nz-table>
  `,
})
export class PersonalAccountsPanelComponent {
  private readonly api = inject(CollaborationIntegrationService);
  private readonly message = inject(NzMessageService);
  private readonly translate = inject(TranslateService);

  readonly identities = input<readonly CollaborationIdentity[]>([]);
  readonly integrations = input<readonly CollaborationIntegration[]>([]);
  readonly changed = output<void>();

  protected readonly busy = signal<CollaborationPlatform | null>(null);

  protected readonly rows = computed<AccountRow[]>(() =>
    COLLABORATION_PLATFORMS.map((platform) => ({
      platform,
      available: this.integrations().some((integration) => integration.platform_type === platform && integration.is_active),
      identity: this.identities().find((identity) => identity.platform_type === platform) ?? null,
    })),
  );

  protected iconOf(platform: CollaborationPlatform): string {
    return platformIcon(platform);
  }

  /** Sends the user to the consent page of the provider; the callback page finishes the link. */
  protected link(platform: CollaborationPlatform): void {
    this.busy.set(platform);
    this.api.getAuthorizeUrl(platform, 'identity').subscribe({
      next: (response) => {
        const pending: PendingOAuth = { platform, purpose: 'identity', state: response.data.state };
        sessionStorage.setItem(OAUTH_PENDING_KEY, JSON.stringify(pending));
        window.location.assign(response.data.authorize_url);
      },
      error: (error: unknown) => {
        this.busy.set(null);
        this.message.error(apiErrorText(error, this.translate.instant('COLLAB_WS_UI.ACCOUNTS.LINK_FAILED')));
      },
    });
  }

  protected unlink(platform: CollaborationPlatform): void {
    this.api.unlinkIdentity(platform).subscribe({
      next: () => {
        this.message.success(this.translate.instant('COLLAB_WS_UI.ACCOUNTS.UNLINKED'));
        this.changed.emit();
      },
      error: (error: unknown) => this.message.error(apiErrorText(error, this.translate.instant('COLLAB_WS_UI.COMMON.ERROR'))),
    });
  }
}
