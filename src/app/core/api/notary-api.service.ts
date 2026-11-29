import { HttpClient } from '@angular/common/http';
import { inject, Service } from '@angular/core';
import { environment } from '@env';
import { Observable } from 'rxjs';
import { toHttpParams } from '../http/laravel-http.utils';
import {
  NtAmlPayload,
  NtArchiveReturn,
  NtArchiveReturnPayload,
  NtAsset,
  NtBillingDocument,
  NtChecklistItem,
  NtDashboard,
  NtDictionary,
  NtDossier,
  NtDossierDetail,
  NtDossierFilters,
  NtDossierPayload,
  NtDossierStatus,
  NtEnvelope,
  NtEscrow,
  NtEscrowStatus,
  NtInterestPayload,
  NtMovement,
  NtMui,
  NtMuiDebitPayload,
  NtMuiRegisterPayload,
  NtMuiTranscribePayload,
  NtPaymentPayload,
  NtParty,
  NtQuote,
  NtQuotePayload,
  NtReconciliation,
  NtReleasePayload,
  NtRepertoryEntry,
  NtRepertoryFilters,
} from '../models';

type Envelope<T> = Observable<NtEnvelope<T>>;

/** Endpoints of the notary offices module (Mod 361). */
@Service()
export class NotaryApiService {
  private readonly http = inject(HttpClient);
  private readonly base = `${environment.apiBaseUrl}/notary`;

  // --- Dictionary, dashboard and simulator ---

  getDictionary(): Envelope<NtDictionary> {
    return this.http.get<NtEnvelope<NtDictionary>>(`${this.base}/dictionary`);
  }

  getDashboard(): Envelope<NtDashboard> {
    return this.http.get<NtEnvelope<NtDashboard>>(`${this.base}/dashboard`);
  }

  quote(payload: NtQuotePayload): Envelope<NtQuote> {
    return this.http.post<NtEnvelope<NtQuote>>(`${this.base}/simulator/quote`, payload);
  }

  // --- Dossiers ---

  listDossiers(filters: NtDossierFilters = {}): Envelope<NtDossier[]> {
    return this.http.get<NtEnvelope<NtDossier[]>>(`${this.base}/dossiers`, {
      params: toHttpParams({ ...filters }),
    });
  }

  getDossier(id: string): Envelope<NtDossierDetail> {
    return this.http.get<NtEnvelope<NtDossierDetail>>(`${this.base}/dossiers/${id}`);
  }

  saveDossier(
    payload: Partial<NtDossierPayload>,
    id: string | null = null,
  ): Envelope<NtDossierDetail> {
    return id === null
      ? this.http.post<NtEnvelope<NtDossierDetail>>(`${this.base}/dossiers`, payload)
      : this.http.put<NtEnvelope<NtDossierDetail>>(`${this.base}/dossiers/${id}`, payload);
  }

  saveParties(id: string, parties: NtParty[]): Envelope<NtDossierDetail> {
    return this.http.put<NtEnvelope<NtDossierDetail>>(`${this.base}/dossiers/${id}/parties`, {
      parties,
    });
  }

  saveAssets(id: string, assets: NtAsset[]): Envelope<NtDossierDetail> {
    return this.http.put<NtEnvelope<NtDossierDetail>>(`${this.base}/dossiers/${id}/assets`, {
      assets,
    });
  }

  saveChecklist(id: string, items: NtChecklistItem[]): Envelope<NtDossierDetail> {
    return this.http.put<NtEnvelope<NtDossierDetail>>(`${this.base}/dossiers/${id}/checklist`, {
      items,
    });
  }

  saveAml(id: string, payload: NtAmlPayload): Envelope<NtDossierDetail> {
    return this.http.put<NtEnvelope<NtDossierDetail>>(`${this.base}/dossiers/${id}/aml`, payload);
  }

  transition(id: string, status: NtDossierStatus): Envelope<NtDossierDetail> {
    return this.http.post<NtEnvelope<NtDossierDetail>>(`${this.base}/dossiers/${id}/transition`, {
      status,
    });
  }

  stipulate(
    id: string,
    payload: { stipulation_at?: string | null; collected?: boolean } = {},
  ): Envelope<NtDossierDetail> {
    return this.http.post<NtEnvelope<NtDossierDetail>>(
      `${this.base}/dossiers/${id}/stipulate`,
      payload,
    );
  }

  // --- MUI / Grundbuch ---

  generateMui(dossierId: string): Envelope<NtMui> {
    return this.http.post<NtEnvelope<NtMui>>(`${this.base}/dossiers/${dossierId}/mui`, {});
  }

