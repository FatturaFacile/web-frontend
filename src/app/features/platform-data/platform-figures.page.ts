import { PlatformFiguresResourceService } from '@core/api/platform-figures-resource.service';
import { ResourcePageConfig } from '@shared';

/** Precomputed figures of the company: contacts, products and invoices. */
export const PLATFORM_FIGURES_PAGE: ResourcePageConfig = {
  titleKey: 'RES.PAGE.PLATFORM_FIGURES',
  api: PlatformFiguresResourceService,
  tabs: [
    {
      id: 'platform-figures',
      titleKey: 'RES.P.platform_figures',
      module: 'platform_scale',
      list: { path: '/platform/dashboard-kpis', columns: [], report: true },
    },
  ],
};
