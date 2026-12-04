import { HttpErrorResponse } from '@angular/common/http';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { LeaveApprovalStepRecord, Mod074LeaveRequestRecord } from '@core';
import { NzMessageService } from 'ng-zorro-antd/message';
import { of, throwError } from 'rxjs';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { envelope, provideKeyTranslations } from '../hr/employee-detail/employee-360.testing';
import { LeaveApprovalApiService } from './leave-approval-api.service';
import { LeaveApprovalPanelComponent } from './leave-approval-panel.component';
import { LeaveApprovalProgressComponent } from './leave-approval-progress.component';

const steps: LeaveApprovalStepRecord[] = [
  { id: 's1', step_order: 1, label: null, approver_kind: 'line_manager', approver_role: null, approver_user_id: 'u9', decision: 'approved', decided_by_user_id: 'u9', on_behalf_of_user_id: 'u3', comment: 'Fine by me', decided_at: '2026-11-06T10:00:00+00:00' },
  { id: 's2', step_order: 2, label: 'HR', approver_kind: 'role', approver_role: 'hr', approver_user_id: null, decision: 'pending', decided_by_user_id: null, on_behalf_of_user_id: null, comment: null, decided_at: null },
  { id: 's3', step_order: 3, label: null, approver_kind: 'user', approver_role: null, approver_user_id: 'u5', decision: 'pending', decided_by_user_id: null, on_behalf_of_user_id: null, comment: null, decided_at: null },
];

const request = (patch: Partial<Mod074LeaveRequestRecord> = {}): Mod074LeaveRequestRecord =>
  ({ id: 'r1', status: 'in_approval', is_locked: false, approval_steps: steps, ...patch }) as Mod074LeaveRequestRecord;

describe('LeaveApprovalProgressComponent', () => {
  beforeEach(() => {
    TestBed.resetTestingModule();
    TestBed.configureTestingModule({ providers: [...provideKeyTranslations()] });
  });

  async function render(inputs: Record<string, unknown>): Promise<HTMLElement> {
    const fixture = TestBed.createComponent(LeaveApprovalProgressComponent);

    for (const [name, value] of Object.entries(inputs)) {
      fixture.componentRef.setInput(name, value);
    }

    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();

    return fixture.nativeElement as HTMLElement;
  }

  it('draws one step per approver with the decision, the comment and the substitute', async () => {
    const el = await render({ approvalSteps: steps });
    const decisions = [...el.querySelectorAll('[data-testid="step-decision"]')].map((node) => node.textContent?.trim());
    const titles = [...el.querySelectorAll('[data-testid="step-title"]')].map((node) => node.textContent?.replace(/\s+/g, ' ').trim());

    expect(decisions).toEqual(['HCM_MD.DECISION_APPROVED', 'HCM_MD.DECISION_PENDING', 'HCM_MD.DECISION_PENDING']);
    expect(titles[0]).toBe('HCM_MD.APPROVAL_STEP|n=1');
    expect(titles[1]).toBe('HR');
    expect(el.querySelector('[data-testid="step-comment"]')?.textContent).toBe('Fine by me');
    expect(el.querySelector('[data-testid="step-on-behalf"]')?.textContent).toContain('HCM_MD.ON_BEHALF_OF');
    expect(el.textContent).toContain('HCM_MD.APPROVER_LINE_MANAGER');
    expect(el.textContent).toContain('HCM_MD.APPROVER_ROLE: hr');
  });

  it('marks the first pending step as the current one', async () => {
    const el = await render({ approvalSteps: steps });
    const items = [...el.querySelectorAll('.ant-steps-item')];

    expect(items[0].className).toContain('ant-steps-item-finish');
    expect(items[1].className).toContain('ant-steps-item-process');
    expect(items[2].className).toContain('ant-steps-item-wait');
  });

  it('draws a rejection as an error and the skipped steps after it as waiting', async () => {
    const el = await render({ approvalSteps: [{ ...steps[0], decision: 'rejected' }, { ...steps[1], decision: 'skipped' }] });
    const items = [...el.querySelectorAll('.ant-steps-item')];

    expect(items[0].className).toContain('ant-steps-item-error');
    expect(items[1].className).toContain('ant-steps-item-wait');
  });

  it('puts the steps in chain order and draws nothing without a chain', async () => {
    const ordered = await render({ approvalSteps: [steps[2], steps[0], steps[1]] });

    expect(ordered.querySelector('[data-testid="step-title"]')?.textContent).toContain('HCM_MD.APPROVAL_STEP|n=1');

    for (const none of [[], null, undefined]) {
      expect((await render({ approvalSteps: none })).querySelector('[data-testid="approval-steps"]')).toBeNull();
    }
  });
});

