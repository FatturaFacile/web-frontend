import { HttpClient } from '@angular/common/http';
import { inject, Service } from '@angular/core';
import { environment } from '@env';
import { Observable } from 'rxjs';
import { toHttpParams } from '../http/laravel-http.utils';
import {
  DlAlert,
  DlAlertCheckResult,
  DlCommission,
  DlCommissionForecast,
  DlCompliance,
  DlDictionary,
  DlEnvelope,
  DlFacility,
  DlFacilityPayload,
  DlGuarantee,
  DlGuaranteePayload,
  DlInstallment,
  DlLeasing,
  DlLeasingCloseStatus,
  DlLeasingPayload,
  DlLeasingPostResult,
  DlListFilters,
  DlLoan,
  DlLoanChangeResult,
  DlLoanPayload,
  DlMaxicanone,
  DlNotaFilters,
  DlNotaIntegrativa,
  DlPfn,
  DlPfnFilters,
  DlPostInstallmentPayload,
  DlReferenceRate,
  DlReferenceRateInput,
  DlReferenceRatesResult,
  DlRolPayload,
  DlRolResult,
  DlSimulation,
  DlSimulationPayload,
  DlTransitionPayload,
} from '../models';

type Envelope<T> = Observable<DlEnvelope<T>>;

/** Endpoints of the debt and leasing module (Mod 147): loans, leasing, bank guarantees, reference rates and the PFN. */
@Service()
export class DebtLeasingApiService {
  private readonly http = inject(HttpClient);
  private readonly base = `${environment.apiBaseUrl}/debt-leasing`;

  getDictionary(): Envelope<DlDictionary> {
    return this.http.get<DlEnvelope<DlDictionary>>(`${this.base}/dictionary`);
  }

  getPfn(filters: DlPfnFilters = {}): Envelope<DlPfn> {
    return this.http.get<DlEnvelope<DlPfn>>(`${this.base}/pfn`, {
      params: toHttpParams(filters),
    });
  }

  getNotaIntegrativa(filters: DlNotaFilters = {}): Envelope<DlNotaIntegrativa> {
    return this.http.get<DlEnvelope<DlNotaIntegrativa>>(`${this.base}/nota-integrativa`, {
      params: toHttpParams(filters),
    });
  }

  computeRolDeductibility(payload: DlRolPayload): Envelope<DlRolResult> {
    return this.http.post<DlEnvelope<DlRolResult>>(`${this.base}/rol-deductibility`, payload);
  }

  // --- Reference rates ---

  listReferenceRates(filters: DlListFilters = {}): Envelope<DlReferenceRate[]> {
    return this.http.get<DlEnvelope<DlReferenceRate[]>>(`${this.base}/reference-rates`, {
      params: toHttpParams(filters),
    });
  }

  saveReferenceRates(rates: DlReferenceRateInput[]): Envelope<DlReferenceRatesResult> {
    return this.http.post<DlEnvelope<DlReferenceRatesResult>>(`${this.base}/reference-rates`, {
      rates,
    });
  }

  deleteReferenceRate(id: string): Envelope<null> {
    return this.http.delete<DlEnvelope<null>>(`${this.base}/reference-rates/${id}`);
  }

  // --- Loans and mortgages ---

  listLoans(filters: DlListFilters = {}): Envelope<DlLoan[]> {
    return this.http.get<DlEnvelope<DlLoan[]>>(`${this.base}/loans`, {
      params: toHttpParams(filters),
    });
  }

  getLoan(id: string): Envelope<DlLoan> {
    return this.http.get<DlEnvelope<DlLoan>>(`${this.base}/loans/${id}`);
  }

  createLoan(payload: DlLoanPayload): Envelope<DlLoan> {
    return this.http.post<DlEnvelope<DlLoan>>(`${this.base}/loans`, payload);
  }

  updateLoan(id: string, payload: Partial<DlLoanPayload>): Envelope<DlLoan> {
    return this.http.put<DlEnvelope<DlLoan>>(`${this.base}/loans/${id}`, payload);
  }

  deleteLoan(id: string): Envelope<null> {
    return this.http.delete<DlEnvelope<null>>(`${this.base}/loans/${id}`);
  }

