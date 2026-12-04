import { Type } from '@angular/core';
import { describe, expect, it } from 'vitest';
import { renderPageWithEmptyBackend } from '../../../testing/component-smoke';
import { RtiBalancesComponent } from './rti-balances.component';
import { RtiBillingComponent } from './rti-billing.component';
import { RtiCustodyComponent } from './rti-custody.component';
import { RtiDashboardComponent } from './rti-dashboard.component';
import { RtiDepositsComponent } from './rti-deposits.component';
import { RtiSanitationComponent } from './rti-sanitation.component';
import { RtiTypesComponent } from './rti-types.component';
import { RtiUnitsComponent } from './rti-units.component';

/** Every routed screen boots over an empty backend and asks the API of the module. */
const PAGES: { name: string; component: Type<unknown>; endpoint: string }[] = [
  { name: 'dashboard', component: RtiDashboardComponent, endpoint: '/rti/' },
  { name: 'container types', component: RtiTypesComponent, endpoint: '/rti/container-types' },
  { name: 'units', component: RtiUnitsComponent, endpoint: '/rti/units' },
  { name: 'custody console', component: RtiCustodyComponent, endpoint: '/rti/' },
  { name: 'balances', component: RtiBalancesComponent, endpoint: '/rti/' },
  { name: 'deposits', component: RtiDepositsComponent, endpoint: '/rti/deposits' },
  { name: 'sanitation', component: RtiSanitationComponent, endpoint: '/rti/' },
  { name: 'billing', component: RtiBillingComponent, endpoint: '/rti/' },
];

describe('returnable transport items pages', () => {
  for (const page of PAGES) {
    it(`renders the ${page.name} over an empty backend`, async () => {
      const { fixture, requests } = await renderPageWithEmptyBackend(page.component);

      expect(fixture.nativeElement.textContent).toBeDefined();
      expect(requests.length).toBeGreaterThan(0);
      expect(requests.some((request) => request.includes(page.endpoint))).toBe(true);
    });
  }

  it('asks the deposit ledger and the deposit balances of the company', async () => {
    const { requests } = await renderPageWithEmptyBackend(RtiDepositsComponent);

    expect(requests.some((request) => request.includes('/rti/deposits/balances'))).toBe(true);
    expect(requests.some((request) => /\/rti\/deposits(\?|$)/.test(request))).toBe(true);
  });
});
