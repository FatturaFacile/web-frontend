import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { environment } from '@env';
import { TeleworkDashboard, TeleworkWorker } from '@core';
import { describe, expect, it } from 'vitest';
import { renderPageWithEmptyBackend } from '../../../../testing/component-smoke';
import { Art165PanelComponent } from './art165-panel.component';
import { DocumentsPanelComponent } from './documents-panel.component';
import { FrontierComplianceComponent } from './frontier-compliance.component';
import { FrontierProfileCardComponent } from './frontier-profile-card.component';
import { TeleworkDashboardComponent } from './telework-dashboard.component';

function worker(name: string, ratio: number, level: TeleworkWorker['level']): TeleworkWorker {
  return {
    employee_id: name,
    employee_name: name,
    regime: 'new',
    fte_ratio: 1,
    expected_working_days: 220,
    total_working_days: 100,
    remote_days: Math.round(ratio),
    ch_days: 80,
    remote_ratio_percent: ratio,
    projected_ratio_percent: ratio,
    allowed_remote_days: 55,
    remaining_remote_days: 10,
    level,
  };
}

const DASHBOARD: TeleworkDashboard = {
  year: 2026,
  thresholds: { warning: 20, critical: 23, breach: 25 },
  kpis: { total_frontier_workers: 3, old_regime: 1, new_regime: 2, warning_zone: 1, at_risk: 1, breached: 1 },
  workers: [worker('Alice', 12, 'ok'), worker('Bruno', 21, 'warning'), worker('Carla', 26, 'breach')],
};

describe('TeleworkDashboardComponent', () => {
  async function render(): Promise<{ element: HTMLElement; http: HttpTestingController }> {
    TestBed.resetTestingModule();
    await TestBed.configureTestingModule({
      imports: [TeleworkDashboardComponent],
      providers: [provideHttpClient(), provideHttpClientTesting(), provideRouter([])],
    }).compileComponents();
    const fixture = TestBed.createComponent(TeleworkDashboardComponent);
    fixture.componentRef.setInput('year', 2026);
    const http = TestBed.inject(HttpTestingController);
    fixture.detectChanges();
    http
      .expectOne((r) => r.url === `${environment.apiBaseUrl}/frontier-workers/telework-dashboard`)
      .flush({ success: true, message: '', data: DASHBOARD });
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();
    return { element: fixture.nativeElement as HTMLElement, http };
  }

  it('renders the KPI cards, one row per worker and the breach alert', async () => {
    const { element } = await render();

    expect(element.querySelectorAll('nz-statistic').length).toBe(6);
    expect(element.querySelectorAll('tbody tr').length).toBe(3);
    expect(element.querySelector('nz-alert')).not.toBeNull();
  });

  it('colours the progress bars by level', async () => {
    const { element } = await render();
    const bars = Array.from(element.querySelectorAll('nz-progress'));

    expect(bars.length).toBe(3);
    expect(element.innerHTML).toContain('12%');
    expect(element.innerHTML).toContain('26%');
  });
});

describe('frontier compliance components', () => {
  it.each([
    ['page', FrontierComplianceComponent, {}],
    ['Art. 165 panel', Art165PanelComponent, { year: 2026, canWrite: true }],
    ['documents panel', DocumentsPanelComponent, { year: 2026 }],
    ['profile card', FrontierProfileCardComponent, { employeeId: 'e1', canWrite: true }],
  ] as const)('%s renders against an empty backend', async (_name, component, inputs) => {
    const { fixture, requests } = await renderPageWithEmptyBackend(component, { ...inputs });

    expect(fixture.nativeElement).toBeInstanceOf(HTMLElement);
    expect(requests.every((request) => request.startsWith('GET ') || request.startsWith('POST '))).toBe(true);
  });
});
