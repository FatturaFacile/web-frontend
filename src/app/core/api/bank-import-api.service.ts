import { HttpClient } from '@angular/common/http';
import { inject, Service } from '@angular/core';
import { environment } from '@env';
import { Observable } from 'rxjs';
import { toHttpParams } from '../http/laravel-http.utils';
import {
  BsiBatch,
  BsiBatchFilters,
  BsiBatchLine,
  BsiBatchLineFilters,
  BsiCommitRequest,
  BsiEnvelope,
  BsiInspectResult,
  BsiLearnPayload,
  BsiMeta,
  BsiPaged,
  BsiParserConfig,
  BsiPreview,
  BsiPreviewRequest,
  BsiProfile,
  BsiProfileClonePayload,
  BsiProfileDocument,
  BsiProfileFilters,
  BsiProfilePayload,
  BsiRule,
  BsiRuleFilters,
  BsiRulePayload,
  BsiRuleTestRequest,
  BsiRuleTestResponse,
} from '../models';

type Envelope<T> = Observable<BsiEnvelope<T>>;

/** Endpoints of the universal bank statement import engine (Mod 210), all under `/treasury`. */
@Service()
export class BankImportApiService {
  private readonly http = inject(HttpClient);
  private readonly base = `${environment.apiBaseUrl}/treasury`;

  // --- Meta, inspect, preview, commit ---

  getMeta(): Envelope<BsiMeta> {
    return this.http.get<BsiEnvelope<BsiMeta>>(`${this.base}/bank-statements/meta`);
  }

  inspect(file: File, parserConfig?: BsiParserConfig | null): Envelope<BsiInspectResult> {
    return this.http.post<BsiEnvelope<BsiInspectResult>>(
      `${this.base}/bank-statements/inspect`,
      inspectFormData(file, parserConfig),
    );
  }

  preview(request: BsiPreviewRequest): Envelope<BsiPreview> {
    return this.http.post<BsiEnvelope<BsiPreview>>(
      `${this.base}/bank-statements/preview`,
      importFormData(request),
    );
  }

  commit(request: BsiCommitRequest): Envelope<BsiBatch> {
    return this.http.post<BsiEnvelope<BsiBatch>>(
      `${this.base}/bank-statements/commit`,
      importFormData(request),
    );
  }

  // --- Profiles ---

  listProfiles(filters: BsiProfileFilters = {}): Envelope<BsiProfile[]> {
    return this.http.get<BsiEnvelope<BsiProfile[]>>(`${this.base}/bank-import-profiles`, {
      params: toHttpParams(booleanParams(filters)),
    });
  }

  getProfile(id: string): Envelope<BsiProfile> {
    return this.http.get<BsiEnvelope<BsiProfile>>(`${this.base}/bank-import-profiles/${id}`);
  }

  createProfile(payload: BsiProfilePayload): Envelope<BsiProfile> {
    return this.http.post<BsiEnvelope<BsiProfile>>(`${this.base}/bank-import-profiles`, payload);
  }

  updateProfile(id: string, payload: BsiProfilePayload): Envelope<BsiProfile> {
    return this.http.put<BsiEnvelope<BsiProfile>>(
      `${this.base}/bank-import-profiles/${id}`,
      payload,
    );
  }

  deleteProfile(id: string): Envelope<null> {
    return this.http.delete<BsiEnvelope<null>>(`${this.base}/bank-import-profiles/${id}`);
  }

  cloneProfile(id: string, payload: BsiProfileClonePayload = {}): Envelope<BsiProfile> {
    return this.http.post<BsiEnvelope<BsiProfile>>(
      `${this.base}/bank-import-profiles/${id}/clone`,
      payload,
    );
  }

  exportProfile(id: string): Envelope<BsiProfileDocument> {
    return this.http.get<BsiEnvelope<BsiProfileDocument>>(
      `${this.base}/bank-import-profiles/${id}/export`,
    );
  }

  importProfile(document: BsiProfileDocument): Envelope<BsiProfile> {
    return this.http.post<BsiEnvelope<BsiProfile>>(
      `${this.base}/bank-import-profiles/import`,
      document,
    );
  }

  // --- Rules ---

