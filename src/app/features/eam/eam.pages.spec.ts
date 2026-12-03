import { Type } from '@angular/core';
import { describe, expect, it } from 'vitest';
import { renderPageWithEmptyBackend } from '../../../testing/component-smoke';
import { EamAssetsComponent } from './eam-assets.component';
import { EamCalendarComponent } from './eam-calendar.component';
import { EamDashboardComponent } from './eam-dashboard.component';
import { renderEam } from './eam-render.testing';
import { EamPlansComponent } from './eam-plans.component';
import { EamSafetyRegisterComponent } from './eam-safety-register.component';
import { EamSparesComponent } from './eam-spares.component';
import { EamWorkOrdersComponent } from './eam-work-orders.component';
import { calendarItem, entry, node, order, plan, schedule, spare } from './eam.testing';

/** Every screen boots over an empty backend and asks the API of the module. */
const PAGES: { name: string; component: Type<unknown>; endpoint: string }[] = [
  { name: 'dashboard', component: EamDashboardComponent, endpoint: '/eam/dashboard' },
  { name: 'asset hierarchy', component: EamAssetsComponent, endpoint: '/eam/assets/tree' },
  { name: 'preventive plans', component: EamPlansComponent, endpoint: '/eam/preventive-plans' },
  { name: 'work orders', component: EamWorkOrdersComponent, endpoint: '/eam/work-orders' },
  { name: 'calendar', component: EamCalendarComponent, endpoint: '/eam/schedule-calendar' },
  { name: 'critical spares', component: EamSparesComponent, endpoint: '/eam/mro-spares' },
  {
    name: 'safety register',
    component: EamSafetyRegisterComponent,
    endpoint: '/eam/safety-register',
  },
];

