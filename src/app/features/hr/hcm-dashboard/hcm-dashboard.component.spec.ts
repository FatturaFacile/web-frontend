import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { I18nService } from '@core';
import { provideNzDateFnsAdapter } from 'ng-zorro-antd/core/time';
import { en_US, provideNzI18n } from 'ng-zorro-antd/i18n';
import { provideNzIcons } from 'ng-zorro-antd/icon';
import { Subject, of, throwError } from 'rxjs';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { icons } from '../../../icons-provider';
import { HcmDashboardApiService } from './hcm-dashboard-api.service';
import { HcmDashboardComponent } from './hcm-dashboard.component';
import { dashboardFixture } from './hcm-dashboard.fixtures';
import { HcmDashboard } from './hcm-dashboard.models';
import { HcmDashboardStore } from './hcm-dashboard.store';

interface Internals {
  changeWindow(days: number): void;
  reload(): void;
}

const wrap = (data: HcmDashboard) => of({ success: true, message: '', data });

describe('HcmDashboardComponent', () => {
  let api: { dashboard: ReturnType<typeof vi.fn> };

  beforeEach(() => {
    api = { dashboard: vi.fn(() => wrap(dashboardFixture())) };
    TestBed.configureTestingModule({
      providers: [
        { provide: HcmDashboardApiService, useValue: api },
        {
          provide: I18nService,
          useValue: {
            translate: (key: string, params?: Record<string, string | number>) =>
              params ? `${key}|${Object.values(params).join(',')}` : key,
          },
        },
        provideRouter([]),
        provideNzI18n(en_US),
        provideNzDateFnsAdapter(),
        provideNzIcons(icons),
      ],
    });
  });

  async function render() {
    const fixture = TestBed.createComponent(HcmDashboardComponent);
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();
    const el = fixture.nativeElement as HTMLElement;

    return { fixture, el, internals: fixture.componentInstance as unknown as Internals };
  }

  const q = (el: HTMLElement, id: string): HTMLElement | null => el.querySelector(`[data-testid="${id}"]`);

  it('loads the dashboard with the default 60 day window and shows the headcount cards', async () => {
    const { el } = await render();

    expect(api.dashboard).toHaveBeenCalledWith({ days: 60 });
    expect(el.textContent).toContain('HCM_DASH.TITLE');
    expect(q(el, 'kpi-total')?.textContent).toContain('4');
    expect(q(el, 'kpi-active')?.textContent).toContain('2');
    expect(q(el, 'kpi-probation')?.textContent).toContain('1');
    expect(q(el, 'kpi-on-leave')?.textContent).toContain('1');
    expect(q(el, 'kpi-suspended')?.textContent).toContain('0');
    expect(q(el, 'as-of')?.textContent).toContain('HCM_DASH.AS_OF|2026-11-06');
  });

  it('lists the headcount by employment type and department, with a key for a missing department', async () => {
    const { el } = await render();
    const byType = q(el, 'by-type')?.textContent ?? '';
    const byDepartment = q(el, 'by-department')?.textContent ?? '';

    expect(byType).toContain('HCM_DASH.EMPLOYMENT_FULL_TIME');
    expect(byDepartment).toContain('Sales');
    expect(byDepartment).toContain('HCM_DASH.NO_DEPARTMENT');
  });

  it('shows every expiring list with its count, rows and links to the employee', async () => {
    const { el } = await render();
    const contracts = q(el, 'expiring-contracts');

    expect(contracts?.textContent).toContain('Mario Rossi');
    expect(contracts?.textContent).toContain('HCM_DASH.CONTRACT_FIXED_TERM');
    expect(contracts?.textContent).toContain('2026-11-30');
    expect(contracts?.querySelector('a[href="/hr/employees/e1"]')).not.toBeNull();
    expect(q(el, 'expiring-probations')?.textContent).toContain('Giulia Bianchi');
    expect(q(el, 'expiring-work-permits')?.textContent).toContain('Hans Muster');
    expect(q(el, 'expiring-safety-certificates')?.textContent).toContain('HSE.CERT_FIRST_AID');
    expect(q(el, 'expiring-medical-visits')?.textContent).toContain('HCM_DASH.SUBJECT_MEDICAL_VISIT');
    expect(q(el, 'expiring-medical-visits')?.textContent).toContain('HCM_DASH.UNKNOWN_EMPLOYEE');
  });

  it('colours the days tags by urgency and words overdue items and permits without validity', async () => {
    const { el } = await render();
    const permits = q(el, 'expiring-work-permits') as HTMLElement;
    const tags = [...permits.querySelectorAll('nz-tag')];

    expect(permits.textContent).toContain('HCM_DASH.OVERDUE_DAYS|5');
    expect(permits.querySelector('[data-testid="permit-status"]')?.textContent).toContain('HCM_DASH.PERMIT_VALIDITY_MISSING');
    expect(tags.some((tag) => tag.className.includes('ant-tag-red'))).toBe(true);

    const contracts = q(el, 'expiring-contracts') as HTMLElement;
    expect(contracts.querySelector('[data-testid="days-tag"]')?.className).toContain('ant-tag-orange');
    expect(contracts.textContent).toContain('HCM_DASH.DAYS_LEFT|24');

    const medical = q(el, 'expiring-medical-visits') as HTMLElement;
    expect(medical.querySelector('[data-testid="days-tag"]')?.className).toContain('ant-tag-volcano');
  });

  it('says how many items an expiring list holds when it is capped', async () => {
    const { el } = await render();
    const safety = q(el, 'expiring-safety-certificates') as HTMLElement;

    expect(safety.querySelector('[data-testid="truncated"]')?.textContent).toContain('HCM_DASH.TRUNCATED|1,30');
    expect(safety.querySelector('[data-testid="section-count"]')?.textContent).toContain('30');
    expect(q(el, 'expiring-contracts')?.querySelector('[data-testid="truncated"]')).toBeNull();
  });

  it('shows the empty message of a list with no items', async () => {
    const { el } = await render();

    expect(q(el, 'expiring-ppe')?.textContent).toContain('hrmCommon.empty');
  });

  it('shows the pending leave approvals, the oldest one and the link to the queue', async () => {
    const { el } = await render();
    const card = q(el, 'leave-card') as HTMLElement;

    expect(q(el, 'leave-count')?.textContent).toContain('3');
    expect(q(el, 'leave-oldest')?.textContent).toContain('HCM_DASH.PENDING_LEAVE_OLDEST|5');
    expect(card.textContent).toContain('Mario Rossi');
    expect(card.querySelector('a[href="/leave-management/requests"]')).not.toBeNull();
    expect(q(el, 'open-leave-queue')?.getAttribute('href')).toBe('/leave-management/requests');
    expect(card.querySelector('[data-testid="waiting-tag"]')?.textContent).toContain('HCM_DASH.DAYS_WAITING|5');
  });

  it('sends a Human Resources leave request to the HR leave screen', async () => {
    const data = dashboardFixture();
    data.pending_leave_approvals.items[0].source = 'human_resources';
    api.dashboard.mockReturnValue(wrap(data));

    const { el } = await render();

    expect((q(el, 'leave-card') as HTMLElement).querySelector('a[href="/hr/leave"]')).not.toBeNull();
  });

  it('shows the payroll readiness with the anomaly counts and a link to the wizard for that month', async () => {
    const { el } = await render();

    expect(q(el, 'payroll-month')?.textContent).toContain('HCM_DASH.PAYROLL_MONTH|2026-10');
    expect(q(el, 'payroll-status')?.textContent).toContain('HCM_RECON.STATUS_OPEN');
    expect(q(el, 'payroll-not-ready')).not.toBeNull();
    expect(q(el, 'payroll-ready')).toBeNull();
    expect(q(el, 'payroll-blocking')?.textContent).toContain('2');
    expect(q(el, 'payroll-warning')?.textContent).toContain('4');

    const link = q(el, 'open-reconciliation');
    expect(link?.getAttribute('href')).toBe('/hr/payroll-reconciliation?year=2026&month=10');
    expect(link?.textContent).toContain('HCM_DASH.OPEN_RECONCILIATION');
  });

  it('shows a ready month as ready', async () => {
    const data = dashboardFixture();
    data.payroll_readiness = { ...data.payroll_readiness, blocking_anomalies: 0, ready: true, closing_status: 'closed' };
    api.dashboard.mockReturnValue(wrap(data));

    const { el } = await render();

    expect(q(el, 'payroll-ready')).not.toBeNull();
    expect(q(el, 'payroll-status')?.textContent).toContain('HCM_RECON.STATUS_CLOSED');
  });

  it('reloads with the chosen window', async () => {
    const { internals } = await render();

    internals.changeWindow(180);

    expect(api.dashboard).toHaveBeenLastCalledWith({ days: 180 });
    expect(TestBed.inject(HcmDashboardStore).days()).toBe(180);
  });

  it('shows the spinner while the report loads', () => {
    api.dashboard.mockReturnValue(new Subject());

    const fixture = TestBed.createComponent(HcmDashboardComponent);
    fixture.detectChanges();

    expect(TestBed.inject(HcmDashboardStore).loading()).toBe(true);
    expect(fixture.nativeElement.querySelector('.ant-spin-spinning')).not.toBeNull();
  });

  it('shows the empty state when nobody is employed', async () => {
    const data = dashboardFixture();
    data.headcount.total = 0;
    api.dashboard.mockReturnValue(wrap(data));

    const { el } = await render();

    expect(q(el, 'empty')?.textContent).toContain('HCM_DASH.EMPTY');
    expect(q(el, 'headcount')).toBeNull();
  });

  it('shows an error with a retry button that loads again', async () => {
    api.dashboard.mockReturnValueOnce(throwError(() => new Error('down')));

    const { fixture, el } = await render();

    expect(q(el, 'error')?.textContent).toContain('HCM_DASH.LOAD_ERROR');
    expect(q(el, 'retry')?.textContent).toContain('HCM_DASH.RETRY');

    (q(el, 'retry') as HTMLButtonElement).click();
    await fixture.whenStable();
    fixture.detectChanges();

    expect(api.dashboard).toHaveBeenCalledTimes(2);
    expect(q(el, 'error')).toBeNull();
    expect(q(el, 'kpi-total')).not.toBeNull();
  });

  it('uses only translation keys for its texts', async () => {
    const { el } = await render();
    const text = el.textContent ?? '';

    expect(text).toContain('HCM_DASH.HEADCOUNT');
    expect(text).toContain('HCM_DASH.EXPIRING_CONTRACTS');
    expect(text).toContain('HCM_DASH.PENDING_LEAVE');
    expect(text).toContain('HCM_DASH.PAYROLL_READINESS');
  });
});
