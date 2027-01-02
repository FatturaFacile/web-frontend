import { HttpClient } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import { toHttpParams } from '@core/http/http-params.utils';
import { environment } from '@env';
import { map, Observable } from 'rxjs';

/** Order statuses in which the supplier sees the order, hence the files shared on it. */
const SUPPLIER_VISIBLE_STATUSES = ['sent', 'confirmed', 'partially_received', 'received', 'closed', 'cancelled'] as const;

export type OrderAttachmentKind = 'drawing' | 'specification' | 'certificate' | 'other';

/** A technical file of a purchase order that its supplier can download in the portal. */
export interface OrderAttachment {
  id: string;
  purchase_order_id: string;
  purchase_order_line_id?: string | null;
  kind: OrderAttachmentKind;
  title: string | null;
  file_name: string;
  size: number;
  shared_at: string;
}

export interface OrderOption {
  id: string;
  order_number: string;
}

/** Typed HTTP gateway of the technical files shared with a supplier on a purchase order. */
@Injectable({ providedIn: 'root' })
export class OrderAttachmentsApiService {
  private readonly http = inject(HttpClient);
  private readonly base = `${environment.apiBaseUrl}/supplier-portal`;

  /** The purchase orders to pick from, newest first, narrowed by a part of their number. */
  orders(search: string): Observable<OrderOption[]> {
    const params = toHttpParams({ filter: { status: [...SUPPLIER_VISIBLE_STATUSES] }, 'filter_like[order_number]': search.trim() || null, sort_by: 'date', sort_dir: 'desc', per_page: 100 });
    return this.http.get<{ data: OrderOption[] }>(`${environment.apiBaseUrl}/purchases/orders`, { params }).pipe(map((body) => body.data));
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

  /** Applies a kind and a name to a file already attached to the order, keeping the line it belongs to. */
  share(orderId: string, attachment: Pick<OrderAttachment, 'id' | 'purchase_order_line_id'>, kind: OrderAttachmentKind, title: string): Observable<OrderAttachment> {
    const body = { attachment_id: attachment.id, kind, title: title.trim() || null, purchase_order_line_id: attachment.purchase_order_line_id ?? null };
    return this.http.post<{ data: OrderAttachment }>(`${this.base}/purchase-orders/${orderId}/attachments/share`, body).pipe(map((response) => response.data));
  }

  remove(id: string): Observable<unknown> {
    return this.http.delete(`${this.base}/order-attachment-shares/${id}`);
  }
}
