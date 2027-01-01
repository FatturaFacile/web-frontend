import { HttpClient } from '@angular/common/http';
import { inject, Service } from '@angular/core';
import { environment } from '@env';
import { Observable } from 'rxjs';
import { toHttpParams } from '../http/http-params.utils';
import {
  AdrCatalogFilters,
  AdrDriverCertificate,
  AdrDriverPayload,
  AdrEnvelope,
  AdrMixedLoadingRule,
  AdrEvaluation,
  AdrLanguage,
  AdrLedgerFilters,
  AdrManualSendPayload,
  AdrProfile,
  AdrProfilePayload,
  AdrSdsAudience,
  AdrSdsDelivery,
  AdrSdsRevision,
  AdrSdsUploadPayload,
  AdrSimulationPayload,
  AdrUnEntry,
  AdrUnEntryPayload,
  AdrVehiclePayload,
  AdrVehicleProfile,
} from '../models';

type Envelope<T> = Observable<AdrEnvelope<T>>;

/** Endpoints of the dangerous goods module (Mod 236): UN catalogue, product profile, SDS revisions and ledger, ADR checks of the delivery notes. */
@Service()
export class DangerousGoodsApiService {
  private readonly http = inject(HttpClient);
  private readonly base = environment.apiBaseUrl;

  // --- UN catalogue ---

  listMixedLoadingRules(): Envelope<AdrMixedLoadingRule[]> {
    return this.http.get<AdrEnvelope<AdrMixedLoadingRule[]>>(
      `${this.base}/adr/mixed-loading-rules`,
    );
  }

  listCatalog(filters: AdrCatalogFilters = {}): Envelope<AdrUnEntry[]> {
    return this.http.get<AdrEnvelope<AdrUnEntry[]>>(`${this.base}/adr/un-catalog`, {
      params: toHttpParams(filters),
    });
  }

  saveCatalogEntry(payload: Partial<AdrUnEntryPayload>, id: string | null): Envelope<AdrUnEntry> {
    return id === null
      ? this.http.post<AdrEnvelope<AdrUnEntry>>(`${this.base}/adr/un-catalog`, payload)
      : this.http.put<AdrEnvelope<AdrUnEntry>>(`${this.base}/adr/un-catalog/${id}`, payload);
  }

  deleteCatalogEntry(id: string): Envelope<null> {
    return this.http.delete<AdrEnvelope<null>>(`${this.base}/adr/un-catalog/${id}`);
  }

  // --- Product profile ---

  getProfile(productId: string): Envelope<AdrProfile | null> {
    return this.http.get<AdrEnvelope<AdrProfile | null>>(
      `${this.base}/products/${productId}/dangerous-profile`,
    );
  }

  saveProfile(productId: string, payload: Partial<AdrProfilePayload>): Envelope<AdrProfile> {
    return this.http.put<AdrEnvelope<AdrProfile>>(
      `${this.base}/products/${productId}/dangerous-profile`,
      payload,
    );
  }

  // --- Safety data sheets ---

  listRevisions(productId: string): Envelope<AdrSdsRevision[]> {
    return this.http.get<AdrEnvelope<AdrSdsRevision[]>>(
      `${this.base}/products/${productId}/sds-revisions`,
    );
  }

  uploadRevision(
    productId: string,
    file: File,
    payload: AdrSdsUploadPayload,
  ): Envelope<AdrSdsRevision> {
    const form = new FormData();
    form.append('file', file, file.name);
    form.append('language', payload.language);
    form.append('revision_date', payload.revision_date);
    form.append('reach_compliant', payload.reach_compliant ? '1' : '0');
    form.append('opchim_compliant', payload.opchim_compliant ? '1' : '0');
    form.append('is_extended_sds', payload.is_extended_sds ? '1' : '0');
    for (const field of ['version_number', 'effective_date', 'change_summary'] as const) {
      const value = payload[field];
      if (value !== null && value !== '') {
        form.append(field, value);
      }
    }
    return this.http.post<AdrEnvelope<AdrSdsRevision>>(
      `${this.base}/products/${productId}/sds-revisions`,
      form,
    );
  }

  getAudience(revisionId: string): Envelope<AdrSdsAudience> {
    return this.http.get<AdrEnvelope<AdrSdsAudience>>(
      `${this.base}/sds-revisions/${revisionId}/audience`,
    );
  }

