import { HttpClient } from '@angular/common/http';
import { inject, Service } from '@angular/core';
import { environment } from '@env';
import { Observable } from 'rxjs';
import { toHttpParams } from '../http/http-params.utils';
import {
  BpAccountDefault,
  BpAccountDefaultPayload,
  BpAttachment,
  BpCastelletto,
  BpDashboard,
  BpDictionary,
  BpDossier,
  BpDossierFilters,
  BpDossierUpdatePayload,
  BpEffect,
  BpEffectDetailsPayload,
  BpEffectFilters,
  BpEffectPayload,
  BpEligibleInstallment,
  BpEndorsePayload,
  BpEnvelope,
  BpList,
  BpListFilters,
  BpListPayload,
  BpPage,
  BpQuote,
  BpRenewalFigures,
  BpRenewPayload,
  BpRenewResult,
  BpReturnPayload,
  BpReturnPreview,
  BpScanSide,
  BpSettlePayload,
  BpStampAssessment,
  BpStampPayload,
  BpStampRule,
  BpStampRulePayload,
  BpSupplierOpenItem,
} from '../models';

type Envelope<T, M = Record<string, unknown>> = Observable<BpEnvelope<T, M>>;

/** Endpoints of the bills of exchange and checks portfolio (Mod 229). */
@Service()
export class BillsPortfolioApiService {
  private readonly http = inject(HttpClient);
  private readonly base = `${environment.apiBaseUrl}/bills-portfolio`;

  getDictionary(): Envelope<BpDictionary> {
    return this.http.get<BpEnvelope<BpDictionary>>(`${this.base}/dictionary`);
  }

  getDashboard(): Envelope<BpDashboard> {
    return this.http.get<BpEnvelope<BpDashboard>>(`${this.base}/dashboard`);
  }

  // --- Vault ---

  listEffects(filters: BpEffectFilters = {}): Observable<BpPage<BpEffect>> {
    return this.http.get<BpPage<BpEffect>>(`${this.base}/effects`, {
      params: toHttpParams(filters),
    });
  }

  getEffect(id: string): Envelope<BpEffect> {
    return this.http.get<BpEnvelope<BpEffect>>(`${this.base}/effects/${id}`);
  }

  registerEffect(payload: BpEffectPayload): Envelope<BpEffect> {
    return this.http.post<BpEnvelope<BpEffect>>(`${this.base}/effects`, payload);
  }

  updateEffect(id: string, payload: BpEffectDetailsPayload): Envelope<BpEffect> {
    return this.http.put<BpEnvelope<BpEffect>>(`${this.base}/effects/${id}`, payload);
  }

  calculateStampDuty(payload: BpStampPayload): Envelope<BpStampAssessment> {
    return this.http.post<BpEnvelope<BpStampAssessment>>(
      `${this.base}/stamp-duty/calculate`,
      payload,
    );
  }

  getEligibleInstallments(customerId: string): Envelope<BpEligibleInstallment[]> {
    return this.http.get<BpEnvelope<BpEligibleInstallment[]>>(
      `${this.base}/eligible-installments`,
      {
        params: toHttpParams({ customer_id: customerId }),
      },
    );
  }

  getSupplierOpenItems(supplierId: string): Envelope<BpSupplierOpenItem[]> {
    return this.http.get<BpEnvelope<BpSupplierOpenItem[]>>(`${this.base}/supplier-open-items`, {
      params: toHttpParams({ supplier_id: supplierId }),
    });
  }

  uploadScan(id: string, side: BpScanSide, file: File): Envelope<BpAttachment> {
    const body = new FormData();
    body.append('side', side);
    body.append('scan', file);
    return this.http.post<BpEnvelope<BpAttachment>>(`${this.base}/effects/${id}/scans`, body);
  }

  downloadScan(id: string, scanId: string): Observable<Blob> {
    return this.http.get(`${this.base}/effects/${id}/scans/${scanId}`, { responseType: 'blob' });
  }

  downloadForm(id: string, language?: string | null): Observable<Blob> {
    return this.http.get(`${this.base}/effects/${id}/form`, {
      params: toHttpParams({ language }),
      responseType: 'blob',
    });
  }

  endorse(id: string, payload: BpEndorsePayload): Envelope<BpEffect> {
    return this.http.post<BpEnvelope<BpEffect>>(`${this.base}/effects/${id}/endorse`, payload);
  }

  settle(id: string, payload: BpSettlePayload): Envelope<BpEffect> {
    return this.http.post<BpEnvelope<BpEffect>>(`${this.base}/effects/${id}/settle`, payload);
  }

  previewRenewal(id: string, payload: BpRenewPayload): Envelope<BpRenewalFigures> {
    return this.http.post<BpEnvelope<BpRenewalFigures>>(
      `${this.base}/effects/${id}/renewal-preview`,
      payload,
    );
  }

