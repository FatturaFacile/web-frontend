import { describe, expect, it } from 'vitest';
import { PRINT_DESIGNER_ROUTES } from './print-designer.routes';

describe('print designer routes', () => {
  it('lazy loads the list, the designer (new and existing), the letterheads and the logos, and redirects the root', () => {
    expect(PRINT_DESIGNER_ROUTES.map((route) => route.path)).toEqual([
      'templates',
      'templates/new',
      'templates/:id',
      'letterheads',
      'logos',
      '',
    ]);
    expect(PRINT_DESIGNER_ROUTES.at(-1)?.redirectTo).toBe('templates');
  });

  it('puts the static `new` path before the `:id` path so it is never read as an id', () => {
    const paths = PRINT_DESIGNER_ROUTES.map((route) => route.path);

    expect(paths.indexOf('templates/new')).toBeLessThan(paths.indexOf('templates/:id'));
  });

  it('gives every page a breadcrumb and a title key of the dictionary', () => {
    for (const route of PRINT_DESIGNER_ROUTES.filter((candidate) => candidate.path)) {
      expect(route.data?.['breadcrumb'], route.path).toMatch(/^NAV\.PRINT_DESIGNER_/);
      expect(route.data?.['title'], route.path).toMatch(/^PAGE_TITLE\.PRINT_DESIGNER_/);
      expect(route.loadComponent, route.path).toBeTypeOf('function');
    }
  });
});
