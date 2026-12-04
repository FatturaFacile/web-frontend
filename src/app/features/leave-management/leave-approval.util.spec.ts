import { HttpErrorResponse } from '@angular/common/http';
import { LeaveApprovalStepRecord } from '@core';
import { describe, expect, it } from 'vitest';
import {
  approvalErrorKey,
  approverKey,
  currentStepIndex,
  decisionKey,
  isOpenForDecision,
  leaveStatusKey,
  sortedSteps,
  stepVisualStatus,
} from './leave-approval.util';

const step = (order: number, decision: LeaveApprovalStepRecord['decision'], kind: LeaveApprovalStepRecord['approver_kind'] = 'line_manager'): LeaveApprovalStepRecord => ({
  id: `s${order}`,
  step_order: order,
  label: null,
  approver_kind: kind,
  approver_role: kind === 'role' ? 'hr' : null,
  approver_user_id: null,
  decision,
  decided_by_user_id: null,
  on_behalf_of_user_id: null,
  comment: null,
  decided_at: null,
});

describe('leave approval util', () => {
  it('orders the steps of the chain and tolerates no chain', () => {
    expect(sortedSteps([step(2, 'pending'), step(1, 'approved')]).map((s) => s.step_order)).toEqual([1, 2]);
    expect(sortedSteps(undefined)).toEqual([]);
    expect(sortedSteps(null)).toEqual([]);
  });

  it('finds the step that waits for a decision', () => {
    expect(currentStepIndex([step(1, 'approved'), step(2, 'pending'), step(3, 'pending')])).toBe(1);
    expect(currentStepIndex([step(1, 'approved'), step(2, 'approved')])).toBe(-1);
    expect(currentStepIndex([step(1, 'rejected'), step(2, 'skipped')])).toBe(-1);
  });

  it('draws decided steps as done, a rejection as an error and only the first pending step as current', () => {
    const steps = [step(1, 'approved'), step(2, 'pending'), step(3, 'pending'), step(4, 'skipped')];
    const current = currentStepIndex(steps);

    expect(steps.map((s, index) => stepVisualStatus(s, index, current))).toEqual(['finish', 'process', 'wait', 'wait']);
    expect(stepVisualStatus(step(1, 'rejected'), 0, -1)).toBe('error');
  });

  it('maps decisions, approvers and statuses to dictionary keys', () => {
    expect(decisionKey('skipped')).toBe('HCM_MD.DECISION_SKIPPED');
    expect(approverKey(step(1, 'pending', 'line_manager'))).toBe('HCM_MD.APPROVER_LINE_MANAGER');
    expect(approverKey(step(1, 'pending', 'role'))).toBe('HCM_MD.APPROVER_ROLE');
    expect(approverKey(step(1, 'pending', 'user'))).toBe('HCM_MD.APPROVER_USER');
    expect(leaveStatusKey('in_approval')).toBe('HCM_MD.STATUS_IN_APPROVAL');
    expect(leaveStatusKey('pending_approval')).toBe('leaveMgmt.status.pending_approval');
  });

  it('treats pending and in approval requests alike', () => {
    expect(isOpenForDecision('pending_approval')).toBe(true);
    expect(isOpenForDecision('in_approval')).toBe(true);
    expect(isOpenForDecision('approved')).toBe(false);
    expect(isOpenForDecision('rejected')).toBe(false);
  });

  it.each([
    ['not_current_approver', 'HCM360.ERR_NOT_CURRENT_APPROVER'],
    ['own_request_approval', 'HCM360.ERR_OWN_REQUEST'],
    ['no_open_approval_step', 'HCM360.ERR_NO_OPEN_STEP'],
    ['invalid_state_transition', 'HCM360.ERR_INVALID_STATE'],
    ['locked_by_workflow', 'HCM360.ERR_LOCKED_BY_WORKFLOW'],
  ])('translates the refusal code %s', (code, key) => {
    expect(approvalErrorKey(new HttpErrorResponse({ status: 403, error: { invalid_params: [{ code }] } }))).toBe(key);
  });

  it('knows nothing about an unknown code or another kind of error', () => {
    expect(approvalErrorKey(new HttpErrorResponse({ status: 409, error: { invalid_params: [{ code: 'other' }] } }))).toBeNull();
    expect(approvalErrorKey(new HttpErrorResponse({ status: 500, error: null }))).toBeNull();
    expect(approvalErrorKey(new Error('x'))).toBeNull();
  });
});
