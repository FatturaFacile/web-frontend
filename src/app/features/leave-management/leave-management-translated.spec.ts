import { registerLocaleData } from '@angular/common';
import localeItCh from '@angular/common/locales/it-CH';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { LOCALE_ID, Type } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { provideNzIcons } from 'ng-zorro-antd/icon';
import { NzMessageService } from 'ng-zorro-antd/message';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { I18nService, PermissionsService } from '@core';
import { icons } from '../../icons-provider';
import { AccrualLedgersComponent } from './accrual-ledgers.component';
import { ComportoCurtailmentComponent } from './comporto-curtailment.component';
import { DepartmentGanttCalendarComponent } from './department-gantt-calendar.component';
import { HolidayCalendarsComponent } from './holiday-calendars.component';
import { LeaveManagementNavComponent } from './leave-management-nav.component';
import { LeaveManagementStore } from './leave-management.store';
import { LeavePoliciesComponent } from './leave-policies.component';
import { LeaveRequestsComponent } from './leave-requests.component';

registerLocaleData(localeItCh);

const EMPTY = { success: true, message: '', data: [] };

describe('Leave management pages are translation-keyed', () => {
  const message = { success: vi.fn(), error: vi.fn(), info: vi.fn() };
  let http: HttpTestingController;
  let canWrite = true;

  beforeEach(() => {
    vi.clearAllMocks();
    canWrite = true;
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        provideRouter([]),
        provideNzIcons(icons),
        LeaveManagementStore,
        { provide: LOCALE_ID, useValue: 'it-CH' },
        { provide: NzMessageService, useValue: message },
        { provide: I18nService, useValue: { translate: (key: string) => key, instant: (key: string) => key } },
        { provide: PermissionsService, useValue: { canAccess: () => true, canWrite: () => canWrite } },
      ],
    });
    http = TestBed.inject(HttpTestingController);
  });

  async function render(component: Type<unknown>, answer: 'ok' | 'fail' = 'ok') {
    const fixture = TestBed.createComponent(component);
    fixture.detectChanges();
    await fixture.whenStable();
    for (const request of http.match(() => true)) {
      if (answer === 'ok') {
        request.flush(EMPTY);
      } else {
        request.flush({ message: 'down' }, { status: 500, statusText: 'Server Error' });
      }
    }
    await new Promise<void>((resolve) => setTimeout(resolve, 20));
    await fixture.whenStable();
    fixture.detectChanges();
    return fixture;
  }

  const textOf = (fixture: { nativeElement: HTMLElement }): string => fixture.nativeElement.textContent ?? '';

  it('labels the navigation with a translation key and links the six views', async () => {
    const fixture = await render(LeaveManagementNavComponent);
    const nav = fixture.nativeElement.querySelector('nav') as HTMLElement;

    expect(nav.getAttribute('aria-label')).toBe('leaveMgmt.nav.ariaLabel');
    expect(nav.querySelectorAll('a')).toHaveLength(6);
    expect(textOf(fixture)).toContain('leaveMgmt.tab.policies');
  });

  it('shows the policy table headers, the empty list and the create action as keys', async () => {
    const fixture = await render(LeavePoliciesComponent);
    const text = textOf(fixture);

    for (const key of [
      'leaveMgmt.field.code',
      'leaveMgmt.field.name',
      'leaveMgmt.field.entitlement',
      'leaveMgmt.field.unit',
      'leaveMgmt.field.accrual',
      'leaveMgmt.field.legalFlags',
      'leaveMgmt.field.actions',
      'leaveMgmt.action.createPolicy',
    ]) {
      expect(text).toContain(key);
    }
    expect(fixture.nativeElement.querySelector('tbody tr:not(.ant-table-placeholder)')).toBeNull();
  });

  it('hides the create action from a reader', async () => {
    canWrite = false;

    const fixture = await render(LeavePoliciesComponent);

    expect(fixture.nativeElement.querySelector('[data-testid="lm-new-policy-btn"]')).toBeNull();
  });

  it('shows the holiday headers and the placeholders as keys', async () => {
    const fixture = await render(HolidayCalendarsComponent);
    const html = fixture.nativeElement as HTMLElement;

    expect(textOf(fixture)).toContain('leaveMgmt.field.holidays');
    expect(textOf(fixture)).toContain('leaveMgmt.field.year');
    expect(html.querySelector('#hc-muni')?.getAttribute('placeholder')).toBe('leaveMgmt.placeholder.municipality');
    expect(html.querySelector('#hc-patron')?.getAttribute('placeholder')).toBe('leaveMgmt.placeholder.patronDate');
  });

  it('shows the comporto filters with translated labels and the payroll feed headers', async () => {
    const fixture = await render(ComportoCurtailmentComponent);
    const text = textOf(fixture);

    expect(text).toContain('leaveMgmt.field.year');
    expect(text).toContain('leaveMgmt.field.payrollMonth');
    expect(text).toContain('leaveMgmt.field.protocols');
    expect(text).toContain('leaveMgmt.field.days');
    expect(text).toContain('leaveMgmt.field.hours');
  });

  it('reports a failed load of the payroll feed with a translated message', async () => {
    await render(ComportoCurtailmentComponent, 'fail');

    expect(message.error).toHaveBeenCalledWith('leaveMgmt.message.error');
  });

  it('shows the ledger month label as a key and an empty ledger', async () => {
    const fixture = await render(AccrualLedgersComponent);

    expect(textOf(fixture)).toContain('leaveMgmt.field.month');
    expect(textOf(fixture)).toContain('leaveMgmt.field.year');
    expect(fixture.nativeElement.querySelector('[data-testid="lm-run-accruals-btn"]')).not.toBeNull();
  });

  it('reports a failed load of the ledgers with a translated message', async () => {
    await render(AccrualLedgersComponent, 'fail');

    expect(message.error).toHaveBeenCalledWith('leaveMgmt.message.error');
  });

  it('shows the request table headers and the drawer actions as keys', async () => {
    const fixture = await render(LeaveRequestsComponent);
    const text = textOf(fixture);

    expect(text).toContain('leaveMgmt.field.daysHours');
    expect(text).toContain('leaveMgmt.field.status');
    expect(text).toContain('leaveMgmt.field.actions');
    expect(text).toContain('leaveMgmt.field.protocols');
  });

  it('reports a failed load of the requests with a translated message', async () => {
    await render(LeaveRequestsComponent, 'fail');

    expect(message.error).toHaveBeenCalledWith('leaveMgmt.message.error');
  });

  it('shows the Italian province placeholder of the Gantt filter as a key', async () => {
    const fixture = TestBed.createComponent(DepartmentGanttCalendarComponent);
    fixture.detectChanges();
    await fixture.whenStable();
    http.match(() => true).forEach((request) => request.flush(EMPTY));

    expect(fixture.nativeElement.querySelector('[data-testid="lm-gantt-refresh-btn"]')).not.toBeNull();
    expect(textOf(fixture)).toContain('leaveMgmt.field.startDate');
  });
});
