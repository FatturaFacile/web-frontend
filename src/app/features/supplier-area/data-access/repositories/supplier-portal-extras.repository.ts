import { HttpClient, HttpResponse } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import { map, Observable } from 'rxjs';
import { supplierApiBase } from '../../core/supplier-area.config';
import {
  ActivityEntry,
  BankChangeRequest,
  BidInput,
  ComplianceRow,
  ComplianceUpload,
  InvoiceSubmission,
  MagicExchange,
  MagicSecondFactor,
  OwnBankChange,
  PortalDashboard,
  PortalInvoiceDetail,
  PortalInvoiceRow,
  PortalProfile,
  PortalRfqDetail,
  PortalRegistration,
  PortalRfqRow,
  PortalSelfView,
  ProfileChange,
  ProfileChangeField,
  RegistrationReceipt,
  RfqAttachment,
} from '../../domain/portal-extras.model';

interface Data<T> {
  data: T;
}

/** A multipart body of the filled fields of a record (null, undefined and empty text are left out). */
export function toFormData(fields: Record<string, string | number | Blob | null | undefined>): FormData {
  const body = new FormData();
  for (const [key, value] of Object.entries(fields)) {
    if (value === null || value === undefined || value === '') {
      continue;
    }
    body.append(key, typeof value === 'number' ? String(value) : value);
  }
  return body;
}

/**
 * The self-service endpoints of Mod 050 beyond the order collaboration and the qualification dossier: the magic link
 * exchange, the home numbers, the compliance matrix, company data, invoices, quotes and the own activity.
 */
@Injectable()
export class SupplierPortalExtrasRepository {
  private readonly http = inject(HttpClient);

  private url(path: string): string {
    return `${supplierApiBase()}${path}`;
  }

  /** Exchanges the single-use link of the mail for a session (public call, no token). */
  exchange(token: string): Observable<MagicExchange | MagicSecondFactor> {
    return this.http.post<Data<MagicExchange | MagicSecondFactor>>(this.url('/auth/exchange'), { token }).pipe(map((response) => response.data));
  }

  dashboard(): Observable<PortalDashboard> {
    return this.http.get<Data<PortalDashboard>>(this.url('/dashboard')).pipe(map((response) => response.data));
  }

  compliance(): Observable<ComplianceRow[]> {
    return this.http.get<Data<ComplianceRow[]>>(this.url('/compliance')).pipe(map((response) => response.data));
  }

  /** The profile with the onboarding, the required documents and what was sent. */
  me(): Observable<PortalSelfView> {
    return this.http.get<Data<PortalSelfView>>(this.url('/me')).pipe(map((response) => response.data));
  }

  register(registration: PortalRegistration): Observable<RegistrationReceipt> {
    return this.http
      .post<Data<RegistrationReceipt>>(this.url('/registration'), registration)
      .pipe(map((response) => response.data));
  }

  /** Hands the onboarding to the buyer; refused while a mandatory document is missing. */
  submitForReview(): Observable<unknown> {
    return this.http.post(this.url('/submit-for-review'), {});
  }

  uploadDocument(upload: ComplianceUpload): Observable<unknown> {
    return this.http.post(
      this.url('/documents'),
      toFormData({
        requirement_id: upload.requirement_id,
        reference: upload.reference,
        issued_at: upload.issued_at,
        expires_at: upload.expires_at,
        notes: upload.notes,
        file: upload.file,
      }),
    );
  }

  profile(): Observable<PortalProfile> {
    return this.http.get<Data<PortalProfile>>(this.url('/profile')).pipe(map((response) => response.data));
  }

  profileChanges(): Observable<ProfileChange[]> {
    return this.http.get<Data<ProfileChange[]>>(this.url('/profile-changes')).pipe(map((response) => response.data));
  }

  requestProfileChange(values: Partial<Record<ProfileChangeField, string | null>>, reason: string | null): Observable<ProfileChange> {
    return this.http.post<Data<ProfileChange>>(this.url('/profile-changes'), { ...values, reason }).pipe(map((response) => response.data));
  }

  bankChanges(): Observable<OwnBankChange[]> {
    return this.http.get<Data<OwnBankChange[]>>(this.url('/bank-changes')).pipe(map((response) => response.data));
  }

  /** The buyer verifies the account by phone and two people approve it before it is used. */
  requestBankChange(request: BankChangeRequest): Observable<OwnBankChange> {
    return this.http.post<Data<OwnBankChange>>(this.url('/bank-changes'), request).pipe(map((response) => response.data));
  }

  activity(): Observable<ActivityEntry[]> {
    return this.http.get<Data<ActivityEntry[]>>(this.url('/activity')).pipe(map((response) => response.data));
  }

  invoices(): Observable<PortalInvoiceRow[]> {
    return this.http.get<Data<PortalInvoiceRow[]>>(this.url('/invoices')).pipe(map((response) => response.data));
  }

  invoice(id: string): Observable<PortalInvoiceDetail> {
    return this.http.get<Data<PortalInvoiceDetail>>(this.url(`/invoices/${id}`)).pipe(map((response) => response.data));
  }

  submitInvoice(input: InvoiceSubmission): Observable<PortalInvoiceDetail> {
    return this.http
      .post<Data<PortalInvoiceDetail>>(
        this.url('/invoices'),
        toFormData({
          file: input.file,
          invoice_number: input.invoice_number,
          date: input.date,
          due_date: input.due_date,
          total_net: input.total_net,
          total_tax: input.total_tax,
          total_amount: input.total_amount,
          currency: input.currency,
          purchase_order_id: input.purchase_order_id,
          notes: input.notes,
        }),
      )
      .pipe(map((response) => response.data));
  }

  rfqs(): Observable<PortalRfqRow[]> {
    return this.http.get<Data<PortalRfqRow[]>>(this.url('/rfqs')).pipe(map((response) => response.data));
  }

  rfq(id: string): Observable<PortalRfqDetail> {
    return this.http.get<Data<PortalRfqDetail>>(this.url(`/rfqs/${id}`)).pipe(map((response) => response.data));
  }

  rfqAttachments(id: string): Observable<RfqAttachment[]> {
    return this.http.get<Data<RfqAttachment[]>>(this.url(`/rfqs/${id}/attachments`)).pipe(map((response) => response.data));
  }

  downloadRfqAttachment(rfqId: string, attachmentId: string): Observable<HttpResponse<Blob>> {
    return this.http.get(this.url(`/rfqs/${rfqId}/attachments/${attachmentId}/download`), { observe: 'response', responseType: 'blob' });
  }

  declineRfq(id: string): Observable<unknown> {
    return this.http.post(this.url(`/rfqs/${id}/decline`), {});
  }

  /** Saves a draft, submits or revises the quote; the lines travel as JSON text next to the attachment. */
  submitBid(rfqId: string, input: BidInput): Observable<unknown> {
    return this.http.post(
      this.url(`/rfqs/${rfqId}/bid`),
      toFormData({
        action: input.action,
        supplier_quote_reference: input.supplier_quote_reference,
        valid_until: input.valid_until,
        payment_terms_days: input.payment_terms_days,
        incoterms: input.incoterms,
        general_notes: input.general_notes,
        lines: JSON.stringify(input.lines),
        quote_attachment: input.attachment,
      }),
    );
  }
}
