import { HttpClient } from '@angular/common/http';
import { inject, Service } from '@angular/core';
import { environment } from '@env';
import { Observable } from 'rxjs';
import { toHttpParams } from '../http/laravel-http.utils';
import {
  ConsignmentStockAgreement,
  ConsignmentStockAgreementFilters,
  ConsignmentStockAgreementPayload,
  ConsignmentConsumptionPayload,
  ConsignmentConsumptionResult,
  ConsignmentDashboard,
  ConsignmentDeclaration,
  ConsignmentDeclarationFilters,
  ConsignmentDispatchPayload,
  ConsignmentDocumentResult,
  ConsignmentEnvelope,
  ConsignmentForceInvoiceResult,
  ConsignmentLot,
  ConsignmentLotFilters,
  ConsignmentRegisterEntry,
  ConsignmentRegisterFilters,
  ConsignmentReplenishPayload,
  ConsignmentReplenishResult,
  ConsignmentReplenishmentSuggestion,
  ConsignmentReturnPayload,
  ConsignmentValuation,
} from '../models';

type Envelope<T> = Observable<ConsignmentEnvelope<T>>;

/** Endpoints of the consignment stock module (Mod 186): agreements, dispatch, lots, consumption, returns, official register and valuation. */
@Service()
export class ConsignmentStockApiService {
  private readonly http = inject(HttpClient);
  private readonly base = `${environment.apiBaseUrl}/consignment-stock`;

  getDashboard(): Envelope<ConsignmentDashboard> {
    return this.http.get<ConsignmentEnvelope<ConsignmentDashboard>>(`${this.base}/dashboard`);
  }

  // --- Agreements ---

  listAgreements(
    filters: ConsignmentStockAgreementFilters = {},
  ): Envelope<ConsignmentStockAgreement[]> {
    return this.http.get<ConsignmentEnvelope<ConsignmentStockAgreement[]>>(
      `${this.base}/agreements`,
      {
        params: toHttpParams(filters),
      },
    );
  }

  getAgreement(id: string): Envelope<ConsignmentStockAgreement> {
    return this.http.get<ConsignmentEnvelope<ConsignmentStockAgreement>>(
      `${this.base}/agreements/${id}`,
    );
  }

  saveAgreement(
    payload: Partial<ConsignmentStockAgreementPayload>,
    id: string | null,
  ): Envelope<ConsignmentStockAgreement> {
    return id === null
      ? this.http.post<ConsignmentEnvelope<ConsignmentStockAgreement>>(
          `${this.base}/agreements`,
          payload,
        )
      : this.http.put<ConsignmentEnvelope<ConsignmentStockAgreement>>(
          `${this.base}/agreements/${id}`,
          payload,
        );
  }

  deleteAgreement(id: string): Envelope<null> {
    return this.http.delete<ConsignmentEnvelope<null>>(`${this.base}/agreements/${id}`);
  }

  // --- Dispatch, returns and replenishment ---

  dispatch(
    agreementId: string,
    payload: ConsignmentDispatchPayload,
  ): Envelope<ConsignmentDocumentResult> {
    return this.http.post<ConsignmentEnvelope<ConsignmentDocumentResult>>(
      `${this.base}/agreements/${agreementId}/dispatch`,
      payload,
    );
  }

  registerReturn(
    agreementId: string,
    payload: ConsignmentReturnPayload,
  ): Envelope<ConsignmentDocumentResult> {
    return this.http.post<ConsignmentEnvelope<ConsignmentDocumentResult>>(
      `${this.base}/agreements/${agreementId}/returns`,
      payload,
    );
  }

  replenish(
    agreementId: string,
    payload: ConsignmentReplenishPayload,
  ): Envelope<ConsignmentReplenishResult> {
    return this.http.post<ConsignmentEnvelope<ConsignmentReplenishResult>>(
      `${this.base}/agreements/${agreementId}/replenish`,
      payload,
    );
  }

  listReplenishmentSuggestions(): Envelope<ConsignmentReplenishmentSuggestion[]> {
    return this.http.get<ConsignmentEnvelope<ConsignmentReplenishmentSuggestion[]>>(
      `${this.base}/replenishment-suggestions`,
    );
  }

  // --- Lots ---

  listLots(filters: ConsignmentLotFilters = {}): Envelope<ConsignmentLot[]> {
    return this.http.get<ConsignmentEnvelope<ConsignmentLot[]>>(`${this.base}/lots`, {
      params: toHttpParams(filters),
    });
  }

  forceInvoice(lotId: string): Envelope<ConsignmentForceInvoiceResult> {
    return this.http.post<ConsignmentEnvelope<ConsignmentForceInvoiceResult>>(
      `${this.base}/lots/${lotId}/force-invoice`,
      {},
    );
  }

  // --- Consumption declarations ---

  previewConsumption(
    agreementId: string,
    payload: ConsignmentConsumptionPayload,
  ): Envelope<ConsignmentConsumptionResult> {
    return this.http.post<ConsignmentEnvelope<ConsignmentConsumptionResult>>(
      `${this.base}/agreements/${agreementId}/consumption/preview`,
      payload,
    );
  }

  declareConsumption(
    agreementId: string,
    payload: ConsignmentConsumptionPayload,
  ): Envelope<ConsignmentConsumptionResult> {
    return this.http.post<ConsignmentEnvelope<ConsignmentConsumptionResult>>(
      `${this.base}/agreements/${agreementId}/consumption`,
      payload,
    );
  }

  listDeclarations(
    filters: ConsignmentDeclarationFilters = {},
  ): Envelope<ConsignmentDeclaration[]> {
    return this.http.get<ConsignmentEnvelope<ConsignmentDeclaration[]>>(
      `${this.base}/declarations`,
      {
        params: toHttpParams(filters),
      },
    );
  }

  // --- Official register and valuation ---

  listRegister(filters: ConsignmentRegisterFilters = {}): Envelope<ConsignmentRegisterEntry[]> {
    return this.http.get<ConsignmentEnvelope<ConsignmentRegisterEntry[]>>(`${this.base}/register`, {
      params: toHttpParams(filters),
    });
  }

  exportRegister(filters: ConsignmentRegisterFilters, format: 'csv' | 'pdf'): Observable<Blob> {
    return this.http.get(`${this.base}/register/export`, {
      params: toHttpParams({ ...filters, format }),
      responseType: 'blob',
    });
  }

  getValuation(): Envelope<ConsignmentValuation> {
    return this.http.get<ConsignmentEnvelope<ConsignmentValuation>>(`${this.base}/valuation`);
  }
}
