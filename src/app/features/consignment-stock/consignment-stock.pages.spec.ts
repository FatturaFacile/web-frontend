import { Type } from '@angular/core';
import { describe, expect, it } from 'vitest';
import { renderPageWithEmptyBackend } from '../../../testing/component-smoke';
import { ConsignmentAgreementsComponent } from './consignment-agreements.component';
import { ConsignmentDashboardComponent } from './consignment-dashboard.component';
import { ConsignmentMonitorComponent } from './consignment-monitor.component';
import { ConsignmentPartnerComponent } from './consignment-partner.component';
import { ConsignmentRegisterComponent } from './consignment-register.component';
import { ConsignmentValuationComponent } from './consignment-valuation.component';

/** Every routed screen boots over an empty backend; the screens that load data ask the API of the module. */
const PAGES: { name: string; component: Type<unknown>; loads: boolean }[] = [
  { name: 'dashboard', component: ConsignmentDashboardComponent, loads: true },
  { name: 'monitor', component: ConsignmentMonitorComponent, loads: false },
  { name: 'agreements', component: ConsignmentAgreementsComponent, loads: true },
  { name: 'partner view', component: ConsignmentPartnerComponent, loads: true },
  { name: 'register', component: ConsignmentRegisterComponent, loads: true },
  { name: 'valuation', component: ConsignmentValuationComponent, loads: true },
];

describe('consignment stock pages', () => {
  for (const page of PAGES) {
    it(`renders the ${page.name} over an empty backend`, async () => {
      const { fixture, requests } = await renderPageWithEmptyBackend(page.component);

      expect(fixture.nativeElement.textContent).toBeDefined();
      if (page.loads) {
        expect(requests.some((request) => request.includes('/consignment-stock'))).toBe(true);
      }
    });
  }
});