describe('LeaveApprovalPanelComponent', () => {
  let api: { decide: ReturnType<typeof vi.fn>; createDelegation: ReturnType<typeof vi.fn> };
  let message: { success: ReturnType<typeof vi.fn>; error: ReturnType<typeof vi.fn> };

  beforeEach(() => {
    api = { decide: vi.fn(() => of(envelope(request({ status: 'approved' })))), createDelegation: vi.fn(() => of(envelope({ id: 'dl1' }))) };
    message = { success: vi.fn(), error: vi.fn() };
    TestBed.resetTestingModule();
    TestBed.configureTestingModule({
      providers: [...provideKeyTranslations(), { provide: LeaveApprovalApiService, useValue: api }, { provide: NzMessageService, useValue: message }],
    });
  });

  async function render(inputs: Record<string, unknown>): Promise<ComponentFixture<LeaveApprovalPanelComponent>> {
    const fixture = TestBed.createComponent(LeaveApprovalPanelComponent);

    fixture.componentRef.setInput('request', request());

    for (const [name, value] of Object.entries(inputs)) {
      fixture.componentRef.setInput(name, value);
    }

    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();

    return fixture;
  }

  const q = (fixture: ComponentFixture<unknown>, id: string): HTMLElement | null => (fixture.nativeElement as HTMLElement).querySelector(`[data-testid="${id}"]`);
  interface Internals {
    decisionForm: { patchValue(value: Record<string, unknown>): void };
    delegationForm: { patchValue(value: Record<string, unknown>): void; invalid: boolean };
    decide(decision: 'approve' | 'reject'): void;
    delegate(): void;
  }

  it('shows the progress and no action to somebody who cannot act', async () => {
    const fixture = await render({ canAct: false });

    expect(q(fixture, 'approval-steps')).not.toBeNull();
    expect(q(fixture, 'decision-form')).toBeNull();
    expect(q(fixture, 'delegation-form')).toBeNull();
  });

  it('says there is no chain for a single step request and offers no decision', async () => {
    const fixture = await render({ canAct: true, request: request({ approval_steps: [], status: 'pending_approval' }) });

    expect(q(fixture, 'no-steps')?.textContent).toContain('HCM360.APPROVAL_NO_STEPS');
    expect(q(fixture, 'decision-form')).toBeNull();
  });

  it('offers the decision while a step waits, and not on a decided, locked or finished request', async () => {
    expect(q(await render({ canAct: true }), 'decision-form')).not.toBeNull();
    expect(q(await render({ canAct: true, request: request({ is_locked: true }) }), 'decision-form')).toBeNull();
    expect(q(await render({ canAct: true, request: request({ status: 'approved' }) }), 'decision-form')).toBeNull();
    expect(q(await render({ canAct: true, request: request({ approval_steps: steps.map((s) => ({ ...s, decision: 'approved' as const })) }) }), 'decision-form')).toBeNull();
  });

  it('approves the current step, reports it and emits the request as the server has it', async () => {
    const fixture = await render({ canAct: true });
    const decided = vi.fn();

    fixture.componentInstance.decided.subscribe(decided);
    (fixture.componentInstance as unknown as Internals).decide('approve');

    expect(api.decide).toHaveBeenCalledWith('r1', 'approve', null);
    expect(message.success).toHaveBeenCalledWith('HCM360.DECISION_APPROVED_DONE');
    expect(decided).toHaveBeenCalledTimes(1);
    expect(decided.mock.calls[0][0].status).toBe('approved');
  });

  it('does not reject without a comment and sends the trimmed comment when there is one', async () => {
    const fixture = await render({ canAct: true });
    const internals = fixture.componentInstance as unknown as Internals;

    internals.decide('reject');
    fixture.detectChanges();
    expect(api.decide).not.toHaveBeenCalled();

    internals.decisionForm.patchValue({ comment: '  Too many absent  ' });
    internals.decide('reject');

    expect(api.decide).toHaveBeenCalledWith('r1', 'reject', 'Too many absent');
    expect(message.success).toHaveBeenCalledWith('HCM360.DECISION_REJECTED_DONE');
  });

  it('explains why a decision was refused', async () => {
    api.decide.mockReturnValueOnce(throwError(() => new HttpErrorResponse({ status: 403, error: { invalid_params: [{ code: 'not_current_approver' }] } })));

    const fixture = await render({ canAct: true });
    const decided = vi.fn();

    fixture.componentInstance.decided.subscribe(decided);
    (fixture.componentInstance as unknown as Internals).decide('approve');

    expect(message.error).toHaveBeenCalledWith('HCM360.ERR_NOT_CURRENT_APPROVER');
    expect(decided).not.toHaveBeenCalled();

    api.decide.mockReturnValueOnce(throwError(() => new HttpErrorResponse({ status: 500 })));
    (fixture.componentInstance as unknown as Internals).decide('approve');

    expect(message.error).toHaveBeenLastCalledWith('leaveMgmt.message.error');
  });

  it('delegates the approvals to a substitute for a period', async () => {
    const fixture = await render({ canAct: true });
    const internals = fixture.componentInstance as unknown as Internals;

    internals.delegate();
    expect(api.createDelegation).not.toHaveBeenCalled();

    internals.delegationForm.patchValue({ delegate_user_id: 'not-a-uuid', valid_from: '2026-12-01', valid_to: '2026-12-15' });
    expect(internals.delegationForm.invalid).toBe(true);

    internals.delegationForm.patchValue({ delegate_user_id: '0b6f2f3a-5c1e-4c8e-9f0a-1a2b3c4d5e6f', valid_from: '2026-12-15', valid_to: '2026-12-01' });
    expect(internals.delegationForm.invalid).toBe(true);

    internals.delegationForm.patchValue({ valid_from: '2026-12-01', valid_to: '2026-12-15', reason: ' Holiday ' });
    expect(internals.delegationForm.invalid).toBe(false);
    internals.delegate();

    expect(api.createDelegation).toHaveBeenCalledWith({
      delegate_user_id: '0b6f2f3a-5c1e-4c8e-9f0a-1a2b3c4d5e6f',
      valid_from: '2026-12-01',
      valid_to: '2026-12-15',
      reason: 'Holiday',
    });
    expect(message.success).toHaveBeenCalledWith('HCM360.DELEGATE_DONE');
  });
});
