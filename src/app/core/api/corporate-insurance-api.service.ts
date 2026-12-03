import { HttpClient } from '@angular/common/http';
import { inject, Service } from '@angular/core';
import { environment } from '@env';
import { Observable } from 'rxjs';
import { toHttpParams } from '../http/laravel-http.utils';
import {
  CiAdjustment,
  CiAdjustmentFilters,
  CiAdjustmentPayload,
  CiAdjustmentPreview,
  CiAdjustmentStepPayload,
  CiAppraisePayload,
  CiAttachAssetsPayload,
  CiAttachmentKind,
  CiClaim,
  CiClaimAttachment,
  CiClaimCost,
  CiClaimCostPayload,
  CiClaimDecisionPayload,
  CiClaimFilters,
  CiClaimPayload,
  CiCoveredAsset,
  CiDashboard,
  CiDeferralPlan,
  CiDictionary,
  CiEnvelope,
  CiExpiringAlert,
  CiExtractPayload,
  CiGapRow,
  CiGenerateDeferralPayload,
  CiPage,
  CiPolicy,
  CiPolicyFilters,
  CiPolicyPayload,
  CiPostDeferralsPayload,
  CiPostDeferralsResult,
  CiSettleIndemnityPayload,
  CiSettlementBreakdown,
} from '../models';

type Envelope<T, M = Record<string, unknown>> = Observable<CiEnvelope<T, M>>;

/** Endpoints of the corporate insurance and claims module (Mod 225). */
@Service()
export class CorporateInsuranceApiService {
  private readonly http = inject(HttpClient);
  private readonly base = `${environment.apiBaseUrl}/corporate-insurance`;

  getDictionaries(): Envelope<CiDictionary> {
    return this.http.get<CiEnvelope<CiDictionary>>(`${this.base}/dictionaries`);
  }

  getDashboard(): Envelope<CiDashboard> {
    return this.http.get<CiEnvelope<CiDashboard>>(`${this.base}/dashboard`);
  }

  // --- Policies ---

  listPolicies(filters: CiPolicyFilters = {}): Observable<CiPage<CiPolicy>> {
    return this.http.get<CiPage<CiPolicy>>(`${this.base}/policies`, {
      params: toHttpParams(filters),
    });
  }

  getPolicy(id: string): Envelope<CiPolicy> {
    return this.http.get<CiEnvelope<CiPolicy>>(`${this.base}/policies/${id}`);
  }

  createPolicy(payload: CiPolicyPayload): Envelope<CiPolicy> {
    return this.http.post<CiEnvelope<CiPolicy>>(`${this.base}/policies`, payload);
  }

  updatePolicy(id: string, payload: Partial<CiPolicyPayload>): Envelope<CiPolicy> {
    return this.http.put<CiEnvelope<CiPolicy>>(`${this.base}/policies/${id}`, payload);
  }

  deletePolicy(id: string): Envelope<null> {
    return this.http.delete<CiEnvelope<null>>(`${this.base}/policies/${id}`);
  }

  getExpiringAlerts(): Envelope<CiExpiringAlert[]> {
    return this.http.get<CiEnvelope<CiExpiringAlert[]>>(`${this.base}/policies/expiring-alerts`);
  }

  // --- Covered assets ---

  getUncoveredAssets(includeSites = false): Envelope<CiGapRow[]> {
    return this.http.get<CiEnvelope<CiGapRow[]>>(`${this.base}/policies/uncovered-assets-gap`, {
      params: toHttpParams({ include_sites: includeSites ? 1 : undefined }),
    });
  }

  listPolicyAssets(policyId: string): Envelope<CiCoveredAsset[]> {
    return this.http.get<CiEnvelope<CiCoveredAsset[]>>(`${this.base}/policies/${policyId}/assets`);
  }

  attachAssets(policyId: string, payload: CiAttachAssetsPayload): Envelope<CiCoveredAsset[]> {
    return this.http.post<CiEnvelope<CiCoveredAsset[]>>(
      `${this.base}/policies/${policyId}/assets`,
      payload,
    );
  }

  detachAsset(policyId: string, linkId: string): Envelope<null> {
    return this.http.delete<CiEnvelope<null>>(`${this.base}/policies/${policyId}/assets/${linkId}`);
  }

  // --- Deferrals ---

  listDeferrals(policyId: string): Envelope<CiDeferralPlan> {
    return this.http.get<CiEnvelope<CiDeferralPlan>>(`${this.base}/policies/${policyId}/deferrals`);
  }

  generateDeferrals(
    policyId: string,
    payload: CiGenerateDeferralPayload,
  ): Envelope<CiDeferralPlan> {
    return this.http.post<CiEnvelope<CiDeferralPlan>>(
      `${this.base}/policies/${policyId}/generate-deferral-schedule`,
      payload,
    );
  }

  postDeferrals(payload: CiPostDeferralsPayload): Envelope<CiPostDeferralsResult> {
    return this.http.post<CiEnvelope<CiPostDeferralsResult>>(
      `${this.base}/deferrals/post-accounting-entries`,
      payload,
    );
  }

  // --- Premium adjustments ---

  extractCertifiedData(payload: CiExtractPayload): Envelope<CiAdjustmentPreview> {
    return this.http.post<CiEnvelope<CiAdjustmentPreview>>(
      `${this.base}/premium-adjustments/extract-certified-data`,
      payload,
    );
  }

  listAdjustments(filters: CiAdjustmentFilters = {}): Observable<CiPage<CiAdjustment>> {
    return this.http.get<CiPage<CiAdjustment>>(`${this.base}/premium-adjustments`, {
      params: toHttpParams(filters),
    });
  }