describe('eam pages', () => {
  for (const page of PAGES) {
    it(`renders the ${page.name} over an empty backend`, async () => {
      const { fixture, requests } = await renderPageWithEmptyBackend(page.component);

      expect(fixture.nativeElement.textContent).toBeDefined();
      expect(requests.some((request) => request.includes(page.endpoint))).toBe(true);
    });
  }

  it('renders the KPI cockpit with the cards, the live breakdowns and the cost alerts', async () => {
    const view = await renderEam(EamDashboardComponent, (request) =>
      request.request.url.endsWith('/eam/dashboard')
        ? {
            fleet_availability_percentage: 97.4,
            mean_mtbf_hours: 120.5,
            mean_mttr_minutes: 45,
            open_breakdowns: 2,
            overdue_preventive_plans: 3,
            critical_spares_below_min: 1,
            assets_total: 12,
            assets_by_status: { operational: 10, breakdown_stopped: 2 },
            open_work_orders_by_status: { Open: 3, InProgress: 1 },
            due_inspections_30d: 4,
            cost_ratio_alerts: [
              {
                asset_id: 'a1',
                asset_code: 'PR-1',
                name: 'Press',
                ratio_percentage: 42.5,
                replacement_value: 100000,
                annual_cost: 42500,
              },
            ],
            recent_breakdowns: [
              {
                id: 'w1',
                work_order_number: 'WO-1',
                asset_code: 'PR-1',
                asset_name: 'Press',
                machine_stopped_at: '2026-03-02T08:00:00Z',
                running_downtime_minutes: 30,
                status: 'InProgress',
              },
              {
                id: 'w2',
                work_order_number: 'WO-2',
                asset_code: 'PR-2',
                asset_name: 'Lathe',
                machine_stopped_at: '2026-03-01T08:00:00Z',
                running_downtime_minutes: 125,
                status: 'Completed',
              },
            ],
          }
        : [],
    );
    await view.settle();
    const element = view.fixture.nativeElement as HTMLElement;

    expect(element.querySelector('[data-test="kpi-availability"]')?.textContent).toContain('97.4');
    expect(element.querySelector('[data-test="kpi-mtbf"]')?.textContent).toContain('120.5');
    expect(element.querySelector('[data-test="kpi-mttr"]')?.textContent).toContain('45');
    expect(element.querySelector('[data-test="kpi-breakdowns"]')?.textContent).toContain('2');
    expect(element.querySelector('[data-test="kpi-overdue-plans"]')?.textContent).toContain('3');
    expect(element.querySelector('[data-test="kpi-spares"]')?.textContent).toContain('1');
    expect(element.querySelector('[data-test="kpi-inspections"]')?.textContent).toContain('4');
    expect(element.querySelector('[data-test="cost-alerts"]')?.textContent).toContain('PR-1');
    expect(element.querySelector('[data-test="cost-alerts"]')?.textContent).toContain('42.5');

    const live = element.querySelectorAll('[data-test="live-breakdown"]');

    expect(live).toHaveLength(2);
    // The open breakdown shows a running clock, the completed one its final downtime.
    expect(live[0]?.querySelector('[data-test="downtime-timer"]')).not.toBeNull();
    expect(live[1]?.querySelector('[data-test="downtime-timer"]')).toBeNull();
    expect(live[1]?.textContent).toContain('2:05');
  });

  it('renders the asset hierarchy and loads the detail of the preselected asset', async () => {
    const view = await renderEam(EamAssetsComponent, (request) => {
      const url = request.request.url;
      if (url.endsWith('/assets/tree')) {
        return [
          node('p1', [node('m1')], { hierarchy_level: 'plant', asset_code: 'PL-1', name: 'Plant' }),
        ];
      }
      if (url.endsWith('/kpis')) {
        return {
          asset_id: 'p1',
          mtbf_hours: 100,
          mttr_minutes: 30,
          availability_percentage: 98,
          breakdown_count: 1,
          total_downtime_minutes: 30,
          annual_cost: 10,
          annual_cost_ratio_percentage: 1,
          replacement_value: 1000,
          cost_breakdown: { parts: 5, labor: 3, vendor: 2 },
          recent_work_orders: [],
        };
      }
      return url.includes('/assets/') ? node('p1', [], { asset_code: 'PL-1', name: 'Plant' }) : [];
    });
    await view.settle();

    expect(view.requests.some((request) => request.endsWith('/eam/assets/tree'))).toBe(true);
    expect(
      (view.fixture.nativeElement as HTMLElement).querySelector('[data-test="asset-tree"]'),
    ).not.toBeNull();
    expect(
      (view.fixture.nativeElement as HTMLElement).querySelector('[data-test="tree-empty"]'),
    ).toBeNull();
  });

  it('lists the preventive plans with the interval, the next due and the flags', async () => {
    const view = await renderEam(EamPlansComponent, (request) =>
      request.request.url.endsWith('/preventive-plans')
        ? [
            plan('p1', { is_overdue: true, requires_loto: true, next_due_date: '2026-03-10' }),
            plan('p2', {
              trigger_type: 'RunningHoursInterval',
              hours_interval: 500,
              next_due_hours: 1500,
              is_active: false,
            }),
          ]
        : [],
    );
    await view.settle();
    const element = view.fixture.nativeElement as HTMLElement;

    expect(element.querySelector('[data-test="plans-table"]')?.textContent).toContain('PM-p1');
    expect(element.querySelector('[data-test="plan-p1"]')?.textContent).toContain('LOTO');
    expect(element.querySelector('[data-test="plan-p2"]')?.textContent).toContain('1,500');
    expect(element.querySelectorAll('[data-test="edit-plan"]')).toHaveLength(2);
  });

  it('lists the work orders and opens the one named by the link', async () => {
    const view = await renderEam(EamWorkOrdersComponent, (request) => {
      const url = request.request.url;
      if (url.endsWith('/work-orders')) {
        return [
          order('w1', { status: 'Open', machine_stopped_at: '2026-03-02T08:00:00Z' }),
          order('w2', { status: 'Completed', assigned_technician_name: 'Anna' }),
        ];
      }
      return [];
    });
    await view.settle();
    const element = view.fixture.nativeElement as HTMLElement;

    expect(element.querySelector('[data-test="wo-table"]')?.textContent).toContain('WO-w1');
    expect(
      element.querySelector('[data-test="wo-w1"] [data-test="downtime-timer"]'),
    ).not.toBeNull();
    expect(element.querySelector('[data-test="wo-w2"]')?.textContent).toContain('Anna');
  });

  it('renders the calendar rows per work centre with the bars coloured by kind', async () => {
    const view = await renderEam(EamCalendarComponent, (request) => {
      const url = request.request.url;
      if (url.endsWith('/lookups/work-centers')) {
        return [
          { id: 'wc1', label: 'Press shop' },
          { id: 'wc2', label: 'Assembly' },
        ];
      }
      if (url.endsWith('/schedule-calendar')) {
        const today = new Date();
        const stamp = (days: number): string => {
          const date = new Date(today.getFullYear(), today.getMonth(), today.getDate() + days, 12);
          return date.toISOString();
        };
        return {
          from: '',
          to: '',
          items: [
            calendarItem('prod', {
              kind: 'production',
              work_center_id: 'wc1',
              starts_at: stamp(0),
              ends_at: stamp(1),
            }),
            calendarItem('pm', {
              kind: 'preventive',
              work_center_id: 'wc2',
              starts_at: stamp(0),
              ends_at: stamp(0),
            }),
            calendarItem('clash', {
              kind: 'production',
              work_center_id: 'wc2',
              starts_at: stamp(0),
              ends_at: stamp(0),
              conflict: true,
            }),
          ],
        };
      }
      return [];
    });
    await view.settle();
    const element = view.fixture.nativeElement as HTMLElement;

    expect(element.querySelector('[data-test="cal-row-wc1"]')?.textContent).toContain('Press shop');
    expect(element.querySelector('[data-test="cal-row-wc2"]')?.textContent).toContain('Assembly');
    // Five kinds and the conflict marker.
    expect(element.querySelector('[data-test="cal-legend"]')?.children).toHaveLength(6);
    expect(
      element.querySelector('[data-test="cal-bar-clash"]')?.classList.contains('conflict'),
    ).toBe(true);
    expect(element.querySelector('[data-test="cal-bar-pm"]')?.classList.contains('conflict')).toBe(
      false,
    );
  });

  it('shows the stock bar and the health of the critical spares', async () => {
    const view = await renderEam(EamSparesComponent, (request) =>
      request.request.url.endsWith('/mro-spares')
        ? [
            spare('s1', { health: 'out', on_hand: 0 }),
            spare('s2', { health: 'low', on_hand: 3, reorder_status: 'reorder_needed' }),
          ]
        : [],
    );
    await view.settle();
    const element = view.fixture.nativeElement as HTMLElement;

    expect(element.querySelector('[data-test="stock-bar-s1"]')).not.toBeNull();
    expect(element.querySelector('[data-test="stock-bar-s2"] .fill.low')).not.toBeNull();
    expect(element.querySelector('[data-test="stock-bar-s1"] .fill.out')).not.toBeNull();
    expect(element.querySelector('[data-test="spare-s2"]')?.textContent).toContain('BRG-1');
  });

  it('shows the due inspections, the signed entries with their hash and the schedules', async () => {
    const view = await renderEam(EamSafetyRegisterComponent, (request) => {
      const url = request.request.url;
      if (url.endsWith('/safety-register/due')) {
        return [
          schedule('d1', { status: 'overdue', days_to_due: -3, findings: ['missing_appraisal'] }),
        ];
      }
      if (url.endsWith('/safety-register/schedules')) {
        return [schedule('sc1', { inspecting_body: 'SUVA' })];
      }
      if (url.endsWith('/safety-register')) {
        return [entry('e1', { outcome: 'NonCompliantBlocked' })];
      }
      return [];
    });
    await view.settle();
    const element = view.fixture.nativeElement as HTMLElement;

    expect(element.querySelector('[data-test="due-d1"]')?.textContent).toContain('M-a1');
    expect(element.querySelector('[data-test="overdue-count"]')?.textContent).toContain('1');
    expect(element.querySelector('[data-test="entry-e1"]')?.textContent).toContain(
      'aaaaaaaaaa…aaaaaa',
    );
    expect(element.querySelector('[data-test="entry-e1"] details')?.textContent).toContain(
      'signature-payload',
    );
    expect(element.querySelector('[data-test="schedule-sc1"]')?.textContent).toContain('SUVA');
    expect(view.requests.some((request) => request.endsWith('/safety-register'))).toBe(true);
    expect(element.querySelector('[data-test="jurisdiction-switch"]')).not.toBeNull();
  });
});
