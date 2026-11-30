import { Component, signal } from '@angular/core';
import { NzTabsModule } from 'ng-zorro-antd/tabs';
import { PostureSetting } from '@core';
import { PageHeaderComponent, TranslatePipe } from '@shared';
import { MfaComplianceReportComponent } from './mfa-compliance-report.component';
import { SamlProviderFormComponent } from './saml-provider-form.component';
import { ScimGroupMappingsComponent } from './scim-group-mappings.component';
import { ScimLogsComponent } from './scim-logs.component';
import { SecurityAuditLogComponent } from './security-audit-log.component';
import { ScimTokenCardComponent } from './scim-token-card.component';
import { SecurityPolicyFormComponent } from './security-policy-form.component';
import { SecurityPostureCardComponent } from './security-posture-card.component';
import { SsoProviderFormComponent } from './sso-provider-form.component';

const TAB_POSTURE = 0;
const TAB_POLICY = 1;
const TAB_REPORT = 2;

/**
 * Enterprise authentication of the tenant: the security posture score, the security policy (passwords, second factor,
 * conditional access, sessions), the second factor compliance report, OpenID Connect SSO, SAML SSO and SCIM provisioning.
 */
@Component({
  selector: 'app-enterprise-security',
  imports: [
    NzTabsModule,
    PageHeaderComponent,
    TranslatePipe,
    SecurityPostureCardComponent,
    SecurityPolicyFormComponent,
    MfaComplianceReportComponent,
    SsoProviderFormComponent,
    SamlProviderFormComponent,
    ScimTokenCardComponent,
    ScimGroupMappingsComponent,
    ScimLogsComponent,
    SecurityAuditLogComponent,
  ],
  template: `
    <app-page-header [title]="'ENT_AUTH.TITLE' | translate" [subtitle]="'ENT_AUTH.SUBTITLE' | translate" />

    <nz-tabs [(nzSelectedIndex)]="selectedTab">
      <nz-tab [nzTitle]="'security.posture.tab' | translate">
        <ng-template nz-tab>
          <app-security-posture-card (settingSelected)="goToSetting($event)" />
        </ng-template>
      </nz-tab>
      <nz-tab [nzTitle]="'ENT_AUTH.TAB_POLICY' | translate">
        <ng-template nz-tab>
          <app-security-policy-form [highlight]="highlight()" />
        </ng-template>
      </nz-tab>
      <nz-tab [nzTitle]="'security.report.tab' | translate">
        <ng-template nz-tab>
          <app-mfa-compliance-report />
        </ng-template>
      </nz-tab>
      <nz-tab [nzTitle]="'ENT_AUTH.TAB_SSO' | translate">
        <ng-template nz-tab>
          <app-sso-provider-form />
        </ng-template>
      </nz-tab>
      <nz-tab [nzTitle]="'ENT_AUTH.TAB_SAML' | translate">
        <ng-template nz-tab>
          <app-saml-provider-form />
        </ng-template>
      </nz-tab>
      <nz-tab [nzTitle]="'ENT_AUTH.TAB_SCIM' | translate">
        <ng-template nz-tab>
          <app-scim-token-card />
          <app-scim-group-mappings />
          <app-scim-logs />
        </ng-template>
      </nz-tab>
      <nz-tab [nzTitle]="'security.audit.title' | translate">
        <ng-template nz-tab>
          <app-security-audit-log />
        </ng-template>
      </nz-tab>
    </nz-tabs>
  `,
})
export class EnterpriseSecurityComponent {
  protected readonly selectedTab = signal(TAB_POSTURE);
  protected readonly highlight = signal<PostureSetting | null>(null);

  /** A posture recommendation was chosen: open the tab that holds the setting and highlight it. */
  protected goToSetting(setting: PostureSetting): void {
    if (setting === 'two_factor.report') {
      this.selectedTab.set(TAB_REPORT);
      return;
    }
    // Null first, so choosing the same setting twice highlights it twice.
    this.highlight.set(null);
    this.selectedTab.set(TAB_POLICY);
    // The policy tab renders lazily: give it a turn before the highlight reaches it.
    setTimeout(() => this.highlight.set(setting));
  }
}