  publishRevision(revisionId: string): Envelope<AdrSdsRevision> {
    return this.http.post<AdrEnvelope<AdrSdsRevision>>(
      `${this.base}/sds-revisions/${revisionId}/publish`,
      { confirm: true },
    );
  }

  // --- Evidentiary ledger ---

  listDeliveries(filters: AdrLedgerFilters = {}): Envelope<AdrSdsDelivery[]> {
    return this.http.get<AdrEnvelope<AdrSdsDelivery[]>>(`${this.base}/sds-deliveries`, {
      params: toHttpParams(filters),
    });
  }

  manualSend(payload: AdrManualSendPayload): Envelope<AdrSdsDelivery> {
    return this.http.post<AdrEnvelope<AdrSdsDelivery>>(
      `${this.base}/sds-deliveries/manual-send`,
      payload,
    );
  }

  exportDeliveries(filters: AdrLedgerFilters, format: 'csv' | 'pdf'): Observable<Blob> {
    return this.http.get(`${this.base}/sds-deliveries/export`, {
      params: toHttpParams({ ...filters, format }),
      responseType: 'blob',
    });
  }

  // --- ADR evaluation ---

  simulate(payload: AdrSimulationPayload): Envelope<AdrEvaluation> {
    return this.http.post<AdrEnvelope<AdrEvaluation>>(
      `${this.base}/adr/calculate-simulation`,
      payload,
    );
  }

  getDeliveryNoteSummary(
    deliveryNoteId: string,
    language?: AdrLanguage | null,
  ): Envelope<AdrEvaluation> {
    return this.http.get<AdrEnvelope<AdrEvaluation>>(
      `${this.base}/ddt/${deliveryNoteId}/adr-summary`,
      {
        params: toHttpParams({ language: language ?? undefined }),
      },
    );
  }

  assignTransport(
    deliveryNoteId: string,
    driverCertificateId: string | null,
    vehicleProfileId: string | null,
  ): Envelope<AdrEvaluation> {
    return this.http.put<AdrEnvelope<AdrEvaluation>>(
      `${this.base}/ddt/${deliveryNoteId}/adr-assignment`,
      {
        driver_certificate_id: driverCertificateId,
        vehicle_profile_id: vehicleProfileId,
      },
    );
  }

  downloadInstructions(deliveryNoteId: string, language?: AdrLanguage | null): Observable<Blob> {
    return this.http.get(`${this.base}/ddt/${deliveryNoteId}/adr-instructions-pdf`, {
      params: toHttpParams({ language: language ?? undefined }),
      responseType: 'blob',
    });
  }

  // --- Drivers and vehicles ---

  listDrivers(): Envelope<AdrDriverCertificate[]> {
    return this.http.get<AdrEnvelope<AdrDriverCertificate[]>>(`${this.base}/adr/drivers`);
  }

  saveDriver(
    payload: Partial<AdrDriverPayload>,
    id: string | null,
  ): Envelope<AdrDriverCertificate> {
    return id === null
      ? this.http.post<AdrEnvelope<AdrDriverCertificate>>(`${this.base}/adr/drivers`, payload)
      : this.http.put<AdrEnvelope<AdrDriverCertificate>>(`${this.base}/adr/drivers/${id}`, payload);
  }

  deleteDriver(id: string): Envelope<null> {
    return this.http.delete<AdrEnvelope<null>>(`${this.base}/adr/drivers/${id}`);
  }

  listVehicles(): Envelope<AdrVehicleProfile[]> {
    return this.http.get<AdrEnvelope<AdrVehicleProfile[]>>(`${this.base}/adr/vehicles`);
  }

  saveVehicle(payload: Partial<AdrVehiclePayload>, id: string | null): Envelope<AdrVehicleProfile> {
    return id === null
      ? this.http.post<AdrEnvelope<AdrVehicleProfile>>(`${this.base}/adr/vehicles`, payload)
      : this.http.put<AdrEnvelope<AdrVehicleProfile>>(`${this.base}/adr/vehicles/${id}`, payload);
  }

  deleteVehicle(id: string): Envelope<null> {
    return this.http.delete<AdrEnvelope<null>>(`${this.base}/adr/vehicles/${id}`);
  }
}
