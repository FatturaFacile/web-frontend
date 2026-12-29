import { HttpClient } from '@angular/common/http';
import { inject, Service } from '@angular/core';
import { environment } from '@env';
import { Observable } from 'rxjs';
import { handleErrorsLocally } from '../http/error-handling.context';
import { ApiResponse } from '../models';
import {
  PaymentSlip,
  PaymentSlipInput,
  QrContent,
  QrContentInput,
  Vcard,
  VcardInput,
  VcardPdfInput,
} from '../models/tool-qr.model';

/** The stateless QR utilities: nothing sent here is stored. Validation errors are shown by the calling tool. */
@Service()
export class ToolQrApiService {
  private readonly http = inject(HttpClient);
  private readonly base = `${environment.apiBaseUrl}/tools`;

  qrContent(input: QrContentInput): Observable<ApiResponse<QrContent>> {
    return this.calculate<QrContent>('qr-generator', input);
  }

  vcard(input: VcardInput): Observable<ApiResponse<Vcard>> {
    return this.calculate<Vcard>('vcard-qr', input);
  }

  vcardPdf(input: VcardPdfInput): Observable<Blob> {
    return this.pdf('vcard-qr', input);
  }

  paymentSlip(input: PaymentSlipInput): Observable<ApiResponse<PaymentSlip>> {
    return this.calculate<PaymentSlip>('qr-payment-slip', input);
  }

  paymentSlipPdf(input: PaymentSlipInput): Observable<Blob> {
    return this.pdf('qr-payment-slip', input);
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
