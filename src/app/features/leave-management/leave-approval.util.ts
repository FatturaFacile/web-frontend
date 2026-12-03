import { HttpErrorResponse } from '@angular/common/http';
import { LeaveApprovalDecisionCode, LeaveApprovalStepRecord, LeaveRequestStatusCode } from '@core';

export type StepVisualStatus = 'finish' | 'process' | 'wait' | 'error';

/** Steps in chain order. */
export function sortedSteps(steps: readonly LeaveApprovalStepRecord[] | null | undefined): LeaveApprovalStepRecord[] {
  return [...(steps ?? [])].sort((a, b) => a.step_order - b.step_order);
}

/** Index of the step waiting for a decision, or -1 when none is (finished, rejected or no chain). */
export function currentStepIndex(steps: readonly LeaveApprovalStepRecord[]): number {
  return steps.findIndex((step) => step.decision === 'pending');
}

/** How a step is drawn: decided steps are done, a rejected one is an error, the first pending one is current. */
export function stepVisualStatus(step: LeaveApprovalStepRecord, index: number, current: number): StepVisualStatus {
  if (step.decision === 'approved') {
    return 'finish';
  }
  if (step.decision === 'rejected') {
    return 'error';
  }

  return step.decision === 'pending' && index === current ? 'process' : 'wait';
}

const DECISION_KEYS: Readonly<Record<LeaveApprovalDecisionCode, string>> = {
  pending: 'HCM_MD.DECISION_PENDING',
  approved: 'HCM_MD.DECISION_APPROVED',
  rejected: 'HCM_MD.DECISION_REJECTED',
  skipped: 'HCM_MD.DECISION_SKIPPED',
};

export function decisionKey(decision: LeaveApprovalDecisionCode): string {
  return DECISION_KEYS[decision];
}

export function approverKey(step: LeaveApprovalStepRecord): string {
  return step.approver_kind === 'line_manager'
    ? 'HCM_MD.APPROVER_LINE_MANAGER'
    : step.approver_kind === 'role'
      ? 'HCM_MD.APPROVER_ROLE'
      : 'HCM_MD.APPROVER_USER';
}

/** The request waits for decisions (the balance moves only on the final approval). */
export function isOpenForDecision(status: LeaveRequestStatusCode): boolean {
  return status === 'pending_approval' || status === 'in_approval';
}

/** Translation key of a status; `in_approval` is not in the leave dictionary of the module. */
export function leaveStatusKey(status: LeaveRequestStatusCode): string {
  return status === 'in_approval' ? 'HCM_MD.STATUS_IN_APPROVAL' : `leaveMgmt.status.${status}`;
}

const ERROR_KEYS: Readonly<Record<string, string>> = {
  not_current_approver: 'HCM360.ERR_NOT_CURRENT_APPROVER',
  own_request_approval: 'HCM360.ERR_OWN_REQUEST',
  no_open_approval_step: 'HCM360.ERR_NO_OPEN_STEP',
  invalid_state_transition: 'HCM360.ERR_INVALID_STATE',
  locked_by_workflow: 'HCM360.ERR_LOCKED_BY_WORKFLOW',
};

/** Translation key of the refusal code (`invalid_params[0].code` of the problem details) of a decision, if it is a known one. */
export function approvalErrorKey(err: unknown): string | null {
  if (!(err instanceof HttpErrorResponse)) {
    return null;
  }

  const body = err.error as { invalid_params?: { code?: string }[] } | null;
  const code = body?.invalid_params?.[0]?.code;

  return code ? (ERROR_KEYS[code] ?? null) : null;
}
