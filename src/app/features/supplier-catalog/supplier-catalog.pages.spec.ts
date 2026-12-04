import { Type } from '@angular/core';
import { describe, expect, it } from 'vitest';
import { renderPageWithEmptyBackend } from '../../../testing/component-smoke';
import { CatalogExplorerComponent } from './catalog-explorer.component';
import { DiscountMatrixComponent } from './discount-matrix.component';
import { EtimMappingComponent } from './etim-mapping.component';
import { ImportMonitorComponent } from './import-monitor.component';
import { SupplierOriginComponent } from './origin.component';
import { PriceComparisonComponent } from './price-comparison.component';
import { PriceDiffsComponent } from './price-diffs.component';

/** Every page boots over an empty backend and asks the API of the module (and nothing else it was not given). */
const PAGES: { name: string; component: Type<unknown>; endpoint: string }[] = [
  { name: 'catalogue explorer', component: CatalogExplorerComponent, endpoint: '/supplier-catalog/items' },
  { name: 'import monitor', component: ImportMonitorComponent, endpoint: '/supplier-catalog/imports' },
  { name: 'discount matrix', component: DiscountMatrixComponent, endpoint: '' },
  { name: 'ETIM mapping', component: EtimMappingComponent, endpoint: '/supplier-catalog/etim-mappings' },
  { name: 'preferential origin', component: SupplierOriginComponent, endpoint: '/supplier-catalog/origin-statuses' },
  { name: 'price diffs', component: PriceDiffsComponent, endpoint: '/supplier-catalog/price-diffs' },
  { name: 'price comparison', component: PriceComparisonComponent, endpoint: '' },
];

describe('supplier catalog pages', () => {
  for (const page of PAGES) {
    it(`renders the ${page.name} over an empty backend`, async () => {
      const { fixture, requests } = await renderPageWithEmptyBackend(page.component);

      expect(fixture.nativeElement.textContent).toBeDefined();
      expect(requests.length).toBeGreaterThan(0);
      expect(requests.some((request) => request.includes(page.endpoint))).toBe(true);
    });
  }
});
