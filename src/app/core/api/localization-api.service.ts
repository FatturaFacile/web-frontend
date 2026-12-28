import { HttpClient, HttpParams } from '@angular/common/http';
import { inject, Service } from '@angular/core';
import { environment } from '@env';
import { Observable } from 'rxjs';
import {
  ApiResponse,
  LocalizationSettings,
  LocalizationSettingsPayload,
  PaginatedResponse,
  ResourceTranslations,
  ResourceTranslationsPayload,
  TranslatableResourceSlug,
  TranslationImportResult,
  TranslationListMeta,
  TranslationListParams,
  TranslationRow,
} from '../models';

/** Paginated translation rows; `meta` also carries the missing-key counter and the groups for the filter. */
export type TranslationListResponse = Omit<PaginatedResponse<TranslationRow>, 'meta'> & { meta: TranslationListMeta };

/** Localization engine: language settings, the translation editor and the per-locale texts of master data. */
@Service()
export class LocalizationApiService {
  private readonly http = inject(HttpClient);
  private readonly base = environment.apiBaseUrl;

  getSettings(): Observable<ApiResponse<LocalizationSettings>> {
    return this.http.get<ApiResponse<LocalizationSettings>>(`${this.base}/settings/localization`);
  }

  updateSettings(payload: LocalizationSettingsPayload): Observable<ApiResponse<LocalizationSettings>> {
    return this.http.put<ApiResponse<LocalizationSettings>>(`${this.base}/settings/localization`, payload);
  }

  listTranslations(params: TranslationListParams): Observable<TranslationListResponse> {
    let query = new HttpParams().set('filter[locale]', params.locale);
    if (params.group) {
      query = query.set('filter[group]', params.group);
    }
    if (params.missing) {
      query = query.set('filter[missing]', '1');
    }
    if (params.search) {
      query = query.set('filter[search]', params.search);
    }
    query = query.set('page', String(params.page ?? 1)).set('per_page', String(params.per_page ?? 50));
    return this.http.get<TranslationListResponse>(`${this.base}/settings/translations`, { params: query });
  }

  /** `group` + `key` form the full key (`invoicing` + `title.short` = `invoicing.title.short`); the route takes the key as one segment. */
  updateTranslation(group: string, key: string, locale: string, value: string): Observable<ApiResponse<TranslationRow>> {
    const path = `${encodeURIComponent(group)}/${encodeURIComponent(key)}`;
    return this.http.put<ApiResponse<TranslationRow>>(`${this.base}/settings/translations/${path}`, { locale, value });
  }

  /** Uploads an xlsx / csv; a dry run only previews the differences. */
  importTranslations(file: File, dryRun: boolean): Observable<ApiResponse<TranslationImportResult>> {
    const body = new FormData();
    body.append('file', file);
    const params = dryRun ? new HttpParams().set('dry_run', '1') : undefined;
    return this.http.post<ApiResponse<TranslationImportResult>>(`${this.base}/settings/translations/import`, body, { params });
  }

  exportTranslations(locales: readonly string[], format: 'xlsx' | 'csv' = 'xlsx'): Observable<Blob> {
    let params = new HttpParams().set('format', format);
    for (const locale of locales) {
      params = params.append('locales[]', locale);
    }
    return this.http.get(`${this.base}/settings/translations/export`, { params, responseType: 'blob' });
  }

  getResourceTranslations(resource: TranslatableResourceSlug, id: string): Observable<ApiResponse<ResourceTranslations>> {
    return this.http.get<ApiResponse<ResourceTranslations>>(`${this.base}/${resource}/${id}/translations`);
  }

  updateResourceTranslations(
    resource: TranslatableResourceSlug,
    id: string,
    translations: ResourceTranslationsPayload,
  ): Observable<ApiResponse<ResourceTranslations>> {
    return this.http.put<ApiResponse<ResourceTranslations>>(`${this.base}/${resource}/${id}/translations`, { translations });
  }
}
