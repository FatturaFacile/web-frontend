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
  placeholderRoute('vcard-qr', 'NAV.TOOL_VCARD'),
  placeholderRoute('qr-generator', 'NAV.TOOL_QR'),
  {
    path: 'working-hours',
    data: { breadcrumb: 'NAV.TOOL_HOURS', titleKey: 'NAV.TOOL_HOURS' },
    loadComponent: () =>
      import('./working-hours/working-hours.component').then((m) => m.WorkingHoursComponent),
  },
  placeholderRoute('camt-statement', 'NAV.TOOL_CAMT'),
  placeholderRoute('qr-invoice', 'NAV.TOOL_QR_INVOICE'),
  placeholderRoute('pdf-editor', 'NAV.TOOL_PDF'),
  placeholderRoute('qr-payment-slip', 'NAV.TOOL_PAYMENT_SLIP'),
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
