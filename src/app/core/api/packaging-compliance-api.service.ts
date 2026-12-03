import { HttpClient, HttpParams } from '@angular/common/http';
import { inject, Service } from '@angular/core';
import { environment } from '@env';
import { Observable } from 'rxjs';
import { toHttpParams } from '../http/laravel-http.utils';
import {
  PkgBalance,
  PkgContainer,
  PkgContainerPayload,
  PkgContainerSuggestion,
  PkgDdtPackaging,
  PkgDeclaration,
  PkgDeclarationFilters,
  PkgDeclarationPayload,
  PkgEnvelope,
  PkgEstimate,
  PkgEstimatePayload,
  PkgExportFormat,
  PkgInvoicePackaging,
  PkgLedgerEntry,
  PkgLedgerFilters,
  PkgMovementPayload,
  PkgOptionsResponse,
  PkgPartnerProfile,
  PkgPartnerProfilePayload,
  PkgPartnerStatement,
  PkgReconcilePayload,
  PkgReconcileResult,
  PkgSpec,
  PkgSpecResponse,
  PkgTariff,
  PkgTariffFilters,
  PkgTariffPayload,
} from '../models';

type Envelope<T> = Observable<PkgEnvelope<T>>;

/** Endpoints of the packaging and environmental contributions module (Mod 151). */
@Service()
export class PackagingComplianceApiService {
  private readonly http = inject(HttpClient);
  private readonly base = environment.apiBaseUrl;

  // --- Options ---

  getOptions(): Envelope<PkgOptionsResponse> {
    return this.http.get<PkgEnvelope<PkgOptionsResponse>>(`${this.base}/packaging/options`);
  }

  // --- Product specification and estimate ---

  getSpec(productId: string): Envelope<PkgSpecResponse> {
    return this.http.get<PkgEnvelope<PkgSpecResponse>>(
      `${this.base}/products/${productId}/packaging-spec`,
    );
  }

  saveSpec(productId: string, levels: PkgSpec[]): Envelope<PkgSpecResponse> {
    return this.http.put<PkgEnvelope<PkgSpecResponse>>(
      `${this.base}/products/${productId}/packaging-spec`,
      { levels },
    );
  }

  estimate(payload: PkgEstimatePayload): Envelope<PkgEstimate> {
    return this.http.post<PkgEnvelope<PkgEstimate>>(`${this.base}/packaging/estimate`, payload);
  }

  // --- Partner profile ---

  getProfile(contactId: string): Envelope<PkgPartnerProfile> {
    return this.http.get<PkgEnvelope<PkgPartnerProfile>>(
      `${this.base}/contacts/${contactId}/environmental-profile`,
    );
  }

  saveProfile(contactId: string, payload: PkgPartnerProfilePayload): Envelope<PkgPartnerProfile> {
    return this.http.put<PkgEnvelope<PkgPartnerProfile>>(
      `${this.base}/contacts/${contactId}/environmental-profile`,
      payload,
    );
  }

  // --- Tariffs ---

  listTariffs(filters: PkgTariffFilters = {}): Envelope<PkgTariff[]> {
    return this.http.get<PkgEnvelope<PkgTariff[]>>(`${this.base}/packaging/tariffs`, {
      params: toHttpParams(filters),
    });
  }

  saveTariff(payload: PkgTariffPayload, id: string | null): Envelope<PkgTariff> {
    return id === null
      ? this.http.post<PkgEnvelope<PkgTariff>>(`${this.base}/packaging/tariffs`, payload)
      : this.http.put<PkgEnvelope<PkgTariff>>(`${this.base}/packaging/tariffs/${id}`, payload);
  }

  deleteTariff(id: string): Envelope<null> {
    return this.http.delete<PkgEnvelope<null>>(`${this.base}/packaging/tariffs/${id}`);
  }

  // --- Container master ---

  listContainers(): Envelope<PkgContainer[]> {
    return this.http.get<PkgEnvelope<PkgContainer[]>>(`${this.base}/packaging/container-types`);
  }

