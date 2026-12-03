import { describe, expect, it } from 'vitest';
import { canAccessModule } from '@core';
import { PREMATURE_OPEN_ISSUE_MODULES } from '../../core/auth/feature-flag.guard';
import { isUrlOfEnabledMenuRoute, moduleOfUrl } from '../../core/auth/menu-enabled.guard';
import { MENU_SECTIONS } from '../../layout/sidebar/menu-sections';
import { PORTAL_CHATBOT_ROUTES } from './portal-chatbot.routes';
import { PORTAL_CHATBOT_MODULE } from './portal-chatbot.util';

const PAGES = ['/portal-chatbot', '/portal-chatbot/config'];

describe('portal chatbot navigation', () => {
  const group = MENU_SECTIONS.flatMap((section) => section.items).find(
    (item) => item.key === 'NAV.PORTAL_CHATBOT',
  );

  it('has a menu group with the desk and the configuration, each with a translated name', () => {
    expect(group?.module).toBe(PORTAL_CHATBOT_MODULE);
    expect(group?.children?.map((child) => child.route)).toEqual(PAGES);
    expect(group?.children?.map((child) => child.key)).toEqual([
      'NAV.PORTAL_CHATBOT_CONSOLE',
      'NAV.PORTAL_CHATBOT_CONFIG',
    ]);
  });

  it('opens every page from the menu and guards them with the module', () => {
    for (const page of PAGES) {
      expect(isUrlOfEnabledMenuRoute(page), page).toBe(true);
      expect(moduleOfUrl(page), page).toBe(PORTAL_CHATBOT_MODULE);
    }
  });

  it('puts the module behind its feature flag, as the other tracked modules', () => {
    expect(PREMATURE_OPEN_ISSUE_MODULES['portal_chatbot']).toEqual({
      issue: 553,
      routePrefix: '/portal-chatbot',
    });
  });

  it('lets finance and service staff in and keeps read-only members out of writing', () => {
    expect(canAccessModule(PORTAL_CHATBOT_MODULE, 'write', ['accountant'], [])).toBe(true);
    expect(canAccessModule(PORTAL_CHATBOT_MODULE, 'write', ['technician'], [])).toBe(true);
    expect(canAccessModule(PORTAL_CHATBOT_MODULE, 'read', ['accountant_readonly'], [])).toBe(true);
    expect(canAccessModule(PORTAL_CHATBOT_MODULE, 'write', ['accountant_readonly'], [])).toBe(
      false,
    );
  });

  it('declares the desk and the configuration page, each lazy loaded with a title', () => {
    expect(PORTAL_CHATBOT_ROUTES.map((route) => route.path)).toEqual(['', 'config']);
    for (const route of PORTAL_CHATBOT_ROUTES) {
      expect(route.loadComponent).toBeTypeOf('function');
      expect(route.data?.['title']).toMatch(/^PAGE_TITLE\.PORTAL_CHATBOT_/);
    }
  });
});