  listRules(filters: BsiRuleFilters = {}): Envelope<BsiRule[]> {
    return this.http.get<BsiEnvelope<BsiRule[]>>(`${this.base}/bank-regex-rules`, {
      params: toHttpParams(booleanParams(filters)),
    });
  }

  createRule(payload: BsiRulePayload): Envelope<BsiRule> {
    return this.http.post<BsiEnvelope<BsiRule>>(`${this.base}/bank-regex-rules`, payload);
  }

  updateRule(id: string, payload: Partial<BsiRulePayload>): Envelope<BsiRule> {
    return this.http.put<BsiEnvelope<BsiRule>>(`${this.base}/bank-regex-rules/${id}`, payload);
  }

  deleteRule(id: string): Envelope<null> {
    return this.http.delete<BsiEnvelope<null>>(`${this.base}/bank-regex-rules/${id}`);
  }

  reorderRules(ids: string[]): Envelope<BsiRule[]> {
    return this.http.post<BsiEnvelope<BsiRule[]>>(`${this.base}/bank-regex-rules/reorder`, {
      ids,
    });
  }

  learnRule(payload: BsiLearnPayload): Envelope<BsiRule> {
    return this.http.post<BsiEnvelope<BsiRule>>(`${this.base}/bank-regex-rules/learn`, payload);
  }

  testRule(payload: BsiRuleTestRequest): Envelope<BsiRuleTestResponse> {
    return this.http.post<BsiEnvelope<BsiRuleTestResponse>>(
      `${this.base}/bank-regex-rules/test`,
      payload,
    );
  }

  // --- Batches ---

  listBatches(filters: BsiBatchFilters = {}): Observable<BsiPaged<BsiBatch>> {
    return this.http.get<BsiPaged<BsiBatch>>(`${this.base}/bank-import-batches`, {
      params: toHttpParams(filters),
    });
  }

  getBatch(id: string): Envelope<BsiBatch> {
    return this.http.get<BsiEnvelope<BsiBatch>>(`${this.base}/bank-import-batches/${id}`);
  }

  listBatchLines(
    id: string,
    filters: BsiBatchLineFilters = {},
  ): Observable<BsiPaged<BsiBatchLine>> {
    return this.http.get<BsiPaged<BsiBatchLine>>(`${this.base}/bank-import-batches/${id}/lines`, {
      params: toHttpParams(filters),
    });
  }
}

/** Booleans travel as `1` / `0` in query strings and multipart bodies. */
function booleanParams(source: object): Record<string, unknown> {
  const params: Record<string, unknown> = {};
  for (const [key, value] of Object.entries(source)) {
    params[key] = typeof value === 'boolean' ? (value ? '1' : '0') : value;
  }
  return params;
}

/** Multipart body of `inspect`: the file and the reader settings as a JSON string. */
export function inspectFormData(file: File, parserConfig?: BsiParserConfig | null): FormData {
  const form = new FormData();
  form.append('file', file, file.name);
  if (parserConfig) {
    form.append('parser_config', JSON.stringify(parserConfig));
  }
  return form;
}

/** Multipart body shared by `preview` and `commit`. Nothing is sent for the optional parts left empty. */
export function importFormData(request: BsiPreviewRequest | BsiCommitRequest): FormData {
  const form = new FormData();
  form.append('file', request.file, request.file.name);
  form.append('bank_account_id', request.bank_account_id);
  if (request.profile_id) {
    form.append('profile_id', request.profile_id);
  }
  if (request.format) {
    form.append('format', request.format);
  }
  if (request.parser_config) {
    form.append('parser_config', JSON.stringify(request.parser_config));
  }
  if (request.balance_tolerance) {
    form.append('balance_tolerance', request.balance_tolerance);
  }
  if (request.overrides && request.overrides.length > 0) {
    form.append('overrides', JSON.stringify(request.overrides));
  }
  const commit = request as BsiCommitRequest;
  if (commit.allow_balance_discrepancy !== undefined) {
    form.append('allow_balance_discrepancy', commit.allow_balance_discrepancy ? '1' : '0');
  }
  if (commit.allow_account_mismatch !== undefined) {
    form.append('allow_account_mismatch', commit.allow_account_mismatch ? '1' : '0');
  }
  return form;
}