  activateLoan(id: string): Envelope<DlLoan> {
    return this.http.post<DlEnvelope<DlLoan>>(`${this.base}/loans/${id}/activate`, {});
  }

  getLoanSchedule(id: string): Envelope<DlInstallment[]> {
    return this.http.get<DlEnvelope<DlInstallment[]>>(`${this.base}/loans/${id}/schedule`);
  }

  generateLoanSchedule(id: string): Envelope<DlLoan> {
    return this.http.post<DlEnvelope<DlLoan>>(`${this.base}/loans/${id}/schedule/generate`, {});
  }

  postLoanInstallment(id: string, payload: DlPostInstallmentPayload = {}): Envelope<DlInstallment> {
    return this.http.post<DlEnvelope<DlInstallment>>(
      `${this.base}/loans/${id}/installments/post`,
      payload,
    );
  }

  payLoanInstallment(id: string, number: number, paidAt?: string): Envelope<DlInstallment> {
    return this.http.post<DlEnvelope<DlInstallment>>(
      `${this.base}/loans/${id}/installments/${number}/pay`,
      paidAt ? { paid_at: paidAt } : {},
    );
  }

  simulateLoan(id: string, payload: DlSimulationPayload): Envelope<DlSimulation> {
    return this.http.post<DlEnvelope<DlSimulation>>(`${this.base}/loans/${id}/simulate`, payload);
  }

  settleLoanEarly(id: string, payload: DlSimulationPayload): Envelope<DlLoanChangeResult> {
    return this.http.post<DlEnvelope<DlLoanChangeResult>>(
      `${this.base}/loans/${id}/early-settlement`,
      payload,
    );
  }

  renegotiateLoan(id: string, payload: DlSimulationPayload): Envelope<DlLoanChangeResult> {
    return this.http.post<DlEnvelope<DlLoanChangeResult>>(
      `${this.base}/loans/${id}/renegotiate`,
      payload,
    );
  }

  getLoanCompliance(id: string): Envelope<DlCompliance> {
    return this.http.get<DlEnvelope<DlCompliance>>(`${this.base}/loans/${id}/compliance`);
  }

  // --- Leasing ---

  listLeasing(filters: DlListFilters = {}): Envelope<DlLeasing[]> {
    return this.http.get<DlEnvelope<DlLeasing[]>>(`${this.base}/leasing`, {
      params: toHttpParams(filters),
    });
  }

  getLeasing(id: string): Envelope<DlLeasing> {
    return this.http.get<DlEnvelope<DlLeasing>>(`${this.base}/leasing/${id}`);
  }

  createLeasing(payload: DlLeasingPayload): Envelope<DlLeasing> {
    return this.http.post<DlEnvelope<DlLeasing>>(`${this.base}/leasing`, payload);
  }

  updateLeasing(id: string, payload: Partial<DlLeasingPayload>): Envelope<DlLeasing> {
    return this.http.put<DlEnvelope<DlLeasing>>(`${this.base}/leasing/${id}`, payload);
  }

  deleteLeasing(id: string): Envelope<null> {
    return this.http.delete<DlEnvelope<null>>(`${this.base}/leasing/${id}`);
  }

  closeLeasing(id: string, status: DlLeasingCloseStatus): Envelope<DlLeasing> {
    return this.http.post<DlEnvelope<DlLeasing>>(`${this.base}/leasing/${id}/close`, { status });
  }

  getLeasingSchedule(id: string): Envelope<DlInstallment[]> {
    return this.http.get<DlEnvelope<DlInstallment[]>>(`${this.base}/leasing/${id}/schedule`);
  }

  generateLeasingSchedule(id: string): Envelope<DlLeasing> {
    return this.http.post<DlEnvelope<DlLeasing>>(
      `${this.base}/leasing/${id}/schedule/generate`,
      {},
    );
  }

  postLeasingInstallment(
    id: string,
    payload: DlPostInstallmentPayload = {},
  ): Envelope<DlLeasingPostResult> {
    return this.http.post<DlEnvelope<DlLeasingPostResult>>(
      `${this.base}/leasing/${id}/installments/post`,
      payload,
    );
  }

  payLeasingInstallment(id: string, number: number, paidAt?: string): Envelope<DlInstallment> {
    return this.http.post<DlEnvelope<DlInstallment>>(
      `${this.base}/leasing/${id}/installments/${number}/pay`,
      paidAt ? { paid_at: paidAt } : {},
    );
  }

