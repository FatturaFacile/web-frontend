import { HttpClient } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import { toHttpParams } from '@core/http/http-params.utils';
import { environment } from '@env';
import { map, Observable } from 'rxjs';

export type OrderAttachmentKind = 'drawing' | 'specification' | 'certificate' | 'other';

/** A technical file of a purchase order that its supplier can download in the portal. */
export interface OrderAttachment {
  id: string;
  purchase_order_id: string;
  kind: OrderAttachmentKind;
  title: string | null;
  file_name: string;
  size: number;
  shared_at: string;
}

export interface OrderOption {
  id: string;
  po_number: string;
}

/** Typed HTTP gateway of the technical files shared with a supplier on a purchase order. */
@Injectable({ providedIn: 'root' })
export class OrderAttachmentsApiService {
  private readonly http = inject(HttpClient);
  private readonly base = `${environment.apiBaseUrl}/supplier-portal`;

  orders(search: string): Observable<OrderOption[]> {
    return this.http
      .get<{ data: OrderOption[] }>(`${environment.apiBaseUrl}/procurement/purchase-orders`, { params: toHttpParams({ search: search || null, per_page: 100 }) })
      .pipe(map((body) => body.data));
  }

  list(orderId: string): Observable<OrderAttachment[]> {
    return this.http.get<{ data: OrderAttachment[] }>(`${this.base}/purchase-orders/${orderId}/attachments`).pipe(map((body) => body.data));
  }

  upload(orderId: string, file: File, kind: OrderAttachmentKind, title: string): Observable<OrderAttachment> {
    const form = new FormData();
    form.append('file', file);
    form.append('kind', kind);
    if (title.trim()) {
      form.append('title', title.trim());
    }
    return this.http.post<{ data: OrderAttachment }>(`${this.base}/purchase-orders/${orderId}/attachments`, form).pipe(map((body) => body.data));
  }

  remove(id: string): Observable<unknown> {
    return this.http.delete(`${this.base}/order-attachment-shares/${id}`);
  }
}
