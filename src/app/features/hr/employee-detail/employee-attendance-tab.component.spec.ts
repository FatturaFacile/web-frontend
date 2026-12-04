import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { environment } from '@env';
import { AuthStore, EmployeeResource, PermissionsService } from '@core';
import { NzMessageService } from 'ng-zorro-antd/message';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { EmployeeAttendanceTabComponent } from './employee-attendance-tab.component';
import { Employee360Store } from './employee-360.store';
import { answerRequests, envelope, provideKeyTranslations } from './employee-360.testing';

const API = environment.apiBaseUrl;

const employee = { id: 'e1', user_id: 'u1', full_name: 'Mario Rossi' } as EmployeeResource;

const routes = {
  '/hr/leave-balances': { data: [{ id: 'b1', employee_id: 'e1', leave_type_id: 't1', fiscal_year: 2026, entitlement_hours: '200.00', carryover_hours: '8.00', accrued_hours: '150.00', used_hours: '40.00', pending_hours: '8.00', available_hours: '110.00' }], meta: {} },
  '/hr/leave-types': { data: [{ id: 't1', name: 'Annual vacation' }], meta: {} },
  '/leave-management/requests': envelope([
    {
      id: 'r1',
      request_number: 'LR-1',
      leave_type: 'AnnualVacation_Ferie_Ferien',
      start_date: '2026-12-21',
      end_date: '2026-12-23',
      status: 'in_approval',
      is_locked: false,
      approval_steps: [
        { id: 's1', step_order: 1, label: null, approver_kind: 'line_manager', approver_role: null, approver_user_id: 'u9', decision: 'approved', decided_by_user_id: 'u9', on_behalf_of_user_id: null, comment: 'Fine by me', decided_at: '2026-11-06T10:00:00+00:00' },
        { id: 's2', step_order: 2, label: 'HR', approver_kind: 'role', approver_role: 'hr', approver_user_id: null, decision: 'pending', decided_by_user_id: null, on_behalf_of_user_id: null, comment: null, decided_at: null },
      ],
    },
    { id: 'r2', request_number: 'LR-2', leave_type: 'UnpaidLeave', start_date: '2026-10-01', end_date: '2026-10-02', status: 'approved', approval_steps: [] },
  ]),
  '/hr/time-bank/balance': envelope({ employee_id: 'u1', balance_minutes: 135, ledger_minutes: 135, expired_minutes: 0, expiring: [], cap_minutes: null, expiry_months: 1 }),
  '/hr/time-bank/ledger': envelope([{ id: 'l1', employee_id: 'u1', entry_type: 'opening', minutes: 135, hours: 2.25, effective_date: '2026-11-01', expires_on: null, source_key: null, capped_minutes: 0, reason: 'Start', actor_id: 'a', actor_name: 'Admin', created_at: '2026-11-01T00:00:00+00:00' }]),
  '/hr/time/events': { data: [{ id: 'ev1', employee_id: 'u1', occurred_at: '2026-11-30T08:00:00+00:00', event_type: 'In', source: 'web', note: null, work_location: 'remote', work_location_note: 'Home office' }, { id: 'ev2', employee_id: 'u1', occurred_at: '2026-11-30T17:00:00+00:00', event_type: 'Out', source: 'web', note: null, work_location: null }], meta: {} },
};

