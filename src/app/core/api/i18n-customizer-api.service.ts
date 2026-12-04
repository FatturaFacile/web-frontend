import { HttpClient, HttpParams } from '@angular/common/http';
import { inject, Service } from '@angular/core';
import { environment } from '@env';
import { Observable } from 'rxjs';
import type {
  BundleMetadata,
  CustomizerLocale,
  DictionaryEntry,
  EntriesMeta,
  EntriesQuery,
  ExportRequest,
  TranslationImportReport,
  OverrideInput,
  PresetApplyResult,
  PresetPreviewRow,
  PresetRollbackResult,
  ResetOverridesRequest,
  ResetOverridesResult,
  SaveOverridesResult,
  TerminologyPreset,
} from '../i18n/customizer/customizer.models';
import type { ApiResponse } from '../models';

/** The envelope of the explorer: the entries with the paging, the module scopes and the locales in `meta`. */
export type EntriesResponse = ApiResponse<DictionaryEntry[]> & { meta: EntriesMeta };

/** The metadata mode of the bundle endpoint: the customised and protected texts of the company. */
export interface BundleMetadataResponse {
  readonly data: {
    readonly locale: string;
    readonly version_hash: string;
    readonly metadata: Readonly<Record<string, BundleMetadata>>;
  };
}

/** Options of an import. */
export interface ImportOptions {
  readonly dryRun: boolean;
  readonly acknowledgeFiscalWarning: boolean;
}

/**
 * i18n customizer: the terminology administration of a company (dictionary explorer, overrides, vertical presets, import and export)
 * and the metadata the in-context editor reads. Owners, administrators and ERP consultants only (the API answers 403 to the others).
 */
@Service()
export class I18nCustomizerApiService {
  private readonly http = inject(HttpClient);
  private readonly base = `${environment.apiBaseUrl}/i18n`;

  /** The default and custom value, protection and placeholders of every customised or protected text. */
  getBundleMetadata(locale: CustomizerLocale): Observable<BundleMetadataResponse> {
    return this.http.get<BundleMetadataResponse>(`${this.base}/bundles/${locale}`, {
      params: new HttpParams().set('include_metadata', 'true'),
    });
  }

  listEntries(query: EntriesQuery): Observable<EntriesResponse> {
    let params = new HttpParams();
    for (const [name, value] of Object.entries(query)) {
      if (value === undefined || value === null || value === '' || value === false) {
        continue;
      }
      params = params.set(name, value === true ? '1' : String(value));
    }
    return this.http.get<EntriesResponse>(`${this.base}/admin/entries`, { params });
  }

  /** One key with the five locales (the editor drawer). */
  getEntry(key: string): Observable<EntriesResponse> {
    return this.listEntries({ key, per_page: 1 });
  }

  saveOverrides(
    overrides: readonly OverrideInput[],
    acknowledgeFiscalWarning: boolean,
  ): Observable<ApiResponse<SaveOverridesResult>> {
    return this.http.put<ApiResponse<SaveOverridesResult>>(`${this.base}/admin/overrides`, {
      overrides,
      acknowledge_fiscal_warning: acknowledgeFiscalWarning,
    });
  }

  resetOverrides(request: ResetOverridesRequest): Observable<ApiResponse<ResetOverridesResult>> {
    return this.http.request<ApiResponse<ResetOverridesResult>>(
      'DELETE',
      `${this.base}/admin/overrides`,
      { body: request },
    );
  }

  listPresets(): Observable<ApiResponse<TerminologyPreset[]>> {
    return this.http.get<ApiResponse<TerminologyPreset[]>>(`${this.base}/admin/presets`);
  }

  previewPreset(
    code: string,
    locale?: CustomizerLocale,
  ): Observable<ApiResponse<PresetPreviewRow[]>> {
    const params = locale ? new HttpParams().set('locale', locale) : new HttpParams();
    return this.http.get<ApiResponse<PresetPreviewRow[]>>(
      `${this.base}/admin/presets/${encodeURIComponent(code)}/preview`,
      { params },
    );
  }

  applyPreset(
    code: string,
    overwriteManualOverrides: boolean,
  ): Observable<ApiResponse<PresetApplyResult>> {
    return this.http.post<ApiResponse<PresetApplyResult>>(
      `${this.base}/admin/presets/${encodeURIComponent(code)}/apply`,
      {
        overwrite_manual_overrides: overwriteManualOverrides,
      },
    );
  }

  rollbackPreset(code: string): Observable<ApiResponse<PresetRollbackResult>> {
    return this.http.post<ApiResponse<PresetRollbackResult>>(
      `${this.base}/admin/presets/${encodeURIComponent(code)}/rollback`,
      {},
    );
  }

  exportFile(request: ExportRequest): Observable<Blob> {
    let params = new HttpParams().set('format', request.format).set('scope', request.scope);
    if (request.locale) {
      params = params.set('locale', request.locale);
    }
    if (request.module) {
      params = params.set('module', request.module);
    }
    if (request.format === 'xliff' && request.xliff_version) {
      params = params.set('xliff_version', request.xliff_version);
    }
    return this.http.get(`${this.base}/admin/export`, { params, responseType: 'blob' });
  }

  importFile(file: File, options: ImportOptions): Observable<ApiResponse<TranslationImportReport>> {
    const body = new FormData();
    body.append('file', file, file.name);
    body.append('dry_run', options.dryRun ? '1' : '0');
    body.append('acknowledge_fiscal_warning', options.acknowledgeFiscalWarning ? '1' : '0');
    return this.http.post<ApiResponse<TranslationImportReport>>(`${this.base}/admin/import`, body);
  }
}