  getAdjustment(id: string): Envelope<CiAdjustment> {
    return this.http.get<CiEnvelope<CiAdjustment>>(`${this.base}/premium-adjustments/${id}`);
  }

  createAdjustment(payload: CiAdjustmentPayload): Envelope<CiAdjustment> {
    return this.http.post<CiEnvelope<CiAdjustment>>(`${this.base}/premium-adjustments`, payload);
  }

  updateAdjustment(id: string, payload: CiAdjustmentPayload): Envelope<CiAdjustment> {
    return this.http.put<CiEnvelope<CiAdjustment>>(
      `${this.base}/premium-adjustments/${id}`,
      payload,
    );
  }

  deleteAdjustment(id: string): Envelope<null> {
    return this.http.delete<CiEnvelope<null>>(`${this.base}/premium-adjustments/${id}`);
  }

  certifyAdjustment(id: string): Envelope<CiAdjustment> {
    return this.http.post<CiEnvelope<CiAdjustment>>(
      `${this.base}/premium-adjustments/${id}/certify`,
      {},
    );
  }

  submitAdjustment(id: string): Envelope<CiAdjustment> {
    return this.http.post<CiEnvelope<CiAdjustment>>(
      `${this.base}/premium-adjustments/${id}/submit`,
      {},
    );
  }

  settleAdjustment(id: string, payload: CiAdjustmentStepPayload): Envelope<CiAdjustment> {
    return this.http.post<CiEnvelope<CiAdjustment>>(
      `${this.base}/premium-adjustments/${id}/settle`,
      payload,
    );
  }

  postAdjustmentAccrual(id: string, payload: CiAdjustmentStepPayload): Envelope<CiAdjustment> {
    return this.http.post<CiEnvelope<CiAdjustment>>(
      `${this.base}/premium-adjustments/${id}/post-accrual`,
      payload,
    );
  }

  // --- Claims ---

  listClaims(filters: CiClaimFilters = {}): Observable<CiPage<CiClaim>> {
    return this.http.get<CiPage<CiClaim>>(`${this.base}/claims`, { params: toHttpParams(filters) });
  }

  getClaim(id: string): Envelope<CiClaim> {
    return this.http.get<CiEnvelope<CiClaim>>(`${this.base}/claims/${id}`);
  }

  createClaim(payload: CiClaimPayload): Envelope<CiClaim> {
    return this.http.post<CiEnvelope<CiClaim>>(`${this.base}/claims`, payload);
  }

  updateClaim(id: string, payload: CiClaimPayload): Envelope<CiClaim> {
    return this.http.put<CiEnvelope<CiClaim>>(`${this.base}/claims/${id}`, payload);
  }

  deleteClaim(id: string): Envelope<null> {
    return this.http.delete<CiEnvelope<null>>(`${this.base}/claims/${id}`);
  }

  appraiseClaim(id: string, payload: CiAppraisePayload): Envelope<CiClaim> {
    return this.http.post<CiEnvelope<CiClaim>>(`${this.base}/claims/${id}/appraisal`, payload);
  }

  getSettlementBreakdown(id: string): Envelope<CiSettlementBreakdown> {
    return this.http.get<CiEnvelope<CiSettlementBreakdown>>(
      `${this.base}/claims/${id}/settlement-breakdown`,
    );
  }

  approveClaim(id: string, payload: CiClaimDecisionPayload): Envelope<CiClaim> {
    return this.http.post<CiEnvelope<CiClaim>>(`${this.base}/claims/${id}/approve`, payload);
  }

  rejectClaim(id: string, payload: CiClaimDecisionPayload): Envelope<CiClaim> {
    return this.http.post<CiEnvelope<CiClaim>>(`${this.base}/claims/${id}/reject`, payload);
  }

  settleIndemnity(id: string, payload: CiSettleIndemnityPayload): Envelope<CiClaim> {
    return this.http.post<CiEnvelope<CiClaim>>(
      `${this.base}/claims/${id}/settle-indemnity`,
      payload,
    );
  }

  listClaimCosts(id: string): Envelope<CiClaimCost[]> {
    return this.http.get<CiEnvelope<CiClaimCost[]>>(`${this.base}/claims/${id}/costs`);
  }

  addClaimCost(id: string, payload: CiClaimCostPayload): Envelope<CiClaimCost> {
    return this.http.post<CiEnvelope<CiClaimCost>>(`${this.base}/claims/${id}/costs`, payload);
  }

  removeClaimCost(id: string, costId: string): Envelope<null> {
    return this.http.delete<CiEnvelope<null>>(`${this.base}/claims/${id}/costs/${costId}`);
  }

  uploadClaimAttachment(
    id: string,
    file: File,
    kind: CiAttachmentKind,
  ): Envelope<CiClaimAttachment> {
    const body = new FormData();
    body.append('file', file, file.name);
    body.append('kind', kind);
    return this.http.post<CiEnvelope<CiClaimAttachment>>(
      `${this.base}/claims/${id}/attachments`,
      body,
    );
  }

  downloadClaimAttachment(id: string, attachmentId: string): Observable<Blob> {
    return this.http.get(`${this.base}/claims/${id}/attachments/${attachmentId}`, {
      responseType: 'blob',
    });
  }

  removeClaimAttachment(id: string, attachmentId: string): Envelope<null> {
    return this.http.delete<CiEnvelope<null>>(
      `${this.base}/claims/${id}/attachments/${attachmentId}`,
    );
  }
}
