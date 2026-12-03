import { HttpClient, HttpParams } from '@angular/common/http';
import { inject, Service } from '@angular/core';
import { environment } from '@env';
import { Observable } from 'rxjs';
import { SupplierActivityEntry, SupplierAmendment, SupplierAsnRecord, SupplierProfileChangeRecord } from './supplier-portal-area-api.service';

/** List answers of the buyer side: a resource collection, with the pagination meta when the list is paged. */
export interface ManagementList<T> {
  data: T[];
  meta?: { current_page: number; last_page: number; per_page: number; total: number };
}

export interface ManagementItem<T> {
  data: T;
}

export type SupplierMagicLinkPurpose = 'login' | 'rfq' | 'purchase_order';

export interface SupplierMagicLinkRecord {
  id: string;
  supplier_id: string;
  purpose: SupplierMagicLinkPurpose;
  subject_type: string | null;
  subject_id: string | null;
  sent_to: string | null;
  expires_at: string;
  redeemed_at: string | null;
  revoked_at: string | null;
  is_usable: boolean;
  created_at: string | null;
}

export interface SupplierMagicLinkPayload {
  supplier_id: string;
  purpose: SupplierMagicLinkPurpose;
  subject_id?: string | null;
  email?: string | null;
}

export interface SupplierAsnReceivePayload {
  received_date?: string | null;
  warehouse_id?: string | null;
  inspection_required?: boolean;
}

export interface ManagementFilters {
  status?: string;
  supplier_id?: string;
  purchase_order_id?: string;
  action?: string;
  actor_type?: string;
  per_page?: number;
}

function toParams(values: ManagementFilters): HttpParams {
  let params = new HttpParams();
  for (const [key, value] of Object.entries(values)) {
    if (value !== undefined && value !== null && value !== '') {
      params = params.set(key, String(value));
    }
  }
  return params;
}

/**
 * Buyer side of the self-service supplier portal: magic links, counter-proposals on purchase orders, advance shipping notices
 * to receive, company data changes and the supplier activity log.
 */
@Service()
export class SupplierPortalManagementApiService {
  private readonly http = inject(HttpClient);
  private readonly base = `${environment.apiBaseUrl}/supplier-portal`;

  getMagicLinks(filters: ManagementFilters = {}): Observable<ManagementList<SupplierMagicLinkRecord>> {
    return this.http.get<ManagementList<SupplierMagicLinkRecord>>(`${this.base}/magic-links`, { params: toParams(filters) });
  }

  sendMagicLink(payload: SupplierMagicLinkPayload): Observable<ManagementItem<SupplierMagicLinkRecord>> {
    return this.http.post<ManagementItem<SupplierMagicLinkRecord>>(`${this.base}/magic-links`, payload);
  }

  revokeMagicLink(id: string): Observable<ManagementItem<SupplierMagicLinkRecord>> {
    return this.http.post<ManagementItem<SupplierMagicLinkRecord>>(`${this.base}/magic-links/${id}/revoke`, {});
  }

  getAmendments(filters: ManagementFilters = {}): Observable<ManagementList<SupplierAmendment>> {
    return this.http.get<ManagementList<SupplierAmendment>>(`${this.base}/po-amendments`, { params: toParams(filters) });
  }

  getAmendment(id: string): Observable<ManagementItem<SupplierAmendment>> {
    return this.http.get<ManagementItem<SupplierAmendment>>(`${this.base}/po-amendments/${id}`);
  }

  approveAmendment(id: string, note?: string | null): Observable<ManagementItem<SupplierAmendment>> {
    return this.http.post<ManagementItem<SupplierAmendment>>(`${this.base}/po-amendments/${id}/approve`, note ? { note } : {});
  }

  rejectAmendment(id: string, note: string): Observable<ManagementItem<SupplierAmendment>> {
    return this.http.post<ManagementItem<SupplierAmendment>>(`${this.base}/po-amendments/${id}/reject`, { note });
  }

  getAsns(filters: ManagementFilters = {}): Observable<ManagementList<SupplierAsnRecord>> {
    return this.http.get<ManagementList<SupplierAsnRecord>>(`${this.base}/asns`, { params: toParams(filters) });
  }

  getAsn(id: string): Observable<ManagementItem<SupplierAsnRecord>> {
    return this.http.get<ManagementItem<SupplierAsnRecord>>(`${this.base}/asns/${id}`);
  }

  receiveAsn(id: string, payload: SupplierAsnReceivePayload): Observable<ManagementItem<SupplierAsnRecord & { purchase_receipt_ids: string[] }>> {
    return this.http.post<ManagementItem<SupplierAsnRecord & { purchase_receipt_ids: string[] }>>(`${this.base}/asns/${id}/receive`, payload);
  }

  getProfileChanges(filters: ManagementFilters = {}): Observable<ManagementList<SupplierProfileChangeRecord>> {
    return this.http.get<ManagementList<SupplierProfileChangeRecord>>(`${this.base}/profile-changes`, { params: toParams(filters) });
  }

  approveProfileChange(id: string, note?: string | null): Observable<ManagementItem<SupplierProfileChangeRecord>> {
    return this.http.post<ManagementItem<SupplierProfileChangeRecord>>(`${this.base}/profile-changes/${id}/approve`, note ? { note } : {});
  }

  rejectProfileChange(id: string, note: string): Observable<ManagementItem<SupplierProfileChangeRecord>> {
    return this.http.post<ManagementItem<SupplierProfileChangeRecord>>(`${this.base}/profile-changes/${id}/reject`, { note });
  }

  getActivityLogs(filters: ManagementFilters = {}): Observable<ManagementList<SupplierActivityEntry>> {
    return this.http.get<ManagementList<SupplierActivityEntry>>(`${this.base}/activity-logs`, { params: toParams(filters) });
  }
}
