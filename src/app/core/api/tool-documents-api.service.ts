import { HttpClient, HttpParams } from '@angular/common/http';
import { inject, Service } from '@angular/core';
import { environment } from '@env';
import { Observable } from 'rxjs';
import type { ToolDraft } from '@core/models/tool-draft.model';
import { handleErrorsLocally } from '../http/error-handling.context';
import { ApiResponse } from '../models';
import {
  Billing,
  BillingInput,
  BillingOverview,
  BillingTool,
  LetterCatalog,
  LetterCheck,
  LetterInput,
  ToolDocumentLanguage,
  ToolSender,
} from '../models/tool-documents.model';

/** The invoice, quote and letter tools. Validation errors are shown by the calling tool. */
@Service()
export class ToolDocumentsApiService {
  private readonly http = inject(HttpClient);
  private readonly base = `${environment.apiBaseUrl}/tools`;

  sender(): Observable<ApiResponse<ToolSender>> {
    return this.http.get<ApiResponse<ToolSender>>(`${this.base}/sender`);
  }

  overview(tool: BillingTool): Observable<ApiResponse<BillingOverview>> {
    return this.http.get<ApiResponse<BillingOverview>>(`${this.base}/${tool}/overview`);
  }

  billing(tool: BillingTool, input: BillingInput): Observable<ApiResponse<Billing>> {
    return this.calculate<Billing>(tool, input);
  }

  billingPdf(tool: BillingTool, input: BillingInput): Observable<Blob> {
    return this.pdf(tool, input);
  }

  /** Makes a draft invoice of a saved quote; asked again, it answers with the same draft. */
  createInvoice(quoteId: string, date: string): Observable<ApiResponse<ToolDraft>> {
    return this.http.post<ApiResponse<ToolDraft>>(
      `${this.base}/quote/documents/${quoteId}/invoice`,
      { date },
      { context: handleErrorsLocally(422) },
    );
  }

  letterCatalog(language: ToolDocumentLanguage): Observable<ApiResponse<LetterCatalog>> {
    return this.http.get<ApiResponse<LetterCatalog>>(`${this.base}/commercial-letter/templates`, {
      params: new HttpParams().set('language', language),
    });
  }

  letter(input: LetterInput): Observable<ApiResponse<LetterCheck>> {
    return this.calculate<LetterCheck>('commercial-letter', input);
  }

  letterPdf(input: LetterInput): Observable<Blob> {
    return this.pdf('commercial-letter', input);
  }

  private calculate<T>(tool: string, input: object): Observable<ApiResponse<T>> {
    return this.http.post<ApiResponse<T>>(`${this.base}/${tool}/calculate`, input, {
      context: handleErrorsLocally(422),
    });
  }

  private pdf(tool: string, input: object): Observable<Blob> {
    return this.http.post(`${this.base}/${tool}/pdf`, input, {
      responseType: 'blob',
      context: handleErrorsLocally(422),
    });
  }
}
