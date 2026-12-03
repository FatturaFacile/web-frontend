import { HttpClient } from '@angular/common/http';
import { inject, Service } from '@angular/core';
import { environment } from '@env';
import { Observable } from 'rxjs';
import { toHttpParams } from '../http/laravel-http.utils';
import {
  TeCrossBorderSummary,
  TeDetermination,
  TeDeterminationPayload,
  TeDictionary,
  TeEnvelope,
  TeIntervalPayload,
  TeOssRegimeType,
  TeOssReturn,
  TeProRataPayload,
  TeProRataPreview,
  TeRule,
  TeSavedVatCode,
  TeSettings,
  TeSettingsPayload,
  TeVatCode,
  TeVatRateFilters,
  TeXmlExport,
} from '../models';

type Envelope<T> = Observable<TeEnvelope<T>>;

/** Endpoints of the international tax rules engine (Mod 184). */
@Service()
export class TaxEngineApiService {
  private readonly http = inject(HttpClient);
  private readonly base = `${environment.apiBaseUrl}/tax-engine`;

  // --- Dictionary ---

  getDictionary(): Envelope<TeDictionary> {
    return this.http.get<TeEnvelope<TeDictionary>>(`${this.base}/dictionary`);
  }

  // --- Rates and decision matrix ---

  listVatRates(filters: TeVatRateFilters = {}): Envelope<TeVatCode[]> {
    return this.http.get<TeEnvelope<TeVatCode[]>>(`${this.base}/vat-rates`, {
      params: toHttpParams({ ...filters }),
    });
  }

  saveInterval(
    vatCodeId: string,
    payload: TeIntervalPayload,
    intervalId?: string,
  ): Envelope<TeSavedVatCode> {
    return intervalId
      ? this.http.put<TeEnvelope<TeSavedVatCode>>(
          `${this.base}/vat-rates/${vatCodeId}/intervals/${intervalId}`,
          payload,
        )
      : this.http.post<TeEnvelope<TeSavedVatCode>>(
          `${this.base}/vat-rates/${vatCodeId}/intervals`,
          payload,
        );
  }

  deleteInterval(intervalId: string): Envelope<null> {
    return this.http.delete<TeEnvelope<null>>(`${this.base}/vat-rates/intervals/${intervalId}`);
  }

  listRules(): Envelope<TeRule[]> {
    return this.http.get<TeEnvelope<TeRule[]>>(`${this.base}/rules`);
  }

  // --- Determination and split ---

  determine(payload: TeDeterminationPayload): Envelope<TeDetermination> {
    return this.http.post<TeEnvelope<TeDetermination>>(`${this.base}/determine`, payload);
  }

  previewProRata(payload: TeProRataPayload): Envelope<TeProRataPreview> {
    return this.http.post<TeEnvelope<TeProRataPreview>>(`${this.base}/pro-rata`, payload);
  }

  // --- Cross-border dashboard and settings ---

  getSummary(year: number, quarter?: number | null): Envelope<TeCrossBorderSummary> {
    return this.http.get<TeEnvelope<TeCrossBorderSummary>>(`${this.base}/cross-border/summary`, {
      params: toHttpParams({ year, quarter: quarter ?? undefined }),
    });
  }

  getSettings(): Envelope<TeSettings> {
    return this.http.get<TeEnvelope<TeSettings>>(`${this.base}/settings`);
  }

  saveSettings(payload: TeSettingsPayload): Envelope<TeSettings> {
    return this.http.put<TeEnvelope<TeSettings>>(`${this.base}/settings`, payload);
  }

  // --- OSS / IOSS returns ---

  listReturns(year?: number): Envelope<TeOssReturn[]> {
    return this.http.get<TeEnvelope<TeOssReturn[]>>(`${this.base}/oss-returns`, {
      params: toHttpParams({ year }),
    });
  }

  getReturn(id: string): Envelope<TeOssReturn> {
    return this.http.get<TeEnvelope<TeOssReturn>>(`${this.base}/oss-returns/${id}`);
  }

  compileReturn(regimeType: TeOssRegimeType, quarterPeriod: string): Envelope<TeOssReturn> {
    return this.http.post<TeEnvelope<TeOssReturn>>(`${this.base}/oss-returns/compile`, {
      regime_type: regimeType,
      quarter_period: quarterPeriod,
    });
  }

  exportReturnXml(id: string): Envelope<TeXmlExport> {
    return this.http.post<TeEnvelope<TeXmlExport>>(`${this.base}/oss-returns/${id}/export-xml`, {});
  }

  downloadReturnXml(id: string): Observable<Blob> {
    return this.http.get(`${this.base}/oss-returns/${id}/xml`, { responseType: 'blob' });
  }

  submitReturn(id: string): Envelope<TeOssReturn> {
    return this.http.post<TeEnvelope<TeOssReturn>>(`${this.base}/oss-returns/${id}/submit`, {});
  }
}
