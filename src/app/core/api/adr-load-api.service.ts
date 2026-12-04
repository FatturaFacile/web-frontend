import { HttpClient } from '@angular/common/http';
import { inject, Service } from '@angular/core';
import { environment } from '@env';
import { Observable } from 'rxjs';
import { toHttpParams } from '../http/laravel-http.utils';
import { CrossDockOrder, CrossDockStatus } from '../models';

interface Page<T> {
  data: T[];
}

interface One<T> {
  data: T;
}

/** ADR-aware access to the cross-dock orders of the WMS (Mod 236): the list with the ADR check and the re-check of a consolidation. */
@Service()
export class AdrLoadApiService {
  private readonly http = inject(HttpClient);
  private readonly base = `${environment.apiBaseUrl}/wms/cross-dock-orders`;

  listCrossDockOrders(filters: { status?: CrossDockStatus; search?: string } = {}): Observable<Page<CrossDockOrder>> {
    return this.http.get<Page<CrossDockOrder>>(this.base, { params: toHttpParams(filters) });
  }

  /** POST /wms/cross-dock-orders/{id}/adr-check: recomputes and stores the points and the incompatible pairs. */
  checkCrossDockAdr(id: string): Observable<One<CrossDockOrder>> {
    return this.http.post<One<CrossDockOrder>>(`${this.base}/${id}/adr-check`, {});
  }
}
