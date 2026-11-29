import { describe, expect, it } from 'vitest';
import { MODULE_ACCESS } from '@core/auth/permissions';
import { MENU_SECTIONS } from '../../layout/sidebar/menu-sections';
import { STATISTICAL_SURVEYS_ROUTES } from './statistical-surveys.routes';
import { STATISTICAL_SURVEYS_MODULE } from './statistical-surveys.util';

describe('statistical surveys routes', () => {
  it('declares every page with a breadcrumb, a title key and a lazy component', () => {
    expect(STATISTICAL_SURVEYS_ROUTES.map((route) => route.path)).toEqual([
      '',
      'runs/:runId',
      'mappings',
    ]);

    for (const route of STATISTICAL_SURVEYS_ROUTES) {
      expect(route.data?.['breadcrumb'], route.path).toMatch(/^NAV\.STATSURVEYS_/);
      expect(route.data?.['title'], route.path).toMatch(/^PAGE_TITLE\.STATSURVEYS_/);
      expect(route.loadComponent, route.path).toBeTypeOf('function');
    }
  });

  it('opens the obligations dashboard on the module root', () => {
    expect(STATISTICAL_SURVEYS_ROUTES[0].pathMatch).toBe('full');
  });

  it('is in the menu under its module key, which has an access rule', () => {
    const group = MENU_SECTIONS.flatMap((section) => section.items).find(
      (item) => item.key === 'NAV.STATSURVEYS',
    );

    expect(group?.module).toBe(STATISTICAL_SURVEYS_MODULE);
    expect(group?.children?.map((child) => child.route)).toEqual([
      '/statistical-surveys',
      '/statistical-surveys/mappings',
    ]);
    expect(MODULE_ACCESS[STATISTICAL_SURVEYS_MODULE]).toBeDefined();
  });
});
