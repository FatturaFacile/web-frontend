import { Routes } from '@angular/router';
import { SUPPLIER_BACK_OFFICE_PAGE } from './supplier-back-office.page';

export const SUPPLIER_PORTAL_ROUTES: Routes = [
  {
    path: '',
    pathMatch: 'full',
    data: { breadcrumb: 'SUPPLIER_PORTAL.PAGE_OVERVIEW', title: 'SUPPLIER_PORTAL.PAGE_OVERVIEW' },
    loadComponent: () => import('./supplier-overview.component').then((m) => m.SupplierOverviewComponent),
  },
  {
    path: 'onboardings',
    data: { breadcrumb: 'SUPPLIER_PORTAL.PAGE_ONBOARDINGS', title: 'SUPPLIER_PORTAL.PAGE_ONBOARDINGS' },
    loadComponent: () => import('./supplier-onboardings.component').then((m) => m.SupplierOnboardingsComponent),
  },
  {
    path: 'documents',
    data: { breadcrumb: 'SUPPLIER_PORTAL.PAGE_DOCUMENTS', title: 'SUPPLIER_PORTAL.PAGE_DOCUMENTS' },
    loadComponent: () => import('./supplier-documents.component').then((m) => m.SupplierDocumentsComponent),
  },
  {
    path: 'qualification',
    data: { breadcrumb: 'SUPPLIER_PORTAL.PAGE_QUALIFICATION', title: 'SUPPLIER_PORTAL.PAGE_QUALIFICATION' },
    loadComponent: () => import('./supplier-qualification.component').then((m) => m.SupplierQualificationComponent),
  },
  // Qualification dossier (issue #453, pillar A)
  {
    path: 'qualification/dossier',
    data: { breadcrumb: 'SUPPLIER_QUALIFICATION.DOSSIER.SUPPLIERS_TITLE', title: 'SUPPLIER_QUALIFICATION.DOSSIER.SUPPLIERS_TITLE' },
    loadComponent: () => import('./qualification/dossier-suppliers.page').then((m) => m.DossierSuppliersPageComponent),
  },
  {
    path: 'qualification/dossier/:supplierId',
    data: { breadcrumb: 'SUPPLIER_QUALIFICATION.DOSSIER.TITLE', title: 'SUPPLIER_QUALIFICATION.DOSSIER.TITLE' },
    loadComponent: () => import('./qualification/supplier-dossier.page').then((m) => m.SupplierDossierPageComponent),
  },
  {
    path: 'compliance-review',
    data: { breadcrumb: 'SUPPLIER_QUALIFICATION.REVIEW.TITLE', title: 'SUPPLIER_QUALIFICATION.REVIEW.TITLE' },
    loadComponent: () => import('./qualification/compliance-review.page').then((m) => m.ComplianceReviewPageComponent),
  },
  // Vendor rating (pillar S3)
  {
    path: 'vendor-rating',
    pathMatch: 'full',
    data: { breadcrumb: 'VENDOR_RATING.PAGE.TITLE', title: 'VENDOR_RATING.PAGE.TITLE' },
    loadComponent: () => import('./vendor-rating/rating-dashboard.page').then((m) => m.RatingDashboardPageComponent),
  },
  {
    path: 'vendor-rating/profile',
    data: { breadcrumb: 'VENDOR_RATING.PROFILE.TITLE', title: 'VENDOR_RATING.PROFILE.TITLE' },
    loadComponent: () => import('./vendor-rating/rating-profile.page').then((m) => m.RatingProfilePageComponent),
  },
  {
    path: 'vendor-rating/:supplierId',
    data: { breadcrumb: 'VENDOR_RATING.SCORECARD.TITLE', title: 'VENDOR_RATING.SCORECARD.TITLE' },
    loadComponent: () => import('./vendor-rating/supplier-scorecard.page').then((m) => m.SupplierScorecardPageComponent),
  },
  // Order collaboration: change proposals and incoming shipping notices (pillar S2)
  {
    path: 'order-collaboration/proposals',
    data: { breadcrumb: 'SUPPLIER_ORDERS.PAGE_TITLE.PROPOSALS', title: 'SUPPLIER_ORDERS.PAGE_TITLE.PROPOSALS' },
    loadComponent: () => import('./order-collaboration/proposal-queue.page').then((m) => m.ProposalQueuePageComponent),
  },
  {
    path: 'order-collaboration/proposals/:id',
    data: { breadcrumb: 'SUPPLIER_ORDERS.PAGE_TITLE.PROPOSAL', title: 'SUPPLIER_ORDERS.PAGE_TITLE.PROPOSAL' },
    loadComponent: () => import('./order-collaboration/proposal-detail.page').then((m) => m.ProposalDetailPageComponent),
  },
  {
    path: 'order-collaboration/attachments',
    data: { breadcrumb: 'SUPPLIER_ORDERS.ATTACHMENTS.TITLE', title: 'SUPPLIER_ORDERS.ATTACHMENTS.TITLE' },
    loadComponent: () => import('./order-collaboration/order-attachments.page').then((m) => m.OrderAttachmentsPageComponent),
  },
  {
    path: 'order-collaboration/asns',
    data: { breadcrumb: 'SUPPLIER_ORDERS.PAGE_TITLE.ASNS', title: 'SUPPLIER_ORDERS.PAGE_TITLE.ASNS' },
    loadComponent: () => import('./order-collaboration/asn-list.page').then((m) => m.AsnListPageComponent),
  },
  {
    path: 'order-collaboration/asns/:id',
    data: { breadcrumb: 'SUPPLIER_ORDERS.PAGE_TITLE.ASN', title: 'SUPPLIER_ORDERS.PAGE_TITLE.ASN' },
    loadComponent: () => import('./order-collaboration/asn-detail.page').then((m) => m.AsnDetailPageComponent),
  },
  // Self-billing on behalf of the supplier (pillar D)
  {
    path: 'self-billing/agreements',
    data: { breadcrumb: 'SELF_BILLING.PAGE_TITLE.AGREEMENTS', title: 'SELF_BILLING.PAGE_TITLE.AGREEMENTS' },
    loadComponent: () => import('./self-billing/agreements.page').then((m) => m.AgreementsPageComponent),
  },
  {
    path: 'self-billing/agreements/:id',
    data: { breadcrumb: 'SELF_BILLING.PAGE_TITLE.AGREEMENT_DETAIL', title: 'SELF_BILLING.PAGE_TITLE.AGREEMENT_DETAIL' },
    loadComponent: () => import('./self-billing/agreement-detail.page').then((m) => m.AgreementDetailPageComponent),
  },
  {
    path: 'self-billing/runs',
    pathMatch: 'full',
    data: { breadcrumb: 'SELF_BILLING.PAGE_TITLE.RUNS', title: 'SELF_BILLING.PAGE_TITLE.RUNS' },
    loadComponent: () => import('./self-billing/runs.page').then((m) => m.RunsPageComponent),
  },
  {
    path: 'self-billing/runs/new',
    data: { breadcrumb: 'SELF_BILLING.PAGE_TITLE.NEW_RUN', title: 'SELF_BILLING.PAGE_TITLE.NEW_RUN' },
    loadComponent: () => import('./self-billing/run-wizard.page').then((m) => m.RunWizardPageComponent),
  },
  {
    path: 'self-billing/runs/:id',
    data: { breadcrumb: 'SELF_BILLING.PAGE_TITLE.RUN_DETAIL', title: 'SELF_BILLING.PAGE_TITLE.RUN_DETAIL' },
    loadComponent: () => import('./self-billing/run-detail.page').then((m) => m.RunDetailPageComponent),
  },
  {
    path: 'self-billing/sources',
    data: { breadcrumb: 'SELF_BILLING.PAGE_TITLE.SOURCES', title: 'SELF_BILLING.PAGE_TITLE.SOURCES' },
    loadComponent: () => import('./self-billing/sources.page').then((m) => m.SourcesPageComponent),
  },
  {
    path: 'bank-changes',
    data: { breadcrumb: 'SUPPLIER_PORTAL.PAGE_BANK_CHANGES', title: 'SUPPLIER_PORTAL.PAGE_BANK_CHANGES' },
    loadComponent: () => import('./supplier-bank-changes.component').then((m) => m.SupplierBankChangesComponent),
  },
  {
    path: 'management',
    data: { breadcrumb: 'SUPPLIER_PORTAL_MGMT.TITLE', title: 'SUPPLIER_PORTAL_MGMT.TITLE' },
    loadComponent: () => import('./supplier-portal-management.component').then((m) => m.SupplierPortalManagementComponent),
  },
  {
    path: 'rfq-responses',
    data: { breadcrumb: 'SUPPLIER_PORTAL.PAGE_RFQ_RESPONSES', title: 'SUPPLIER_PORTAL.PAGE_RFQ_RESPONSES' },
    loadComponent: () => import('./supplier-rfq-responses.component').then((m) => m.SupplierRfqResponsesComponent),
  },
  {
    path: 'back-office',
    data: { breadcrumb: 'RES.PAGE.SUPPLIER_BACK_OFFICE', title: 'RES.PAGE.SUPPLIER_BACK_OFFICE', page: SUPPLIER_BACK_OFFICE_PAGE },
    loadComponent: () => import('@shared').then((m) => m.ResourcePageComponent),
  },
  // The supplier works in its own area, with its own session: the back office has no session to call its API with.
  { path: 'self-service', pathMatch: 'full', redirectTo: '/supplier-area' },
];
