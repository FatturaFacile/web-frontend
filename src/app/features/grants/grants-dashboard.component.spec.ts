import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { en_US, provideNzI18n } from 'ng-zorro-antd/i18n';
import { provideNzIcons } from 'ng-zorro-antd/icon';
import { throwError } from 'rxjs';
import { HttpErrorResponse } from '@angular/common/http';
import { describe, expect, it, vi } from 'vitest';
import { GrantsApiService, I18nService } from '@core';
import { icons } from '../../icons-provider';
import { GrantsDashboardComponent } from './grants-dashboard.component';
import { GrantsPillarLightsComponent } from './grants-shared.components';
import { dashboardAsset, translateSpy, wrap } from './grants.testing';

const dashboard = {
  kpis: {
    subsidized_investments: 1500000,
    accrued_tax_credits: 525000,
    available_f24_ceiling: 105000,
    locked_f24_ceiling: 420000,
    blocked_compliance_alerts: 4,
    open_invoice_anomalies: 2,
    unverified_timesheets: 1,
    ch_in_kind_booked: 40000,
    ch_in_kind_budget: 100000,
    ch_cash_paid: 25000,
    ch_cash_budget: 50000,
  },
  assets: [dashboardAsset()],
  swiss_projects: [
    {
      project_id: 'p-9',
      code: 'INN-9',
      title: 'Edge AI',
      cash_budget: 50000,
      cash_paid: 25000,
      cash_balance: 25000,
      in_kind_budget: 100000,
      in_kind_booked: 40000,
      in_kind_balance: 60000,
    },
  ],
  projects_total: 2,
};

describe('GrantsDashboardComponent', () => {
  let fixture: ComponentFixture<GrantsDashboardComponent>;
  let api: { getDashboard: ReturnType<typeof vi.fn> };

  const setup = async (response = wrap(dashboard)) => {
    api = { getDashboard: vi.fn().mockReturnValue(response) };
    TestBed.configureTestingModule({
      imports: [GrantsDashboardComponent],
      providers: [
        provideRouter([]),
        provideNzIcons(icons),
        provideNzI18n(en_US),
        { provide: GrantsApiService, useValue: api },
        { provide: I18nService, useValue: translateSpy() },
      ],
    });
    fixture = TestBed.createComponent(GrantsDashboardComponent);
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();
  };

  const text = (selector: string): string =>
    (fixture.nativeElement as HTMLElement)
      .querySelector(selector)
      ?.textContent?.replace(/\s+/g, ' ')
      .trim() ?? '';

  it('shows the KPI cards of the dashboard', async () => {
    await setup();

    expect(api.getDashboard).toHaveBeenCalledTimes(1);
    expect(text('[data-test="kpi-investments"]')).toContain('GRANTS.KPI.investments');
    expect(text('[data-test="kpi-alerts"]')).toContain('4');
    expect(text('[data-test="kpi-alerts"]')).toContain('GRANTS.KPI.openAnomalies: 2');
    expect(text('[data-test="kpi-f24"]')).toContain('GRANTS.KPI.lockedF24');
  });

  it('renders the five pillar lights of every asset with the colour of the pillar', async () => {
    await setup();

    const lights = (fixture.nativeElement as HTMLElement).querySelectorAll(
      '[data-test="asset-d-1"] [data-light]',
    );
    expect(Array.from(lights).map((light) => light.getAttribute('data-light'))).toEqual([
      'green',
      'red',
      'green',
      'amber',
      'red',
    ]);
  });

  it('summarises the lights of the assets in the legend', async () => {
    await setup();

    const legend = text('[data-test="legend"]');
    expect(legend).toContain('GRANTS.V.LIGHT.green: 2');
    expect(legend).toContain('GRANTS.V.LIGHT.amber: 1');
    expect(legend).toContain('GRANTS.V.LIGHT.red: 2');
  });

  it('lists the Swiss projects with their cash and in-kind progress', async () => {
    await setup();

    expect(text('[data-test="swiss-p-9"]')).toContain('INN-9');
  });

  it('shows the dictionary text of a refusal when the dashboard cannot be loaded', async () => {
    await setup(
      throwError(
        () => new HttpErrorResponse({ status: 500, error: { code: 'project_not_found' } }),
      ) as never,
    );

    expect(text('[data-test="load-error"]')).toContain('GRANTS.FEEDBACK.unknown');
  });

  it('keeps the legend empty without assets', async () => {
    await setup(wrap({ ...dashboard, assets: [], swiss_projects: [] }));

    expect(text('[data-test="legend"]')).toContain('GRANTS.V.LIGHT.green: 0');
  });
});

describe('GrantsPillarLightsComponent', () => {
  it('renders one light per pillar in the fixed order', () => {
    TestBed.configureTestingModule({
      imports: [GrantsPillarLightsComponent],
      providers: [{ provide: I18nService, useValue: translateSpy() }],
    });
    const fixture = TestBed.createComponent(GrantsPillarLightsComponent);
    fixture.componentRef.setInput('pillars', dashboardAsset().pillars);
    fixture.detectChanges();

    const lights = Array.from(
      (fixture.nativeElement as HTMLElement).querySelectorAll('[data-test="pillar-lights"] [data-test^="pillar-"]'),
    );
    expect(lights.map((light) => light.getAttribute('data-test'))).toEqual([
      'pillar-order',
      'pillar-invoices',
      'pillar-delivery',
      'pillar-appraisal',
      'pillar-f24_oic16',
    ]);
  });
});
