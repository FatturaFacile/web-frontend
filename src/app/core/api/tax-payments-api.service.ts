import { HttpClient } from '@angular/common/http';
import { inject, Service } from '@angular/core';
import { environment } from '@env';
import { Observable } from 'rxjs';
import { toHttpParams } from '../http/laravel-http.utils';
import {
  F24CompilePayload,
  F24CompileResult,
  TaxF24Delegation,
  F24Detail,
  F24Filters,
  TaxF24Payload,
  F24QuietanzaPayload,
  TaxF24ValidationResult,
  LegalInterestRate,
  RavvedimentoInput,
  RavvedimentoSimulation,
  SwissPaymentPayload,
  SwissSchedule,
  SwissScheduleDetail,
  SwissScheduleFilters,
  SwissSyncPayload,
  TaxCode,
  TaxCredit,
  TaxCreditDrawer,
  TaxCreditPayload,
  TaxPain001Export,
  TaxPain001Payload,
  TaxPaymentsEnvelope,
  TaxpayerProfile,
} from '../models';

type Envelope<T> = Observable<TaxPaymentsEnvelope<T>>;

export type TaxPaymentFileKind = 'pdf' | 'telematic' | 'quietanza';

/** Endpoints of the tax payment module (Mod 165): F24 delegations, tax credits, ravvedimento operoso and the Swiss tax installments. */
@Service()
export class TaxPaymentsApiService {
  private readonly http = inject(HttpClient);
  private readonly base = `${environment.apiBaseUrl}/tax-payments`;

  // --- Reference data and profile ---

  listTaxCodes(
    filters: { search?: string; section?: string; group?: string } = {},
  ): Envelope<TaxCode[]> {
    return this.http.get<TaxPaymentsEnvelope<TaxCode[]>>(`${this.base}/tax-codes`, {
      params: toHttpParams(filters),
    });
  }

  listLegalInterestRates(): Envelope<LegalInterestRate[]> {
    return this.http.get<TaxPaymentsEnvelope<LegalInterestRate[]>>(
      `${this.base}/legal-interest-rates`,
    );
  }

  getProfile(): Envelope<TaxpayerProfile> {
    return this.http.get<TaxPaymentsEnvelope<TaxpayerProfile>>(`${this.base}/profile`);
  }

  saveProfile(payload: Partial<TaxpayerProfile>): Envelope<TaxpayerProfile> {
    return this.http.put<TaxPaymentsEnvelope<TaxpayerProfile>>(`${this.base}/profile`, payload);
  }

  // --- F24 ---

  listF24(filters: F24Filters = {}): Envelope<TaxF24Delegation[]> {
    return this.http.get<TaxPaymentsEnvelope<TaxF24Delegation[]>>(`${this.base}/f24`, {
      params: toHttpParams(filters),
    });
  }

  getF24(id: string): Envelope<F24Detail> {
    return this.http.get<TaxPaymentsEnvelope<F24Detail>>(`${this.base}/f24/${id}`);
  }

  createF24(payload: TaxF24Payload): Envelope<TaxF24Delegation> {
    return this.http.post<TaxPaymentsEnvelope<TaxF24Delegation>>(`${this.base}/f24`, payload);
  }

  updateF24(id: string, payload: Partial<TaxF24Payload>): Envelope<TaxF24Delegation> {
    return this.http.put<TaxPaymentsEnvelope<TaxF24Delegation>>(`${this.base}/f24/${id}`, payload);
  }

  deleteF24(id: string): Envelope<null> {
    return this.http.delete<TaxPaymentsEnvelope<null>>(`${this.base}/f24/${id}`);
  }

  compileF24(payload: F24CompilePayload): Envelope<F24CompileResult> {
    return this.http.post<TaxPaymentsEnvelope<F24CompileResult>>(
      `${this.base}/f24/compile`,
      payload,
    );
  }

  validateF24(id: string): Envelope<TaxF24ValidationResult> {
    return this.http.post<TaxPaymentsEnvelope<TaxF24ValidationResult>>(
      `${this.base}/f24/${id}/validate`,
      {},
    );
  }

  exportF24(id: string): Envelope<TaxF24Delegation> {
    return this.http.post<TaxPaymentsEnvelope<TaxF24Delegation>>(
      `${this.base}/f24/${id}/export`,
      {},
    );
  }

