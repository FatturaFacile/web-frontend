import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { Type } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { provideNzDateFnsAdapter } from 'ng-zorro-antd/core/time';
import { describe, expect, it } from 'vitest';
import { renderPageWithEmptyBackend } from '../../../testing/component-smoke';
import { CmmsAssetsComponent } from './cmms-assets.component';
import { CmmsDashboardComponent } from './cmms-dashboard.component';
import { CmmsPlansComponent } from './cmms-plans.component';
import { CmmsSparePartsComponent } from './cmms-spare-parts.component';
import { CmmsWorkOrderDetailComponent } from './cmms-work-order-detail.component';
import { CmmsWorkOrdersComponent } from './cmms-work-orders.component';

/** The list pages boot over an empty backend and ask the API of the module. */
const PAGES: { name: string; component: Type<unknown>; endpoint: string }[] = [
  { name: 'asset registry', component: CmmsAssetsComponent, endpoint: '/cmms/assets/tree' },
  { name: 'maintenance plans', component: CmmsPlansComponent, endpoint: '/cmms/plans' },
  { name: 'work orders', component: CmmsWorkOrdersComponent, endpoint: '/cmms/work-orders' },
  { name: 'spare parts', component: CmmsSparePartsComponent, endpoint: '/cmms/spare-parts' },
];

const ENVELOPE = (data: unknown): object => ({
  success: true,
  message: '',
  data,
  meta: { total: 0, current_page: 1, last_page: 1, per_page: 25 },
});

async function render(component: Type<unknown>, answer: (url: string) => unknown) {
  TestBed.resetTestingModule();
  await TestBed.configureTestingModule({
    imports: [component],
    providers: [
      provideHttpClient(),
      provideHttpClientTesting(),
      provideRouter([]),
      provideNzDateFnsAdapter(),
    ],
  }).compileComponents();

  const fixture = TestBed.createComponent(component);
  const http = TestBed.inject(HttpTestingController);
  const requests: string[] = [];

  fixture.detectChanges();

  for (let round = 0; round < 3; round++) {
    await new Promise<void>((resolve) => setTimeout(resolve, 100));
    for (const request of http.match(() => true)) {
      requests.push(`${request.request.method} ${request.request.url}`);
      request.flush(
        request.request.url.includes('/translations/')
          ? { translations: {} }
          : ENVELOPE(answer(request.request.url)),
      );
    }
    fixture.detectChanges();
  }

  return { fixture, requests };
}

describe('cmms pages', () => {
  for (const page of PAGES) {
    it(`renders the ${page.name} over an empty backend`, async () => {
      const { fixture, requests } = await renderPageWithEmptyBackend(page.component);

      expect(fixture.nativeElement.textContent).toBeDefined();
      expect(requests.some((request) => request.includes(page.endpoint))).toBe(true);
    });
  }

  it('renders the reliability dashboard with the cards, the chart hosts and the rows', async () => {
    const { fixture, requests } = await render(CmmsDashboardComponent, (url) => {
      if (url.endsWith('/reports/dashboard')) {
        return {
          mtbf_hours: 120.5,
          mttr_hours: 3.2,
          availability_percentage: 97.4,
          failures_count: 4,
          downtime_minutes: 240,
          open_work_orders: 3,
          overdue_work_orders: 1,
          preventive_ratio: 60,
          maintenance_cost: { labor: 100, parts: 50, total: 150 },
          work_orders_by_status: {},
          work_orders_by_type: {},
        };
      }
      if (url.endsWith('/reports/costs')) {
        return { by_asset: [], by_month: [] };
      }
      if (url.endsWith('/reports/reliability')) {
        return [
          {
            asset_id: 'a1',
            code: 'PR-1',
            name: 'Press',
            asset_level: 'machine',
            parent_id: null,
            failures_count: 4,
            downtime_minutes: 240,
            mttr_hours: 3.2,
            mtbf_hours: 120.5,
            availability_percentage: 97.4,
            operating_hours: 720,
          },
        ];
      }
      return [];
    });
    const element = fixture.nativeElement as HTMLElement;

    expect(requests.some((request) => request.includes('/cmms/reports/dashboard'))).toBe(true);
    expect(requests.some((request) => request.includes('/cmms/reports/pareto'))).toBe(true);
    expect(element.querySelector('[data-test="kpi-mtbf"]')?.textContent).toContain('120.5');
    expect(element.querySelector('[data-test="kpi-availability"]')?.textContent).toContain('97.40');
    expect(element.querySelector('[data-test="reliability-table"]')?.textContent).toContain('PR-1');
  });

  it('renders a work order with its status, checklist and the transitions of the API', async () => {
    const { fixture } = await render(CmmsWorkOrderDetailComponent, (url) =>
      url.includes('/work-orders/')
        ? {
            id: 'w1',
            number: 'WO-1',
            type: 'corrective',
            status: 'open',
            priority: 'high',
            asset_id: 'a1',
            asset: { id: 'a1', code: 'PR-1', name: 'Press' },
            title: 'Press stopped',
            downtime_minutes: 90,
            labor_minutes: 30,
            parts_cost: 10,
            total_cost: 40,
            allowed_transitions: ['in_progress', 'cancelled'],
            tasks: [
              {
                id: 't1',
                sequence: 1,
                title: 'Check oil',
                task_type: 'boolean',
                is_required: true,
                result_boolean: null,
                completed_at: null,
              },
            ],
            time_logs: [],
            parts: [],
          }
        : [],
    );
    const element = fixture.nativeElement as HTMLElement;

    expect(element.querySelector('[data-test="wo-status"]')).not.toBeNull();
    expect(element.querySelector('[data-test="transition-in_progress"]')).not.toBeNull();
    expect(element.querySelector('[data-test="transition-cancelled"]')).not.toBeNull();
    expect(element.querySelector('[data-test="transition-completed"]')).toBeNull();
    expect(element.querySelector('[data-test="checklist"]')?.textContent).toContain('Check oil');
    expect(element.querySelector('[data-test="timer-start"]')).not.toBeNull();
  });
});