describe('EmployeeAttendanceTabComponent', () => {
  let http: HttpTestingController;
  let message: { success: ReturnType<typeof vi.fn>; error: ReturnType<typeof vi.fn> };
  let role: string;
  let canWrite: boolean;

  const settle = () => new Promise<void>((resolve) => setTimeout(resolve, 0));

  beforeEach(() => {
    message = { success: vi.fn(), error: vi.fn() };
    role = 'admin';
    canWrite = true;
    TestBed.resetTestingModule();
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        ...provideKeyTranslations(),
        Employee360Store,
        { provide: NzMessageService, useValue: message },
        { provide: AuthStore, useValue: { activeRole: () => role } },
        { provide: PermissionsService, useValue: { canWrite: () => canWrite } },
      ],
    });
    http = TestBed.inject(HttpTestingController);
    TestBed.inject(Employee360Store).reset('e1');
  });

  afterEach(() => {
    http.verify();
    document.body.querySelectorAll('.cdk-overlay-container').forEach((node) => (node.innerHTML = ''));
  });

  async function render(answers: Record<string, unknown> = routes): Promise<ComponentFixture<EmployeeAttendanceTabComponent>> {
    const fixture = TestBed.createComponent(EmployeeAttendanceTabComponent);

    fixture.componentRef.setInput('employee', employee);
    fixture.detectChanges();
    await settle();
    answerRequests(http, answers);
    await settle();
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();

    return fixture;
  }

  const rows = (fixture: ComponentFixture<unknown>, id: string): HTMLElement[] => [...(fixture.nativeElement as HTMLElement).querySelectorAll<HTMLElement>(`[data-testid="${id}"]`)];

  it('loads balances, requests, the time bank and the events of the time tracking user', async () => {
    const requested: string[] = [];

    const fixture = TestBed.createComponent(EmployeeAttendanceTabComponent);

    fixture.componentRef.setInput('employee', employee);
    fixture.detectChanges();
    await settle();
    requested.push(...answerRequests(http, routes));

    expect(requested.some((url) => url.includes('/hr/leave-balances') && url.includes('employee_id=e1'))).toBe(true);
    expect(requested.some((url) => url.includes('/leave-management/requests') && url.includes('employee_id=e1'))).toBe(true);
    expect(requested.some((url) => url.includes('/hr/time-bank/balance') && url.includes('employee_id=u1'))).toBe(true);
    expect(requested.some((url) => url.includes('/hr/time/events') && url.includes('employee_id=u1'))).toBe(true);
  });

  it('shows the leave balances with the name of the leave type', async () => {
    const fixture = await render();
    const balance = rows(fixture, 'balance-row');

    expect(balance).toHaveLength(1);
    expect(balance[0].textContent).toContain('Annual vacation');
    expect(balance[0].textContent).toContain('110.00');
  });

  it('shows the approval progress of a request in several steps and none for a single step flow', async () => {
    const fixture = await render();
    const requests = rows(fixture, 'request-row');

    expect(requests).toHaveLength(2);
    expect(requests[0].textContent).toContain('HCM_MD.STATUS_IN_APPROVAL');
    expect(requests[0].querySelectorAll('[data-testid="step-decision"]')).toHaveLength(2);
    expect(requests[0].textContent).toContain('HCM_MD.DECISION_APPROVED');
    expect(requests[0].textContent).toContain('HCM_MD.DECISION_PENDING');
    expect(requests[0].textContent).toContain('Fine by me');
    expect(requests[1].textContent).toContain('HCM360.APPROVAL_NO_STEPS');
    expect(requests[1].textContent).toContain('leaveMgmt.status.approved');
  });

  it('shows the latest clock events with their work location tags', async () => {
    const fixture = await render();
    const events = rows(fixture, 'event-row');

    expect(events).toHaveLength(2);
    expect(events[0].textContent).toContain('HCM_MD.WORK_LOCATION_REMOTE');
    expect(events[0].textContent).toContain('Home office');
    expect(events[1].textContent).toContain('HCM_MD.WORK_LOCATION_UNSPECIFIED');
  });

  it('shows the time bank and lets an administrator adjust it', async () => {
    const fixture = await render();
    const internals = fixture.componentInstance as unknown as { adjust(event: unknown): Promise<void> };

    expect((fixture.nativeElement as HTMLElement).textContent).toContain('HCM_MD.TIME_BANK_BALANCE');
    expect(rows(fixture, 'ledger-row')).toHaveLength(1);
    expect(rows(fixture, 'open-adjust')).toHaveLength(1);

    const adjusted = internals.adjust({ minutes: -30, date: null, reason: 'Correction' });
    const request = http.expectOne({ method: 'POST', url: `${API}/hr/time-bank/adjustments` });

    expect(request.request.body).toEqual({ employee_id: 'u1', minutes: -30, date: null, reason: 'Correction' });
    request.flush(envelope({ id: 'l2' }));
    await settle();
    answerRequests(http, routes);
    await adjusted;

    expect(message.success).toHaveBeenCalledWith('HCM360.TB_ADJUST_DONE');
  });

  it('reports what an overtime conversion credited and what the cap left out', async () => {
    const fixture = await render();
    const internals = fixture.componentInstance as unknown as { convert(month: string): Promise<void> };
    const converted = internals.convert('2026-11');

    http.expectOne({ method: 'POST', url: `${API}/hr/time-bank/conversions` }).flush(envelope({ month: '2026-11', credited_minutes: 90, capped_minutes: 15, entries: [] }));
    await settle();
    answerRequests(http, routes);
    await converted;

    expect(message.success).toHaveBeenCalledWith('HCM360.TB_CONVERT_DONE|credited=90,capped=15');
  });

  it('reports a refused adjustment (closed period) and keeps the form', async () => {
    const fixture = await render();
    const internals = fixture.componentInstance as unknown as { adjust(event: unknown): Promise<void> };
    const adjusted = internals.adjust({ minutes: 10, date: null, reason: 'Late' });

    http.expectOne({ method: 'POST', url: `${API}/hr/time-bank/adjustments` }).flush({ detail: 'The period is closed.' }, { status: 409, statusText: 'Conflict' });
    await adjusted;

    expect(message.error).toHaveBeenCalledWith('The period is closed.');
    expect(message.success).not.toHaveBeenCalled();
  });

  it('keeps the time bank read only for anybody but an owner or an administrator', async () => {
    role = 'hr';

    const fixture = await render();

    expect(rows(fixture, 'open-adjust')).toHaveLength(0);
    expect(rows(fixture, 'read-only')).toHaveLength(1);
  });

  it('falls back to the employee id when the API does not expose the linked user', async () => {
    const fixture = TestBed.createComponent(EmployeeAttendanceTabComponent);

    fixture.componentRef.setInput('employee', { id: 'e7' } as EmployeeResource);
    fixture.detectChanges();
    await settle();
    const requested = answerRequests(http, routes);

    expect(requested.some((url) => url.includes('/hr/time-bank/balance') && url.includes('employee_id=e7'))).toBe(true);
  });

  it('explains the sections the user cannot read and keeps the others', async () => {
    const fixture = await render({
      ...routes,
      '/hr/time-bank/balance': { status: 403 },
      '/hr/time-bank/ledger': { status: 403 },
      '/leave-management/requests': { status: 403 },
    });

    expect(rows(fixture, 'section-error').length).toBe(2);
    expect(rows(fixture, 'balance-row')).toHaveLength(1);
    expect(rows(fixture, 'event-row')).toHaveLength(2);
  });

  it('opens the approval panel of a request', async () => {
    const fixture = await render();
    const open = rows(fixture, 'open-approval');

    expect(open).toHaveLength(1);
    open[0].click();
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();

    expect(document.body.querySelector('app-leave-approval-panel')).not.toBeNull();
    expect(document.body.querySelector('[data-testid="decision-form"]')).not.toBeNull();
  });
});