  downloadF24(id: string, kind: TaxPaymentFileKind): Observable<Blob> {
    return this.http.get(`${this.base}/f24/${id}/download/${kind}`, { responseType: 'blob' });
  }

  reconcileF24(id: string, payload: F24QuietanzaPayload): Envelope<TaxF24Delegation> {
    const body = new FormData();
    if (payload.protocol_number) {
      body.append('protocol_number', payload.protocol_number);
    }
    if (payload.paid_on) {
      body.append('paid_on', payload.paid_on);
    }
    if (payload.receipt) {
      body.append('receipt', payload.receipt);
    }
    return this.http.post<TaxPaymentsEnvelope<TaxF24Delegation>>(
      `${this.base}/f24/${id}/quietanza`,
      body,
    );
  }

  // --- Ravvedimento operoso ---

  simulateRavvedimento(input: RavvedimentoInput): Envelope<RavvedimentoSimulation> {
    return this.http.post<TaxPaymentsEnvelope<RavvedimentoSimulation>>(
      `${this.base}/ravvedimento/simulate`,
      input,
    );
  }

  applyRavvedimentoToF24(f24Id: string, input: RavvedimentoInput): Envelope<TaxF24Delegation> {
    return this.http.post<TaxPaymentsEnvelope<TaxF24Delegation>>(
      `${this.base}/f24/${f24Id}/ravvedimento`,
      input,
    );
  }

  // --- Credits ---

  getCreditsDrawer(): Envelope<TaxCreditDrawer> {
    return this.http.get<TaxPaymentsEnvelope<TaxCreditDrawer>>(`${this.base}/credits/drawer`);
  }

  createCredit(payload: TaxCreditPayload): Envelope<TaxCredit> {
    return this.http.post<TaxPaymentsEnvelope<TaxCredit>>(`${this.base}/credits`, payload);
  }

  updateCredit(id: string, payload: Partial<TaxCreditPayload>): Envelope<TaxCredit> {
    return this.http.put<TaxPaymentsEnvelope<TaxCredit>>(`${this.base}/credits/${id}`, payload);
  }

  deleteCredit(id: string): Envelope<null> {
    return this.http.delete<TaxPaymentsEnvelope<null>>(`${this.base}/credits/${id}`);
  }

  // --- Swiss installments ---

  listSwissSchedules(filters: SwissScheduleFilters = {}): Envelope<SwissSchedule[]> {
    return this.http.get<TaxPaymentsEnvelope<SwissSchedule[]>>(`${this.base}/swiss/schedules`, {
      params: toHttpParams(filters),
    });
  }

  getSwissSchedule(id: string): Envelope<SwissScheduleDetail> {
    return this.http.get<TaxPaymentsEnvelope<SwissScheduleDetail>>(
      `${this.base}/swiss/schedules/${id}`,
    );
  }

  syncSwissSchedule(payload: SwissSyncPayload): Envelope<SwissSchedule> {
    return this.http.post<TaxPaymentsEnvelope<SwissSchedule>>(
      `${this.base}/swiss/schedules/sync`,
      payload,
    );
  }

  recordSwissPayment(scheduleId: string, payload: SwissPaymentPayload): Envelope<SwissSchedule> {
    return this.http.post<TaxPaymentsEnvelope<SwissSchedule>>(
      `${this.base}/swiss/schedules/${scheduleId}/payments`,
      payload,
    );
  }

  attachQrBill(
    scheduleId: string,
    installmentId: string,
    qrPayload: string,
  ): Envelope<SwissSchedule> {
    return this.http.post<TaxPaymentsEnvelope<SwissSchedule>>(
      `${this.base}/swiss/schedules/${scheduleId}/installments/${installmentId}/qr-bill`,
      { qr_payload: qrPayload },
    );
  }

  generatePain001(scheduleId: string, payload: TaxPain001Payload): Envelope<TaxPain001Export> {
    return this.http.post<TaxPaymentsEnvelope<TaxPain001Export>>(
      `${this.base}/swiss/schedules/${scheduleId}/pain001`,
      payload,
    );
  }

  downloadPain001(exportId: string): Observable<Blob> {
    return this.http.get(`${this.base}/swiss/pain001/${exportId}/download`, {
      responseType: 'blob',
    });
  }
}