  saveContainer(payload: PkgContainerPayload, id: string | null): Envelope<PkgContainer> {
    return id === null
      ? this.http.post<PkgEnvelope<PkgContainer>>(`${this.base}/packaging/container-types`, payload)
      : this.http.put<PkgEnvelope<PkgContainer>>(
          `${this.base}/packaging/container-types/${id}`,
          payload,
        );
  }

  deleteContainer(id: string): Envelope<null> {
    return this.http.delete<PkgEnvelope<null>>(`${this.base}/packaging/container-types/${id}`);
  }

  // --- Returnable ledger ---

  listLedger(filters: PkgLedgerFilters = {}): Envelope<PkgLedgerEntry[]> {
    return this.http.get<PkgEnvelope<PkgLedgerEntry[]>>(
      `${this.base}/packaging/returnables/ledger`,
      { params: toHttpParams(filters) },
    );
  }

  listBalances(filters: PkgLedgerFilters = {}): Envelope<PkgBalance[]> {
    return this.http.get<PkgEnvelope<PkgBalance[]>>(`${this.base}/packaging/returnables/balances`, {
      params: toHttpParams(filters),
    });
  }

  getStatement(partnerId: string): Envelope<PkgPartnerStatement> {
    return this.http.get<PkgEnvelope<PkgPartnerStatement>>(
      `${this.base}/packaging/returnables/partners/${partnerId}/statement`,
    );
  }

  recordMovement(payload: PkgMovementPayload): Envelope<PkgLedgerEntry> {
    return this.http.post<PkgEnvelope<PkgLedgerEntry>>(
      `${this.base}/packaging/returnables/movements`,
      payload,
    );
  }

  reconcile(payload: PkgReconcilePayload): Envelope<PkgReconcileResult> {
    return this.http.post<PkgEnvelope<PkgReconcileResult>>(
      `${this.base}/packaging/returnables/reconcile`,
      payload,
    );
  }

  // --- Documents ---

  getDdtPackaging(deliveryNoteId: string): Envelope<PkgDdtPackaging> {
    return this.http.get<PkgEnvelope<PkgDdtPackaging>>(
      `${this.base}/ddt/${deliveryNoteId}/packaging`,
    );
  }

  getDdtSuggestions(deliveryNoteId: string): Envelope<{ containers: PkgContainerSuggestion[] }> {
    return this.http.get<PkgEnvelope<{ containers: PkgContainerSuggestion[] }>>(
      `${this.base}/ddt/${deliveryNoteId}/packaging/suggestions`,
    );
  }

  getInvoicePackaging(invoiceId: string): Envelope<PkgInvoicePackaging> {
    return this.http.get<PkgEnvelope<PkgInvoicePackaging>>(
      `${this.base}/invoices/${invoiceId}/packaging`,
    );
  }

  recalculateInvoice(invoiceId: string): Envelope<PkgInvoicePackaging> {
    return this.http.post<PkgEnvelope<PkgInvoicePackaging>>(
      `${this.base}/invoices/${invoiceId}/packaging/recalculate`,
      {},
    );
  }

  // --- Periodic declarations ---

  listDeclarations(filters: PkgDeclarationFilters = {}): Envelope<PkgDeclaration[]> {
    return this.http.get<PkgEnvelope<PkgDeclaration[]>>(`${this.base}/packaging/declarations`, {
      params: toHttpParams(filters),
    });
  }

  previewDeclaration(payload: PkgDeclarationPayload): Envelope<PkgDeclaration> {
    return this.http.post<PkgEnvelope<PkgDeclaration>>(
      `${this.base}/packaging/declarations/preview`,
      payload,
    );
  }

  createDeclaration(payload: PkgDeclarationPayload): Envelope<PkgDeclaration> {
    return this.http.post<PkgEnvelope<PkgDeclaration>>(
      `${this.base}/packaging/declarations`,
      payload,
    );
  }

  finalizeDeclaration(id: string): Envelope<PkgDeclaration> {
    return this.http.post<PkgEnvelope<PkgDeclaration>>(
      `${this.base}/packaging/declarations/${id}/finalize`,
      {},
    );
  }

  exportDeclaration(id: string, format: PkgExportFormat): Observable<Blob> {
    return this.http.get(`${this.base}/packaging/declarations/${id}/export`, {
      params: new HttpParams().set('format', format),
      responseType: 'blob',
    });
  }
}
