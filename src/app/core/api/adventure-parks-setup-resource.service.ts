import { HttpClient } from '@angular/common/http';
import { inject, Service } from '@angular/core';
import { environment } from '@env';
import { Observable } from 'rxjs';
import { toHttpParams } from '../http/http-params.utils';
import { ApiResponse } from '../models/api.models';
import {
  Slot,
  CreateSlotRequest,
  Workshop,
  CreateWorkshopRequest,
  UpdateWorkshopRequest,
  PpeQuery,
  Ppe,
  UpdatePpeRequest,
} from '../models/adventure-parks-setup-resource.models';
import { ResourcePageQuery } from '../models/resource.model';
import { ResourceGateway, resourceRoute } from './resource-gateway';

/** Typed operations behind the `ADVENTURE_PARKS_SETUP_PAGE` screen. */
@Service()
export class AdventureParksSetupResourceService extends ResourceGateway {
  private readonly http = inject(HttpClient);
  private readonly base = environment.apiBaseUrl;

  readonly routes = [
    resourceRoute('GET', '/adventure-parks/ppe', ({ query }) => this.listPpe(query as PpeQuery)),
    resourceRoute('PUT', '/adventure-parks/ppe/{id}', ({ params, body }) =>
      this.updatePpe(params['id'], body as UpdatePpeRequest),
    ),
    resourceRoute('DELETE', '/adventure-parks/ppe/{id}', ({ params }) =>
      this.deletePpe(params['id']),
    ),
    resourceRoute('GET', '/adventure-parks/slots', ({ query }) =>
      this.listSlots(query as ResourcePageQuery),
    ),
    resourceRoute('POST', '/adventure-parks/slots', ({ body }) =>
      this.createSlot(body as CreateSlotRequest),
    ),
    resourceRoute('PUT', '/adventure-parks/slots/{id}', ({ params, body }) =>
      this.updateSlot(params['id'], body as CreateSlotRequest),
    ),
    resourceRoute('DELETE', '/adventure-parks/slots/{id}', ({ params }) =>
      this.deleteSlot(params['id']),
    ),
    resourceRoute('GET', '/adventure-parks/workshops', ({ query }) =>
      this.listWorkshops(query as ResourcePageQuery),
    ),
    resourceRoute('POST', '/adventure-parks/workshops', ({ body }) =>
      this.createWorkshop(body as CreateWorkshopRequest),
    ),
    resourceRoute('PUT', '/adventure-parks/workshops/{id}', ({ params, body }) =>
      this.updateWorkshop(params['id'], body as UpdateWorkshopRequest),
    ),
    resourceRoute('DELETE', '/adventure-parks/workshops/{id}', ({ params }) =>
      this.deleteWorkshop(params['id']),
    ),
  ];

  /** Lists the slot templates. */
  listSlots(query: ResourcePageQuery = {}): Observable<ApiResponse<Slot[]>> {
    return this.http.get<ApiResponse<Slot[]>>(`${this.base}/adventure-parks/slots`, {
      params: toHttpParams(query),
    });
  }

  /** Creates a slot template. */
  createSlot(body: CreateSlotRequest): Observable<ApiResponse<Slot>> {
    return this.http.post<ApiResponse<Slot>>(`${this.base}/adventure-parks/slots`, body);
  }

  /** Changes a slot template. */
  updateSlot(id: string, body: CreateSlotRequest): Observable<ApiResponse<Slot>> {
    return this.http.put<ApiResponse<Slot>>(
      `${this.base}/adventure-parks/slots/${encodeURIComponent(id)}`,
      body,
    );
  }

  /** Deletes a slot template that has no open booking. */
  deleteSlot(id: string): Observable<ApiResponse<unknown>> {
    return this.http.delete<ApiResponse<unknown>>(
      `${this.base}/adventure-parks/slots/${encodeURIComponent(id)}`,
    );
  }

  /** Lists the workshops. */
  listWorkshops(query: ResourcePageQuery = {}): Observable<ApiResponse<Workshop[]>> {
    return this.http.get<ApiResponse<Workshop[]>>(`${this.base}/adventure-parks/workshops`, {
      params: toHttpParams(query),
    });
  }

  /** Creates a workshop. */
  createWorkshop(body: CreateWorkshopRequest): Observable<ApiResponse<Workshop>> {
    return this.http.post<ApiResponse<Workshop>>(`${this.base}/adventure-parks/workshops`, body);
  }

  /** Changes a workshop; a standard one gets the own copy of the company. */
  updateWorkshop(id: string, body: UpdateWorkshopRequest): Observable<ApiResponse<Workshop>> {
    return this.http.put<ApiResponse<Workshop>>(
      `${this.base}/adventure-parks/workshops/${encodeURIComponent(id)}`,
      body,
    );
  }

  /** Deletes a workshop of the company that no booking uses. */
  deleteWorkshop(id: string): Observable<ApiResponse<unknown>> {
    return this.http.delete<ApiResponse<unknown>>(
      `${this.base}/adventure-parks/workshops/${encodeURIComponent(id)}`,
    );
  }

  /** Lists the items. */
  listPpe(query: PpeQuery = {}): Observable<ApiResponse<Ppe[]>> {
    return this.http.get<ApiResponse<Ppe[]>>(`${this.base}/adventure-parks/ppe`, {
      params: toHttpParams(query),
    });
  }

  /** Changes an item. */
  updatePpe(id: string, body: UpdatePpeRequest): Observable<ApiResponse<Ppe>> {
    return this.http.put<ApiResponse<Ppe>>(
      `${this.base}/adventure-parks/ppe/${encodeURIComponent(id)}`,
      body,
    );
  }

  /** Deletes an item that is not out with a visitor. */
  deletePpe(id: string): Observable<ApiResponse<unknown>> {
    return this.http.delete<ApiResponse<unknown>>(
      `${this.base}/adventure-parks/ppe/${encodeURIComponent(id)}`,
    );
  }
}
