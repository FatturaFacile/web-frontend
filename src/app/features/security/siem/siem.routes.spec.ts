import { describe, expect, it } from 'vitest';
import { routes } from '../../../app.routes';
import { moduleOfUrl } from '../../../core/auth/menu-enabled.guard';
import { MODULE_ACCESS } from '../../../core/auth/permissions';
import { MENU_SECTIONS } from '../../../layout/sidebar/menu-sections';
import { TESTED_MENU_ROUTES } from '../../../layout/sidebar/menu-availability';
import { SIEM_MODULE } from '../../../core/models/siem.model';
import { MY_SESSIONS_ROUTES, SIEM_ROUTES } from './siem.routes';

describe('SIEM routes', () => {
  const shell = SIEM_ROUTES[0];

  it('opens the console on the access log, with the sessions and the technical logs as tabs', () => {
    expect(shell.loadComponent).toBeTypeOf('function');
    expect(shell.children?.map((route) => route.path)).toEqual([
      '',
      'access',
      'sessions',
      'technical',
    ]);
    expect(shell.children?.[0].redirectTo).toBe('access');

    for (const route of shell.children?.slice(1) ?? []) {
      expect(route.loadComponent, route.path).toBeTypeOf('function');
      expect(route.data?.['breadcrumb'], route.path).toMatch(/^SIEM\.TAB\./);
      expect(route.data?.['title'], route.path).toBe('PAGE_TITLE.SIEM');
    }
  });

  it('needs the siem module for the console and shows every session of the company', () => {
    expect(shell.canActivate).toHaveLength(1);
    expect(shell.children?.find((route) => route.path === 'sessions')?.data?.['scope']).toBe(
      'tenant',
    );
  });

  it('keeps the own devices open to every signed-in member, with the own scope', () => {
    expect(MY_SESSIONS_ROUTES).toHaveLength(1);
    expect(MY_SESSIONS_ROUTES[0].canActivate).toBeUndefined();
    expect(MY_SESSIONS_ROUTES[0].data?.['scope']).toBe('mine');
    expect(MY_SESSIONS_ROUTES[0].data?.['title']).toBe('PAGE_TITLE.SIEM_MY_SESSIONS');
  });

  it('registers both areas in the app routes behind the session guard', () => {
    for (const path of ['security/siem', 'security/sessions']) {
      const route = routes.find((candidate) => candidate.path === path);

      expect(route, path).toBeDefined();
      expect(route?.canActivate?.length, path).toBeGreaterThanOrEqual(1);
      expect(route?.loadChildren, path).toBeTypeOf('function');
    }
  });

  it('adds the menu entries, the console behind the siem module and the own devices for everybody', () => {
    const entries = MENU_SECTIONS.flatMap((section) =>
      section.items.flatMap((item) => [item, ...(item.children ?? [])]),
    );
    const console_ = entries.find((entry) => entry.route === '/security/siem');
    const devices = entries.find((entry) => entry.route === '/security/sessions');

    expect(console_?.key).toBe('SIEM.NAV.CONSOLE');
    expect(console_?.module).toBe(SIEM_MODULE);
    expect(devices?.key).toBe('SIEM.NAV.MY_SESSIONS');
    expect(devices?.module).toBeUndefined();
    expect(TESTED_MENU_ROUTES).toContain('/security/siem');
    expect(TESTED_MENU_ROUTES).toContain('/security/sessions');
  });

  it('guards the pages by the module of their menu entry', () => {
    expect(moduleOfUrl('/security/siem/access')).toBe(SIEM_MODULE);
    expect(moduleOfUrl('/security/siem/technical')).toBe(SIEM_MODULE);
    // The own sessions entry declares no module of its own: it inherits the settings group's always-on 'system' module.
    expect(moduleOfUrl('/security/sessions')).toBe('system');
  });

  it('mirrors the access of the API: owners and administrators, or a member granted siem.read / siem.write', () => {
    const access = MODULE_ACCESS[SIEM_MODULE];

    expect(access.read).toEqual(['owner', 'admin']);
    expect(access.write).toEqual(['owner', 'admin']);
    expect(access.grants?.read).toContain('siem.read');
    expect(access.grants?.write).toEqual(['siem.write', 'siem.*']);
  });
});
