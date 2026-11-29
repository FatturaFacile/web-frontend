import { HttpClient } from '@angular/common/http';
import { inject, Service } from '@angular/core';
import { environment } from '@env';
import { Observable } from 'rxjs';
import { toHttpParams } from '../http/laravel-http.utils';
import {
  WpCart,
  WpCartPayload,
  WpCloseResult,
  WpEnvelope,
  WpLabelFormat,
  WpLookups,
  WpPackingList,
  WpParcel,
  WpParcelPayload,
  WpPickList,
  WpPreview,
  WpRule,
  WpRulePayload,
  WpScaleReading,
  WpScanResult,
  WpScanStep,
  WpSession,
  WpSessionEnvelope,
  WpShortPreview,
  WpShortReason,
  WpShortResult,
  WpStation,
  WpStationPayload,
  WpTask,
  WpTaskLine,
  WpVentilation,
  WpWaveDetail,
  WpWaveFilters,
  WpWave,
  WpWaveRequest,
  WpWeightSource,
} from '../models';

type Envelope<T> = Observable<WpEnvelope<T>>;

/** Endpoints of the wave and batch picking optimization (Mod 056): `/wms/picking/*` and `/wms/packing/*`. */
@Service()
export class WavePickingApiService {
  private readonly http = inject(HttpClient);
  private readonly base = `${environment.apiBaseUrl}/wms`;

  // --- Lookups ---

  /** Active carriers and product lines (stock item categories) of the wave filters. */
  getLookups(): Envelope<WpLookups> {
    return this.http.get<WpEnvelope<WpLookups>>(`${this.base}/picking/lookups`);
  }

  // --- Wave rules ---

  listRules(
    params: { warehouse_id?: string; is_active?: boolean; search?: string } = {},
  ): Envelope<WpRule[]> {
    return this.http.get<WpEnvelope<WpRule[]>>(`${this.base}/picking/wave-rules`, {
      params: toHttpParams({ per_page: 100, ...params }),
    });
  }

  saveRule(payload: WpRulePayload, id?: string): Envelope<WpRule> {
    return id
      ? this.http.put<WpEnvelope<WpRule>>(`${this.base}/picking/wave-rules/${id}`, payload)
      : this.http.post<WpEnvelope<WpRule>>(`${this.base}/picking/wave-rules`, payload);
  }

  deleteRule(id: string): Observable<void> {
    return this.http.delete<void>(`${this.base}/picking/wave-rules/${id}`);
  }

  previewRule(id: string, overrides: WpWaveRequest = {}): Envelope<WpPreview> {
    return this.http.post<WpEnvelope<WpPreview>>(
      `${this.base}/picking/wave-rules/${id}/preview`,
      overrides,
    );
  }

  // --- Waves ---

  listWaves(filters: WpWaveFilters = {}): Envelope<WpWave[]> {
    return this.http.get<WpEnvelope<WpWave[]>>(`${this.base}/picking/waves`, {
      params: toHttpParams({ ...filters }),
    });
  }

  getWave(id: string): Envelope<WpWaveDetail> {
    return this.http.get<WpEnvelope<WpWaveDetail>>(`${this.base}/picking/waves/${id}`);
  }

  previewWave(request: WpWaveRequest): Envelope<WpPreview> {
    return this.http.post<WpEnvelope<WpPreview>>(`${this.base}/picking/waves/preview`, request);
  }

  generateWave(request: WpWaveRequest): Envelope<WpWaveDetail> {
    return this.http.post<WpEnvelope<WpWaveDetail>>(`${this.base}/picking/waves`, request);
  }

  updateWave(
    id: string,
    payload: {
      notes?: string | null;
      planned_start_at?: string | null;
      assigned_user_id?: string | null;
    },
  ): Envelope<WpWaveDetail> {
    return this.http.put<WpEnvelope<WpWaveDetail>>(`${this.base}/picking/waves/${id}`, payload);
  }

  deleteWave(id: string): Observable<void> {
    return this.http.delete<void>(`${this.base}/picking/waves/${id}`);
  }

  releaseWave(id: string): Envelope<WpWaveDetail> {
    return this.http.post<WpEnvelope<WpWaveDetail>>(`${this.base}/picking/waves/${id}/release`, {});
  }

  assignWave(
    id: string,
    payload: { user_id?: string | null; cart_id?: string | null },
  ): Envelope<WpWaveDetail> {
    return this.http.post<WpEnvelope<WpWaveDetail>>(
      `${this.base}/picking/waves/${id}/assign`,
      payload,
    );
  }

