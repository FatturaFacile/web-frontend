import { HttpClient } from '@angular/common/http';
import { inject, Service } from '@angular/core';
import { environment } from '@env';
import { Observable } from 'rxjs';
import { toHttpParams } from '../http/laravel-http.utils';
import {
  CrBatch,
  CrBatchFilters,
  CrCreditLine,
  CrCreditLinePayload,
  CrDashboardBank,
  CrDictionary,
  CrEligibleFilters,
  CrEligibleInstallment,
  CrEnvelope,
  CrFileKind,
  CrMandate,
  CrMandateFilters,
  CrMandatePayload,
  CrPage,
  CrPenaltyNote,
  CrProcessResult,
  CrProcessUnpaidPayload,
  CrRemittancePayload,
  CrSettleSummary,
  CrSimulation,
  CrUnpaidDashboard,
  CrUnpaidFilters,
} from '../models';

type Envelope<T, M = Record<string, unknown>> = Observable<CrEnvelope<T, M>>;

/** Endpoints of the collection remittances module (Mod 146). */
@Service()
export class CollectionRemittancesApiService {
  private readonly http = inject(HttpClient);
  private readonly base = `${environment.apiBaseUrl}/collection-remittances`;

  getDictionary(): Envelope<CrDictionary> {
    return this.http.get<CrEnvelope<CrDictionary>>(`${this.base}/dictionary`);
  }

  // --- Workbench ---

  getEligibleInstallments(filters: CrEligibleFilters = {}): Envelope<CrEligibleInstallment[]> {
    return this.http.get<CrEnvelope<CrEligibleInstallment[]>>(`${this.base}/eligible-installments`, {
      params: toHttpParams(filters),
    });
  }

  simulateRemittance(payload: CrRemittancePayload): Envelope<CrSimulation> {
    return this.http.post<CrEnvelope<CrSimulation>>(`${this.base}/remittances/simulate`, payload);
  }

  createRemittance(payload: CrRemittancePayload): Envelope<CrBatch> {
    return this.http.post<CrEnvelope<CrBatch>>(`${this.base}/remittances`, payload);
  }

  createAdvanceOrFactoring(payload: CrRemittancePayload): Envelope<CrBatch> {
    return this.http.post<CrEnvelope<CrBatch>>(`${this.base}/remittances/advance-factoring`, payload);
  }

  // --- Batches ---

  listBatches(filters: CrBatchFilters = {}): Observable<CrPage<CrBatch>> {
    return this.http.get<CrPage<CrBatch>>(`${this.base}/remittances`, { params: toHttpParams(filters) });
  }

  getBatch(id: string): Envelope<CrBatch> {
    return this.http.get<CrEnvelope<CrBatch>>(`${this.base}/remittances/${id}`);
  }

  generateBatchFile(id: string): Envelope<CrBatch> {
    return this.http.post<CrEnvelope<CrBatch>>(`${this.base}/remittances/${id}/generate-file`, {});
  }

  submitBatch(id: string): Envelope<CrBatch> {
    return this.http.post<CrEnvelope<CrBatch>>(`${this.base}/remittances/${id}/submit`, {});
  }

  downloadBatchFile(id: string, kind: CrFileKind = 'main'): Observable<Blob> {
    return this.http.get(`${this.base}/remittances/${id}/download`, {
      params: toHttpParams({ kind }),
      responseType: 'blob',
    });
  }

  recallItem(itemId: string): Envelope<unknown> {
    return this.http.post<CrEnvelope<unknown>>(`${this.base}/remittance-items/${itemId}/recall`, {});
  }

  settleMatured(asOf?: string | null, batchId?: string | null): Envelope<CrSettleSummary> {
    return this.http.post<CrEnvelope<CrSettleSummary>>(`${this.base}/remittances/settle-matured`, {
      as_of: asOf ?? null,
      batch_id: batchId ?? null,
    });
  }

  // --- Credit lines ---

  getCreditLinesDashboard(bankAccountId?: string | null): Envelope<CrDashboardBank[]> {
    return this.http.get<CrEnvelope<CrDashboardBank[]>>(`${this.base}/credit-lines/dashboard`, {
      params: toHttpParams({ bank_account_id: bankAccountId }),
    });
  }

