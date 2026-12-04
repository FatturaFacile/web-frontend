import { Component, computed, inject, OnInit, signal } from '@angular/core';
import { NzAlertModule } from 'ng-zorro-antd/alert';
import { NzCardModule } from 'ng-zorro-antd/card';
import { NzSpinModule } from 'ng-zorro-antd/spin';
import { NzTabsModule } from 'ng-zorro-antd/tabs';
import { PermissionsService, TranslateService } from '@core';
import { PageHeaderComponent, TranslatePipe } from '@shared';
import { ApprovalDeliveryLogComponent } from './components/approval-delivery-log.component';
import { CalendarBindingsPanelComponent } from './components/calendar-bindings-panel.component';
import { PersonalAccountsPanelComponent } from './components/personal-accounts-panel.component';
import { WorkspaceHubComponent } from './components/workspace-hub.component';
import { apiErrorText, COLLABORATION_WORKSPACE_MODULE } from './collaboration-workspace.util';
import { CollaborationIntegrationService } from './data-access/collaboration-integration.service';
import { CollaborationStatus } from './models/collaboration-workspace.models';

/**
 * Integrations → Collaboration & Calendars (Mod 120): the workspace hub of the administrators (Teams, Slack, Google Workspace), the personal accounts and
 * calendar sync of every user, and the delivery log of the approval cards.
 */
@Component({
  selector: 'app-collaboration-workspace',
  imports: [
    NzAlertModule,
    NzCardModule,
    NzSpinModule,
    NzTabsModule,
    PageHeaderComponent,
    TranslatePipe,
    ApprovalDeliveryLogComponent,
    CalendarBindingsPanelComponent,
    PersonalAccountsPanelComponent,
    WorkspaceHubComponent,
  ],
  template: `
    <app-page-header [title]="'COLLAB_WS_UI.PAGE.TITLE' | translate" [subtitle]="'COLLAB_WS_UI.PAGE.SUBTITLE' | translate" />

    @if (error(); as message) {
      <nz-alert nzType="error" nzShowIcon [nzMessage]="message" data-testid="status-error" />
    }

    <nz-card>
      <nz-spin [nzSpinning]="loading()">
        <nz-tabs [(nzSelectedIndex)]="tab">
          @if (isAdmin()) {
            <nz-tab [nzTitle]="'COLLAB_WS_UI.PAGE.TAB_WORKSPACES' | translate">
              <app-workspace-hub [status]="status()" (changed)="load()" />
            </nz-tab>
          }
          <nz-tab [nzTitle]="'COLLAB_WS_UI.PAGE.TAB_PERSONAL' | translate">
            <h3>{{ 'COLLAB_WS_UI.ACCOUNTS.TITLE' | translate }}</h3>
            <app-personal-accounts-panel [identities]="status()?.identities ?? []" [integrations]="status()?.integrations ?? []" (changed)="load()" />
            <h3 class="section">{{ 'COLLAB_WS_UI.CALENDAR.TITLE' | translate }}</h3>
            <app-calendar-bindings-panel [bindings]="status()?.calendar_bindings ?? []" [identities]="status()?.identities ?? []" (changed)="load()" />
          </nz-tab>
          @if (isAdmin()) {
            <nz-tab [nzTitle]="'COLLAB_WS_UI.PAGE.TAB_LOG' | translate">
              <ng-template nz-tab>
                <app-approval-delivery-log />
              </ng-template>
            </nz-tab>
          }
        </nz-tabs>
      </nz-spin>
    </nz-card>
  `,
  styles: `
    .section {
      margin-top: 24px;
    }
  `,
})
export class CollaborationWorkspaceComponent implements OnInit {
  private readonly api = inject(CollaborationIntegrationService);
  private readonly permissions = inject(PermissionsService);
  private readonly translate = inject(TranslateService);

  protected readonly status = signal<CollaborationStatus | null>(null);
  protected readonly loading = signal(false);
  protected readonly error = signal<string | null>(null);
  protected tab = 0;

  /** Administrators connect the workspaces and read the log; every member manages the personal accounts and calendars. */
  protected readonly isAdmin = computed(() => this.permissions.canWrite(COLLABORATION_WORKSPACE_MODULE));

  ngOnInit(): void {
    this.load();
  }

  load(): void {
    this.loading.set(true);
    this.api.getStatus().subscribe({
      next: (response) => {
        this.loading.set(false);
        this.error.set(null);
        this.status.set(response.data);
      },
      error: (error: unknown) => {
        this.loading.set(false);
        this.error.set(apiErrorText(error, this.translate.instant('COLLAB_WS_UI.COMMON.ERROR')));
      },
    });
  }
}
