import { HttpClient } from '@angular/common/http';
import { inject, Service } from '@angular/core';
import { environment } from '@env';
import { Observable } from 'rxjs';
import { ApiResponse } from '../models';
import {
  FeeCampaign,
  FeeCampaignItems,
  FeeCampaignPreview,
  FeeCampaignPreviewRequest,
  FeeCampaignRequest,
  FeeCampaignSummary,
  FundBalances,
  NonProfitDashboard,
} from '../models/nonprofit.model';

/** Non-profit area of the associations module: dashboard, restricted funds and the annual membership fee campaign. */
@Service()
export class NonProfitApiService {
  private readonly http = inject(HttpClient);
  private readonly base = `${environment.apiBaseUrl}/associations/nonprofit`;

  dashboard(year: number): Observable<ApiResponse<NonProfitDashboard>> {
    return this.http.get<ApiResponse<NonProfitDashboard>>(`${this.base}/dashboard`, {
      params: { year },
    });
  }

  fundBalances(year: number): Observable<ApiResponse<FundBalances>> {
    return this.http.get<ApiResponse<FundBalances>>(`${this.base}/fund-balances`, {
      params: { year },
    });
  }

  previewFeeCampaign(payload: FeeCampaignPreviewRequest): Observable<FeeCampaignPreview> {
    return this.http.post<FeeCampaignPreview>(`${this.base}/fee-campaigns/preview`, payload);
  }

  createFeeCampaign(payload: FeeCampaignRequest): Observable<ApiResponse<FeeCampaign>> {
    return this.http.post<ApiResponse<FeeCampaign>>(`${this.base}/fee-campaigns`, payload);
  }

  startFeeCampaign(id: string): Observable<ApiResponse<FeeCampaign>> {
    return this.http.post<ApiResponse<FeeCampaign>>(`${this.base}/fee-campaigns/${id}/start`, {});
  }

  retryFeeCampaign(id: string): Observable<ApiResponse<FeeCampaign>> {
    return this.http.post<ApiResponse<FeeCampaign>>(`${this.base}/fee-campaigns/${id}/retry`, {});
  }

  feeCampaign(id: string): Observable<ApiResponse<FeeCampaignSummary>> {
    return this.http.get<ApiResponse<FeeCampaignSummary>>(`${this.base}/fee-campaigns/${id}`);
  }

  feeCampaignItems(id: string): Observable<ApiResponse<FeeCampaignItems>> {
    return this.http.get<ApiResponse<FeeCampaignItems>>(`${this.base}/fee-campaigns/${id}/items`);
  }

  /** All the payment notices of the campaign as one PDF. */
  downloadFeeNotices(id: string): Observable<Blob> {
    return this.http.get(`${this.base}/fee-campaigns/${id}/notices`, { responseType: 'blob' });
  }

  downloadFeeNotice(campaignId: string, itemId: string): Observable<Blob> {
    return this.http.get(`${this.base}/fee-campaigns/${campaignId}/items/${itemId}/notice`, {
      responseType: 'blob',
    });
  }
}
