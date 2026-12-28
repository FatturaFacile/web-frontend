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
  placeholderRoute('commercial-letter', 'NAV.TOOL_LETTER'),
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
  placeholderRoute('qr-invoice', 'NAV.TOOL_QR_INVOICE'),
  placeholderRoute('pdf-editor', 'NAV.TOOL_PDF'),
  {
    path: 'qr-payment-slip',
    data: { breadcrumb: 'NAV.TOOL_PAYMENT_SLIP', titleKey: 'NAV.TOOL_PAYMENT_SLIP' },
    loadComponent: () =>
      import('./qr-payment-slip/qr-payment-slip.component').then((m) => m.QrPaymentSlipComponent),
  },
  placeholderRoute('quote', 'NAV.TOOL_QUOTE'),
  placeholderRoute('mail-merge', 'NAV.TOOL_MAIL_MERGE'),
  placeholderRoute('net-salary', 'NAV.TOOL_NET_SALARY'),
  placeholderRoute('employer-cost', 'NAV.TOOL_EMPLOYER_COST'),
  {
    path: 'telework',
    data: { breadcrumb: 'NAV.TOOL_TELEWORK', titleKey: 'NAV.TOOL_TELEWORK' },
    loadComponent: () => import('./telework/telework.component').then((m) => m.TeleworkComponent),
  },
];
