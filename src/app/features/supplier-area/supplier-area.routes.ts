import { provideHttpClient, withFetch, withInterceptors } from '@angular/common/http';
import { Routes } from '@angular/router';
import { supplierAreaAuthInterceptor } from './core/supplier-area-auth.interceptor';
import { supplierAreaAuthGuard, supplierAreaGuestGuard, supplierAreaRoleGuard } from './core/supplier-area.guards';
import { SupplierAuthRepository } from './data-access/repositories/supplier-auth.repository';
import { SupplierOrdersRepository } from './data-access/repositories/supplier-orders.repository';
import { SupplierQualificationRepository } from './data-access/repositories/supplier-qualification.repository';
import {
  SupplierBillingRepository,
  SupplierRatingRepository,
} from './data-access/repositories/supplier-rating-billing.repositories';

/**
 * Isolated route namespace of the external supplier self-service portal (`/supplier-area`).
 *
 * The parent route owns its own `HttpClient` (no `withRequestsMadeViaParent`): the application interceptors (tenant,
 * CSRF, credentials, internal error handling) never see these requests and the supplier bearer token never leaves the
 * supplier self-service URLs.
 */
export const SUPPLIER_AREA_ROUTES: Routes = [
  {
    path: '',
    data: { publicPage: true, title: 'SUPPLIER_AREA.TITLE' },
    providers: [
      provideHttpClient(withFetch(), withInterceptors([supplierAreaAuthInterceptor])),
      SupplierAuthRepository,
      SupplierQualificationRepository,
      SupplierOrdersRepository,
      SupplierRatingRepository,
      SupplierBillingRepository,
    ],
    children: [
      {
        path: 'login',
        canActivate: [supplierAreaGuestGuard],
        loadComponent: () =>
          import('./pages/login/supplier-login.page').then((m) => m.SupplierLoginPageComponent),
      },
      {
        path: '',
        canActivate: [supplierAreaAuthGuard],
        loadComponent: () =>
          import('./shell/supplier-area-shell.component').then((m) => m.SupplierAreaShellComponent),
        children: [
          { path: '', pathMatch: 'full', redirectTo: 'dossier' },
          {
            path: 'dossier',
            loadComponent: () =>
              import('./pages/dossier/supplier-dossier.page').then((m) => m.SupplierDossierPageComponent),
          },
          {
            path: 'orders',
            loadComponent: () =>
              import('./pages/orders/supplier-orders-list.page').then((m) => m.SupplierOrdersListPageComponent),
          },
          {
            path: 'orders/:id',
            loadComponent: () =>
              import('./pages/orders/supplier-order-workspace.page').then(
                (m) => m.SupplierOrderWorkspacePageComponent,
              ),
          },
          {
            path: 'proposals',
            loadComponent: () =>
              import('./pages/orders/supplier-proposals.page').then((m) => m.SupplierProposalsPageComponent),
          },
          {
            path: 'asns',
            loadComponent: () =>
              import('./pages/asn/supplier-asn-list.page').then((m) => m.SupplierAsnListPageComponent),
          },
          {
            path: 'asns/new',
            loadComponent: () =>
              import('./pages/asn/supplier-asn-form.page').then((m) => m.SupplierAsnFormPageComponent),
          },
          {
            path: 'asns/:id/edit',
            loadComponent: () =>
              import('./pages/asn/supplier-asn-form.page').then((m) => m.SupplierAsnFormPageComponent),
          },
          {
            path: 'asns/:id',
            loadComponent: () =>
              import('./pages/asn/supplier-asn-detail.page').then((m) => m.SupplierAsnDetailPageComponent),
          },
          {
            path: 'rating',
            loadComponent: () =>
              import('./pages/rating/supplier-rating.page').then((m) => m.SupplierRatingPageComponent),
          },
          {
            path: 'self-billing/agreements',
            loadComponent: () =>
              import('./pages/billing/supplier-billing-agreements.page').then(
                (m) => m.SupplierBillingAgreementsPageComponent,
              ),
          },
          {
            path: 'self-billing/documents',
            loadComponent: () =>
              import('./pages/billing/supplier-billing-documents.page').then(
                (m) => m.SupplierBillingDocumentsPageComponent,
              ),
          },
          {
            path: 'team',
            canActivate: [supplierAreaRoleGuard('OWNER', 'ADMIN')],
            loadComponent: () =>
              import('./pages/team/supplier-team.page').then((m) => m.SupplierTeamPageComponent),
          },
          {
            path: 'security',
            loadComponent: () =>
              import('./pages/security/supplier-security.page').then((m) => m.SupplierSecurityPageComponent),
          },
        ],
      },
    ],
  },
];
