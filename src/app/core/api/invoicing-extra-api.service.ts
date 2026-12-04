import { HttpClient } from '@angular/common/http';
import { inject, Service } from '@angular/core';
import { environment } from '@env';
import { Observable } from 'rxjs';
import { toHttpParams } from '../http/laravel-http.utils';
import {
  ApiResponse,
  CreateInvoicePayload,
  InvoiceDetailResource,
  InvoiceFilterParams,
  InvoiceResource,
  PaginatedResponse,
} from '../models';

/** Query params of `GET /invoicing/invoices`. */
export interface InvoicingInvoiceFilterParams extends InvoiceFilterParams {
  status?: string;
  contact_id?: string;
  invoice_type?: string;
}

export type InvoiceDocumentKind = 'proforma' | 'credit_note' | 'self_invoice';

/** A row of the list of proforma, credit notes or self-invoices (`GET /invoicing/invoices?document_kind=`). */
export interface InvoiceDocumentRow {
  id: string;
  invoice_number: string;
  invoice_type: string;
  /** SDI document type (TD01, TD04, TD17...). */
  document_type: string | null;
  status: string;
  date: string;
  due_date: string | null;
  currency: string;
  total_gross: number;
  outstanding_balance: number;
  payment_status: string;
}

/** Invoice endpoints of the Invoicing module (`/invoicing/invoices`), next to the legacy `/sales/invoices`. */
@Service()
export class InvoicingExtraApiService {
  private readonly http = inject(HttpClient);
  private readonly base = `${environment.apiBaseUrl}/invoicing`;

  getInvoices(filters?: InvoicingInvoiceFilterParams): Observable<PaginatedResponse<InvoiceResource>> {
    return this.http.get<PaginatedResponse<InvoiceResource>>(`${this.base}/invoices`, {
      params: filters ? toHttpParams(filters) : undefined,
    });
  }

  /** Proforma, credit notes or self-invoices of the company. */
  listDocuments(kind: InvoiceDocumentKind, page = 1): Observable<PaginatedResponse<InvoiceDocumentRow>> {
    return this.http.get<PaginatedResponse<InvoiceDocumentRow>>(`${this.base}/invoices`, {
      params: toHttpParams({ document_kind: kind, page, per_page: 25 }),
    });
  }

  getInvoice(id: string): Observable<ApiResponse<InvoiceDetailResource>> {
    return this.http.get<ApiResponse<InvoiceDetailResource>>(`${this.base}/invoices/${id}`);
  }

  createInvoice(payload: CreateInvoicePayload): Observable<ApiResponse<InvoiceResource>> {
    return this.http.post<ApiResponse<InvoiceResource>>(`${this.base}/invoices`, payload);
  }
}