  recalculateRoute(id: string): Envelope<WpWaveDetail> {
    return this.http.post<WpEnvelope<WpWaveDetail>>(
      `${this.base}/picking/waves/${id}/recalculate-route`,
      {},
    );
  }

  cancelWave(id: string): Envelope<WpWaveDetail> {
    return this.http.post<WpEnvelope<WpWaveDetail>>(`${this.base}/picking/waves/${id}/cancel`, {});
  }

  getPickList(id: string): Envelope<WpPickList> {
    return this.http.get<WpEnvelope<WpPickList>>(`${this.base}/picking/waves/${id}/pick-list`);
  }

  /** The printable pick list as a PDF. */
  downloadPickList(id: string): Observable<Blob> {
    return this.http.get(`${this.base}/picking/waves/${id}/pick-list`, {
      params: { format: 'pdf' },
      responseType: 'blob',
    });
  }

  // --- Tasks and execution ---

  listTasks(
    params: {
      wave_id?: string;
      status?: string;
      mine?: boolean;
      page?: number;
      per_page?: number;
    } = {},
  ): Envelope<WpTask[]> {
    return this.http.get<WpEnvelope<WpTask[]>>(`${this.base}/picking/tasks`, {
      params: toHttpParams({ ...params, mine: params.mine ? 1 : undefined }),
    });
  }

  getTask(id: string): Envelope<WpTask> {
    return this.http.get<WpEnvelope<WpTask>>(`${this.base}/picking/tasks/${id}`);
  }

  startTask(id: string): Envelope<WpTask> {
    return this.http.post<WpEnvelope<WpTask>>(`${this.base}/picking/tasks/${id}/start`, {});
  }

  confirmBatch(taskId: string, lineIds: string[]): Envelope<WpTask> {
    return this.http.post<WpEnvelope<WpTask>>(
      `${this.base}/picking/tasks/${taskId}/confirm-batch`,
      { line_ids: lineIds },
    );
  }

  scanLine(lineId: string, step: WpScanStep, barcode: string): Envelope<WpScanResult> {
    return this.http.post<WpEnvelope<WpScanResult>>(
      `${this.base}/picking/task-lines/${lineId}/scan`,
      { step, barcode },
    );
  }

  confirmLine(lineId: string, quantity?: string): Envelope<WpTaskLine> {
    return this.http.post<WpEnvelope<WpTaskLine>>(
      `${this.base}/picking/task-lines/${lineId}/confirm`,
      quantity ? { quantity } : {},
    );
  }

  previewShort(lineId: string, quantity: string): Envelope<WpShortPreview> {
    return this.http.post<WpEnvelope<WpShortPreview>>(
      `${this.base}/picking/task-lines/${lineId}/short/preview`,
      { quantity },
    );
  }

  shortLine(lineId: string, quantity: string, reason: WpShortReason): Observable<WpShortResult> {
    return this.http.post<WpShortResult>(`${this.base}/picking/task-lines/${lineId}/short`, {
      quantity,
      reason,
    });
  }

  skipLine(lineId: string): Envelope<WpTaskLine> {
    return this.http.post<WpEnvelope<WpTaskLine>>(
      `${this.base}/picking/task-lines/${lineId}/skip`,
      {},
    );
  }

  // --- Carts ---

  listCarts(
    params: { warehouse_id?: string; status?: string; search?: string } = {},
  ): Envelope<WpCart[]> {
    return this.http.get<WpEnvelope<WpCart[]>>(`${this.base}/picking/carts`, {
      params: toHttpParams({ per_page: 100, ...params }),
    });
  }

  saveCart(payload: WpCartPayload, id?: string): Envelope<WpCart> {
    return id
      ? this.http.put<WpEnvelope<WpCart>>(`${this.base}/picking/carts/${id}`, payload)
      : this.http.post<WpEnvelope<WpCart>>(`${this.base}/picking/carts`, payload);
  }

  deleteCart(id: string): Observable<void> {
    return this.http.delete<void>(`${this.base}/picking/carts/${id}`);
  }

  // --- Packing stations and scale ---

  listStations(
    params: { warehouse_id?: string; is_active?: boolean; search?: string } = {},
  ): Envelope<WpStation[]> {
    return this.http.get<WpEnvelope<WpStation[]>>(`${this.base}/packing/stations`, {
      params: toHttpParams({ per_page: 100, ...params }),
    });
  }

