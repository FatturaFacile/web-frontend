import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { of, throwError } from 'rxjs';
import { describe, expect, it, vi } from 'vitest';
import { Area10ApiService, Area10Dashboard, TranslateService } from '@core';
import { Area10DashboardComponent } from './area10-dashboard.component';

const dashboard: Area10Dashboard = {
  as_of: '2027-12-02',
  qms: {
    fpy_percent: 96.5,
    inspections_completed: 20,
    open_ncr_by_severity: { minor: 1, major: 2, critical: 3 },
    copq: { CHF: '120.00', EUR: '0.00' },
    inspection_copq_total: 0,
    active_8d: 1,
    on_time_closure_rate: 80,
    overdue_calibrations: 2,
  },
  eam: { pm_compliance_percent: 90, mttr_hours: 3.5, mtbf_days: 21, open_breakdown_work_orders: 4, total_maintenance_cost: '1500.00' },
  alerts: {
    overdue_capa: [{ id: 'c1', description: 'Fix gauge', due_date: '2027-11-30' }],
    overdue_calibrations: [{ id: 'i1', code: 'CAL-1', name: 'Caliper', next_due_on: '2027-11-01' }],
    upcoming_preventive: [{ id: 'p1', name: 'Lubrication', asset_id: null, next_due_date: '2027-12-10' }],
  },
};

function setup(api: Partial<Area10ApiService>) {
  TestBed.configureTestingModule({
    providers: [
      provideRouter([]),
      { provide: Area10ApiService, useValue: api },
      { provide: TranslateService, useValue: { translate: (key: string) => key, instant: (key: string) => key } },
    ],
  });
  const fixture = TestBed.createComponent(Area10DashboardComponent);
  fixture.detectChanges();
  return fixture;
}

describe('Area10DashboardComponent', () => {
  it('loads the dashboard and renders the alert lists', async () => {
    const api = { getDashboard: vi.fn().mockReturnValue(of({ data: dashboard })) };
    const fixture = setup(api);
    await fixture.whenStable();
    fixture.detectChanges();

    expect(api.getDashboard).toHaveBeenCalledTimes(1);
    expect(fixture.componentInstance.data()).toEqual(dashboard);
    expect(fixture.nativeElement.textContent).toContain('CAL-1');
    expect(fixture.nativeElement.textContent).toContain('Lubrication');
  });

  it('shows the error state when the request fails', async () => {
    const api = { getDashboard: vi.fn().mockReturnValue(throwError(() => new Error('boom'))) };
    const fixture = setup(api);
    await fixture.whenStable();

    expect(fixture.componentInstance.error()).toBe(true);
    expect(fixture.componentInstance.loading()).toBe(false);
  });
});
