import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { NzMessageService } from 'ng-zorro-antd/message';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { PermissionsService } from '@core';
import { answerRequests, envelope, provideKeyTranslations } from '../hr/employee-detail/employee-360.testing';
import { LeaveManagementStore } from './leave-management.store';
import { LeaveRequestsComponent } from './leave-requests.component';

const step = (id: string, order: number, decision: string) => ({ id, step_order: order, label: null, approver_kind: 'line_manager', approver_role: null, approver_user_id: 'u1', decision, decided_by_user_id: null, on_behalf_of_user_id: null, comment: null, decided_at: null });

const requests = [
  { id: 'r1', request_number: 'LR-1', employee_id: 'e1', employee_name: 'Anna Rossi', country: 'CH', leave_type: 'AnnualVacation_Ferie_Ferien', start_date: '2026-12-21', end_date: '2026-12-23', requested_days: 3, requested_hours: 24, status: 'in_approval', is_locked: false, approval_steps: [step('s1', 1, 'approved'), step('s2', 2, 'pending')] },
  { id: 'r2', request_number: 'LR-2', employee_id: 'e2', employee_name: 'Luca Bianchi', country: 'IT', leave_type: 'UnpaidLeave', start_date: '2026-12-01', end_date: '2026-12-02', requested_days: 2, requested_hours: 16, status: 'pending_approval', is_locked: false, approval_steps: [] },
  { id: 'r3', request_number: 'LR-3', employee_id: 'e3', employee_name: 'Marta Verdi', country: 'IT', leave_type: 'UnpaidLeave', start_date: '2026-11-01', end_date: '2026-11-02', requested_days: 2, requested_hours: 16, status: 'approved', is_locked: false, approval_steps: [] },
];

describe('Leave requests with a multi-step approval chain', () => {
  let http: HttpTestingController;
  const message = { success: vi.fn(), error: vi.fn(), info: vi.fn() };

  beforeEach(() => {
    vi.clearAllMocks();
    TestBed.resetTestingModule();
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        provideRouter([]),
        ...provideKeyTranslations(),
        LeaveManagementStore,
        { provide: NzMessageService, useValue: message },
        { provide: PermissionsService, useValue: { canAccess: () => true, canWrite: () => true } },
      ],
    });
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => document.body.querySelectorAll('.cdk-overlay-container').forEach((node) => (node.innerHTML = '')));

  async function render(): Promise<ComponentFixture<LeaveRequestsComponent>> {
    const fixture = TestBed.createComponent(LeaveRequestsComponent);

    fixture.detectChanges();
    await fixture.whenStable();
    answerRequests(http, { '/leave-management/requests': envelope(requests) });
    await fixture.whenStable();
    fixture.detectChanges();

    return fixture;
  }

  it('shows the in approval status, which the leave dictionary does not have, from the master data keys', async () => {
    const fixture = await render();
    const text = (fixture.nativeElement as HTMLElement).textContent ?? '';

    expect(text).toContain('HCM_MD.STATUS_IN_APPROVAL');
    expect(text).toContain('leaveMgmt.status.pending_approval');
    expect(text).toContain('leaveMgmt.status.approved');
  });

  it('lets a manager approve or reject a request that is in approval, as for one that is pending', async () => {
    const fixture = await render();
    const rows = [...(fixture.nativeElement as HTMLElement).querySelectorAll('tbody tr')];
    const actions = rows.map((row) => row.textContent ?? '');

    expect(actions[0]).toContain('leaveMgmt.action.approve');
    expect(actions[0]).toContain('leaveMgmt.action.reject');
    expect(actions[0]).toContain('leaveMgmt.action.cancel');
    expect(actions[1]).toContain('leaveMgmt.action.approve');
    expect(actions[2]).not.toContain('leaveMgmt.action.approve');
  });

  it('offers the approval progress only for a request that has a chain, and opens it in a drawer', async () => {
    const fixture = await render();
    const buttons = (fixture.nativeElement as HTMLElement).querySelectorAll('[data-testid="lm-approval-progress-btn"]');

    expect(buttons).toHaveLength(1);

    (buttons[0] as HTMLButtonElement).click();
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();

    expect(document.body.querySelector('app-leave-approval-panel')).not.toBeNull();
    expect(document.body.querySelectorAll('[data-testid="step-decision"]')).toHaveLength(2);
    expect(document.body.querySelector('[data-testid="decision-form"]')).not.toBeNull();
  });

  it('reloads the list and closes the drawer after a decision', async () => {
    const fixture = await render();
    const internals = fixture.componentInstance as unknown as { progressRow: { (): unknown; set(row: unknown): void }; onDecided(): void };

    internals.progressRow.set(requests[0]);
    internals.onDecided();

    expect(internals.progressRow()).toBeNull();
    await fixture.whenStable();
    expect(http.match((r) => r.url.includes('/leave-management/requests')).length).toBe(1);
  });
});