  renew(id: string, payload: BpRenewPayload): Envelope<BpRenewResult> {
    return this.http.post<BpEnvelope<BpRenewResult>>(`${this.base}/effects/${id}/renew`, payload);
  }

  // --- Bank lists ---

  listLists(filters: BpListFilters = {}): Observable<BpPage<BpList>> {
    return this.http.get<BpPage<BpList>>(`${this.base}/lists`, { params: toHttpParams(filters) });
  }

  getList(id: string): Envelope<BpList> {
    return this.http.get<BpEnvelope<BpList>>(`${this.base}/lists/${id}`);
  }

  quoteList(payload: BpListPayload): Envelope<BpQuote> {
    return this.http.post<BpEnvelope<BpQuote>>(`${this.base}/lists/quote`, payload);
  }

  createList(payload: BpListPayload): Envelope<BpList> {
    return this.http.post<BpEnvelope<BpList>>(`${this.base}/lists`, payload);
  }

  depositChecks(payload: BpListPayload): Envelope<BpList> {
    return this.http.post<BpEnvelope<BpList>>(`${this.base}/check-deposits`, payload);
  }

  deleteList(id: string): Envelope<null> {
    return this.http.delete<BpEnvelope<null>>(`${this.base}/lists/${id}`);
  }

  presentList(id: string): Envelope<BpList> {
    return this.http.post<BpEnvelope<BpList>>(`${this.base}/lists/${id}/present`, {});
  }

  creditList(id: string, creditedAt?: string | null): Envelope<BpList> {
    return this.http.post<BpEnvelope<BpList>>(`${this.base}/lists/${id}/credit`, {
      credited_at: creditedAt ?? null,
    });
  }

  settleList(id: string, settledAt?: string | null, effectIds?: string[]): Envelope<BpList> {
    return this.http.post<BpEnvelope<BpList>>(`${this.base}/lists/${id}/settle`, {
      settled_at: settledAt ?? null,
      effect_ids: effectIds ?? null,
    });
  }

  downloadListPdf(id: string, language?: string | null): Observable<Blob> {
    return this.http.get(`${this.base}/lists/${id}/pdf`, {
      params: toHttpParams({ language }),
      responseType: 'blob',
    });
  }

  downloadListCsv(id: string): Observable<Blob> {
    return this.http.get(`${this.base}/lists/${id}/export`, { responseType: 'blob' });
  }

  // --- Dossiers ---

  listDossiers(filters: BpDossierFilters = {}): Observable<BpPage<BpDossier>> {
    return this.http.get<BpPage<BpDossier>>(`${this.base}/dossiers`, {
      params: toHttpParams(filters),
    });
  }

  previewReturn(effectId: string, payload: BpReturnPayload): Envelope<BpReturnPreview> {
    return this.http.post<BpEnvelope<BpReturnPreview>>(
      `${this.base}/effects/${effectId}/return-preview`,
      payload,
    );
  }

  registerReturn(effectId: string, payload: BpReturnPayload): Envelope<BpDossier> {
    return this.http.post<BpEnvelope<BpDossier>>(
      `${this.base}/effects/${effectId}/return`,
      payload,
    );
  }

  updateDossier(id: string, payload: BpDossierUpdatePayload): Envelope<BpDossier> {
    return this.http.put<BpEnvelope<BpDossier>>(`${this.base}/dossiers/${id}`, payload);
  }

  rechargeDossier(id: string): Envelope<BpDossier> {
    return this.http.post<BpEnvelope<BpDossier>>(`${this.base}/dossiers/${id}/recharge`, {});
  }

  // --- Settings ---

  getCastelletto(): Envelope<BpCastelletto[]> {
    return this.http.get<BpEnvelope<BpCastelletto[]>>(`${this.base}/castelletto`);
  }

  setCeiling(bankAccountId: string, amount: number | string): Envelope<BpCastelletto> {
    return this.http.put<BpEnvelope<BpCastelletto>>(`${this.base}/castelletto/${bankAccountId}`, {
      fido_castelletto_sbf_sconto: amount,
    });
  }

  getStampRules(): Envelope<BpStampRule[]> {
    return this.http.get<BpEnvelope<BpStampRule[]>>(`${this.base}/stamp-rules`);
  }

  saveStampRule(id: string | null, payload: BpStampRulePayload): Envelope<BpStampRule> {
    return id === null
      ? this.http.post<BpEnvelope<BpStampRule>>(`${this.base}/stamp-rules`, payload)
      : this.http.put<BpEnvelope<BpStampRule>>(`${this.base}/stamp-rules/${id}`, payload);
  }

  getAccountDefaults(): Envelope<BpAccountDefault[]> {
    return this.http.get<BpEnvelope<BpAccountDefault[]>>(`${this.base}/account-defaults`);
  }

  saveAccountDefault(role: string, payload: BpAccountDefaultPayload): Envelope<BpAccountDefault> {
    return this.http.put<BpEnvelope<BpAccountDefault>>(
      `${this.base}/account-defaults/${role}`,
      payload,
    );
  }
}
