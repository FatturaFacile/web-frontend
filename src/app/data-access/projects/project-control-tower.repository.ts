import { HttpClient } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { environment } from '@env';
import { Observable, map } from 'rxjs';
import {
  EarnedValueSCurvePoint,
  ProjectControlTowerData,
  WipValuationResult,
} from '../../domain/projects/project-control-tower.model';

interface ApiEnvelope<T> {
  success: boolean;
  message: string;
  data: T;
}

@Injectable({ providedIn: 'root' })
export class ProjectControlTowerRepository {
  private readonly http = inject(HttpClient);

  getControlTower(projectId: string): Observable<ProjectControlTowerData> {
    return this.http
      .get<ApiEnvelope<ProjectControlTowerData>>(`${environment.apiBaseUrl}/projects/${projectId}/control-tower`)
      .pipe(map((res) => res.data));
  }

  getSCurve(projectId: string): Observable<EarnedValueSCurvePoint[]> {
    return this.http
      .get<ApiEnvelope<EarnedValueSCurvePoint[]>>(`${environment.apiBaseUrl}/projects/${projectId}/evm/s-curve`)
      .pipe(map((res) => res.data));
  }

  updateWbsEtc(projectId: string, lineId: string, manualEtcOverride: number | null): Observable<void> {
    return this.http
      .patch<ApiEnvelope<unknown>>(`${environment.apiBaseUrl}/projects/${projectId}/wbs-lines/${lineId}/etc`, {
        manual_etc_override: manualEtcOverride,
      })
      .pipe(map(() => undefined));
  }

  approveDerogation(projectId: string, derogationId: string, notes?: string): Observable<void> {
    return this.http
      .post<ApiEnvelope<unknown>>(`${environment.apiBaseUrl}/projects/${projectId}/derogations/${derogationId}/approve`, {
        decision_notes: notes ?? null,
      })
      .pipe(map(() => undefined));
  }

  convertDerogationToChangeOrder(projectId: string, derogationId: string): Observable<void> {
    return this.http
      .post<ApiEnvelope<unknown>>(
        `${environment.apiBaseUrl}/projects/${projectId}/derogations/${derogationId}/convert-change-order`,
        {},
      )
      .pipe(map(() => undefined));
  }

  runWipValuation(
    projectId: string,
    payload: {
      country_code: 'CH' | 'IT';
      as_of_date: string;
      pv_bcws: number;
      ev_bcwp: number;
      billed_to_date: number;
      is_ultra_annual: boolean;
    },
  ): Observable<WipValuationResult> {
    return this.http
      .post<ApiEnvelope<WipValuationResult>>(`${environment.apiBaseUrl}/projects/${projectId}/evm/wip-valuation`, payload)
      .pipe(map((res) => res.data));
  }
}
