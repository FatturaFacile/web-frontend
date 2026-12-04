import { HttpClient } from '@angular/common/http';
import { inject, Service } from '@angular/core';
import { environment } from '@env';
import { Observable } from 'rxjs';
import { toHttpParams } from '../http/laravel-http.utils';
import {
  WlCartonizePayload,
  WlCartonizeResult,
  WlCartonType,
  WlCartonTypePayload,
  WlItemProfile,
  WlItemProfilePayload,
  WlPalletBuild,
  WlPalletCriteria,
  WlPalletPlan,
  WpEnvelope,
} from '../models';

type Envelope<T> = Observable<WpEnvelope<T>>;

/**
 * Endpoints of automatic cartonization, the carton-type master, the item logistic profiles and the multi-order pallet
 * consolidation (Epic 153): `/wms/packing/carton-types`, `/wms/packing/item-profiles`, `/wms/packing/sessions/{id}/cartonize`
 * and `/wms/pallet-builds`.
 */
@Service()
export class WmsLogisticsApiService {
  private readonly http = inject(HttpClient);
  private readonly base = `${environment.apiBaseUrl}/wms`;

  // --- Carton types ---

  listCartonTypes(
    params: { is_active?: boolean; search?: string; page?: number; per_page?: number } = {},
  ): Envelope<WlCartonType[]> {
    return this.http.get<WpEnvelope<WlCartonType[]>>(`${this.base}/packing/carton-types`, {
      params: toHttpParams({ per_page: 100, ...params }),
    });
  }

  saveCartonType(payload: Partial<WlCartonTypePayload>, id?: string): Envelope<WlCartonType> {
    return id
      ? this.http.put<WpEnvelope<WlCartonType>>(`${this.base}/packing/carton-types/${id}`, payload)
      : this.http.post<WpEnvelope<WlCartonType>>(`${this.base}/packing/carton-types`, payload);
  }

  deleteCartonType(id: string): Observable<void> {
    return this.http.delete<void>(`${this.base}/packing/carton-types/${id}`);
  }

  // --- Item logistic profiles ---

  listItemProfiles(
    params: { search?: string; missing?: boolean; page?: number; per_page?: number } = {},
  ): Envelope<WlItemProfile[]> {
    return this.http.get<WpEnvelope<WlItemProfile[]>>(`${this.base}/packing/item-profiles`, {
      params: toHttpParams({ per_page: 25, ...params, missing: params.missing ? 1 : undefined }),
    });
  }

  saveItemProfile(stockItemId: string, payload: WlItemProfilePayload): Envelope<WlItemProfile> {
    return this.http.put<WpEnvelope<WlItemProfile>>(
      `${this.base}/packing/item-profiles/${stockItemId}`,
      payload,
    );
  }

  resetItemProfile(stockItemId: string): Observable<void> {
    return this.http.delete<void>(`${this.base}/packing/item-profiles/${stockItemId}`);
  }

  // --- Cartonization ---

  /** Previews (default) or creates the parcels the cartonization proposes for a packing session. */
  cartonize(sessionId: string, payload: WlCartonizePayload): Envelope<WlCartonizeResult> {
    return this.http.post<WpEnvelope<WlCartonizeResult>>(
      `${this.base}/packing/sessions/${sessionId}/cartonize`,
      payload,
    );
  }

  // --- Pallet consolidation ---

  planPallets(criteria: WlPalletCriteria): Envelope<WlPalletPlan> {
    return this.http.post<WpEnvelope<WlPalletPlan>>(`${this.base}/pallet-builds/plan`, criteria);
  }

  buildPallets(criteria: WlPalletCriteria & { bin_id?: string | null }): Envelope<WlPalletBuild[]> {
    return this.http.post<WpEnvelope<WlPalletBuild[]>>(`${this.base}/pallet-builds`, criteria);
  }

  listPalletBuilds(
    params: { warehouse_id?: string; status?: string; search?: string; per_page?: number } = {},
  ): Envelope<WlPalletBuild[]> {
    return this.http.get<WpEnvelope<WlPalletBuild[]>>(`${this.base}/pallet-builds`, {
      params: toHttpParams({ per_page: 50, ...params }),
    });
  }

  dissolvePalletBuild(id: string): Envelope<WlPalletBuild> {
    return this.http.post<WpEnvelope<WlPalletBuild>>(`${this.base}/pallet-builds/${id}/dissolve`, {});
  }
}
