import { describe, expect, it } from 'vitest';
import { canAccessModule } from '@core';
import { PREMATURE_OPEN_ISSUE_MODULES } from '../../core/auth/feature-flag.guard';
import { isUrlOfEnabledMenuRoute, moduleOfUrl } from '../../core/auth/menu-enabled.guard';
import { MENU_SECTIONS } from '../../layout/sidebar/menu-sections';
import { CERTIFIED_MAIL_MODULE } from './certified-mail.util';

const PAGES = [
  '/certified-mail',
  '/certified-mail/deadlines',
  '/certified-mail/accounts',
  '/certified-mail/templates',
];

describe('certified mail navigation', () => {
  const group = MENU_SECTIONS.flatMap((section) => section.items).find(
    (item) => item.key === 'NAV.CERTIFIED_MAIL',
  );

  it('has a menu group with the four pages, each with a translated name', () => {
    expect(group?.module).toBe(CERTIFIED_MAIL_MODULE);
    expect(group?.children?.map((child) => child.route)).toEqual(PAGES);
    expect(group?.children?.map((child) => child.key)).toEqual([
      'NAV.CERTIFIED_MAIL_INBOX',
      'NAV.CERTIFIED_MAIL_DEADLINES',
      'NAV.CERTIFIED_MAIL_ACCOUNTS',
      'NAV.CERTIFIED_MAIL_TEMPLATES',
    ]);
  });

  it('opens every page from the menu and guards them with the module', () => {
    for (const page of PAGES) {
      expect(isUrlOfEnabledMenuRoute(page), page).toBe(true);
      expect(moduleOfUrl(page), page).toBe(CERTIFIED_MAIL_MODULE);
    }
  });

  it('puts the module behind its feature flag', () => {
    expect(PREMATURE_OPEN_ISSUE_MODULES['certified_mail']).toEqual({
      issue: 552,
      routePrefix: '/certified-mail',
    });
  });
});

describe('certified mail access', () => {
  it('lets finance and operations managers read and write, and others stay out', () => {
    for (const role of ['owner', 'admin', 'accountant', 'operations_manager']) {
      expect(canAccessModule(CERTIFIED_MAIL_MODULE, 'write', [role], []), role).toBe(true);
    }
    expect(canAccessModule(CERTIFIED_MAIL_MODULE, 'read', ['accountant_readonly'], [])).toBe(true);
    expect(canAccessModule(CERTIFIED_MAIL_MODULE, 'write', ['accountant_readonly'], [])).toBe(
      false,
    );
    expect(canAccessModule(CERTIFIED_MAIL_MODULE, 'read', ['member'], [])).toBe(false);
  });
});