  getMuiXml(id: string): Observable<string> {
    return this.http.get(`${this.base}/mui/${id}/xml`, { responseType: 'text' });
  }

  transmitMui(id: string): Envelope<NtMui> {
    return this.http.post<NtEnvelope<NtMui>>(`${this.base}/mui/${id}/transmit`, {});
  }

  registerMui(id: string, payload: NtMuiRegisterPayload): Envelope<NtMui> {
    return this.http.post<NtEnvelope<NtMui>>(`${this.base}/mui/${id}/register`, payload);
  }

  transcribeMui(id: string, payload: NtMuiTranscribePayload): Envelope<NtMui> {
    return this.http.post<NtEnvelope<NtMui>>(`${this.base}/mui/${id}/transcribe`, payload);
  }

  rejectMui(id: string, reason: string): Envelope<NtMui> {
    return this.http.post<NtEnvelope<NtMui>>(`${this.base}/mui/${id}/reject`, { reason });
  }

  voltura(id: string, reference: string): Envelope<NtMui> {
    return this.http.post<NtEnvelope<NtMui>>(`${this.base}/mui/${id}/voltura`, { reference });
  }

  // --- Billing ---

  createQuote(dossierId: string): Envelope<NtBillingDocument> {
    return this.http.post<NtEnvelope<NtBillingDocument>>(
      `${this.base}/dossiers/${dossierId}/billing/quote`,
      {},
    );
  }

  createInvoice(dossierId: string): Envelope<NtBillingDocument> {
    return this.http.post<NtEnvelope<NtBillingDocument>>(
      `${this.base}/dossiers/${dossierId}/billing/invoice`,
      {},
    );
  }

  // --- Repertory and archive returns ---

  listRepertory(filters: NtRepertoryFilters = {}): Envelope<NtRepertoryEntry[]> {
    return this.http.get<NtEnvelope<NtRepertoryEntry[]>>(`${this.base}/repertory`, {
      params: toHttpParams({ ...filters }),
    });
  }

  listArchiveReturns(year?: number): Envelope<NtArchiveReturn[]> {
    return this.http.get<NtEnvelope<NtArchiveReturn[]>>(`${this.base}/archive-returns`, {
      params: toHttpParams({ year }),
    });
  }

  generateArchiveReturn(payload: NtArchiveReturnPayload): Envelope<NtArchiveReturn> {
    return this.http.post<NtEnvelope<NtArchiveReturn>>(`${this.base}/archive-returns`, payload);
  }

  exportArchiveReturn(id: string): Observable<Blob> {
    return this.http.get(`${this.base}/archive-returns/${id}/export`, { responseType: 'blob' });
  }

  // --- Dedicated account and escrow ledger ---

  getReconciliation(): Envelope<NtReconciliation> {
    return this.http.get<NtEnvelope<NtReconciliation>>(`${this.base}/ledger/reconciliation`);
  }

  listMovements(filters: { dossier_id?: string; bucket?: string } = {}): Envelope<NtMovement[]> {
    return this.http.get<NtEnvelope<NtMovement[]>>(`${this.base}/ledger/movements`, {
      params: toHttpParams({ ...filters }),
    });
  }

  listEscrows(status?: NtEscrowStatus): Envelope<NtEscrow[]> {
    return this.http.get<NtEnvelope<NtEscrow[]>>(`${this.base}/ledger/escrows`, {
      params: toHttpParams({ status }),
    });
  }

  registerPayment(payload: NtPaymentPayload): Envelope<NtMovement[]> {
    return this.http.post<NtEnvelope<NtMovement[]>>(`${this.base}/ledger/payments`, payload);
  }

  matchMuiDebit(payload: NtMuiDebitPayload): Envelope<NtMovement> {
    return this.http.post<NtEnvelope<NtMovement>>(`${this.base}/ledger/mui-debits`, payload);
  }

  releaseEscrow(id: string, payload: NtReleasePayload): Envelope<NtEscrow> {
    return this.http.post<NtEnvelope<NtEscrow>>(
      `${this.base}/ledger/escrows/${id}/release`,
      payload,
    );
  }

  accrueInterest(payload: NtInterestPayload): Envelope<NtMovement> {
    return this.http.post<NtEnvelope<NtMovement>>(`${this.base}/ledger/interest`, payload);
  }

  remitInterest(payload: NtInterestPayload): Envelope<NtMovement> {
    return this.http.post<NtEnvelope<NtMovement>>(`${this.base}/ledger/interest/remit`, payload);
  }
}
