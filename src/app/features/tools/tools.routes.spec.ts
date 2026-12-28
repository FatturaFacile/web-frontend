import { describe, expect, it } from 'vitest';
import type { ToolId } from '@core/models/tool-draft.model';
import {
  DISABLED_PLACEHOLDER_ROUTES,
  TESTED_MENU_ROUTES,
} from '../../layout/sidebar/menu-availability';
import { MENU_SECTIONS } from '../../layout/sidebar/menu-sections';
import { TOOLS_ROUTES } from './tools.routes';

/** Every utility with the title key of its route and menu entry. */
const TOOLS: Record<ToolId, string> = {
  'vat-calculator': 'NAV.TOOL_VAT',
  'margin-calculator': 'NAV.TOOL_MARGIN',
  'commercial-letter': 'NAV.TOOL_LETTER',
  'vcard-qr': 'NAV.TOOL_VCARD',
  'qr-generator': 'NAV.TOOL_QR',
  'working-hours': 'NAV.TOOL_HOURS',
  'camt-statement': 'NAV.TOOL_CAMT',
  'qr-invoice': 'NAV.TOOL_QR_INVOICE',
  'pdf-editor': 'NAV.TOOL_PDF',
  'qr-payment-slip': 'NAV.TOOL_PAYMENT_SLIP',
  quote: 'NAV.TOOL_QUOTE',
  'mail-merge': 'NAV.TOOL_MAIL_MERGE',
  'net-salary': 'NAV.TOOL_NET_SALARY',
  'employer-cost': 'NAV.TOOL_EMPLOYER_COST',
  telework: 'NAV.TOOL_TELEWORK',
};

describe('tool registration', () => {
  const entries = Object.entries(TOOLS);

  it.each(entries)('%s has a lazy route titled %s', (id, titleKey) => {
    const route = TOOLS_ROUTES.find((candidate) => candidate.path === id);

    expect(route?.data?.['titleKey']).toBe(titleKey);
    expect(route?.loadComponent).toBeDefined();
  });

  it('has a menu entry for every tool', () => {
    const children =
      MENU_SECTIONS.flatMap((section) => section.items).find((item) => item.key === 'NAV.TOOLS')
        ?.children ?? [];

    expect(Object.fromEntries(children.map((child) => [child.route, child.key]))).toEqual(
      Object.fromEntries(entries.map(([id, key]) => [`/tools/${id}`, key])),
    );
  });

  it('lists every tool either as tested or as a disabled placeholder', () => {
    for (const [id] of entries) {
      const route = `/tools/${id}`;
      expect(
        TESTED_MENU_ROUTES.includes(route) !== DISABLED_PLACEHOLDER_ROUTES.includes(route),
        route,
      ).toBe(true);
    }
  });
});
