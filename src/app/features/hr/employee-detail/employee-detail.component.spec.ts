import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { ActivatedRoute, convertToParamMap, provideRouter, Router } from '@angular/router';
import { BehaviorSubject, of } from 'rxjs';
import { AuthStore, PermissionsService } from '@core';
import { NzMessageService } from 'ng-zorro-antd/message';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { renderPageWithEmptyBackend } from '../../../../testing/component-smoke';
import { EmployeeDetailComponent } from './employee-detail.component';
import { Employee360Store } from './employee-360.store';
import { answerRequests, envelope, provideKeyTranslations } from './employee-360.testing';

const employee = {
  id: 'e1',
  first_name: 'Mario',
  last_name: 'Rossi',
  full_name: 'Mario Rossi',
  employee_number: 'EMP-1',
  work_email: 'mario@example.test',
  employment_status: 'suspended',
  employment_type: 'full_time',
  hire_date: '2024-01-15',
  status_period: { started_on: '2026-11-02', ends_on: null, reason: 'Investigation', previous_status: 'active' },
};

describe('EmployeeDetailComponent', () => {
  it('renders its template against an empty backend and answers every request', async () => {
    const { fixture, requests } = await renderPageWithEmptyBackend(EmployeeDetailComponent, {});

    expect(fixture.nativeElement).toBeInstanceOf(HTMLElement);
    expect(requests.every((request) => request.startsWith('GET ') || request.startsWith('POST '))).toBe(true);
  });
});

describe('EmployeeDetailComponent tabs', () => {
  let http: HttpTestingController;
  let queryParams: BehaviorSubject<ReturnType<typeof convertToParamMap>>;
  let navigate: ReturnType<typeof vi.fn>;

  const settle = () => new Promise<void>((resolve) => setTimeout(resolve, 0));

  beforeEach(() => {
    queryParams = new BehaviorSubject(convertToParamMap({}));
    TestBed.resetTestingModule();
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        provideRouter([]),
        ...provideKeyTranslations(),
        { provide: ActivatedRoute, useValue: { paramMap: of(convertToParamMap({ id: 'e1' })), queryParamMap: queryParams } },
        { provide: NzMessageService, useValue: { success: vi.fn(), error: vi.fn() } },
        { provide: PermissionsService, useValue: { canWrite: () => false, canRead: () => false } },
        { provide: AuthStore, useValue: { activeRole: () => 'admin', activeTenantId: () => 'tenant-1' } },
      ],
    });
    http = TestBed.inject(HttpTestingController);
    navigate = vi.spyOn(TestBed.inject(Router), 'navigate').mockResolvedValue(true);
  });

  afterEach(() => document.body.querySelectorAll('.cdk-overlay-container').forEach((node) => (node.innerHTML = '')));

  async function render(answers: Record<string, unknown> = { '/hr/employees/e1': envelope(employee) }): Promise<{ fixture: ComponentFixture<EmployeeDetailComponent>; requested: string[] }> {
    const fixture = TestBed.createComponent(EmployeeDetailComponent);
    const requested: string[] = [];

    fixture.detectChanges();
    await settle();
    requested.push(...answerRequests(http, answers));
    await settle();
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();
    await settle();
    requested.push(...answerRequests(http, answers));
    fixture.detectChanges();

    return { fixture, requested };
  }

  const has = (fixture: ComponentFixture<unknown>, selector: string): boolean => (fixture.nativeElement as HTMLElement).querySelector(selector) !== null;

  it('shows the file header with the period status and the five tabs', async () => {
    const { fixture } = await render();
    const el = fixture.nativeElement as HTMLElement;
    const titles = [...el.querySelectorAll('.ant-tabs-tab')].map((tab) => tab.textContent?.trim());

    expect(titles).toEqual(['HCM360.TAB_PROFILE', 'HCM360.TAB_CONTRACTS', 'HCM360.TAB_ATTENDANCE', 'HCM360.TAB_SAFETY', 'HCM360.TAB_DOCUMENTS', 'dmsDossier.tab']);
    expect(el.textContent).toContain('EMP-1');
    expect(el.querySelector('[data-testid="period-status-tag"]')?.textContent).toContain('HCM_MD.STATUS_SUSPENDED');
  });

  it('opens on the profile tab and loads nothing of the other tabs', async () => {
    const { fixture, requested } = await render();

    expect(has(fixture, 'app-employee-profile-tab')).toBe(true);
    expect(has(fixture, 'app-employee-attendance-tab')).toBe(false);
    expect(has(fixture, 'app-employee-safety-tab')).toBe(false);
    expect(has(fixture, 'app-employee-documents')).toBe(false);
    expect(requested.some((url) => url.includes('/emergency-contacts'))).toBe(true);
    expect(requested.some((url) => url.includes('/hse/') || url.includes('/time-bank/') || url.includes('/leave-balances'))).toBe(false);
  });

  it('opens the tab named in the query string and loads only its data', async () => {
    queryParams.next(convertToParamMap({ tab: 'attendance' }));

    const { fixture, requested } = await render();

    expect(has(fixture, 'app-employee-attendance-tab')).toBe(true);
    expect(has(fixture, 'app-employee-profile-tab')).toBe(false);
    expect(requested.some((url) => url.includes('/time-bank/balance'))).toBe(true);
    expect(requested.some((url) => url.includes('/emergency-contacts'))).toBe(false);
  });

  it('falls back to the profile for an unknown tab in the query string', async () => {
    queryParams.next(convertToParamMap({ tab: 'nonsense' }));

    const { fixture } = await render();

    expect(has(fixture, 'app-employee-profile-tab')).toBe(true);
  });

  it('keeps the chosen tab in the address without adding a history entry', async () => {
    const { fixture } = await render();
    const internals = fixture.componentInstance as unknown as { selectTab(index: number): void };

    internals.selectTab(3);

    expect(navigate).toHaveBeenCalledWith([], expect.objectContaining({ queryParams: { tab: 'safety' }, queryParamsHandling: 'merge', replaceUrl: true }));

    navigate.mockClear();
    internals.selectTab(0);
    expect(navigate).not.toHaveBeenCalled();
  });

  it('starts every section from nothing for the employee it shows', async () => {
    const { fixture } = await render();

    expect(fixture.debugElement.injector.get(Employee360Store).employeeId()).toBe('e1');
  });

  it('shows no tab when the employee cannot be loaded', async () => {
    const { fixture } = await render({ '/hr/employees/e1': { status: 404 } });

    expect(has(fixture, 'nz-tabs')).toBe(false);
  });
});
