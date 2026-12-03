import { HttpClient } from '@angular/common/http';
import { inject, Service } from '@angular/core';
import { environment } from '@env';
import { Observable } from 'rxjs';
import { ApiResponse, LeaveApprovalStepRecord, Mod074LeaveRequestRecord } from '@core';

export type LeaveApprovalDecision = 'approve' | 'reject';

export interface LeaveApprovalDelegationPayload {
  /** Only HR/admin may delegate for somebody else; omitted = the caller. */
  delegator_user_id?: string | null;
  delegate_user_id: string;
  valid_from: string;
  valid_to: string;
  reason?: string | null;
}

export interface LeaveApprovalDelegation {
  id: string;
  delegator_user_id: string;
  delegate_user_id: string;
  valid_from: string;
  valid_to: string;
  reason: string | null;
  revoked_at: string | null;
  is_active: boolean;
}

/** Multi-step approval of leave requests under `/api/v1/leave-management` (chain steps, decisions, delegations). */
@Service()
export class LeaveApprovalApiService {
  private readonly http = inject(HttpClient);
  private readonly base = `${environment.apiBaseUrl}/leave-management`;

  /** Steps of the chain of a request: HR/admin, an approver of the request or the requester. */
  steps(requestId: string): Observable<ApiResponse<LeaveApprovalStepRecord[]>> {
    return this.http.get<ApiResponse<LeaveApprovalStepRecord[]>>(`${this.base}/requests/${requestId}/approval-steps`);
  }

  /** Decision of the approver of the current step (or the active substitute); `comment` is mandatory to reject. */
  decide(requestId: string, decision: LeaveApprovalDecision, comment: string | null): Observable<ApiResponse<Mod074LeaveRequestRecord>> {
    return this.http.post<ApiResponse<Mod074LeaveRequestRecord>>(`${this.base}/requests/${requestId}/decisions`, { decision, comment });
  }

  delegations(): Observable<ApiResponse<LeaveApprovalDelegation[]>> {
    return this.http.get<ApiResponse<LeaveApprovalDelegation[]>>(`${this.base}/approval-delegations`);
  }

  createDelegation(payload: LeaveApprovalDelegationPayload): Observable<ApiResponse<LeaveApprovalDelegation>> {
    return this.http.post<ApiResponse<LeaveApprovalDelegation>>(`${this.base}/approval-delegations`, payload);
  }

  revokeDelegation(id: string): Observable<void> {
    return this.http.delete<void>(`${this.base}/approval-delegations/${id}`);
  }
}
