import { Routes } from '@angular/router';
import { unsavedWorkGuard } from './pdf-editor/unsaved-work.guard';

export const TOOLS_ROUTES: Routes = [
  { path: '', pathMatch: 'full', redirectTo: 'vat-calculator' },
  {
    path: 'vat-calculator',
    data: { breadcrumb: 'NAV.TOOL_VAT', titleKey: 'NAV.TOOL_VAT' },
    loadComponent: () =>
      import('./vat-calculator/vat-calculator.component').then((m) => m.VatCalculatorComponent),
  },
  {
    path: 'margin-calculator',
    data: { breadcrumb: 'NAV.TOOL_MARGIN', titleKey: 'NAV.TOOL_MARGIN' },
    loadComponent: () =>
      import('./margin-calculator/margin-calculator.component').then(
        (m) => m.MarginCalculatorComponent,
      ),
  },
  {
    path: 'commercial-letter',
    data: { breadcrumb: 'NAV.TOOL_LETTER', titleKey: 'NAV.TOOL_LETTER' },
    loadComponent: () =>
      import('./commercial-letter/commercial-letter.component').then(
        (m) => m.CommercialLetterComponent,
      ),
  },
  {
    path: 'vcard-qr',
    data: { breadcrumb: 'NAV.TOOL_VCARD', titleKey: 'NAV.TOOL_VCARD' },
    loadComponent: () => import('./vcard-qr/vcard-qr.component').then((m) => m.VcardQrComponent),
  },
  {
    path: 'qr-generator',
    data: { breadcrumb: 'NAV.TOOL_QR', titleKey: 'NAV.TOOL_QR' },
    loadComponent: () =>
      import('./qr-generator/qr-generator.component').then((m) => m.QrGeneratorComponent),
  },
  {
    path: 'working-hours',
    data: { breadcrumb: 'NAV.TOOL_HOURS', titleKey: 'NAV.TOOL_HOURS' },
    loadComponent: () =>
      import('./working-hours/working-hours.component').then((m) => m.WorkingHoursComponent),
  },
  {
    path: 'camt-statement',
    data: { breadcrumb: 'NAV.TOOL_CAMT', titleKey: 'NAV.TOOL_CAMT' },
    loadComponent: () =>
      import('./camt-statement/camt-statement.component').then((m) => m.CamtStatementComponent),
  },
  {
    path: 'qr-invoice',
    data: {
      breadcrumb: 'NAV.TOOL_QR_INVOICE',
      titleKey: 'NAV.TOOL_QR_INVOICE',
      tool: 'qr-invoice',
    },
    loadComponent: () => import('./billing/billing.component').then((m) => m.BillingComponent),
  },
  {
    path: 'pdf-editor',
    data: { breadcrumb: 'NAV.TOOL_PDF', titleKey: 'NAV.TOOL_PDF' },
    canDeactivate: [unsavedWorkGuard],
    loadComponent: () =>
      import('./pdf-editor/pdf-editor.component').then((m) => m.PdfEditorComponent),
  },
  {
    path: 'qr-payment-slip',
    data: { breadcrumb: 'NAV.TOOL_PAYMENT_SLIP', titleKey: 'NAV.TOOL_PAYMENT_SLIP' },
    loadComponent: () =>
      import('./qr-payment-slip/qr-payment-slip.component').then((m) => m.QrPaymentSlipComponent),
  },
  {
    path: 'quote',
    data: { breadcrumb: 'NAV.TOOL_QUOTE', titleKey: 'NAV.TOOL_QUOTE', tool: 'quote' },
    loadComponent: () => import('./billing/billing.component').then((m) => m.BillingComponent),
  },
  {
    path: 'mail-merge',
    data: { breadcrumb: 'NAV.TOOL_MAIL_MERGE', titleKey: 'NAV.TOOL_MAIL_MERGE' },
    loadComponent: () =>
      import('./mail-merge/mail-merge.component').then((m) => m.MailMergeComponent),
  },
  {
    path: 'net-salary',
    data: { breadcrumb: 'NAV.TOOL_NET_SALARY', titleKey: 'NAV.TOOL_NET_SALARY' },
    loadComponent: () =>
      import('./net-salary/net-salary.component').then((m) => m.NetSalaryComponent),
  },
  {
    path: 'employer-cost',
    data: { breadcrumb: 'NAV.TOOL_EMPLOYER_COST', titleKey: 'NAV.TOOL_EMPLOYER_COST' },
    loadComponent: () =>
      import('./employer-cost/employer-cost.component').then((m) => m.EmployerCostComponent),
  },
  {
    path: 'telework',
    data: { breadcrumb: 'NAV.TOOL_TELEWORK', titleKey: 'NAV.TOOL_TELEWORK' },
    loadComponent: () => import('./telework/telework.component').then((m) => m.TeleworkComponent),
  },
];