  getLeasingMaxicanone(id: string): Envelope<DlMaxicanone> {
    return this.http.get<DlEnvelope<DlMaxicanone>>(`${this.base}/leasing/${id}/maxicanone`);
  }

  getLeasingNotaIntegrativa(id: string, filters: DlNotaFilters = {}): Envelope<DlNotaIntegrativa> {
    return this.http.get<DlEnvelope<DlNotaIntegrativa>>(
      `${this.base}/leasing/${id}/nota-integrativa`,
      { params: toHttpParams(filters) },
    );
  }

  // --- Guarantees, facilities, commissions and alerts ---

  listGuarantees(filters: DlListFilters = {}): Envelope<DlGuarantee[]> {
    return this.http.get<DlEnvelope<DlGuarantee[]>>(`${this.base}/guarantees`, {
      params: toHttpParams(filters),
    });
  }

  getGuarantee(id: string): Envelope<DlGuarantee> {
    return this.http.get<DlEnvelope<DlGuarantee>>(`${this.base}/guarantees/${id}`);
  }

  createGuarantee(payload: DlGuaranteePayload): Envelope<DlGuarantee> {
    return this.http.post<DlEnvelope<DlGuarantee>>(`${this.base}/guarantees`, payload);
  }

  updateGuarantee(id: string, payload: Partial<DlGuaranteePayload>): Envelope<DlGuarantee> {
    return this.http.put<DlEnvelope<DlGuarantee>>(`${this.base}/guarantees/${id}`, payload);
  }

  getGuaranteeCommissions(id: string): Envelope<DlCommission[]> {
    return this.http.get<DlEnvelope<DlCommission[]>>(`${this.base}/guarantees/${id}/commissions`);
  }

  releaseGuarantee(id: string, payload: DlTransitionPayload = {}): Envelope<DlGuarantee> {
    return this.http.post<DlEnvelope<DlGuarantee>>(
      `${this.base}/guarantees/${id}/release`,
      payload,
    );
  }

  callGuarantee(id: string, payload: DlTransitionPayload = {}): Envelope<DlGuarantee> {
    return this.http.post<DlEnvelope<DlGuarantee>>(`${this.base}/guarantees/${id}/call`, payload);
  }

  getCommissionForecast(from?: string, to?: string): Envelope<DlCommissionForecast> {
    return this.http.get<DlEnvelope<DlCommissionForecast>>(
      `${this.base}/guarantee-commissions/forecast`,
      { params: toHttpParams({ from, to }) },
    );
  }

  postCommission(id: string, eventDate?: string): Envelope<DlCommission> {
    return this.http.post<DlEnvelope<DlCommission>>(
      `${this.base}/guarantee-commissions/${id}/post`,
      eventDate ? { event_date: eventDate } : {},
    );
  }

  listFacilities(): Envelope<DlFacility[]> {
    return this.http.get<DlEnvelope<DlFacility[]>>(`${this.base}/guarantee-facilities`);
  }

  createFacility(payload: DlFacilityPayload): Envelope<DlFacility> {
    return this.http.post<DlEnvelope<DlFacility>>(`${this.base}/guarantee-facilities`, payload);
  }

  updateFacility(id: string, payload: Partial<DlFacilityPayload>): Envelope<DlFacility> {
    return this.http.put<DlEnvelope<DlFacility>>(
      `${this.base}/guarantee-facilities/${id}`,
      payload,
    );
  }

  listAlerts(status?: string): Envelope<DlAlert[]> {
    return this.http.get<DlEnvelope<DlAlert[]>>(`${this.base}/guarantee-alerts`, {
      params: toHttpParams({ status }),
    });
  }

  checkAlerts(): Envelope<DlAlertCheckResult> {
    return this.http.post<DlEnvelope<DlAlertCheckResult>>(
      `${this.base}/guarantee-alerts/check`,
      {},
    );
  }

  acknowledgeAlert(id: string): Envelope<DlAlert> {
    return this.http.post<DlEnvelope<DlAlert>>(
      `${this.base}/guarantee-alerts/${id}/acknowledge`,
      {},
    );
  }
}
