import { Routes } from '@angular/router';
import { placeholderRoute } from '../placeholder';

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
  placeholderRoute('camt-statement', 'NAV.TOOL_CAMT'),
  {
    path: 'qr-invoice',
    data: {
      breadcrumb: 'NAV.TOOL_QR_INVOICE',
      titleKey: 'NAV.TOOL_QR_INVOICE',
      tool: 'qr-invoice',
    },
    loadComponent: () => import('./billing/billing.component').then((m) => m.BillingComponent),
  },
  placeholderRoute('pdf-editor', 'NAV.TOOL_PDF'),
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
  placeholderRoute('mail-merge', 'NAV.TOOL_MAIL_MERGE'),
  placeholderRoute('net-salary', 'NAV.TOOL_NET_SALARY'),
  placeholderRoute('employer-cost', 'NAV.TOOL_EMPLOYER_COST'),
  {
    path: 'telework',
    data: { breadcrumb: 'NAV.TOOL_TELEWORK', titleKey: 'NAV.TOOL_TELEWORK' },
    loadComponent: () => import('./telework/telework.component').then((m) => m.TeleworkComponent),
  },
];