  listCreditLines(bankAccountId?: string | null): Observable<CrPage<CrCreditLine>> {
    return this.http.get<CrPage<CrCreditLine>>(`${this.base}/credit-lines`, {
      params: toHttpParams({ bank_account_id: bankAccountId, per_page: 100 }),
    });
  }

  createCreditLine(payload: CrCreditLinePayload): Envelope<CrCreditLine> {
    return this.http.post<CrEnvelope<CrCreditLine>>(`${this.base}/credit-lines`, payload);
  }

  updateCreditLine(id: string, payload: CrCreditLinePayload): Envelope<CrCreditLine> {
    return this.http.put<CrEnvelope<CrCreditLine>>(`${this.base}/credit-lines/${id}`, payload);
  }

  // --- Mandates ---

  listMandates(filters: CrMandateFilters = {}): Observable<CrPage<CrMandate>> {
    return this.http.get<CrPage<CrMandate>>(`${this.base}/mandates`, { params: toHttpParams(filters) });
  }

  getMandate(id: string): Envelope<CrMandate> {
    return this.http.get<CrEnvelope<CrMandate>>(`${this.base}/mandates/${id}`);
  }

  createMandate(payload: CrMandatePayload): Envelope<CrMandate> {
    return this.http.post<CrEnvelope<CrMandate>>(`${this.base}/mandates`, payload);
  }

  updateMandate(id: string, payload: Partial<CrMandatePayload>): Envelope<CrMandate> {
    return this.http.put<CrEnvelope<CrMandate>>(`${this.base}/mandates/${id}`, payload);
  }

  uploadMandateDocument(id: string, file: File, signedAt?: string | null): Envelope<CrMandate> {
    const form = new FormData();
    form.append('document', file);
    if (signedAt) {
      form.append('signed_at', signedAt);
    }
    return this.http.post<CrEnvelope<CrMandate>>(`${this.base}/mandates/${id}/document`, form);
  }

  activateMandate(id: string): Envelope<CrMandate> {
    return this.http.post<CrEnvelope<CrMandate>>(`${this.base}/mandates/${id}/activate`, {});
  }

  suspendMandate(id: string): Envelope<CrMandate> {
    return this.http.post<CrEnvelope<CrMandate>>(`${this.base}/mandates/${id}/suspend`, {});
  }

  revokeMandate(id: string, reason: string): Envelope<CrMandate> {
    return this.http.post<CrEnvelope<CrMandate>>(`${this.base}/mandates/${id}/revoke`, { reason });
  }

  downloadMandatePdf(id: string): Observable<Blob> {
    return this.http.get(`${this.base}/mandates/${id}/pdf`, { responseType: 'blob' });
  }

  // --- Unpaid returns ---

  getUnpaidDashboard(filters: CrUnpaidFilters = {}): Envelope<CrUnpaidDashboard> {
    return this.http.get<CrEnvelope<CrUnpaidDashboard>>(`${this.base}/unpaids/dashboard`, {
      params: toHttpParams(filters),
    });
  }

  processUnpaids(payload: CrProcessUnpaidPayload): Envelope<CrProcessResult> {
    const form = new FormData();
    form.append('preview', payload.preview ? '1' : '0');
    if (payload.format) {
      form.append('format', payload.format);
    }
    if (payload.file) {
      form.append('file', payload.file);
    }
    (payload.entries ?? []).forEach((entry, index) => {
      for (const [key, value] of Object.entries(entry)) {
        if (value !== null && value !== undefined && value !== '') {
          form.append(`entries[${index}][${key}]`, String(value));
        }
      }
    });
    for (const key of ['return_date', 'default_bank_charges', 'default_penalty_rebill'] as const) {
      const value = payload[key];
      if (value !== null && value !== undefined && value !== '') {
        form.append(key, String(value));
      }
    }
    return this.http.post<CrEnvelope<CrProcessResult>>(`${this.base}/unpaids/process`, form);
  }

  issuePenaltyNote(id: string): Envelope<CrPenaltyNote> {
    return this.http.post<CrEnvelope<CrPenaltyNote>>(`${this.base}/penalty-notes/${id}/issue`, {});
  }

  markPenaltyNotePaid(id: string): Envelope<CrPenaltyNote> {
    return this.http.post<CrEnvelope<CrPenaltyNote>>(`${this.base}/penalty-notes/${id}/mark-paid`, {});
  }
}
