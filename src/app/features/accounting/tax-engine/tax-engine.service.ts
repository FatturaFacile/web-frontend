import { HttpClient } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { environment } from '@env';
import { Observable, map } from 'rxjs';
import {
  PeriodicTaxSummary,
  TaxJurisdiction,
  TaxResolutionRequest,
  TaxResolutionResult,
  TaxRuleMatrix,
  VidaDrrSubmission,
} from './tax-engine.models';

interface ApiResponse<T> {
  success: boolean;
  message: string;
  data: T;
}

@Injectable({ providedIn: 'root' })
export class TaxEngineService {
  private readonly http = inject(HttpClient);
  private readonly baseUrl = `${environment.apiBaseUrl}/tax-engine`;

  getJurisdictions(): Observable<TaxJurisdiction[]> {
    return this.http
      .get<ApiResponse<TaxJurisdiction[]>>(`${this.baseUrl}/jurisdictions`)
      .pipe(map((res) => res.data));
  }

  getRulesMatrix(): Observable<TaxRuleMatrix[]> {
    return this.http
      .get<ApiResponse<TaxRuleMatrix[]>>(`${this.baseUrl}/rules-matrix`)
      .pipe(map((res) => res.data));
  }

  resolveTax(payload: TaxResolutionRequest): Observable<TaxResolutionResult> {
    return this.http
      .post<ApiResponse<TaxResolutionResult>>(`${this.baseUrl}/resolve`, payload)
      .pipe(map((res) => res.data));
  }

  submitVidaDrr(payload: TaxResolutionRequest & { invoice_number: string }): Observable<VidaDrrSubmission> {
    return this.http
      .post<ApiResponse<VidaDrrSubmission>>(`${this.baseUrl}/vida-drr`, payload)
      .pipe(map((res) => res.data));
  }

  getPeriodicSummary(): Observable<PeriodicTaxSummary> {
    return this.http
      .get<ApiResponse<PeriodicTaxSummary>>(`${this.baseUrl}/periodic-summary`)
      .pipe(map((res) => res.data));
  }
}
