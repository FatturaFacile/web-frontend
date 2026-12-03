import { HttpClient } from '@angular/common/http';
import { inject, Service } from '@angular/core';
import { environment } from '@env';
import { Observable } from 'rxjs';
import { toHttpParams } from '../../core/http/laravel-http.utils';
import {
  AiPolicy,
  AiPolicyUpdate,
  AuditFilters,
  AuditLog,
  Budget,
  BudgetInput,
  ChainVerification,
  ConnectionTest,
  Envelope,
  FinOpsSummary,
  GovernanceOptions,
  OptOut,
  OptOutStatus,
  OptOutSubjectType,
  PageMeta,
  RedactionPreview,
  RedactionRequest,
  RoutingRule,
  RoutingRuleInput,
} from './ai-governance.models';

/** HTTP access to `/api/v1/ai-governance` (Mod 208). */
@Service()
export class AiGovernanceApiService {
  private readonly http = inject(HttpClient);
  private readonly base = `${environment.apiBaseUrl}/ai-governance`;

  options(): Observable<Envelope<GovernanceOptions>> {
    return this.http.get<Envelope<GovernanceOptions>>(`${this.base}/options`);
  }

  policy(): Observable<Envelope<AiPolicy>> {
    return this.http.get<Envelope<AiPolicy>>(`${this.base}/policy`);
  }

  updatePolicy(body: AiPolicyUpdate): Observable<Envelope<AiPolicy>> {
    return this.http.put<Envelope<AiPolicy>>(`${this.base}/policy`, body);
  }

  routingRules(): Observable<Envelope<RoutingRule[]>> {
    return this.http.get<Envelope<RoutingRule[]>>(`${this.base}/routing-policies`);
  }

  createRoutingRule(body: RoutingRuleInput): Observable<Envelope<RoutingRule>> {
    return this.http.post<Envelope<RoutingRule>>(`${this.base}/routing-policies`, body);
  }

  updateRoutingRule(
    id: string,
    body: Partial<RoutingRuleInput>,
  ): Observable<Envelope<RoutingRule>> {
    return this.http.put<Envelope<RoutingRule>>(`${this.base}/routing-policies/${id}`, body);
  }

  deleteRoutingRule(id: string): Observable<Envelope<null>> {
    return this.http.delete<Envelope<null>>(`${this.base}/routing-policies/${id}`);
  }

  testRoutingRule(id: string): Observable<Envelope<ConnectionTest>> {
    return this.http.post<Envelope<ConnectionTest>>(`${this.base}/routing-policies/${id}/test`, {});
  }

  budgets(period?: string | null): Observable<Envelope<Budget[]>> {
    return this.http.get<Envelope<Budget[]>>(`${this.base}/budgets`, {
      params: toHttpParams({ period }),
    });
  }

  createBudget(body: BudgetInput): Observable<Envelope<Budget>> {
    return this.http.post<Envelope<Budget>>(`${this.base}/budgets`, body);
  }

  updateBudget(id: string, body: Partial<BudgetInput>): Observable<Envelope<Budget>> {
    return this.http.put<Envelope<Budget>>(`${this.base}/budgets/${id}`, body);
  }

  deleteBudget(id: string): Observable<Envelope<null>> {
    return this.http.delete<Envelope<null>>(`${this.base}/budgets/${id}`);
  }

  summary(period?: string | null): Observable<Envelope<FinOpsSummary>> {
    return this.http.get<Envelope<FinOpsSummary>>(`${this.base}/finops/summary`, {
      params: toHttpParams({ period }),
    });
  }

  auditLogs(filters: AuditFilters = {}): Observable<Envelope<AuditLog[], PageMeta>> {
    return this.http.get<Envelope<AuditLog[], PageMeta>>(`${this.base}/audit-logs`, {
      params: toHttpParams({ ...filters }),
    });
  }

  auditLog(id: string): Observable<Envelope<AuditLog>> {
    return this.http.get<Envelope<AuditLog>>(`${this.base}/audit-logs/${id}`);
  }

  verifyChain(): Observable<Envelope<ChainVerification>> {
    return this.http.get<Envelope<ChainVerification>>(`${this.base}/audit-logs/verify`);
  }

  exportAuditCsv(filters: AuditFilters = {}): Observable<Blob> {
    return this.http.get(`${this.base}/audit-logs/export`, {
      params: toHttpParams({ ...filters, format: 'csv' }),
      responseType: 'blob',
    });
  }

  approve(auditLogId: string, notes: string | null): Observable<Envelope<AuditLog>> {
    return this.http.post<Envelope<AuditLog>>(`${this.base}/hitl/${auditLogId}/approve`, { notes });
  }

  reject(auditLogId: string, notes: string): Observable<Envelope<AuditLog>> {
    return this.http.post<Envelope<AuditLog>>(`${this.base}/hitl/${auditLogId}/reject`, { notes });
  }

  optOuts(
    filters: {
      subject_type?: OptOutSubjectType | null;
      active?: boolean | null;
      page?: number;
    } = {},
  ): Observable<Envelope<OptOut[], PageMeta>> {
    return this.http.get<Envelope<OptOut[], PageMeta>>(`${this.base}/opt-outs`, {
      params: toHttpParams({ ...filters }),
    });
  }

  createOptOut(
    subjectType: OptOutSubjectType,
    subjectId: string,
    reason: string | null,
  ): Observable<Envelope<OptOut>> {
    return this.http.post<Envelope<OptOut>>(`${this.base}/opt-outs`, {
      subject_type: subjectType,
      subject_id: subjectId,
      reason,
    });
  }

  revokeOptOut(id: string): Observable<Envelope<OptOut>> {
    return this.http.delete<Envelope<OptOut>>(`${this.base}/opt-outs/${id}`);
  }

  optOutStatus(
    subjectType: OptOutSubjectType,
    subjectId: string,
  ): Observable<Envelope<OptOutStatus>> {
    return this.http.get<Envelope<OptOutStatus>>(`${this.base}/opt-outs/status`, {
      params: toHttpParams({ subject_type: subjectType, subject_id: subjectId }),
    });
  }

  selfOptOut(): Observable<Envelope<OptOutStatus>> {
    return this.http.get<Envelope<OptOutStatus>>(`${this.base}/me/opt-out`);
  }

  setSelfOptOut(
    optedOut: boolean,
    reason: string | null = null,
  ): Observable<Envelope<OptOutStatus>> {
    return this.http.put<Envelope<OptOutStatus>>(`${this.base}/me/opt-out`, {
      opted_out: optedOut,
      reason,
    });
  }

  testRedaction(body: RedactionRequest): Observable<Envelope<RedactionPreview>> {
    return this.http.post<Envelope<RedactionPreview>>(
      `${this.base}/playground/test-redaction`,
      body,
    );
  }
}
