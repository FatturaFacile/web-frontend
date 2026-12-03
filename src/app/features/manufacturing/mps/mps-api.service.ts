import { HttpClient } from '@angular/common/http';
import { inject, Service } from '@angular/core';
import { environment } from '@env';
import { Observable } from 'rxjs';
import { toHttpParams } from '../../../core/http/laravel-http.utils';
import {
  MpsCellEdit,
  MpsCellResult,
  MpsEnvelope,
  MpsFilters,
  MpsForecastSource,
  MpsHorizon,
  MpsHorizonPayload,
  MpsImportResult,
  MpsMatrix,
  MpsRccp,
  MpsRecalculationSummary,
  MpsReleaseResult,
  MpsSchedule,
  MpsSchedulePayload,
  MpsValidation,
} from './mps.models';

/** HTTP access to `/api/v1/mps` (Mod 062: Master Production Schedule). */
@Service()
export class MpsApiService {
  private readonly http = inject(HttpClient);
  private readonly base = `${environment.apiBaseUrl}/mps`;

  horizons(): Observable<MpsEnvelope<MpsHorizon[]>> {
    return this.http.get<MpsEnvelope<MpsHorizon[]>>(`${this.base}/horizons`);
  }

  saveHorizon(payload: MpsHorizonPayload, id: string | null): Observable<MpsEnvelope<MpsHorizon>> {
    return id === null
      ? this.http.post<MpsEnvelope<MpsHorizon>>(`${this.base}/horizons`, payload)
      : this.http.put<MpsEnvelope<MpsHorizon>>(`${this.base}/horizons/${id}`, payload);
  }

  matrix(horizonId: string, filters: MpsFilters): Observable<MpsEnvelope<MpsMatrix>> {
    return this.http.get<MpsEnvelope<MpsMatrix>>(`${this.base}/horizons/${horizonId}/matrix`, {
      params: toHttpParams({
        warehouse_id: filters.warehouseId ?? undefined,
        search: filters.search === '' ? undefined : filters.search,
      }),
    });
  }

  rccp(horizonId: string): Observable<MpsEnvelope<MpsRccp>> {
    return this.http.get<MpsEnvelope<MpsRccp>>(`${this.base}/horizons/${horizonId}/rccp`);
  }

  validation(horizonId: string): Observable<MpsEnvelope<MpsValidation>> {
    return this.http.get<MpsEnvelope<MpsValidation>>(
      `${this.base}/horizons/${horizonId}/release-validation`,
    );
  }

  importDemand(
    horizonId: string,
    source: MpsForecastSource,
  ): Observable<MpsEnvelope<MpsImportResult>> {
    return this.http.post<MpsEnvelope<MpsImportResult>>(
      `${this.base}/horizons/${horizonId}/import`,
      { source, sync_on_hand: true, recalculate: true },
    );
  }

  recalculate(horizonId: string): Observable<MpsEnvelope<MpsRecalculationSummary>> {
    return this.http.post<MpsEnvelope<MpsRecalculationSummary>>(
      `${this.base}/horizons/${horizonId}/recalculate`,
      {},
    );
  }

  release(
    horizonId: string,
    acknowledgeWarnings: boolean,
  ): Observable<MpsEnvelope<MpsReleaseResult>> {
    return this.http.post<MpsEnvelope<MpsReleaseResult>>(
      `${this.base}/horizons/${horizonId}/release`,
      { acknowledge_warnings: acknowledgeWarnings },
    );
  }

  saveSchedule(
    payload: MpsSchedulePayload,
    horizonId: string,
    id: string | null,
  ): Observable<MpsEnvelope<MpsSchedule>> {
    return id === null
      ? this.http.post<MpsEnvelope<MpsSchedule>>(
          `${this.base}/horizons/${horizonId}/schedules`,
          payload,
        )
      : this.http.put<MpsEnvelope<MpsSchedule>>(`${this.base}/schedules/${id}`, payload);
  }

  deleteSchedule(id: string): Observable<MpsEnvelope<null>> {
    return this.http.delete<MpsEnvelope<null>>(`${this.base}/schedules/${id}`);
  }

  /** A frozen bucket goes through `/override`, which carries the management override and its audit note. */
  updateCell(
    bucketId: string,
    edit: MpsCellEdit,
    override: boolean,
  ): Observable<MpsEnvelope<MpsCellResult>> {
    const url = `${this.base}/buckets/${bucketId}${override ? '/override' : ''}`;

    return this.http.patch<MpsEnvelope<MpsCellResult>>(url, {
      field: edit.field,
      value: edit.value,
      locked: edit.locked ?? false,
      note: edit.note ?? null,
    });
  }
}
