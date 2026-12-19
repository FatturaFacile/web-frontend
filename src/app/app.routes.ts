import { Routes } from '@angular/router';
import { authGuard, guestGuard, moduleGuard, roleGuard } from '@core/auth/auth.guard';
import { featureFlagGuard } from '@core/auth/feature-flag.guard';
import { SECURITY_CENTER_ROLES } from './features/security/security-center/security-center.model';
import { menuEnabledGuard } from '@core/auth/menu-enabled.guard';

export const routes: Routes = [
  {
    path: '',
    pathMatch: 'full',
    redirectTo: 'dashboard',
  },
  {
    path: 'auth/login',
    pathMatch: 'full',
    redirectTo: 'login',
  },
  {
    path: 'pages/auth/login',
    pathMatch: 'full',
    redirectTo: 'login',
  },
  {
    path: 'pages/auth/register',
    pathMatch: 'full',
    redirectTo: 'register',
  },
  {
    path: 'pages/auth/forgot-password',
    pathMatch: 'full',
    redirectTo: 'forgot-password',
  },
  {
    path: 'pages/auth/reset-password',
    pathMatch: 'full',
    redirectTo: 'reset-password',
  },
  {
    path: 'login',
    canActivate: [guestGuard],
    data: { title: 'PAGE_TITLE.ACCEDI_A_FATTURA_FACILE' },
    loadComponent: () =>
      import('./features/auth/pages/login/login.component').then((m) => m.LoginComponent),
  },
  {
    // Must match `auth.sso_exchange.frontend_path` of the API (`/auth/sso/complete`).
    path: 'auth/sso/complete',
    canActivate: [guestGuard],
    data: { title: 'PAGE_TITLE.ACCESSO_SSO' },
    loadComponent: () =>
      import('./features/auth/pages/sso-complete/sso-complete.component').then(
        (m) => m.SsoCompleteComponent,
      ),
  },
  {
    // Interstitial of a tenant that requires a second factor: the auth guard sends every other route here until it is enrolled.
    path: 'two-factor-setup',
    canActivate: [authGuard],
    data: { title: 'TWO_FACTOR.SETUP_TITLE', publicPage: true },
    loadComponent: () =>
      import('./features/auth/pages/two-factor-required/two-factor-required.component').then(
        (m) => m.TwoFactorRequiredComponent,
      ),
  },
  {
    path: 'register',
    pathMatch: 'full',
    canActivate: [guestGuard],
    data: { title: 'PAGE_TITLE.REGISTRATI_A_FATTURA_FACILE' },
    loadComponent: () =>
      import('./features/auth/pages/register/register.component').then((m) => m.RegisterComponent),
  },
  {
    path: 'register/check-email',
    canActivate: [guestGuard],
    data: { title: 'PAGE_TITLE.CONTROLLA_LA_TUA_EMAIL' },
    loadComponent: () =>
      import('./features/auth/pages/check-email/check-email.component').then(
        (m) => m.CheckEmailComponent,
      ),
  },
  {
    path: 'verify-email',
    canActivate: [guestGuard],
    data: { title: 'PAGE_TITLE.CONFERMA_EMAIL' },
    loadComponent: () =>
      import('./features/auth/pages/verify-email/verify-email.component').then(
        (m) => m.VerifyEmailComponent,
      ),
  },
  {
    path: 'forgot-password',
    canActivate: [guestGuard],
    data: { title: 'PAGE_TITLE.PASSWORD_DIMENTICATA' },
    loadComponent: () =>
      import('./features/auth/pages/forgot-password/forgot-password.component').then(
        (m) => m.ForgotPasswordComponent,
      ),
  },
  {
    path: 'reset-password',
    canActivate: [guestGuard],
    data: { title: 'PAGE_TITLE.REIMPOSTA_PASSWORD' },
    loadComponent: () =>
      import('./features/auth/pages/reset-password/reset-password.component').then(
        (m) => m.ResetPasswordComponent,
      ),
  },
  {
    // Public: the person opening the link of an invitation email may have no account yet, or be signed in already.
    path: 'accept-invitation',
    data: { title: 'access.accept.title' },
    loadComponent: () =>
      import('./features/auth/pages/accept-invitation/accept-invitation.component').then(
        (m) => m.AcceptInvitationComponent,
      ),
  },
  {
    path: 'password-updated',
    canActivate: [guestGuard],
    data: { title: 'PAGE_TITLE.PASSWORD_AGGIORNATA' },
    loadComponent: () =>
      import('./features/auth/pages/password-updated/password-updated.component').then(
        (m) => m.PasswordUpdatedComponent,
      ),
  },
  {
    path: 'dashboard',
    canActivate: [authGuard, menuEnabledGuard],
    data: { breadcrumb: 'BREADCRUMB.DASHBOARD', title: 'PAGE_TITLE.DASHBOARD_ESECUTIVA' },
    loadChildren: () =>
      import('./features/dashboard/dashboard.routes').then((m) => m.DASHBOARD_ROUTES),
  },
  {
    path: 'crm',
    canActivate: [authGuard, menuEnabledGuard],
    data: { breadcrumb: 'BREADCRUMB.CRM_AND_ANAGRAFICHE', title: 'PAGE_TITLE.CRM_CROSS_BORDER' },
    loadChildren: () => import('./features/crm/crm.routes').then((m) => m.CRM_ROUTES),
  },
  {
    path: 'sales/corporate-conventions',
    canActivate: [
      authGuard,
      menuEnabledGuard,
      featureFlagGuard('corporate_conventions'),
      moduleGuard('corporate_conventions'),
    ],
    data: {
      breadcrumb: 'NAV.CORPORATE_CONVENTIONS',
      title: 'PAGE_TITLE.CORPORATE_CONVENTIONS',
    },
    loadChildren: () =>
      import('./features/corporate-conventions/corporate-conventions.routes').then(
        (m) => m.CORPORATE_CONVENTIONS_ROUTES,
      ),
  },
  {
    path: 'product-catalog',
    canActivate: [
      authGuard,
      menuEnabledGuard,
      featureFlagGuard('product_catalog'),
      moduleGuard('product_catalog'),
    ],
    data: {
      breadcrumb: 'NAV.PRODUCT_CATALOG',
      title: 'PAGE_TITLE.PRODUCT_CATALOG',
    },
    loadChildren: () =>
      import('./features/product-catalog/product-catalog.routes').then(
        (m) => m.PRODUCT_CATALOG_ROUTES,
      ),
  },
  {
    // Public landing page of a convention (Mod 358): no auth guard, the slug selects the convention, no application shell.
    path: 'convenzioni/:slug',
    data: { publicPage: true, title: 'corporateConventions.landing.title' },
    loadComponent: () =>
      import('./features/corporate-conventions/convention-landing.component').then(
        (m) => m.ConventionLandingComponent,
      ),
  },
  {
    path: 'sales',
    canActivate: [authGuard, menuEnabledGuard],
    data: { breadcrumb: 'BREADCRUMB.VENDITE_AND_FATTURAZIONE', title: 'PAGE_TITLE.VENDITE' },
    loadChildren: () => import('./features/sales/sales.routes').then((m) => m.SALES_ROUTES),
  },
  {
    path: 'projects',
    canActivate: [authGuard, menuEnabledGuard],
    data: { breadcrumb: 'projects.menu.portfolio', title: 'projects.title' },
    loadChildren: () => import('./features/projects/projects.routes').then((m) => m.PROJECTS_ROUTES),
  },
  {
    path: 'logistics',
    canActivate: [authGuard, menuEnabledGuard],
    data: { breadcrumb: 'BREADCRUMB.LOGISTICA_DDT', title: 'PAGE_TITLE.LOGISTICA' },
    loadChildren: () =>
      import('./features/logistics/logistics.routes').then((m) => m.LOGISTICS_ROUTES),
  },
  {
    path: 'purchases',
    canActivate: [authGuard, menuEnabledGuard],
    data: { breadcrumb: 'BREADCRUMB.ACQUISTI_AND_AP', title: 'PAGE_TITLE.ACQUISTI' },
    loadChildren: () =>
      import('./features/purchases/purchases.routes').then((m) => m.PURCHASES_ROUTES),
  },
  {
    // Public/deep-link email 1-click approve/reject handler (Mod 044): no authGuard, renders without app shell.
    path: 'procurement/requisitions/one-click',
    data: { publicPage: true, title: 'PR.ONE_CLICK.TITLE' },
    loadComponent: () =>
      import('./features/procurement/requisitions/pr-one-click-action.component').then(
        (m) => m.PrOneClickActionComponent,
      ),
  },
  {
    path: 'procurement',
    canActivate: [authGuard, menuEnabledGuard],
    data: { breadcrumb: 'BREADCRUMB.APPROVVIGIONAMENTO', title: 'PAGE_TITLE.APPROVVIGIONAMENTO' },
    loadChildren: () =>
      import('./features/procurement/procurement.routes').then((m) => m.PROCUREMENT_ROUTES),
  },
  {
    path: 'treasury',
    canActivate: [authGuard, menuEnabledGuard],
    data: { breadcrumb: 'BREADCRUMB.TESORERIA_AND_BANCHE', title: 'PAGE_TITLE.TESORERIA' },
    loadChildren: () =>
      import('./features/treasury/treasury.routes').then((m) => m.TREASURY_ROUTES),
  },
  {
    path: 'inventory',
    canActivate: [authGuard, menuEnabledGuard],
    data: { breadcrumb: 'BREADCRUMB.MAGAZZINO_AND_LOGISTICA', title: 'PAGE_TITLE.MAGAZZINO' },
    loadChildren: () =>
      import('./features/inventory/inventory.routes').then((m) => m.INVENTORY_ROUTES),
  },
  {
    path: 'customs',
    canActivate: [authGuard, menuEnabledGuard, moduleGuard('customs')],
    data: { breadcrumb: 'BREADCRUMB.DOGANA_IT_CH', title: 'PAGE_TITLE.DOGANA_SPEDIZIONI_IT_CH' },
    loadChildren: () => import('./features/customs/customs.routes').then((m) => m.CUSTOMS_ROUTES),
  },
  {
    path: 'workflows',
    canActivate: [authGuard, menuEnabledGuard],
    data: {
      breadcrumb: 'BREADCRUMB.PROCESSI_AND_APPROVAZIONI',
      title: 'PAGE_TITLE.WORKFLOW_APPROVAZIONI',
    },
    loadChildren: () =>
      import('./features/workflows/workflows.routes').then((m) => m.WORKFLOW_ROUTES),
  },
  {
    path: 'dms',
    canActivate: [authGuard, menuEnabledGuard],
    data: { breadcrumb: 'BREADCRUMB.GESTIONE_DOCUMENTALE_DMS', title: 'PAGE_TITLE.DMS_ARCHIVIO' },
    loadChildren: () => import('./features/dms/dms.routes').then((m) => m.DMS_ROUTES),
  },
  {
    path: 'contract-register',
    canActivate: [authGuard, menuEnabledGuard],
    data: {
      breadcrumb: 'BREADCRUMB.REGISTRO_CONTRATTI',
      title: 'PAGE_TITLE.REGISTRO_CONTRATTI_OBBLIGAZIONI',
    },
    loadChildren: () =>
      import('./features/contract-register/contract-register.routes').then(
        (m) => m.CONTRACT_REGISTER_ROUTES,
      ),
  },
  {
    path: 'clm',
    canActivate: [authGuard, menuEnabledGuard, moduleGuard('contracts')],
    data: {
      breadcrumb: 'NAV.CLM',
      title: 'PAGE_TITLE.CLM_REPOSITORY',
    },
    loadChildren: () =>
      import('./features/clm/clm.routes').then((m) => m.CLM_ROUTES),
  },
  {
    path: 'associations/governance',
    canActivate: [authGuard, menuEnabledGuard],
    data: {
      breadcrumb: 'BREADCRUMB.GOVERNANCE_E_CONFORMITA',
      title: 'PAGE_TITLE.GOVERNANCE_E_CONFORMITA_DELLE_ASSOCIAZIONI',
    },
    loadChildren: () =>
      import('./features/associations/governance/governance.routes').then(
        (m) => m.ASSOCIATIONS_GOVERNANCE_ROUTES,
      ),
  },
  {
    path: 'associations',
    canActivate: [authGuard, menuEnabledGuard],
    data: {
      breadcrumb: 'BREADCRUMB.ASSOCIAZIONI_AND_TERZO_SETTORE',
      title: 'PAGE_TITLE.ASSOCIAZIONI_ETS_SPORTIVE',
    },
    loadChildren: () =>
      import('./features/associations/associations.routes').then((m) => m.ASSOCIATIONS_ROUTES),
  },
  {
    path: 'childcare',
    canActivate: [authGuard, menuEnabledGuard],
    data: {
      breadcrumb: 'BREADCRUMB.INFANZIA_AND_ASILO_NIDO',
      title: 'PAGE_TITLE.INFANZIA_ASILO_NIDO',
    },
    loadChildren: () =>
      import('./features/childcare/childcare.routes').then((m) => m.CHILDCARE_ROUTES),
  },
  {
    path: 'contract-signing/:token',
    data: { title: 'CONTRACT_SIGN.TITLE' },
    loadComponent: () =>
      import('./features/contract-signing/contract-signing.component').then(
        (m) => m.ContractSigningComponent,
      ),
  },
  {
    path: 'quote-signature/:token',
    data: { title: 'CPQ.SIGN.TITLE' },
    loadComponent: () =>
      import('./features/quote-signature/quote-signature.component').then(
        (m) => m.QuoteSignatureComponent,
      ),
  },
  {
    path: 'portal',
    data: { breadcrumb: 'NAV.PORTAL', title: 'PAGE_TITLE.AREA_CLIENTI_PORTALE_B2B' },
    loadChildren: () => import('./features/portal/portal.routes').then((m) => m.PORTAL_ROUTES),
  },
  {
    path: 'supplier-area',
    data: { publicPage: true },
    loadChildren: () => import('./features/supplier-area/supplier-area.routes').then((m) => m.SUPPLIER_AREA_ROUTES),
  },
  {
    path: 'intrastat',
    canActivate: [authGuard, menuEnabledGuard, moduleGuard('intrastat')],
    data: { breadcrumb: 'NAV.INTRASTAT', title: 'PAGE_TITLE.ELENCHI_INTRASTAT_UE' },
    loadChildren: () =>
      import('./features/intrastat/intrastat.routes').then((m) => m.INTRASTAT_ROUTES),
  },
  {
    path: 'document-trust',
    canActivate: [authGuard, menuEnabledGuard],
    data: { breadcrumb: 'NAV.DOCUMENT_TRUST', title: 'PAGE_TITLE.RETI_E_DOCUMENT_DIGITAL_TRUST' },
    loadChildren: () =>
      import('./features/document-trust/document-trust.routes').then(
        (m) => m.DOCUMENT_TRUST_ROUTES,
      ),
  },
  {
    path: 'ocr-inbox',
    canActivate: [authGuard, menuEnabledGuard],
    data: { breadcrumb: 'OCR_INBOX.TITLE', title: 'OCR_INBOX.TITLE' },
    loadChildren: () =>
      import('./features/ocr-inbox/ocr-inbox.routes').then((m) => m.OCR_INBOX_ROUTES),
  },
  {
    path: 'ai-governance',
    canActivate: [authGuard, menuEnabledGuard, featureFlagGuard('ai_governance'), moduleGuard('ai_governance')],
    data: { breadcrumb: 'AI_GOV.TITLE', title: 'AI_GOV.TITLE' },
    loadChildren: () =>
      import('./features/ai-governance/ai-governance.routes').then((m) => m.AI_GOVERNANCE_ROUTES),
  },
  {
    path: 'data-sovereignty',
    canActivate: [authGuard, menuEnabledGuard],
    data: { breadcrumb: 'DATA_SOVEREIGNTY.TITLE', title: 'DATA_SOVEREIGNTY.TITLE' },
    loadChildren: () =>
      import('./features/data-sovereignty/data-sovereignty.routes').then(
        (m) => m.DATA_SOVEREIGNTY_ROUTES,
      ),
  },
  {
    path: 'kpi-dashboards',
    canActivate: [authGuard, menuEnabledGuard],
    data: { breadcrumb: 'KPI_DASHBOARDS.TITLE', title: 'KPI_DASHBOARDS.TITLE' },
    loadChildren: () =>
      import('./features/kpi-dashboards/kpi-dashboards.routes').then(
        (m) => m.KPI_DASHBOARDS_ROUTES,
      ),
  },
  {
    path: 'cpq-quotes',
    canActivate: [authGuard, menuEnabledGuard],
    data: { breadcrumb: 'CPQ_QUOTES.TITLE', title: 'CPQ_QUOTES.TITLE' },
    loadChildren: () =>
      import('./features/cpq-quotes/cpq-quotes.routes').then((m) => m.CPQ_QUOTES_ROUTES),
  },
  {
    path: 'ai',
    canActivate: [authGuard, menuEnabledGuard],
    data: { breadcrumb: 'AI_COG.TITLE', title: 'AI_COG.TITLE' },
    loadChildren: () =>
      import('./features/ai-cognitive/ai-cognitive.routes').then((m) => m.AI_COGNITIVE_ROUTES),
  },
  {
    path: 'hse',
    canActivate: [authGuard, menuEnabledGuard],
    data: { breadcrumb: 'HSE.NAV', title: 'HSE.NAV' },
    loadChildren: () => import('./features/hse/hse.routes').then((m) => m.HSE_ROUTES),
  },
  {
    path: 'ai-forecasting',
    canActivate: [authGuard, menuEnabledGuard],
    data: { breadcrumb: 'AI_FORECAST.TITLE', title: 'AI_FORECAST.TITLE' },
    loadChildren: () =>
      import('./features/ai-forecasting/ai-forecasting.routes').then(
        (m) => m.AI_FORECASTING_ROUTES,
      ),
  },
  {
    path: 'digital-preservation',
    canActivate: [authGuard, menuEnabledGuard, moduleGuard('digital_preservation')],
    data: { breadcrumb: 'PRESERVATION.TITLE', title: 'PRESERVATION.TITLE' },
    loadChildren: () =>
      import('./features/digital-preservation/digital-preservation.routes').then(
        (m) => m.DIGITAL_PRESERVATION_ROUTES,
      ),
  },
  {
    path: 'academy',
    canActivate: [authGuard, menuEnabledGuard],
    data: { breadcrumb: 'ACADEMY.TITLE', title: 'ACADEMY.TITLE' },
    loadChildren: () => import('./features/academy/academy.routes').then((m) => m.ACADEMY_ROUTES),
  },
  {
    path: 'ecommerce-integrations',
    canActivate: [authGuard, menuEnabledGuard],
    data: {
      breadcrumb: 'NAV.ECOMMERCE_INTEGRATIONS',
      title: 'PAGE_TITLE.E_COMMERCE_INTEGRAZIONI_API',
    },
    loadChildren: () =>
      import('./features/ecommerce-integrations/ecommerce-integrations.routes').then(
        (m) => m.ECOMMERCE_INTEGRATIONS_ROUTES,
      ),
  },
  {
    path: 'tessera-sanitaria',
    canActivate: [authGuard, menuEnabledGuard],
    data: {
      breadcrumb: 'NAV.TESSERA_SANITARIA',
      title: 'PAGE_TITLE.SISTEMA_TESSERA_SANITARIA_STS',
    },
    loadChildren: () =>
      import('./features/tessera-sanitaria/tessera-sanitaria.routes').then(
        (m) => m.TESSERA_SANITARIA_ROUTES,
      ),
  },
  {
    path: 'visitors',
    canActivate: [authGuard, menuEnabledGuard],
    data: { breadcrumb: 'NAV.VISITORS', title: 'PAGE_TITLE.VISITATORI_KIOSK_RECEPTION' },
    loadChildren: () =>
      import('./features/visitors/visitors.routes').then((m) => m.VISITORS_ROUTES),
  },
  {
    path: 'facility',
    canActivate: [authGuard, menuEnabledGuard],
    data: { breadcrumb: 'NAV.FACILITY', title: 'PAGE_TITLE.FACILITY' },
    loadChildren: () =>
      import('./features/facility/facility.routes').then((m) => m.FACILITY_ROUTES),
  },
  {
    path: 'supplier-portal',
    canActivate: [authGuard, menuEnabledGuard, moduleGuard('supplier_portal')],
    data: { breadcrumb: 'NAV.SUPPLIER_PORTAL', title: 'SUPPLIER_PORTAL.TITLE' },
    loadChildren: () =>
      import('./features/supplier-portal/supplier-portal.routes').then(
        (m) => m.SUPPLIER_PORTAL_ROUTES,
      ),
  },
  {
    path: 'travel',
    canActivate: [authGuard, menuEnabledGuard],
    data: { breadcrumb: 'NAV.TRAVEL', title: 'PAGE_TITLE.VIAGGI_E_TRASFERTE' },
    loadChildren: () => import('./features/travel/travel.routes').then((m) => m.TRAVEL_ROUTES),
  },
  {
    path: 'configurator',
    canActivate: [authGuard, menuEnabledGuard],
    data: { breadcrumb: 'NAV.CONFIGURATOR', title: 'PAGE_TITLE.CONFIGURATORE_PRODOTTI' },
    loadChildren: () =>
      import('./features/configurator/configurator.routes').then((m) => m.CONFIGURATOR_ROUTES),
  },
  {
    path: 'cpq-configurator',
    canActivate: [authGuard, menuEnabledGuard, moduleGuard('cpq_configurator')],
    data: { breadcrumb: 'CPQ_CONFIGURATOR.NAV', title: 'CPQ_CONFIGURATOR.TITLE' },
    loadChildren: () =>
      import('./features/cpq-configurator/cpq-configurator.routes').then(
        (m) => m.CPQ_CONFIGURATOR_ROUTES,
      ),
  },
  {
    path: 'privacy-governance',
    canActivate: [authGuard, menuEnabledGuard],
    data: { breadcrumb: 'PRIVACY.NAV.TITLE', title: 'PRIVACY.NAV.TITLE' },
    loadChildren: () =>
      import('./features/privacy-governance/privacy-governance.routes').then(
        (m) => m.PRIVACY_GOVERNANCE_ROUTES,
      ),
  },
  {
    path: 'governance',
    canActivate: [authGuard, menuEnabledGuard],
    data: { breadcrumb: 'NAV.GOVERNANCE', title: 'PAGE_TITLE.GOVERNANCE_RISK_COMPLIANCE' },
    loadChildren: () =>
      import('./features/governance/governance.routes').then((m) => m.GOVERNANCE_ROUTES),
  },
  {
    path: 'leases',
    canActivate: [authGuard, menuEnabledGuard],
    data: { breadcrumb: 'NAV.LEASES', title: 'PAGE_TITLE.LEASES' },
    loadChildren: () =>
      import('./features/lease-accounting/lease-accounting.routes').then(
        (m) => m.LEASE_ACCOUNTING_ROUTES,
      ),
  },
  {
    path: 'sustainability',
    canActivate: [authGuard, menuEnabledGuard],
    data: { breadcrumb: 'NAV.SUSTAINABILITY', title: 'PAGE_TITLE.SUSTAINABILITY_ESG' },
    loadChildren: () =>
      import('./features/sustainability/sustainability.routes').then(
        (m) => m.SUSTAINABILITY_ROUTES,
      ),
  },
  {
    path: 'returns',
    canActivate: [authGuard, menuEnabledGuard],
    data: { breadcrumb: 'NAV.RETURNS', title: 'PAGE_TITLE.RETURNS_DASHBOARD' },
    loadChildren: () => import('./features/returns/returns.routes').then((m) => m.RETURNS_ROUTES),
  },
  {
    path: 'credit-management',
    canActivate: [authGuard, menuEnabledGuard],
    data: { breadcrumb: 'NAV.CREDIT_MANAGEMENT', title: 'PAGE_TITLE.CREDIT_MANAGEMENT' },
    loadChildren: () =>
      import('./features/credit-management/credit-management.routes').then(
        (m) => m.CREDIT_MANAGEMENT_ROUTES,
      ),
  },
  {
    path: 'receivables',
    canActivate: [authGuard, menuEnabledGuard],
    data: { breadcrumb: 'NAV.RECEIVABLES', title: 'PAGE_TITLE.RECEIVABLES_DASHBOARD' },
    loadChildren: () =>
      import('./features/receivables/receivables.routes').then((m) => m.RECEIVABLES_ROUTES),
  },
  {
    path: 'liquidity-planning',
    canActivate: [authGuard, menuEnabledGuard],
    data: { breadcrumb: 'NAV.LIQUIDITY_PLANNING', title: 'PAGE_TITLE.LIQUIDITY_PLANNING' },
    loadChildren: () =>
      import('./features/liquidity-planning/liquidity-planning.routes').then(
        (m) => m.LIQUIDITY_PLANNING_ROUTES,
      ),
  },
  {
    path: 'fx-treasury',
    canActivate: [authGuard, menuEnabledGuard],
    data: { breadcrumb: 'NAV.FX_TREASURY', title: 'PAGE_TITLE.FX_TREASURY' },
    loadChildren: () =>
      import('./features/fx-treasury/fx-treasury.routes').then((m) => m.FX_TREASURY_ROUTES),
  },
  {
    path: 'crisis-monitoring',
    canActivate: [authGuard, menuEnabledGuard, moduleGuard('crisis_monitoring')],
    data: { breadcrumb: 'NAV.CRISIS_MONITORING', title: 'PAGE_TITLE.CRISIS_MONITORING' },
    loadChildren: () =>
      import('./features/crisis-monitoring/crisis-monitoring.routes').then(
        (m) => m.CRISIS_MONITORING_ROUTES,
      ),
  },
  {
    path: 'industrial-accounting',
    canActivate: [authGuard, menuEnabledGuard],
    data: { breadcrumb: 'NAV.INDUSTRIAL_ACCOUNTING', title: 'PAGE_TITLE.INDUSTRIAL_ACCOUNTING' },
    loadChildren: () =>
      import('./features/industrial-accounting/industrial-accounting.routes').then(
        (m) => m.INDUSTRIAL_ACCOUNTING_ROUTES,
      ),
  },
  {
    path: 'manufacturing-costing',
    canActivate: [authGuard, menuEnabledGuard],
    data: { breadcrumb: 'NAV.MANUFACTURING_COSTING', title: 'PAGE_TITLE.MANUFACTURING_COSTING' },
    loadChildren: () =>
      import('./features/manufacturing-costing/manufacturing-costing.routes').then(
        (m) => m.MANUFACTURING_COSTING_ROUTES,
      ),
  },
  {
    path: 'financial-planning',
    canActivate: [authGuard, menuEnabledGuard, moduleGuard('strategic_financial_planning')],
    data: {
      breadcrumb: 'NAV.STRATEGIC_FINANCIAL_PLANNING',
      title: 'PAGE_TITLE.STRATEGIC_FINANCIAL_PLANNING',
    },
    loadChildren: () =>
      import('./features/financial-planning/financial-planning.routes').then(
        (m) => m.FINANCIAL_PLANNING_ROUTES,
      ),
  },
  {
    path: 'certified-mail',
    canActivate: [
      authGuard,
      menuEnabledGuard,
      featureFlagGuard('certified_mail'),
      moduleGuard('certified_mail'),
    ],
    data: { breadcrumb: 'NAV.CERTIFIED_MAIL', title: 'PAGE_TITLE.CERTIFIED_MAIL_INBOX' },
    loadChildren: () =>
      import('./features/certified-mail/certified-mail.routes').then((m) => m.CERTIFIED_MAIL_ROUTES),
  },
  {
    path: 'payables',
    canActivate: [authGuard, menuEnabledGuard],
    data: { breadcrumb: 'NAV.PAYABLES', title: 'PAGE_TITLE.PAYABLES_ITEMS' },
    loadChildren: () =>
      import('./features/payables/payables.routes').then((m) => m.PAYABLES_ROUTES),
  },
  {
    path: 'analytics',
    canActivate: [authGuard, menuEnabledGuard],
    data: { breadcrumb: 'NAV.ANALYTICS', title: 'NAV.ANALYTICS' },
    loadChildren: () =>
      import('./features/analytics/analytics.routes').then((m) => m.ANALYTICS_ROUTES),
  },
  {
    path: 'business-intelligence',
    canActivate: [authGuard, menuEnabledGuard],
    data: { breadcrumb: 'NAV.BI', title: 'PAGE_TITLE.BI' },
    loadChildren: () =>
      import('./features/business-intelligence/business-intelligence.routes').then(
        (m) => m.BUSINESS_INTELLIGENCE_ROUTES,
      ),
  },
  {
    path: 'attendance',
    canActivate: [authGuard, menuEnabledGuard],
    data: { breadcrumb: 'NAV.ATTENDANCE', title: 'PAGE_TITLE.ATTENDANCE' },
    loadChildren: () =>
      import('./features/attendance/attendance.routes').then((m) => m.ATTENDANCE_ROUTES),
  },
  {
    path: 'shift-planning',
    canActivate: [authGuard, menuEnabledGuard],
    data: { breadcrumb: 'NAV.SHIFT_PLANNING', title: 'PAGE_TITLE.SHIFT_PLANNING' },
    loadChildren: () =>
      import('./features/shift-planning/shift-planning.routes').then(
        (m) => m.SHIFT_PLANNING_ROUTES,
      ),
  },
  {
    path: 'resource-planning',
    canActivate: [authGuard, menuEnabledGuard],
    data: { breadcrumb: 'NAV.RESOURCE_PLANNING', title: 'PAGE_TITLE.RESOURCE_PLANNING' },
    loadChildren: () =>
      import('./features/resource-planning/resource-planning.routes').then(
        (m) => m.RESOURCE_PLANNING_ROUTES,
      ),
  },
  {
    path: 'gelato',
    canActivate: [authGuard, menuEnabledGuard],
    data: { breadcrumb: 'NAV.GELATO', title: 'PAGE_TITLE.GELATO' },
    loadChildren: () => import('./features/gelato/gelato.routes').then((m) => m.GELATO_ROUTES),
  },
  {
    path: 'marketplace',
    canActivate: [authGuard, menuEnabledGuard],
    data: { breadcrumb: 'NAV.MARKETPLACE', title: 'PAGE_TITLE.MARKETPLACE' },
    loadChildren: () =>
      import('./features/marketplace/marketplace.routes').then((m) => m.MARKETPLACE_ROUTES),
  },
  {
    path: 'events',
    canActivate: [authGuard, menuEnabledGuard],
    data: { breadcrumb: 'NAV.EVENTS_MANAGEMENT', title: 'PAGE_TITLE.EVENTS' },
    loadChildren: () => import('./features/events/events.routes').then((m) => m.EVENTS_ROUTES),
  },
  {
    path: 'plm',
    canActivate: [authGuard, menuEnabledGuard],
    data: { breadcrumb: 'NAV.PLM_MANAGEMENT', title: 'PAGE_TITLE.PLM' },
    loadChildren: () => import('./features/plm/plm.routes').then((m) => m.PLM_ROUTES),
  },
  {
    path: 'pricing',
    canActivate: [authGuard, menuEnabledGuard],
    data: { breadcrumb: 'NAV.PRICING_MANAGEMENT', title: 'PAGE_TITLE.PRICING' },
    loadChildren: () => import('./features/pricing/pricing.routes').then((m) => m.PRICING_ROUTES),
  },
  {
    // The child routes carry `moduleGuard('fx_pricing')`.
    path: 'fx-pricing',
    canActivate: [authGuard, menuEnabledGuard, featureFlagGuard('fx_pricing')],
    data: { breadcrumb: 'NAV.FX_PRICING', title: 'PAGE_TITLE.FX_PRICING_LISTS' },
    loadChildren: () =>
      import('./features/fx-pricing/fx-pricing.routes').then((m) => m.FX_PRICING_ROUTES),
  },
  {
    path: 'italian-vat',
    canActivate: [authGuard, menuEnabledGuard, moduleGuard('italian_vat')],
    data: { breadcrumb: 'NAV.ITALIAN_VAT', title: 'PAGE_TITLE.ITALIAN_VAT_REGISTERS' },
    loadChildren: () =>
      import('./features/italian-vat/italian-vat.routes').then((m) => m.ITALIAN_VAT_ROUTES),
  },
  {
    path: 'esterometro',
    canActivate: [authGuard, menuEnabledGuard, moduleGuard('esterometro', 'read')],
    data: { breadcrumb: 'NAV.ESTEROMETRO', title: 'ESTEROMETRO.TITLE' },
    loadComponent: () =>
      import('./features/esterometro/esterometro-workspace.component').then(
        (m) => m.EsterometroWorkspaceComponent,
      ),
  },
  {
    path: 'swiss-vat',
    canActivate: [
      authGuard,
      menuEnabledGuard,
      featureFlagGuard('swiss_vat'),
      moduleGuard('swiss_vat'),
    ],
    data: { breadcrumb: 'NAV.SWISS_VAT', title: 'PAGE_TITLE.SWISS_VAT' },
    loadChildren: () =>
      import('./features/swiss-vat/swiss-vat.routes').then((m) => m.SWISS_VAT_ROUTES),
  },
  {
    path: 'fiscal-engine',
    canActivate: [authGuard, menuEnabledGuard, moduleGuard('fiscal_engine')],
    data: { breadcrumb: 'NAV.FISCAL_ENGINE', title: 'FISCAL_ENGINE.TITLE' },
    loadChildren: () =>
      import('./features/fiscal-engine/fiscal-engine.routes').then((m) => m.FISCAL_ENGINE_ROUTES),
  },
  {
    path: 'leave-management',
    canActivate: [
      authGuard,
      menuEnabledGuard,
      featureFlagGuard('leave_management'),
      moduleGuard('leave_management'),
    ],
    data: { breadcrumb: 'NAV.LEAVE_MANAGEMENT', title: 'PAGE_TITLE.LEAVE_MANAGEMENT' },
    loadChildren: () =>
      import('./features/leave-management/leave-management.routes').then(
        (m) => m.LEAVE_MANAGEMENT_ROUTES,
      ),
  },
  {
    path: 'agent-commissions',
    canActivate: [
      authGuard,
      menuEnabledGuard,
      featureFlagGuard('agent_commissions'),
      moduleGuard('agent_commissions'),
    ],
    data: { breadcrumb: 'NAV.AGENT_COMMISSIONS', title: 'PAGE_TITLE.AGENT_COMMISSIONS_AGENTS' },
    loadChildren: () =>
      import('./features/agent-commissions/agent-commissions.routes').then(
        (m) => m.AGENT_COMMISSIONS_ROUTES,
      ),
  },
  {
    path: 'intellectual-property',
    canActivate: [
      authGuard,
      menuEnabledGuard,
      featureFlagGuard('intellectual_property'),
      moduleGuard('intellectual_property'),
    ],
    data: {
      breadcrumb: 'NAV.INTELLECTUAL_PROPERTY',
      title: 'PAGE_TITLE.INTELLECTUAL_PROPERTY_DASHBOARD',
    },
    loadChildren: () =>
      import('./features/intellectual-property/intellectual-property.routes').then(
        (m) => m.INTELLECTUAL_PROPERTY_ROUTES,
      ),
  },
  {
    path: 'withholding-recipients',
    canActivate: [
      authGuard,
      menuEnabledGuard,
      featureFlagGuard('withholding_recipients'),
      moduleGuard('withholding_recipients'),
    ],
    data: {
      breadcrumb: 'NAV.WITHHOLDING_RECIPIENTS',
      title: 'PAGE_TITLE.WITHHOLDING_RECIPIENTS_DASHBOARD',
    },
    loadChildren: () =>
      import('./features/withholding-recipients/withholding-recipients.routes').then(
        (m) => m.WITHHOLDING_RECIPIENTS_ROUTES,
      ),
  },
  {
    // Embeddable public chat widget (Mod 307): no auth guard and no application shell; the unguessable public key of the channel is
    // the credential. It must stay before the guarded `portal-chatbot` module.
    path: 'chatbot/embed/:publicKey',
    data: { publicPage: true, title: 'PAGE_TITLE.PORTAL_CHATBOT_EMBED' },
    loadComponent: () =>
      import('./features/portal-chatbot/chatbot-embed.page').then((m) => m.ChatbotEmbedPageComponent),
  },
  {
    path: 'portal-chatbot',
    canActivate: [
      authGuard,
      menuEnabledGuard,
      featureFlagGuard('portal_chatbot'),
      moduleGuard('portal_chatbot'),
    ],
    data: {
      breadcrumb: 'NAV.PORTAL_CHATBOT',
      title: 'PAGE_TITLE.PORTAL_CHATBOT_CONSOLE',
    },
    loadChildren: () =>
      import('./features/portal-chatbot/portal-chatbot.routes').then((m) => m.PORTAL_CHATBOT_ROUTES),
  },
  {
    // Public pre-check-in / kiosk waiver wizard (Mod 299): no auth guard, the unguessable ticket token is the credential, no
    // application shell. It must stay before the guarded `adventure-parks` module so the token path is not captured by it.
    path: 'adventure-parks/waiver/:token',
    data: { publicPage: true, title: 'PAGE_TITLE.ADVENTURE_PARKS_WAIVER' },
    loadComponent: () =>
      import('./features/adventure-parks/waiver-wizard.component').then(
        (m) => m.WaiverWizardComponent,
      ),
  },
  {
    path: 'adventure-parks',
    canActivate: [
      authGuard,
      menuEnabledGuard,
      featureFlagGuard('adventure_parks'),
      moduleGuard('adventure_parks'),
    ],
    data: {
      breadcrumb: 'NAV.ADVENTURE_PARKS',
      title: 'PAGE_TITLE.ADVENTURE_PARKS_DASHBOARD',
    },
    loadChildren: () =>
      import('./features/adventure-parks/adventure-parks.routes').then(
        (m) => m.ADVENTURE_PARKS_ROUTES,
      ),
  },
  {
    path: 'dairy-cheese',
    canActivate: [
      authGuard,
      menuEnabledGuard,
      featureFlagGuard('dairy_cheese'),
      moduleGuard('dairy_cheese'),
    ],
    data: {
      breadcrumb: 'NAV.DAIRY_CHEESE',
      title: 'PAGE_TITLE.DAIRY_DASHBOARD',
    },
    loadChildren: () =>
      import('./features/dairy-cheese/dairy-cheese.routes').then((m) => m.DAIRY_CHEESE_ROUTES),
  },
  {
    path: 'beekeeping',
    canActivate: [
      authGuard,
      menuEnabledGuard,
      featureFlagGuard('beekeeping'),
      moduleGuard('beekeeping'),
    ],
    data: {
      breadcrumb: 'NAV.BEEKEEPING',
      title: 'PAGE_TITLE.BEEKEEPING_DASHBOARD',
    },
    loadChildren: () =>
      import('./features/beekeeping/beekeeping.routes').then((m) => m.BEEKEEPING_ROUTES),
  },
  {
    path: 'solar-om',
    canActivate: [
      authGuard,
      menuEnabledGuard,
      featureFlagGuard('solar_om'),
      moduleGuard('solar_om'),
    ],
    data: {
      breadcrumb: 'NAV.SOLAR_OM',
      title: 'PAGE_TITLE.SOLAR_OM_DASHBOARD',
    },
    loadChildren: () => import('./features/solar-om/solar-om.routes').then((m) => m.SOLAR_OM_ROUTES),
  },
  {
    path: 'expense-management',
    canActivate: [
      authGuard,
      menuEnabledGuard,
      featureFlagGuard('expense_management'),
      moduleGuard('expense_management'),
    ],
    data: { breadcrumb: 'NAV.EXPENSE_MANAGEMENT', title: 'PAGE_TITLE.EXPENSE_MANAGEMENT_REPORTS' },
    loadChildren: () =>
      import('./features/expense-management/expense-management.routes').then(
        (m) => m.EXPENSE_MANAGEMENT_ROUTES,
      ),
  },
  {
    path: 'debt-collection',
    canActivate: [
      authGuard,
      menuEnabledGuard,
      featureFlagGuard('debt_collection'),
      moduleGuard('debt_collection'),
    ],
    data: { breadcrumb: 'debtCollection.nav.title', title: 'debtCollection.title' },
    loadChildren: () =>
      import('./features/debt-collection/debt-collection.routes').then(
        (m) => m.DEBT_COLLECTION_ROUTES,
      ),
  },
  {
    path: 'gdo-trade-terms',
    canActivate: [
      authGuard,
      menuEnabledGuard,
      featureFlagGuard('gdo_trade_terms'),
      moduleGuard('gdo_trade_terms'),
    ],
    data: { breadcrumb: 'NAV.GDO_TRADE_TERMS', title: 'PAGE_TITLE.GDO_TRADE_TERMS_DASHBOARD' },
    loadChildren: () =>
      import('./features/gdo-trade-terms/gdo-trade-terms.routes').then(
        (m) => m.GDO_TRADE_TERMS_ROUTES,
      ),
  },
  {
    path: 'industrial-laundry',
    canActivate: [
      authGuard,
      menuEnabledGuard,
      featureFlagGuard('industrial_laundry'),
      moduleGuard('industrial_laundry'),
    ],
    data: {
      breadcrumb: 'NAV.INDUSTRIAL_LAUNDRY',
      title: 'PAGE_TITLE.INDUSTRIAL_LAUNDRY_PAR_STOCK',
    },
    loadChildren: () =>
      import('./features/industrial-laundry/industrial-laundry.routes').then(
        (m) => m.INDUSTRIAL_LAUNDRY_ROUTES,
      ),
  },
  {
    path: 'statutory-financials',
    canActivate: [
      authGuard,
      menuEnabledGuard,
      featureFlagGuard('statutory_financials'),
      moduleGuard('statutory_financials'),
    ],
    data: { breadcrumb: 'statutoryFinancials.nav.title', title: 'statutoryFinancials.title' },
    loadChildren: () =>
      import('./features/statutory-financials/statutory-financials.routes').then(
        (m) => m.STATUTORY_FINANCIALS_ROUTES,
      ),
  },
  {
    path: 'passenger-transport',
    canActivate: [
      authGuard,
      menuEnabledGuard,
      featureFlagGuard('passenger_transport'),
      moduleGuard('passenger_transport'),
    ],
    data: {
      breadcrumb: 'NAV.PASSENGER_TRANSPORT',
      title: 'PAGE_TITLE.PASSENGER_TRANSPORT_DISPATCH',
    },
    loadChildren: () =>
      import('./features/passenger-transport/passenger-transport.routes').then(
        (m) => m.PASSENGER_TRANSPORT_ROUTES,
      ),
  },
  {
    path: 'van-selling',
    canActivate: [
      authGuard,
      menuEnabledGuard,
      featureFlagGuard('van_sales_and_field_force'),
      moduleGuard('van_sales_and_field_force'),
    ],
    data: {
      breadcrumb: 'NAV.VAN_SELLING',
      title: 'PAGE_TITLE.VAN_SELLING',
    },
    loadChildren: () =>
      import('./features/van-selling/van-selling.routes').then((m) => m.VAN_SELLING_ROUTES),
  },
  {
    path: 'customer-satisfaction',
    canActivate: [
      authGuard,
      menuEnabledGuard,
      featureFlagGuard('customer_satisfaction'),
      moduleGuard('customer_satisfaction'),
    ],
    data: {
      breadcrumb: 'NAV.CUSTOMER_SATISFACTION',
      title: 'PAGE_TITLE.CUSTOMER_SATISFACTION_DASHBOARD',
    },
    loadChildren: () =>
      import('./features/customer-satisfaction/customer-satisfaction.routes').then(
        (m) => m.CUSTOMER_SATISFACTION_ROUTES,
      ),
  },
  {
    path: 'debt-leasing',
    canActivate: [
      authGuard,
      menuEnabledGuard,
      featureFlagGuard('debt_and_leasing'),
      moduleGuard('debt_and_leasing'),
    ],
    data: { breadcrumb: 'NAV.DEBT_LEASING', title: 'PAGE_TITLE.DEBT_LEASING_PFN' },
    loadChildren: () =>
      import('./features/debt-leasing/debt-leasing.routes').then((m) => m.DEBT_LEASING_ROUTES),
  },
  {
    path: 'subcontracting',
    canActivate: [
      authGuard,
      menuEnabledGuard,
      featureFlagGuard('subcontracting'),
      moduleGuard('subcontracting'),
    ],
    data: {
      breadcrumb: 'NAV.SUBCONTRACTING',
      title: 'PAGE_TITLE.SUBCONTRACTING_DASHBOARD',
    },
    loadChildren: () =>
      import('./features/subcontracting/subcontracting.routes').then(
        (m) => m.SUBCONTRACTING_ROUTES,
      ),
  },
  {
    path: 'down-payments',
    canActivate: [
      authGuard,
      menuEnabledGuard,
      featureFlagGuard('down_payments'),
      moduleGuard('down_payments'),
    ],
    data: {
      breadcrumb: 'NAV.DOWN_PAYMENTS',
      title: 'PAGE_TITLE.DOWN_PAYMENTS_CHAINS',
    },
    loadChildren: () =>
      import('./features/down-payments/down-payments.routes').then((m) => m.DOWN_PAYMENTS_ROUTES),
  },
  {
    path: 'bills-portfolio',
    canActivate: [authGuard, menuEnabledGuard, moduleGuard('bills_portfolio')],
    data: {
      breadcrumb: 'NAV.BILLS_PORTFOLIO',
      title: 'PAGE_TITLE.BILLS_PORTFOLIO_VAULT',
    },
    loadChildren: () =>
      import('./features/bills-portfolio/bills-portfolio.routes').then((m) => m.BILLS_PORTFOLIO_ROUTES),
  },
  {
    path: 'collection-remittances',
    canActivate: [authGuard, menuEnabledGuard, moduleGuard('collection_remittances')],
    data: {
      breadcrumb: 'NAV.COLLECTION_REMITTANCES',
      title: 'PAGE_TITLE.COLLECTION_REMITTANCES_WORKBENCH',
    },
    loadChildren: () =>
      import('./features/collection-remittances/collection-remittances.routes').then(
        (m) => m.COLLECTION_REMITTANCES_ROUTES,
      ),
  },
  {
    path: 'corporate-insurance',
    canActivate: [authGuard, menuEnabledGuard, moduleGuard('corporate_insurance')],
    data: {
      breadcrumb: 'NAV.CORPORATE_INSURANCE',
      title: 'PAGE_TITLE.CORPORATE_INSURANCE_DASHBOARD',
    },
    loadChildren: () =>
      import('./features/corporate-insurance/corporate-insurance.routes').then((m) => m.CORPORATE_INSURANCE_ROUTES),
  },
  {
    path: 'responsibility-centers',
    canActivate: [authGuard, menuEnabledGuard, moduleGuard('responsibility_centers')],
    data: {
      breadcrumb: 'NAV.RC',
      title: 'PAGE_TITLE.RC_CENTERS',
    },
    loadChildren: () =>
      import('./features/responsibility-centers/responsibility-centers.routes').then(
        (m) => m.RESPONSIBILITY_CENTERS_ROUTES,
      ),
  },
  {
    path: 'transfer-pricing',
    canActivate: [authGuard, menuEnabledGuard, moduleGuard('transfer_pricing')],
    data: {
      breadcrumb: 'NAV.TP',
      title: 'PAGE_TITLE.TP_AGREEMENTS',
    },
    loadChildren: () =>
      import('./features/transfer-pricing/transfer-pricing.routes').then((m) => m.TRANSFER_PRICING_ROUTES),
  },
  {
    path: 'group-consolidation',
    canActivate: [authGuard, menuEnabledGuard, moduleGuard('group_consolidation')],
    data: {
      breadcrumb: 'NAV.CONS',
      title: 'PAGE_TITLE.CONS_PERIMETERS',
    },
    loadChildren: () =>
      import('./features/group-consolidation/group-consolidation.routes').then(
        (m) => m.GROUP_CONSOLIDATION_ROUTES,
      ),
  },
  {
    path: 'swiss-ebill',
    canActivate: [
      authGuard,
      menuEnabledGuard,
      featureFlagGuard('swiss_ebill'),
      moduleGuard('swiss_ebill'),
    ],
    data: {
      breadcrumb: 'NAV.SWISS_EBILL',
      title: 'PAGE_TITLE.SWISS_EBILL_DASHBOARD',
    },
    loadChildren: () =>
      import('./features/swiss-ebill/swiss-ebill.routes').then((m) => m.SWISS_EBILL_ROUTES),
  },
  {
    path: 'openapi-invoice',
    canActivate: [
      authGuard,
      menuEnabledGuard,
      featureFlagGuard('openapi_invoice'),
      moduleGuard('openapi_invoice'),
    ],
    data: {
      breadcrumb: 'NAV.OPENAPI_INVOICE',
      title: 'PAGE_TITLE.OPENAPI_INVOICE_DASHBOARD',
    },
    loadChildren: () =>
      import('./features/openapi-invoice/openapi-invoice.routes').then(
        (m) => m.OPENAPI_INVOICE_ROUTES,
      ),
  },
  {
    path: 'foreign-vat-refund',
    canActivate: [
      authGuard,
      menuEnabledGuard,
      featureFlagGuard('foreign_vat_refund'),
      moduleGuard('foreign_vat_refund'),
    ],
    data: {
      breadcrumb: 'NAV.FOREIGN_VAT_REFUND',
      title: 'PAGE_TITLE.FOREIGN_VAT_DASHBOARD',
    },
    loadChildren: () =>
      import('./features/foreign-vat-refund/foreign-vat-refund.routes').then(
        (m) => m.FOREIGN_VAT_REFUND_ROUTES,
      ),
  },
  {
    path: 'olive-mill',
    canActivate: [authGuard, menuEnabledGuard, featureFlagGuard('olive_mill'), moduleGuard('olive_mill')],
    data: {
      breadcrumb: 'NAV.OLIVE_MILL',
      title: 'PAGE_TITLE.OLIVE_MILL_DASHBOARD',
    },
    loadChildren: () =>
      import('./features/olive-mill/olive-mill.routes').then((m) => m.OLIVE_MILL_ROUTES),
  },
  {
    // Public booking stepper of the ski school (Mod 286): no auth guard, the slug of the school selects the company, no application shell.
    // It must stay before the guarded `ski-school` module so the public path is not captured by it.
    path: 'ski-school/book/:slug',
    data: { publicPage: true, title: 'PAGE_TITLE.SKI_SCHOOL_BOOKING' },
    loadComponent: () =>
      import('./features/ski-school/ski-school-public-booking.component').then(
        (m) => m.SkiSchoolPublicBookingComponent,
      ),
  },
  {
    path: 'ski-school',
    canActivate: [authGuard, menuEnabledGuard, featureFlagGuard('ski_school'), moduleGuard('ski_school')],
    data: {
      breadcrumb: 'NAV.SKI_SCHOOL',
      title: 'PAGE_TITLE.SKI_SCHOOL_DASHBOARD',
    },
    loadChildren: () =>
      import('./features/ski-school/ski-school.routes').then((m) => m.SKI_SCHOOL_ROUTES),
  },
  {
    path: 'eyewear',
    canActivate: [authGuard, menuEnabledGuard, featureFlagGuard('eyewear'), moduleGuard('eyewear')],
    data: {
      breadcrumb: 'NAV.EYEWEAR',
      title: 'PAGE_TITLE.EYEWEAR_DASHBOARD',
    },
    loadChildren: () => import('./features/eyewear/eyewear.routes').then((m) => m.EYEWEAR_ROUTES),
  },
  {
    // Public tracking page behind the QR code of the repair receipt and the 1-click quote approval (Mod 396): no auth guard, the token
    // selects the repair, no application shell. It must stay before the guarded `repair` module.
    path: 'repair/track/:token',
    data: { publicPage: true, title: 'PAGE_TITLE.EREPAIR_TRACKING' },
    loadComponent: () =>
      import('./features/electronics-repair/repair-public-tracking.component').then(
        (m) => m.RepairPublicTrackingComponent,
      ),
  },
  {
    path: 'repair',
    canActivate: [authGuard, menuEnabledGuard, featureFlagGuard('erepair'), moduleGuard('erepair')],
    data: {
      breadcrumb: 'NAV.EREPAIR',
      title: 'PAGE_TITLE.EREPAIR_BOARD',
    },
    loadChildren: () =>
      import('./features/electronics-repair/electronics-repair.routes').then(
        (m) => m.ELECTRONICS_REPAIR_ROUTES,
      ),
  },
  {
    // Workshop and tire shop vertical (Mod 124): vehicle registry, tire hotel, bay planner, work orders, campaigns and booking.
    path: 'workshop-tire-shop',
    canActivate: [
      authGuard,
      menuEnabledGuard,
      featureFlagGuard('workshop_tire_shop'),
      moduleGuard('workshop_tire_shop'),
    ],
    data: {
      breadcrumb: 'NAV.WORKSHOP_TIRE_SHOP',
      title: 'PAGE_TITLE.WORKSHOP_TIRE_SHOP',
    },
    loadChildren: () =>
      import('./features/workshop-tire-shop/workshop-tire-shop.routes').then(
        (m) => m.WORKSHOP_TIRE_SHOP_ROUTES,
      ),
  },
  {
    path: 'cutting',
    canActivate: [authGuard, menuEnabledGuard, featureFlagGuard('cutting'), moduleGuard('cutting')],
    data: {
      breadcrumb: 'NAV.CUTTING',
      title: 'PAGE_TITLE.CUTTING_JOBS',
    },
    loadChildren: () => import('./features/cutting/cutting.routes').then((m) => m.CUTTING_ROUTES),
  },
  {
    path: 'supplier-catalog',
    canActivate: [authGuard, menuEnabledGuard, featureFlagGuard('supplier_catalog'), moduleGuard('supplier_catalog')],
    data: {
      breadcrumb: 'NAV.SUPCAT',
      title: 'PAGE_TITLE.SUPCAT_CATALOG',
    },
    loadChildren: () =>
      import('./features/supplier-catalog/supplier-catalog.routes').then((m) => m.SUPPLIER_CATALOG_ROUTES),
  },
  {
    // Public statement portal of customers and carriers for returnable transport items (Mod 234): no auth guard and no application shell, the token of the
    // e-mailed link selects the counterparty. It must stay before the guarded `rti` module.
    path: 'rti-portal/:token',
    data: { publicPage: true, title: 'PAGE_TITLE.RTI_PORTAL' },
    loadComponent: () => import('./features/rti/rti-portal.component').then((m) => m.RtiPortalComponent),
  },
  {
    path: 'rti',
    canActivate: [authGuard, menuEnabledGuard, featureFlagGuard('rti'), moduleGuard('rti')],
    data: {
      breadcrumb: 'NAV.RTI',
      title: 'PAGE_TITLE.RTI_DASHBOARD',
    },
    loadChildren: () => import('./features/rti/rti.routes').then((m) => m.RTI_ROUTES),
  },
  {
    path: 'consignment-stock',
    canActivate: [authGuard, menuEnabledGuard, featureFlagGuard('consignment_stock'), moduleGuard('consignment_stock')],
    data: {
      breadcrumb: 'NAV.CONSIGNMENT',
      title: 'PAGE_TITLE.CONSIGNMENT_DASHBOARD',
    },
    loadChildren: () =>
      import('./features/consignment-stock/consignment-stock.routes').then((m) => m.CONSIGNMENT_STOCK_ROUTES),
  },
  {
    path: 'dock-scheduling',
    canActivate: [authGuard, menuEnabledGuard, featureFlagGuard('dock_scheduling'), moduleGuard('dock_scheduling')],
    data: {
      breadcrumb: 'NAV.DOCK_SCHEDULING',
      title: 'PAGE_TITLE.DOCK_SCHEDULER',
    },
    loadChildren: () =>
      import('./features/dock-scheduling/dock-scheduling.routes').then((m) => m.DOCK_SCHEDULING_ROUTES),
  },
  // Carrier self-booking portal and gatehouse kiosk (Mod 237): no guard and no application shell (`data.publicPage`); the unguessable
  // booking token, the QR code or the reference with the plate is the credential.
  {
    path: 'public/dock-booking/:token',
    data: { publicPage: true, title: 'PAGE_TITLE.DOCK_BOOKING_PORTAL' },
    loadComponent: () =>
      import('./features/dock-scheduling/public/dock-booking-portal.component').then(
        (m) => m.DockBookingPortalComponent,
      ),
  },
  {
    path: 'public/dock-kiosk',
    data: { publicPage: true, title: 'PAGE_TITLE.DOCK_KIOSK' },
    loadComponent: () =>
      import('./features/dock-scheduling/public/dock-kiosk.component').then((m) => m.DockKioskComponent),
  },
  {
    path: 'cmms',
    canActivate: [authGuard, menuEnabledGuard, featureFlagGuard('cmms'), moduleGuard('cmms')],
    data: {
      breadcrumb: 'NAV.CMMS',
      title: 'PAGE_TITLE.CMMS_DASHBOARD',
    },
    loadChildren: () => import('./features/cmms/cmms.routes').then((m) => m.CMMS_ROUTES),
  },
  {
    path: 'eam',
    canActivate: [authGuard, menuEnabledGuard, featureFlagGuard('industrial_eam'), moduleGuard('industrial_eam')],
    data: {
      breadcrumb: 'NAV.EAM',
      title: 'PAGE_TITLE.EAM_DASHBOARD',
    },
    loadChildren: () => import('./features/eam/eam.routes').then((m) => m.EAM_ROUTES),
  },
  {
    path: 'multi-branch',
    canActivate: [authGuard, menuEnabledGuard, featureFlagGuard('multi_branch'), moduleGuard('multi_branch')],
    data: {
      breadcrumb: 'NAV.MULTI_BRANCH',
      title: 'PAGE_TITLE.MULTI_BRANCH_BRANCHES',
    },
    loadChildren: () =>
      import('./features/multi-branch/multi-branch.routes').then((m) => m.MULTI_BRANCH_ROUTES),
  },
  {
    path: 'tax-payments',
    canActivate: [authGuard, menuEnabledGuard, featureFlagGuard('tax_payments'), moduleGuard('tax_payments')],
    data: {
      breadcrumb: 'NAV.TAXPAY',
      title: 'PAGE_TITLE.TAXPAY_F24',
    },
    loadChildren: () =>
      import('./features/tax-payments/tax-payments.routes').then((m) => m.TAX_PAYMENTS_ROUTES),
  },
  {
    path: 'dangerous-goods',
    canActivate: [authGuard, menuEnabledGuard, featureFlagGuard('dangerous_goods'), moduleGuard('dangerous_goods')],
    data: {
      breadcrumb: 'NAV.ADR',
      title: 'PAGE_TITLE.ADR_CATALOG',
    },
    loadChildren: () =>
      import('./features/dangerous-goods/dangerous-goods.routes').then((m) => m.DANGEROUS_GOODS_ROUTES),
  },
  {
    path: 'packaging',
    canActivate: [
      authGuard,
      menuEnabledGuard,
      featureFlagGuard('packaging_compliance'),
      moduleGuard('packaging_compliance'),
    ],
    data: {
      breadcrumb: 'NAV.PACKAGING',
      title: 'PAGE_TITLE.PACKAGING_RETURNABLES',
    },
    loadChildren: () =>
      import('./features/packaging-compliance/packaging.routes').then((m) => m.PACKAGING_ROUTES),
  },
  {
    path: 'equine',
    canActivate: [authGuard, menuEnabledGuard, featureFlagGuard('equine'), moduleGuard('equine')],
    data: {
      breadcrumb: 'NAV.EQUINE',
      title: 'PAGE_TITLE.EQUINE_DASHBOARD',
    },
    loadChildren: () => import('./features/equine/equine.routes').then((m) => m.EQUINE_ROUTES),
  },
  {
    path: 'private-security',
    canActivate: [
      authGuard,
      menuEnabledGuard,
      featureFlagGuard('private_security_vigilance'),
      moduleGuard('private_security_vigilance'),
    ],
    data: {
      breadcrumb: 'NAV.PRIVATE_SECURITY',
      title: 'PAGE_TITLE.PRIVATE_SECURITY_OPERATIONS',
    },
    loadChildren: () =>
      import('./features/private-security/private-security.routes').then(
        (m) => m.PRIVATE_SECURITY_ROUTES,
      ),
  },
  {
    path: 'master-data',
    canActivate: [authGuard, menuEnabledGuard, featureFlagGuard('mdm'), moduleGuard('mdm')],
    data: {
      breadcrumb: 'NAV.MDM',
      title: 'PAGE_TITLE.MDM_DEDUP',
    },
    loadChildren: () =>
      import('./features/master-data/master-data.routes').then((m) => m.MASTER_DATA_ROUTES),
  },
  {
    path: 'statistical-surveys',
    canActivate: [
      authGuard,
      menuEnabledGuard,
      featureFlagGuard('statistical_surveys'),
      moduleGuard('statistical_surveys'),
    ],
    data: {
      breadcrumb: 'NAV.STATSURVEYS',
      title: 'PAGE_TITLE.STATSURVEYS_DASHBOARD',
    },
    loadChildren: () =>
      import('./features/statistical-surveys/statistical-surveys.routes').then(
        (m) => m.STATISTICAL_SURVEYS_ROUTES,
      ),
  },
  {
    path: 'msp',
    canActivate: [authGuard, menuEnabledGuard, featureFlagGuard('msp'), moduleGuard('msp')],
    data: {
      breadcrumb: 'NAV.MSP',
      title: 'PAGE_TITLE.MSP_DASHBOARD',
    },
    loadChildren: () => import('./features/msp/msp.routes').then((m) => m.MSP_ROUTES),
  },
  {
    path: 'university',
    canActivate: [
      authGuard,
      menuEnabledGuard,
      featureFlagGuard('university_sis'),
      moduleGuard('university_sis_student'),
    ],
    data: {
      breadcrumb: 'NAV.UNIVERSITY',
      title: 'PAGE_TITLE.UNIVERSITY_HOME',
    },
    loadChildren: () =>
      import('./features/university/university.routes').then((m) => m.UNIVERSITY_ROUTES),
  },
  {
    path: 'private-schools',
    canActivate: [authGuard],
    loadChildren: () =>
      import('./features/private-schools/private-schools.routes').then((m) => m.PRIVATE_SCHOOLS_ROUTES),
  },
  {
    path: 'pool-wellness',
    canActivate: [
      authGuard,
      menuEnabledGuard,
      featureFlagGuard('pool_wellness'),
      moduleGuard('pool_wellness'),
    ],
    data: {
      breadcrumb: 'NAV.POOL_WELLNESS',
      title: 'PAGE_TITLE.POOL_WELLNESS_DASHBOARD',
    },
    loadChildren: () =>
      import('./features/pool-wellness/pool-wellness.routes').then((m) => m.POOL_WELLNESS_ROUTES),
  },
  {
    path: 'notary',
    canActivate: [authGuard, menuEnabledGuard, featureFlagGuard('notary'), moduleGuard('notary')],
    data: {
      breadcrumb: 'NAV.NOTARY',
      title: 'PAGE_TITLE.NOTARY_DASHBOARD',
    },
    loadChildren: () => import('./features/notary/notary.routes').then((m) => m.NOTARY_ROUTES),
  },
  {
    // Grants, R&D tax credits, Transizione 5.0 and Innosuisse (Mod 385): every page carries `moduleGuard('grants')` inside the child routes.
    path: 'grants',
    canActivate: [authGuard, menuEnabledGuard, featureFlagGuard('grants')],
    data: {
      breadcrumb: 'NAV.GRANTS',
      title: 'PAGE_TITLE.GRANTS_DASHBOARD',
    },
    loadChildren: () => import('./features/grants/grants.routes').then((m) => m.GRANTS_ROUTES),
  },
  {
    // Plugin framework and extension marketplace (Mod 106): every page carries `moduleGuard('plugins')` inside the child routes.
    path: 'plugins',
    canActivate: [authGuard, menuEnabledGuard, featureFlagGuard('plugins')],
    data: {
      breadcrumb: 'NAV.PLUGINS',
      title: 'PAGE_TITLE.PLUGINS_CATALOG',
    },
    loadChildren: () => import('./features/plugins/plugins.routes').then((m) => m.PLUGINS_ROUTES),
  },
  {
    // No-code custom fields, form builder and print / PDF template designer (Mod 010): every page carries `moduleGuard('custom_fields')` inside the child routes.
    path: 'custom-fields',
    canActivate: [authGuard, menuEnabledGuard, featureFlagGuard('custom_fields')],
    data: {
      breadcrumb: 'NAV.CUSTOM_FIELDS',
      title: 'PAGE_TITLE.CUSTOM_FIELDS_BUILDER',
    },
    loadChildren: () => import('./features/custom-fields/custom-fields.routes').then((m) => m.CUSTOM_FIELDS_ROUTES),
  },
  {
    // The practitioner pages carry `moduleGuard('nutrition')` and the patient portal `moduleGuard('nutrition_patient')` inside the child routes,
    // so that a patient (who has no access to the practice module) can open the portal.
    path: 'nutrition',
    canActivate: [authGuard, menuEnabledGuard, featureFlagGuard('nutrition')],
    data: {
      breadcrumb: 'NAV.NUTRITION',
      title: 'PAGE_TITLE.NUTRITION_DASHBOARD',
    },
    loadChildren: () =>
      import('./features/nutrition/nutrition.routes').then((m) => m.NUTRITION_ROUTES),
  },
  {
    // International tax rules engine (Mod 184): cross-border dashboard, tax rule simulator, pro rata split wizard and the rate / decision matrix administration.
    path: 'tax-engine',
    canActivate: [authGuard, menuEnabledGuard, featureFlagGuard('tax_engine'), moduleGuard('tax_engine')],
    data: {
      breadcrumb: 'NAV.TAX_ENGINE',
      title: 'PAGE_TITLE.TAX_ENGINE_CROSS_BORDER',
    },
    loadChildren: () =>
      import('./features/tax-engine/tax-engine.routes').then((m) => m.TAX_ENGINE_ROUTES),
  },
  {
    // The clinic pages carry `moduleGuard('surgery_clinic')` and the doctor portal `moduleGuard('surgery_clinic_doctor')` inside the child routes,
    // so that a doctor (who has no access to the clinic management) can open the portal.
    path: 'surgery-clinic',
    canActivate: [authGuard, menuEnabledGuard, featureFlagGuard('surgery_clinic')],
    data: {
      breadcrumb: 'NAV.SURGERY_CLINIC',
      title: 'PAGE_TITLE.SURGERY_DASHBOARD',
    },
    loadChildren: () =>
      import('./features/surgery-clinic/surgery-clinic.routes').then((m) => m.SURGERY_CLINIC_ROUTES),
  },
  {
    path: 'fiscal/pagopa-ebill',
    canActivate: [authGuard, menuEnabledGuard, featureFlagGuard('pagopa_ebill'), moduleGuard('pagopa_ebill')],
    data: {
      breadcrumb: 'NAV.FISCAL_PAGOPA_EBILL',
      title: 'PAGE_TITLE.PAGOPA_COCKPIT',
    },
    loadChildren: () =>
      import('./features/pagopa-ebill-hub/pagopa-ebill-hub.routes').then(
        (m) => m.PAGOPA_EBILL_ROUTES,
      ),
  },
  {
    path: 'fiscal-printers',
    canActivate: [authGuard, menuEnabledGuard, featureFlagGuard('fiscal_printers')],
    data: {
      breadcrumb: 'NAV.FISCAL_PRINTERS',
      title: 'PAGE_TITLE.FISCAL_PRINTERS_DEVICES',
    },
    loadChildren: () =>
      import('./features/fiscal-printers/fiscal-printers.routes').then(
        (m) => m.FISCAL_PRINTERS_ROUTES,
      ),
  },
  {
    path: 'bonded-warehouses',
    canActivate: [
      authGuard,
      menuEnabledGuard,
      featureFlagGuard('bonded_warehouses'),
      moduleGuard('bonded_warehouses'),
    ],
    data: {
      breadcrumb: 'NAV.BONDED_WAREHOUSES',
      title: 'PAGE_TITLE.BONDED_WAREHOUSES_DASHBOARD',
    },
    loadChildren: () =>
      import('./features/bonded-warehouses/bonded-warehouses.routes').then(
        (m) => m.BONDED_WAREHOUSES_ROUTES,
      ),
  },
  {
    path: 'green-care',
    canActivate: [
      authGuard,
      menuEnabledGuard,
      featureFlagGuard('green_care'),
      moduleGuard('green_care'),
    ],
    data: {
      breadcrumb: 'NAV.GREEN_CARE',
      title: 'PAGE_TITLE.GREEN_CARE_DASHBOARD',
    },
    loadChildren: () =>
      import('./features/green-care/green-care.routes').then((m) => m.GREEN_CARE_ROUTES),
  },
  {
    path: 'franchise-network',
    canActivate: [
      authGuard,
      menuEnabledGuard,
      featureFlagGuard('franchise_network'),
      moduleGuard('franchise_network'),
    ],
    data: {
      breadcrumb: 'NAV.FRANCHISE_NETWORK',
      title: 'PAGE_TITLE.FRANCHISE_NETWORK_COMMAND',
    },
    loadChildren: () =>
      import('./features/franchise-network/franchise-network.routes').then(
        (m) => m.FRANCHISE_NETWORK_ROUTES,
      ),
  },
  {
    path: 'distribution',
    canActivate: [
      authGuard,
      menuEnabledGuard,
      featureFlagGuard('distribution'),
      moduleGuard('distribution'),
    ],
    data: {
      breadcrumb: 'NAV.DISTRIBUTION',
      title: 'PAGE_TITLE.DISTRIBUTION_OVERVIEW',
    },
    loadChildren: () =>
      import('./features/distribution/distribution.routes').then((m) => m.DISTRIBUTION_ROUTES),
  },
  {
    path: 'signatures',
    canActivate: [
      authGuard,
      menuEnabledGuard,
      featureFlagGuard('electronic_signature'),
      moduleGuard('electronic_signature'),
    ],
    data: { breadcrumb: 'NAV.SIGNATURES', title: 'PAGE_TITLE.SIGNATURES_CENTER' },
    loadChildren: () =>
      import('./features/e-signature/e-signature.routes').then((m) => m.E_SIGNATURE_ROUTES),
  },
  {
    path: 'tender-management',
    canActivate: [
      authGuard,
      menuEnabledGuard,
      featureFlagGuard('tender_management'),
      moduleGuard('tender_management'),
    ],
    data: { breadcrumb: 'NAV.TENDER_MANAGEMENT', title: 'PAGE_TITLE.TENDER_MANAGEMENT_PIPELINE' },
    loadChildren: () =>
      import('./features/tender-management/tender-management.routes').then(
        (m) => m.TENDER_MANAGEMENT_ROUTES,
      ),
  },
  {
    path: 'intercompany',
    canActivate: [
      authGuard,
      menuEnabledGuard,
      featureFlagGuard('intercompany'),
      moduleGuard('intercompany'),
    ],
    data: { breadcrumb: 'NAV.INTERCOMPANY', title: 'PAGE_TITLE.INTERCOMPANY_STRUCTURE' },
    loadChildren: () =>
      import('./features/intercompany/intercompany.routes').then((m) => m.INTERCOMPANY_ROUTES),
  },
  {
    path: 'marketing-automation',
    canActivate: [
      authGuard,
      menuEnabledGuard,
      featureFlagGuard('marketing_automation'),
      moduleGuard('marketing_automation'),
    ],
    data: { breadcrumb: 'NAV.MARKETING_AUTOMATION', title: 'PAGE_TITLE.MARKETING_AUTOMATION' },
    loadChildren: () =>
      import('./features/marketing-automation/marketing-automation.routes').then(
        (m) => m.MARKETING_AUTOMATION_ROUTES,
      ),
  },
  {
    path: 'rebates',
    canActivate: [authGuard, menuEnabledGuard],
    data: { breadcrumb: 'NAV.REBATES_MANAGEMENT', title: 'PAGE_TITLE.REBATES' },
    loadChildren: () => import('./features/rebates/rebates.routes').then((m) => m.REBATES_ROUTES),
  },
  {
    path: 'fleet',
    canActivate: [authGuard, menuEnabledGuard],
    data: { breadcrumb: 'NAV.FLEET_MANAGEMENT', title: 'PAGE_TITLE.FLEET' },
    loadChildren: () => import('./features/fleet/fleet.routes').then((m) => m.FLEET_ROUTES),
  },
  {
    path: 'print-designer',
    canActivate: [authGuard, menuEnabledGuard],
    data: { breadcrumb: 'NAV.PRINT_DESIGNER', title: 'PAGE_TITLE.PRINT_DESIGNER' },
    loadChildren: () =>
      import('./features/print-designer/print-designer.routes').then((m) => m.PRINT_DESIGNER_ROUTES),
  },
  {
    path: 'wms',
    canActivate: [authGuard, menuEnabledGuard],
    data: { breadcrumb: 'NAV.WMS', title: 'PAGE_TITLE.WMS' },
    loadChildren: () => import('./features/wms/wms.routes').then((m) => m.WMS_ROUTES),
  },
  {
    path: 'transportation',
    canActivate: [authGuard, menuEnabledGuard],
    data: { breadcrumb: 'NAV.TMS', title: 'PAGE_TITLE.TMS' },
    loadChildren: () =>
      import('./features/transportation/transportation.routes').then(
        (m) => m.TRANSPORTATION_ROUTES,
      ),
  },
  {
    path: 'qmc',
    canActivate: [
      authGuard,
      menuEnabledGuard,
      featureFlagGuard('quality_maintenance'),
      moduleGuard('quality_maintenance'),
    ],
    data: { breadcrumb: 'NAV.QMC', title: 'PAGE_TITLE.QMC_OVERVIEW' },
    loadChildren: () => import('./features/quality-maintenance/qmc.routes').then((m) => m.QMC_ROUTES),
  },
  {
    path: 'quality',
    canActivate: [authGuard, menuEnabledGuard],
    data: { breadcrumb: 'NAV.QUALITY_MANAGEMENT', title: 'PAGE_TITLE.QUALITY_SPC' },
    loadChildren: () => import('./features/quality/quality.routes').then((m) => m.QUALITY_ROUTES),
  },
  {
    path: 'planning',
    canActivate: [authGuard, menuEnabledGuard],
    data: { breadcrumb: 'NAV.PLANNING', title: 'PAGE_TITLE.PLANNING' },
    loadChildren: () =>
      import('./features/planning/planning.routes').then((m) => m.PLANNING_ROUTES),
  },
  {
    path: 'security/audit-trail',
    canActivate: [authGuard, menuEnabledGuard],
    data: { breadcrumb: 'NAV.AUDIT_TRAIL', title: 'PAGE_TITLE.AUDIT_TRAIL' },
    loadChildren: () =>
      import('./features/security/audit-trail/audit-trail.routes').then(
        (m) => m.AUDIT_TRAIL_ROUTES,
      ),
  },
  {
    path: 'security/siem',
    canActivate: [authGuard, menuEnabledGuard],
    data: { breadcrumb: 'SIEM.NAV.CONSOLE', title: 'PAGE_TITLE.SIEM' },
    loadChildren: () => import('./features/security/siem/siem.routes').then((m) => m.SIEM_ROUTES),
  },
  {
    path: 'security/sessions',
    canActivate: [authGuard, menuEnabledGuard],
    data: { breadcrumb: 'SIEM.NAV.MY_SESSIONS', title: 'PAGE_TITLE.SIEM_MY_SESSIONS' },
    loadChildren: () => import('./features/security/siem/siem.routes').then((m) => m.MY_SESSIONS_ROUTES),
  },
  {
    // Public platform status page (issue #261): no auth guard, no application shell.
    path: 'status',
    data: { publicPage: true, title: 'OBSERVABILITY.OPS.STATUS_PAGE.TITLE' },
    loadComponent: () =>
      import('./features/observability/public-status-page.component').then(
        (m) => m.PublicStatusPageComponent,
      ),
  },
  {
    path: 'observability',
    canActivate: [authGuard, menuEnabledGuard],
    data: { breadcrumb: 'NAV.OBSERVABILITY', title: 'PAGE_TITLE.CONNECTOR_STATUS' },
    loadChildren: () =>
      import('./features/observability/observability.routes').then((m) => m.OBSERVABILITY_ROUTES),
  },
  {
    path: 'security-center',
    canActivate: [authGuard, menuEnabledGuard, roleGuard([...SECURITY_CENTER_ROLES])],
    data: { breadcrumb: 'SECURITY_CENTER.TITLE', title: 'SECURITY_CENTER.TITLE' },
    loadChildren: () =>
      import('./features/security/security-center/security-center.routes').then(
        (m) => m.SECURITY_CENTER_ROUTES,
      ),
  },
  {
    path: 'analytical-accounting',
    canActivate: [authGuard, menuEnabledGuard],
    data: { breadcrumb: 'NAV.ANALYTICAL', title: 'PAGE_TITLE.ANALYTICAL_CENTERS' },
    loadChildren: () =>
      import('./features/analytical-accounting/analytical-accounting.routes').then(
        (m) => m.ANALYTICAL_ACCOUNTING_ROUTES,
      ),
  },
  {
    path: 'controlling',
    canActivate: [authGuard, menuEnabledGuard],
    data: { breadcrumb: 'NAV.CONTROLLING', title: 'PAGE_TITLE.CONTROLLING' },
    loadChildren: () =>
      import('./features/controlling/controlling.routes').then((m) => m.CONTROLLING_ROUTES),
  },
  {
    path: 'job-cost-allocation',
    canActivate: [
      authGuard,
      menuEnabledGuard,
      featureFlagGuard('job_cost_allocation'),
      moduleGuard('job_cost_allocation'),
    ],
    data: { breadcrumb: 'NAV.JOBCOST', title: 'PAGE_TITLE.JOBCOST_POOLS' },
    loadChildren: () =>
      import('./features/job-cost-allocation/job-cost-allocation.routes').then(
        (m) => m.JOB_COST_ALLOCATION_ROUTES,
      ),
  },
  {
    path: 'budgeting',
    canActivate: [authGuard, menuEnabledGuard],
    data: { breadcrumb: 'NAV.BUDGETING', title: 'PAGE_TITLE.BUDGETING' },
    loadChildren: () =>
      import('./features/budgeting/budgeting.routes').then((m) => m.BUDGETING_ROUTES),
  },
  {
    path: 'talent-learning',
    canActivate: [authGuard, menuEnabledGuard],
    data: { breadcrumb: 'NAV.TALENT_LEARNING', title: 'PAGE_TITLE.TALENT_LEARNING' },
    loadChildren: () =>
      import('./features/talent-learning/talent-learning.routes').then(
        (m) => m.TALENT_LEARNING_ROUTES,
      ),
  },
  {
    path: 'communication',
    canActivate: [authGuard, menuEnabledGuard],
    data: { breadcrumb: 'NAV.COMMUNICATION', title: 'PAGE_TITLE.COMUNICAZIONI_MULTI_CANALE' },
    loadChildren: () =>
      import('./features/communication/communication.routes').then((m) => m.COMMUNICATION_ROUTES),
  },
  {
    path: 'integrations/collaboration',
    canActivate: [authGuard, menuEnabledGuard],
    data: { breadcrumb: 'NAV.COLLABORATION_WORKSPACE', titleKey: 'NAV.COLLABORATION_WORKSPACE' },
    loadChildren: () =>
      import('./features/collaboration-workspace/collaboration-workspace.routes').then((m) => m.COLLABORATION_WORKSPACE_ROUTES),
  },
  {
    path: 'omnichannel',
    canActivate: [authGuard, menuEnabledGuard],
    data: { breadcrumb: 'NAV.OMNICHANNEL', titleKey: 'NAV.OMNICHANNEL' },
    loadChildren: () =>
      import('./features/omnichannel/omnichannel.routes').then((m) => m.OMNICHANNEL_ROUTES),
  },
  {
    path: 'voice-assistant',
    canActivate: [authGuard, menuEnabledGuard],
    data: { breadcrumb: 'NAV.VOICE_ASSISTANT', titleKey: 'NAV.VOICE_ASSISTANT' },
    loadChildren: () =>
      import('./features/voice-assistant/voice-assistant.routes').then((m) => m.VOICE_ASSISTANT_ROUTES),
  },
  {
    path: 'appointments',
    canActivate: [authGuard, menuEnabledGuard],
    data: {
      breadcrumb: 'BREADCRUMB.AGENDA_AND_APPUNTAMENTI',
      title: 'PAGE_TITLE.APPUNTAMENTI_CALENDARIO',
    },
    loadChildren: () =>
      import('./features/appointments/appointments.routes').then((m) => m.APPOINTMENTS_ROUTES),
  },
  {
    path: 'field-service',
    canActivate: [authGuard, menuEnabledGuard],
    data: { breadcrumb: 'BREADCRUMB.ASSISTENZA_AND_INTERVENTI', title: 'PAGE_TITLE.ASSISTENZA' },
    loadChildren: () =>
      import('./features/field-service/field-service.routes').then((m) => m.FIELD_SERVICE_ROUTES),
  },
  {
    path: 'helpdesk',
    canActivate: [authGuard, menuEnabledGuard],
    data: { breadcrumb: 'BREADCRUMB.HELPDESK_AND_ITSM', title: 'PAGE_TITLE.HELPDESK' },
    loadChildren: () =>
      import('./features/helpdesk/helpdesk.routes').then((m) => m.HELPDESK_ROUTES),
  },
  {
    path: 'projects',
    canActivate: [authGuard, menuEnabledGuard],
    data: { breadcrumb: 'BREADCRUMB.PROGETTI_AND_COMMESSE', title: 'PAGE_TITLE.PROGETTI' },
    loadChildren: () =>
      import('./features/projects/projects.routes').then((m) => m.PROJECTS_ROUTES),
  },
  {
    path: 'assets',
    canActivate: [authGuard, menuEnabledGuard],
    data: { breadcrumb: 'BREADCRUMB.CESPITI_AND_ASSET_EAM', title: 'PAGE_TITLE.CESPITI' },
    loadChildren: () => import('./features/assets/assets.routes').then((m) => m.ASSETS_ROUTES),
  },
  {
    path: 'catalog',
    canActivate: [authGuard, menuEnabledGuard],
    data: {
      breadcrumb: 'BREADCRUMB.ANAGRAFICHE_CATALOGO',
      title: 'PAGE_TITLE.ANAGRAFICHE_CATALOGO',
    },
    loadComponent: () =>
      import('./features/catalog/catalog-master-data.component').then(
        (m) => m.CatalogMasterDataComponent,
      ),
  },
  {
    path: 'subscriptions',
    canActivate: [authGuard, menuEnabledGuard],
    data: {
      breadcrumb: 'BREADCRUMB.ABBONAMENTI_AND_CONTRATTI_RECURRENTI',
      title: 'PAGE_TITLE.ABBONAMENTI',
    },
    loadChildren: () =>
      import('./features/subscriptions/subscriptions.routes').then((m) => m.SUBSCRIPTIONS_ROUTES),
  },
  {
    path: 'warranty-rma',
    canActivate: [authGuard, menuEnabledGuard],
    data: { breadcrumb: 'NAV.WARRANTY_RMA', title: 'PAGE_TITLE.WARRANTY_RMA' },
    loadChildren: () =>
      import('./features/warranty-rma/warranty-rma.routes').then((m) => m.WARRANTY_RMA_ROUTES),
  },
  {
    path: 'automotive',
    canActivate: [authGuard, menuEnabledGuard],
    data: { breadcrumb: 'BREADCRUMB.AUTOMOTIVE_AND_GOMME', title: 'PAGE_TITLE.AUTOMOTIVE' },
    loadChildren: () =>
      import('./features/automotive/automotive.routes').then((m) => m.AUTOMOTIVE_ROUTES),
  },
  {
    path: 'scrap-metal',
    canActivate: [authGuard, menuEnabledGuard],
    data: { breadcrumb: 'scrap_metal.menu.title', title: 'scrap_metal.menu.title' },
    loadChildren: () =>
      import('./features/scrap-metal/scrap-metal.routes').then((m) => m.SCRAP_METAL_ROUTES),
  },
  {
    path: 'rent',
    canActivate: [authGuard, menuEnabledGuard],
    data: { breadcrumb: 'BREADCRUMB.NOLEGGIO_FLOTTE', title: 'PAGE_TITLE.NOLEGGIO' },
    loadChildren: () => import('./features/rent/rent.routes').then((m) => m.RENT_ROUTES),
  },
  {
    path: 'construction',
    canActivate: [authGuard, menuEnabledGuard],
    data: { breadcrumb: 'BREADCRUMB.CANTIERI_AND_IMPIANTI', title: 'PAGE_TITLE.CANTIERI' },
    loadChildren: () =>
      import('./features/construction/construction.routes').then((m) => m.CONSTRUCTION_ROUTES),
  },
  {
    path: 'professionals',
    canActivate: [authGuard, menuEnabledGuard],
    data: { breadcrumb: 'BREADCRUMB.STUDI_PROFESSIONALI', title: 'PAGE_TITLE.STUDI_PROFESSIONALI' },
    loadChildren: () =>
      import('./features/professionals/professionals.routes').then((m) => m.PROFESSIONALS_ROUTES),
  },
  {
    path: 'manufacturing',
    canActivate: [authGuard, menuEnabledGuard],
    data: { breadcrumb: 'BREADCRUMB.PRODUZIONE_AND_MRP', title: 'PAGE_TITLE.PRODUZIONE' },
    loadChildren: () =>
      import('./features/manufacturing/manufacturing.routes').then((m) => m.MANUFACTURING_ROUTES),
  },
  {
    path: 'hospitality',
    canActivate: [authGuard, menuEnabledGuard],
    data: {
      breadcrumb: 'BREADCRUMB.RISTORAZIONE_AND_HOSPITALITY',
      title: 'PAGE_TITLE.HOSPITALITY_COMANDE',
    },
    loadChildren: () =>
      import('./features/hospitality/hospitality.routes').then((m) => m.HOSPITALITY_ROUTES),
  },
  {
    path: 'mobile',
    canActivate: [authGuard, menuEnabledGuard],
    data: { breadcrumb: 'RES.PAGE.MOBILE_ADMIN', title: 'RES.PAGE.MOBILE_ADMIN' },
    loadChildren: () => import('./features/mobile/mobile.routes').then((m) => m.MOBILE_ROUTES),
  },
  {
    path: 'retail',
    canActivate: [authGuard, menuEnabledGuard],
    data: { breadcrumb: 'BREADCRUMB.VENDITA_AL_BANCO_AND_POS', title: 'POS' },
    loadChildren: () => import('./features/retail/retail.routes').then((m) => m.RETAIL_ROUTES),
  },
  {
    // Omnichannel POS terminal (Mod 085): the terminal and the customer screen are full-screen public pages for the shell.
    path: 'pos',
    canActivate: [authGuard, menuEnabledGuard],
    data: { breadcrumb: 'NAV.POS_TERMINAL' },
    loadChildren: () => import('./features/pos-terminal/pos-terminal.routes').then((m) => m.POS_TERMINAL_ROUTES),
  },
  {
    // The old clock screen called the deprecated /time-attendance/* endpoints: working time now lives in /hr/time.
    path: 'time-attendance',
    pathMatch: 'full',
    redirectTo: 'hr/time',
  },
  {
    path: 'hr',
    canActivate: [authGuard, menuEnabledGuard],
    data: { breadcrumb: 'BREADCRUMB.PAYROLL_AND_HR_IT_CH', title: 'PAGE_TITLE.HR_PAYROLL' },
    loadChildren: () => import('./features/hr/hr.routes').then((m) => m.HR_ROUTES),
  },
  {
    path: 'exports',
    canActivate: [authGuard, menuEnabledGuard, moduleGuard('exports', 'read')],
    data: { breadcrumb: 'NAV.EXPORTS', title: 'NAV.EXPORTS' },
    loadComponent: () =>
      import('./features/exports/exports.component').then((m) => m.ExportsComponent),
  },
  {
    path: 'data-migration',
    canActivate: [authGuard, menuEnabledGuard, moduleGuard('data_migration', 'read')],
    data: { breadcrumb: 'NAV.DATA_MIGRATION', title: 'PAGE_TITLE.DATA_MIGRATION' },
    loadChildren: () =>
      import('./features/data-migration/data-migration.routes').then(
        (m) => m.DATA_MIGRATION_ROUTES,
      ),
  },
  {
    path: 'bulk-operations',
    canActivate: [authGuard, menuEnabledGuard, moduleGuard('bulk_operations', 'read')],
    data: { breadcrumb: 'NAV.BULK_OPERATIONS', title: 'PAGE_TITLE.BULK_HISTORY' },
    loadChildren: () =>
      import('./features/bulk-operations/bulk-operations.routes').then(
        (m) => m.BULK_OPERATIONS_ROUTES,
      ),
  },
  {
    path: 'fiduciary-portal',
    canActivate: [authGuard, menuEnabledGuard, moduleGuard('fiduciary_portal', 'read')],
    data: { breadcrumb: 'NAV.FIDUCIARY_PORTAL', title: 'PAGE_TITLE.FIDUCIARY_PORTAL' },
    loadChildren: () =>
      import('./features/fiduciary-portal/fiduciary-portal.routes').then(
        (m) => m.FIDUCIARY_PORTAL_ROUTES,
      ),
  },
  {
    path: 'sdi-cockpit',
    canActivate: [authGuard, menuEnabledGuard, moduleGuard('invoicing', 'read')],
    data: { breadcrumb: 'NAV.SDI_COCKPIT', title: 'NAV.SDI_COCKPIT' },
    loadComponent: () =>
      import('./features/sdi-cockpit/sdi-cockpit.component').then((m) => m.SdiCockpitComponent),
  },
  {
    path: 'sdi-transmissions',
    canActivate: [authGuard, menuEnabledGuard, moduleGuard('invoicing', 'read')],
    data: { breadcrumb: 'NAV.SDI_TRANSMISSIONS', title: 'NAV.SDI_TRANSMISSIONS' },
    loadComponent: () =>
      import('./features/sdi-transmissions/sdi-transmissions.component').then(
        (m) => m.SdiTransmissionsComponent,
      ),
  },
  {
    path: 'nso-orders',
    canActivate: [authGuard, menuEnabledGuard, moduleGuard('invoicing', 'read')],
    data: { breadcrumb: 'NAV.PA_NSO_ORDERS', title: 'PAGE_TITLE.PA_NSO_ORDERS' },
    loadComponent: () =>
      import('./features/public-administration/nso-orders.component').then(
        (m) => m.NsoOrdersComponent,
      ),
  },
  {
    // Aruba Fatturazione Elettronica API v2: each child route carries its own module guard.
    path: 'aruba',
    canActivate: [authGuard, menuEnabledGuard],
    data: { breadcrumb: 'NAV.ARUBA', title: 'PAGE_TITLE.ARUBA_SENT' },
    loadChildren: () => import('./features/aruba/aruba.routes').then((m) => m.ARUBA_ROUTES),
  },
  {
    path: 'accounting',
    canActivate: [authGuard, menuEnabledGuard],
    data: { breadcrumb: 'BREADCRUMB.CONTABILITA_AND_FISCALE', title: 'PAGE_TITLE.CONTABILITA' },
    loadChildren: () =>
      import('./features/accounting/accounting.routes').then((m) => m.ACCOUNTING_ROUTES),
  },
  {
    // Multi-currency engine (Mod 003): rates, ECB / SNB / ESTV sync, settings, exposure and the FX revaluation wizard.
    path: 'finance/currencies',
    canActivate: [authGuard, menuEnabledGuard, moduleGuard('ledger')],
    data: { breadcrumb: 'NAV.FINANCE_CURRENCIES', title: 'PAGE_TITLE.FINANCE_CURRENCIES' },
    loadChildren: () =>
      import('./features/currency-fx/currency-fx.routes').then((m) => m.CURRENCY_FX_ROUTES),
  },
  {
    path: 'general-ledger',
    canActivate: [authGuard, menuEnabledGuard],
    data: { breadcrumb: 'NAV.GENERAL_LEDGER', title: 'NAV.GENERAL_LEDGER' },
    loadChildren: () =>
      import('./features/general-ledger/general-ledger.routes').then(
        (m) => m.GENERAL_LEDGER_ROUTES,
      ),
  },
  {
    path: 'alerts',
    canActivate: [authGuard, menuEnabledGuard],
    data: { breadcrumb: 'BREADCRUMB.CENTRO_AVVISI', title: 'PAGE_TITLE.CENTRO_AVVISI' },
    loadChildren: () => import('./features/alerts/alerts.routes').then((m) => m.ALERTS_ROUTES),
  },
  {
    path: 'system',
    canActivate: [authGuard, menuEnabledGuard],
    data: { breadcrumb: 'BREADCRUMB.SISTEMA_AND_BACKUP', title: 'PAGE_TITLE.SISTEMA' },
    loadChildren: () => import('./features/system/system.routes').then((m) => m.SYSTEM_ROUTES),
  },
  {
    path: 'workspace',
    canActivate: [authGuard, menuEnabledGuard],
    data: { breadcrumb: 'NAV.WORKSPACE', title: 'NAV.WORKSPACE' },
    loadComponent: () =>
      import('./features/workspace/workspace.component').then((m) => m.WorkspaceComponent),
  },
  {
    path: 'platform',
    canActivate: [authGuard, menuEnabledGuard],
    data: { breadcrumb: 'NAV.PLATFORM_DATA_EXPLORER', title: 'PAGE_TITLE.PLATFORM_DATA_EXPLORER' },
    loadChildren: () =>
      import('./features/platform-data/platform-data.routes').then((m) => m.PLATFORM_DATA_ROUTES),
  },
  {
    path: 'settings',
    canActivate: [authGuard, menuEnabledGuard],
    data: { breadcrumb: 'BREADCRUMB.IMPOSTAZIONI_AND_TENANT', title: 'PAGE_TITLE.IMPOSTAZIONI' },
    loadChildren: () =>
      import('./features/settings/settings.routes').then((m) => m.SETTINGS_ROUTES),
  },
  {
    path: 'orders',
    canActivate: [authGuard, menuEnabledGuard],
    data: { breadcrumb: 'BREADCRUMB.STORICO_ORDINI', title: 'PAGE_TITLE.STORICO_ORDINI' },
    loadChildren: () => import('./features/order-history').then((m) => m.ORDER_ROUTES),
  },
  {
    path: 'welcome',
    canActivate: [authGuard, menuEnabledGuard],
    data: { breadcrumb: 'BREADCRUMB.BENVENUTO', title: 'PAGE_TITLE.BENVENUTO' },
    loadChildren: () => import('./features/welcome').then((m) => m.WELCOME_ROUTES),
  },
  // Customer-facing RMA pages: no guard, rendered without the application shell (`data.publicPage`).
  {
    path: 'rma-estimate/:token',
    data: { publicPage: true, title: 'RMA.ESTIMATE.TITLE' },
    loadComponent: () =>
      import('./features/warranty-rma/public/rma-estimate.component').then(
        (m) => m.RmaEstimateComponent,
      ),
  },
  {
    path: 'supplier-bid/:token',
    data: { publicPage: true, title: 'RFQ.PORTAL.TITLE' },
    loadComponent: () =>
      import('./features/procurement/rfq/supplier-bid-portal.component').then(
        (m) => m.SupplierBidPortalComponent,
      ),
  },
  {
    path: 'rma-tracking',
    data: { publicPage: true, title: 'RMA.TRACKING.TITLE' },
    loadComponent: () =>
      import('./features/warranty-rma/public/rma-tracking.component').then(
        (m) => m.RmaTrackingComponent,
      ),
  },
  {
    // The live catalog of the design system: tokens, components, theme, density and brand controls.
    path: 'design-system',
    canActivate: [authGuard],
    data: { breadcrumb: 'DESIGN_SYSTEM.TITLE', title: 'DESIGN_SYSTEM.TITLE' },
    loadComponent: () =>
      import('./features/design-system/design-system.component').then(
        (m) => m.DesignSystemComponent,
      ),
  },
  {
    path: 'tools',
    canActivate: [authGuard, menuEnabledGuard],
    data: { breadcrumb: 'NAV.TOOLS', title: 'PAGE_TITLE.STRUMENTI' },
    loadChildren: () => import('./features/tools/tools.routes').then((m) => m.TOOLS_ROUTES),
  },
  {
    path: 'modules',
    canActivate: [authGuard, menuEnabledGuard],
    data: { breadcrumb: 'NAV.MODULES', title: 'PAGE_TITLE.MODULI_PRINCIPALI' },
    loadChildren: () => import('./features/modules/modules.routes').then((m) => m.MODULES_ROUTES),
  },
  {
    path: 'sectors',
    canActivate: [authGuard, menuEnabledGuard],
    data: { breadcrumb: 'NAV.SECTORS', title: 'PAGE_TITLE.SETTORI' },
    loadChildren: () => import('./features/sectors/sectors.routes').then((m) => m.SECTORS_ROUTES),
  },
  {
    path: 'advanced',
    canActivate: [authGuard, menuEnabledGuard],
    data: { breadcrumb: 'NAV.ADVANCED', title: 'PAGE_TITLE.FUNZIONALITA_AVANZATE' },
    loadChildren: () =>
      import('./features/advanced/advanced.routes').then((m) => m.ADVANCED_ROUTES),
  },
  {
    path: 'docs',
    canActivate: [authGuard, menuEnabledGuard],
    data: { breadcrumb: 'NAV.DOCS', title: 'PAGE_TITLE.DOCUMENTAZIONE' },
    loadChildren: () => import('./features/docs/docs.routes').then((m) => m.DOCS_ROUTES),
  },
  {
    path: 'association-area',
    data: { title: 'PAGE_TITLE.AREA_SOCI' },
    loadComponent: () =>
      import('./features/association-area/association-area.component').then(
        (m) => m.AssociationAreaComponent,
      ),
  },
  {
    path: 'association-enrolment/:token',
    data: { title: 'PAGE_TITLE.ISCRIZIONE_ONLINE' },
    loadComponent: () =>
      import('./features/association-enrolment/association-enrolment.component').then(
        (m) => m.AssociationEnrolmentComponent,
      ),
  },
  {
    // Public confirmation page of an emailed approval link (Mod 006): no auth guard, the token is the credential, no application shell.
    path: 'approve/:token',
    data: { publicPage: true, title: 'workflows.token.title' },
    loadComponent: () =>
      import('./features/workflows/approval-token-confirm.page').then(
        (m) => m.ApprovalTokenConfirmPageComponent,
      ),
  },
  {
    // Public customer satisfaction survey (Mod 245): no auth guard, the unguessable token is the credential, no application shell.
    path: 'survey/:token',
    data: { publicPage: true, title: 'PAGE_TITLE.CUSTOMER_SATISFACTION_SURVEY' },
    loadComponent: () =>
      import('./features/customer-satisfaction/public-survey.component').then(
        (m) => m.PublicSurveyComponent,
      ),
  },
  {
    // Interactive proposal portal (Mod 036): no auth guard, the unguessable token is the credential, no application shell.
    path: 'proposal/:token',
    data: { publicPage: true, title: 'PROPOSAL.TITLE' },
    loadComponent: () =>
      import('./features/proposal-portal/proposal-portal.component').then(
        (m) => m.ProposalPortalComponent,
      ),
  },
  {
    // Public signer portal (electronic signatures): no auth guard, the unguessable token is the credential, no shell.
    path: 'sign/:token',
    data: { publicPage: true, title: 'PAGE_TITLE.SIGNATURES_PORTAL' },
    loadComponent: () =>
      import('./features/e-signature/public-signing.component').then(
        (m) => m.PublicSigningComponent,
      ),
  },
  {
    // Public verification of a signed document: anybody holding the file or its code may check it.
    path: 'verify-signature',
    data: { publicPage: true, title: 'PAGE_TITLE.SIGNATURES_VERIFY' },
    loadComponent: () =>
      import('./features/e-signature/public-verify.component').then((m) => m.PublicVerifyComponent),
  },
  {
    // Public careers portal (Recruiting & ATS): no auth guard, embeddable.
    path: 'careers',
    data: { publicPage: true, title: 'CAREERS.TITLE' },
    loadChildren: () => import('./features/careers/careers.routes').then((m) => m.CAREERS_ROUTES),
  },
  {
    path: '**',
    redirectTo: 'dashboard',
  },
];
