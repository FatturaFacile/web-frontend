import { Routes } from '@angular/router';
import { moduleGuard, permissionKeyGuard, platformAdminGuard } from '@core';
import { ACCESS_REVIEW_PAGE } from './pages/access/access-review.page';
import { PRIVACY_COMPLIANCE_PAGE } from './pages/privacy/privacy-compliance.page';
import { SDI_CHANNEL_PAGE } from './pages/sdi-channel/sdi-channel.page';

export const SETTINGS_ROUTES: Routes = [
  {
    path: '',
    pathMatch: 'full',
    redirectTo: 'tenant',
  },
  {
    path: 'tenant',
    data: { breadcrumb: 'BREADCRUMB.IMPOSTAZIONI_AND_TENANT', title: 'PAGE_TITLE.IMPOSTAZIONI_TENANT' },
    loadComponent: () =>
      import('./settings.component').then((m) => m.SettingsComponent),
  },
  {
    path: 'omnichannel',
    canActivate: [moduleGuard('omnichannel', 'write')],
    data: { breadcrumb: 'NAV.OMNICHANNEL_SETTINGS', titleKey: 'NAV.OMNICHANNEL_SETTINGS' },
    loadComponent: () =>
      import('../omnichannel/settings/omnichannel-settings.component').then((m) => m.OmnichannelSettingsComponent),
  },
  {
    // Voice assistants (Mod 121): the settings live with the feature, this keeps them reachable from the settings area.
    path: 'voice-assistant',
    pathMatch: 'full',
    redirectTo: '/voice-assistant/settings',
  },
  {
    // Texts of the page come from the sandbox API, so the route data carries no translation key.
    path: 'sandbox',
    canActivate: [moduleGuard('sandbox_admin', 'read')],
    loadComponent: () =>
      import('../sandbox-demo/pages/sandbox-admin-page.component').then((m) => m.SandboxAdminPageComponent),
  },
  {
    path: 'profile/delegations',
    data: { breadcrumb: 'workflows.delegations.title', titleKey: 'workflows.delegations.title' },
    loadComponent: () =>
      import('../workflows/delegations.page').then((m) => m.DelegationsPageComponent),
  },
  {
    path: 'workflows/designer',
    canActivate: [moduleGuard('workflow_design', 'write')],
    data: { breadcrumb: 'workflows.designer.title', titleKey: 'workflows.designer.title' },
    loadComponent: () =>
      import('../workflows/workflow-designer.component').then((m) => m.WorkflowDesignerComponent),
  },
  {
    path: 'workflows/matrices',
    canActivate: [moduleGuard('workflow_design', 'write')],
    data: { breadcrumb: 'workflows.matrix.title', titleKey: 'workflows.matrix.title' },
    loadComponent: () =>
      import('../workflows/approval-matrix-editor.component').then((m) => m.ApprovalMatrixEditorComponent),
  },
  {
    path: 'workflows/calendars',
    canActivate: [moduleGuard('workflow_design', 'write')],
    data: { breadcrumb: 'workflows.calendar.title', titleKey: 'workflows.calendar.title' },
    loadComponent: () =>
      import('../workflows/business-calendar.component').then((m) => m.BusinessCalendarComponent),
  },
  {
    path: 'profile',
    data: { breadcrumb: 'PROFILE.TITLE', titleKey: 'PROFILE.TITLE' },
    loadComponent: () =>
      import('./pages/profile/profile-settings.component').then((m) => m.ProfileSettingsComponent),
  },
  {
    path: 'roles',
    canMatch: [permissionKeyGuard('settings.roles.view')],
    data: { breadcrumb: 'IAM.ROLES_TITLE', titleKey: 'IAM.ROLES_TITLE' },
    loadComponent: () => import('./pages/roles/roles-list.component').then((m) => m.RolesListComponent),
  },
  {
    path: 'roles/:id',
    canMatch: [permissionKeyGuard('settings.roles.view')],
    data: { breadcrumb: 'IAM.ROLES_TITLE', titleKey: 'IAM.ROLES_TITLE' },
    loadComponent: () => import('./pages/roles/role-detail.component').then((m) => m.RoleDetailComponent),
  },
  {
    path: 'security',
    data: { breadcrumb: 'SECURITY.TITLE', titleKey: 'SECURITY.TITLE' },
    loadComponent: () =>
      import('./pages/security/security-settings.component').then(
        (m) => m.SecuritySettingsComponent
      ),
  },
  {
    path: 'security/two-factor',
    canActivate: [moduleGuard('system', 'read')],
    data: { breadcrumb: 'TENANT_SECURITY.BREADCRUMB', titleKey: 'TENANT_SECURITY.TITLE' },
    loadComponent: () =>
      import('./pages/tenant-security/tenant-security-policy.component').then(
        (m) => m.TenantSecurityPolicyComponent
      ),
  },
  {
    path: 'security/enterprise',
    canActivate: [moduleGuard('system', 'read')],
    data: { breadcrumb: 'ENT_AUTH.TITLE', titleKey: 'ENT_AUTH.TITLE' },
    loadComponent: () =>
      import('./pages/enterprise-security/enterprise-security.component').then(
        (m) => m.EnterpriseSecurityComponent
      ),
  },
  {
    path: 'notifications',
    data: { breadcrumb: 'PLATFORM.NOTIFICATION_PREFERENCES', titleKey: 'PLATFORM.NOTIFICATION_PREFERENCES' },
    loadComponent: () =>
      import('./pages/notification-preferences/notification-preferences.component').then(
        (m) => m.NotificationPreferencesComponent
      ),
  },
  {
    path: 'recycle-bin',
    canActivate: [moduleGuard('platform', 'read')],
    data: { breadcrumb: 'PLATFORM.RECYCLE_BIN', titleKey: 'PLATFORM.RECYCLE_BIN' },
    loadComponent: () =>
      import('./pages/recycle-bin/recycle-bin.component').then((m) => m.RecycleBinComponent),
  },
  {
    path: 'sdi',
    canActivate: [moduleGuard('system', 'read')],
    data: { breadcrumb: 'NAV.SDI_SETTINGS', title: 'NAV.SDI_SETTINGS' },
    loadComponent: () => import('../sdi-cockpit/sdi-settings.component').then((m) => m.SdiSettingsComponent),
  },
  {
    path: 'sdi-channel',
    canActivate: [moduleGuard('system', 'read')],
    data: { breadcrumb: 'BREADCRUMB.CANALE_SDI', title: 'PAGE_TITLE.CANALE_DI_FATTURAZIONE_ELETTRONICA', page: SDI_CHANNEL_PAGE },
    loadComponent: () => import('@shared').then((m) => m.ResourcePageComponent),
  },
  {
    path: 'document-templates',
    canActivate: [moduleGuard('integrations', 'read')],
    data: { breadcrumb: 'DOCUMENT_TEMPLATES.TITLE', titleKey: 'DOCUMENT_TEMPLATES.TITLE' },
    loadComponent: () =>
      import('./pages/document-templates/document-templates.component').then(
        (m) => m.DocumentTemplatesComponent
      ),
  },
  {
    path: 'users',
    canActivate: [moduleGuard('system', 'read')],
    data: { breadcrumb: 'memberAccess.title', title: 'memberAccess.title' },
    loadComponent: () => import('./pages/users/users.component').then((m) => m.TenantUsersComponent),
  },
  {
    path: 'users/import',
    canActivate: [moduleGuard('system', 'read')],
    data: { breadcrumb: 'access.import.title', title: 'access.import.title' },
    loadComponent: () => import('./pages/users/users-import.component').then((m) => m.UsersImportComponent),
  },
  {
    path: 'access/invitations',
    canActivate: [moduleGuard('system', 'read')],
    data: { breadcrumb: 'access.invitations.title', title: 'access.invitations.title' },
    loadComponent: () => import('./pages/access/invitations.component').then((m) => m.AccessInvitationsComponent),
  },
  {
    path: 'access/roles',
    canActivate: [moduleGuard('system', 'read')],
    data: { breadcrumb: 'access.roles.title', title: 'access.roles.title' },
    loadComponent: () => import('./pages/access/roles.component').then((m) => m.AccessRolesComponent),
  },
  {
    path: 'access/teams',
    canActivate: [moduleGuard('system', 'read')],
    data: { breadcrumb: 'access.teams.title', title: 'access.teams.title' },
    loadComponent: () => import('./pages/access/teams.component').then((m) => m.AccessTeamsComponent),
  },
  {
    path: 'access/delegations',
    canActivate: [moduleGuard('system', 'read')],
    data: { breadcrumb: 'access.delegations.title', title: 'access.delegations.title' },
    loadComponent: () => import('./pages/access/delegations.component').then((m) => m.AccessDelegationsComponent),
  },
  {
    path: 'access/matrix',
    canActivate: [moduleGuard('system', 'read')],
    data: { breadcrumb: 'access.matrix.title', title: 'access.matrix.title' },
    loadComponent: () => import('./pages/access/matrix.component').then((m) => m.AccessMatrixComponent),
  },
  {
    path: 'audit',
    canActivate: [moduleGuard('audit_trail', 'read')],
    data: { breadcrumb: 'settings.audit.title', titleKey: 'settings.audit.title' },
    loadComponent: () =>
      import('./pages/audit/audit-log-page.component').then((m) => m.AuditLogPageComponent),
  },
  {
    path: 'access/audit',
    canActivate: [moduleGuard('system', 'read')],
    data: { breadcrumb: 'access.audit.title', title: 'access.audit.title' },
    loadComponent: () => import('./pages/access/audit.component').then((m) => m.AccessAuditComponent),
  },
  {
    path: 'access/review',
    canActivate: [moduleGuard('system', 'read')],
    data: {
      breadcrumb: 'NAV.ACCESS_REVIEW',
      title: 'PAGE_TITLE.ACCESS_REVIEW',
      page: ACCESS_REVIEW_PAGE,
    },
    loadComponent: () => import('@shared').then((m) => m.ResourcePageComponent),
  },
  {
    path: 'admin/user-tenants',
    canActivate: [platformAdminGuard],
    data: { breadcrumb: 'userTenants.title', title: 'userTenants.title' },
    loadComponent: () =>
      import('./pages/users/user-tenants.component').then((m) => m.UserTenantsComponent),
  },
  {
    path: 'admin/tenant-plan',
    canActivate: [platformAdminGuard],
    data: { breadcrumb: 'tenantPlan.title', title: 'tenantPlan.title' },
    loadComponent: () => import('./pages/users/tenant-plan.component').then((m) => m.TenantPlanComponent),
  },
  {
    path: 'admin/access-requests',
    canActivate: [moduleGuard('system', 'read')],
    data: { breadcrumb: 'NAV.ADMIN_ACCESS_REQUESTS', title: 'NAV.ADMIN_ACCESS_REQUESTS' },
    loadComponent: () =>
      import('./pages/access-requests/access-requests.component').then((m) => m.AccessRequestsComponent),
  },
  {
    path: 'webhooks',
    canActivate: [moduleGuard('integrations', 'read')],
    data: { breadcrumb: 'WEBHOOKS.TITLE', title: 'WEBHOOKS.TITLE' },
    loadComponent: () => import('./pages/webhooks/webhooks.component').then((m) => m.WebhooksComponent),
  },
  {
    path: 'mcp',
    canActivate: [moduleGuard('mcp_server', 'read')],
    data: { breadcrumb: 'BREADCRUMB.MCP_CONNECTIONS', title: 'PAGE_TITLE.MCP_CONNECTIONS' },
    loadComponent: () => import('../mcp/mcp-connections.component').then((m) => m.McpConnectionsComponent),
  },
  {
    path: 'numbering-series',
    canActivate: [moduleGuard('invoicing_settings', 'read')],
    data: { breadcrumb: 'BREADCRUMB.NUMBERING_SERIES', title: 'PAGE_TITLE.NUMBERING_SERIES' },
    loadComponent: () =>
      import('../numbering-series/numbering-series.component').then((m) => m.NumberingSeriesComponent),
  },
  {
    path: 'ai',
    canActivate: [moduleGuard('ai_admin', 'read')],
    data: { breadcrumb: 'AI_COG.SETTINGS_TITLE', title: 'AI_COG.SETTINGS_TITLE' },
    loadComponent: () =>
      import('../ai-cognitive/ai-settings-page.component').then((m) => m.AiSettingsPageComponent),
  },
  {
    path: 'ai-orchestrator',
    canActivate: [moduleGuard('ai_orchestrator', 'read')],
    data: { breadcrumb: 'AI_ORCH.NAV', title: 'AI_ORCH.TITLE' },
    loadChildren: () =>
      import('../ai-orchestrator/ai-orchestrator.routes').then((m) => m.AI_ORCHESTRATOR_ROUTES),
  },
  {
    path: 'tags',
    canActivate: [moduleGuard('system', 'read')],
    data: { breadcrumb: 'COLLABORATION.TAGS.TITLE', title: 'COLLABORATION.TAGS.TITLE' },
    loadComponent: () => import('./pages/tags/tags.component').then((m) => m.CollaborationTagsComponent),
  },
  {
    path: 'lookups',
    canActivate: [moduleGuard('system', 'read')],
    data: { breadcrumb: 'NAV.LOOKUP_TRANSLATIONS', title: 'NAV.LOOKUP_TRANSLATIONS' },
    loadComponent: () =>
      import('./pages/lookup-translations/lookup-translations.component').then((m) => m.LookupTranslationsComponent),
  },
  {
    path: 'localization',
    canActivate: [moduleGuard('system', 'read')],
    data: { breadcrumb: 'settings.localization.title', title: 'settings.localization.title' },
    loadComponent: () =>
      import('./pages/localization/localization-settings.component').then((m) => m.LocalizationSettingsComponent),
  },
  {
    path: 'translations',
    canActivate: [moduleGuard('system', 'read')],
    data: { breadcrumb: 'settings.translations.title', title: 'settings.translations.title' },
    loadComponent: () =>
      import('./pages/translations/translations-editor.component').then((m) => m.TranslationsEditorComponent),
  },
  {
    path: 'terminology',
    canActivate: [moduleGuard('system', 'read')],
    data: { breadcrumb: 'BREADCRUMB.I18N_CUSTOMIZER', title: 'I18N_CUSTOMIZER.TITLE' },
    loadComponent: () =>
      import('../i18n-customizer/i18n-customizer-admin.page').then((m) => m.I18nCustomizerAdminPageComponent),
  },
  {
    path: 'privacy/compliance',
    canActivate: [moduleGuard('system', 'read')],
    data: { breadcrumb: 'RES.PAGE.PRIVACY_COMPLIANCE', title: 'RES.PAGE.PRIVACY_COMPLIANCE', page: PRIVACY_COMPLIANCE_PAGE },
    loadComponent: () => import('@shared').then((m) => m.ResourcePageComponent),
  },
  {
    path: 'privacy',
    data: { breadcrumb: 'BREADCRUMB.PRIVACY_GDPR_NLPD', title: 'PAGE_TITLE.PRIVACY_CENTER_GDPR_SWISS_NLPD' },
    loadComponent: () =>
      import('./pages/privacy/privacy-center.component').then(
        (m) => m.PrivacyCenterComponent
      ),
  },
  {
    path: 'corporate-group',
    canActivate: [moduleGuard('system', 'read')],
    data: { breadcrumb: 'CORPORATE_GROUP.TITLE', title: 'CORPORATE_GROUP.TITLE' },
    loadComponent: () =>
      import('./pages/corporate-group/corporate-group.component').then(
        (m) => m.CorporateGroupComponent
      ),
  },
];
