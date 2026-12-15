import { describe, expect, it } from 'vitest';
import { DOCK_SCHEDULING_ROUTES } from './dock-scheduling.routes';

describe('DOCK_SCHEDULING_ROUTES', () => {
  it('opens the scheduler by default', () => {
    expect(DOCK_SCHEDULING_ROUTES[0]).toMatchObject({ path: '', redirectTo: 'scheduler' });
  });

  it('declares the five screens with the dictionary keys of the breadcrumb and the page title', () => {
    const screens = DOCK_SCHEDULING_ROUTES.filter((route) => route.loadComponent !== undefined);

    expect(screens.map((route) => route.path)).toEqual([
      'scheduler',
      'docks',
      'yard',
      'yard-display',
      'dwell',
    ]);
    for (const route of screens) {
      expect(route.data?.['breadcrumb']).toMatch(/^NAV\.DOCK_/);
      expect(route.data?.['title']).toMatch(/^PAGE_TITLE\.DOCK_/);
    }
  });

  it('renders the yard display without the application shell and no other screen', () => {
    const publicPages = DOCK_SCHEDULING_ROUTES.filter(
      (route) => route.data?.['publicPage'] === true,
    );

    expect(publicPages.map((route) => route.path)).toEqual(['yard-display']);
  });

  it('lazy loads every screen component', async () => {
    const loaders = DOCK_SCHEDULING_ROUTES.filter((route) => route.loadComponent).map((route) =>
      route.loadComponent!(),
    );
    const components = await Promise.all(loaders);
    for (const component of components) {
      expect(component).toBeTruthy();
    }
  }, 60_000);
});