  saveStation(payload: WpStationPayload, id?: string): Envelope<WpStation> {
    return id
      ? this.http.put<WpEnvelope<WpStation>>(`${this.base}/packing/stations/${id}`, payload)
      : this.http.post<WpEnvelope<WpStation>>(`${this.base}/packing/stations`, payload);
  }

  deleteStation(id: string): Observable<void> {
    return this.http.delete<void>(`${this.base}/packing/stations/${id}`);
  }

  readScale(stationId: string): Envelope<WpScaleReading> {
    return this.http.get<WpEnvelope<WpScaleReading>>(
      `${this.base}/packing/stations/${stationId}/scale`,
    );
  }

  pushScaleReading(stationId: string, weightKg: number): Envelope<WpScaleReading> {
    return this.http.post<WpEnvelope<WpScaleReading>>(
      `${this.base}/packing/stations/${stationId}/scale-reading`,
      { weight_kg: weightKg },
    );
  }

  // --- Packing workbench ---

  scanPacking(stationId: string, barcode: string): Observable<WpSessionEnvelope> {
    return this.http.post<WpSessionEnvelope>(`${this.base}/packing/scan`, {
      station_id: stationId,
      barcode,
    });
  }

  getSession(id: string): Envelope<WpSession> {
    return this.http.get<WpEnvelope<WpSession>>(`${this.base}/packing/sessions/${id}`);
  }

  ventilate(waveId: string, barcode: string): Envelope<WpVentilation> {
    return this.http.post<WpEnvelope<WpVentilation>>(`${this.base}/packing/ventilation`, {
      wave_id: waveId,
      barcode,
    });
  }

  addParcel(sessionId: string, packagingType: string | null): Envelope<WpParcel> {
    return this.http.post<WpEnvelope<WpParcel>>(
      `${this.base}/packing/sessions/${sessionId}/parcels`,
      packagingType ? { packaging_type_code: packagingType } : {},
    );
  }

  updateParcel(parcelId: string, payload: WpParcelPayload): Envelope<WpParcel> {
    return this.http.put<WpEnvelope<WpParcel>>(`${this.base}/packing/parcels/${parcelId}`, payload);
  }

  recordWeight(parcelId: string, source: WpWeightSource, weightKg?: number): Envelope<WpParcel> {
    return this.http.post<WpEnvelope<WpParcel>>(
      `${this.base}/packing/parcels/${parcelId}/weight`,
      weightKg === undefined ? { source } : { source, weight_kg: weightKg },
    );
  }

  deleteParcel(parcelId: string): Observable<void> {
    return this.http.delete<void>(`${this.base}/packing/parcels/${parcelId}`);
  }

  closeParcel(parcelId: string, labelFormat: WpLabelFormat): Envelope<WpParcel> {
    return this.http.post<WpEnvelope<WpParcel>>(`${this.base}/packing/parcels/${parcelId}/close`, {
      label_format: labelFormat,
    });
  }

  closeOrder(sessionId: string, labelFormat: WpLabelFormat): Envelope<WpCloseResult> {
    return this.http.post<WpEnvelope<WpCloseResult>>(
      `${this.base}/packing/sessions/${sessionId}/close`,
      { label_format: labelFormat },
    );
  }

  cancelSession(sessionId: string): Envelope<WpSession> {
    return this.http.post<WpEnvelope<WpSession>>(
      `${this.base}/packing/sessions/${sessionId}/cancel`,
      {},
    );
  }

  getPackingList(sessionId: string): Envelope<WpPackingList> {
    return this.http.get<WpEnvelope<WpPackingList>>(
      `${this.base}/packing/sessions/${sessionId}/packing-list`,
    );
  }

  /** The packing list as a PDF. */
  downloadPackingList(sessionId: string): Observable<Blob> {
    return this.http.get(`${this.base}/packing/sessions/${sessionId}/packing-list`, {
      params: { format: 'pdf' },
      responseType: 'blob',
    });
  }

  /** The carrier label of a closed parcel: raw ZPL text or the PDF. */
  downloadLabel(parcelId: string, format: 'zpl' | 'pdf'): Observable<Blob> {
    return this.http.get(`${this.base}/packing/parcels/${parcelId}/label`, {
      params: { format },
      responseType: 'blob',
    });
  }
}
