import { Routes } from '@angular/router';

export const FISCAL_ENGINE_ROUTES: Routes = [
  {
    path: '',
    pathMatch: 'full',
    data: { breadcrumb: 'NAV.FISCAL_ENGINE', title: 'FISCAL_ENGINE.TITLE' },
    loadComponent: () =>
      import('./fiscal-engine-overview.component').then((m) => m.FiscalEngineOverviewComponent),
  },
  {
    path: 'rules',
    data: { breadcrumb: 'NAV.FISCAL_ENGINE_RULES', title: 'FISCAL_ENGINE.RULES.TITLE' },
    loadComponent: () => import('./fiscal-rules.component').then((m) => m.FiscalRulesComponent),
  },
  {
    path: 'xml-check',
    data: { breadcrumb: 'NAV.FISCAL_ENGINE_XML_CHECK', title: 'FISCAL_ENGINE.XML.TITLE' },
    loadComponent: () =>
      import('./fiscal-xml-check.component').then((m) => m.FiscalXmlCheckComponent),
  },
];
