import { HttpClient } from '@angular/common/http';
import { inject, Service } from '@angular/core';
import { environment } from '@env';
import { Observable } from 'rxjs';
import { toHttpParams } from '../http/http-params.utils';
import { ApiResponse } from '../models/api.models';
import {
  SectionsQuery,
  ItalianVatSection,
  CreateSectionRequest,
  UpdateSectionRequest,
  RegisterReceiptsByRateRequest,
  ItalianVatRegisterEntry,
  BridgeCorrispettiviRequest,
  ItalianVatBridgeResult,
  PlafondExporterQuery,
  ItalianVatExporterPlafond,
} from '../models/italian-vat-sections-resource.models';
import { ResourceGateway, resourceRoute } from './resource-gateway';

/** Typed operations behind the `ITALIAN_VAT_SECTIONS_PAGE` screen. */
@Service()
export class ItalianVatSectionsResourceService extends ResourceGateway {
  private readonly http = inject(HttpClient);
  private readonly base = environment.apiBaseUrl;

  readonly routes = [
    resourceRoute('GET', '/italian-vat/plafond/exporter', ({ query }) =>
      this.getPlafondExporter(query as PlafondExporterQuery),
    ),
    resourceRoute('POST', '/italian-vat/plafond/exporter/evaluate', ({ body }) =>
      this.evaluatePlafondExporter(body as PlafondExporterQuery),
    ),
    resourceRoute('POST', '/italian-vat/receipts/by-rate', ({ body }) =>
      this.registerReceiptsByRate(body as RegisterReceiptsByRateRequest),
    ),
    resourceRoute('POST', '/italian-vat/register-bridge/corrispettivi', ({ body }) =>
      this.bridgeCorrispettivi(body as BridgeCorrispettiviRequest),
    ),
    resourceRoute('GET', '/italian-vat/sections', ({ query }) =>
      this.listSections(query as SectionsQuery),
    ),
    resourceRoute('POST', '/italian-vat/sections', ({ body }) =>
      this.createSection(body as CreateSectionRequest),
    ),
    resourceRoute('PUT', '/italian-vat/sections/{id}', ({ params, body }) =>
      this.updateSection(params['id'], body as UpdateSectionRequest),
    ),
  ];

  /** Lists the sectionals, optionally of one "register_type"; the standard ones are created on first use. */
  listSections(query: SectionsQuery = {}): Observable<ApiResponse<ItalianVatSection[]>> {
    return this.http.get<ApiResponse<ItalianVatSection[]>>(`${this.base}/italian-vat/sections`, {
      params: toHttpParams(query),
    });
  }

  /** Creates a sectional. */
  createSection(body: CreateSectionRequest): Observable<ApiResponse<ItalianVatSection>> {
    return this.http.post<ApiResponse<ItalianVatSection>>(
      `${this.base}/italian-vat/sections`,
      body,
    );
  }

  /** Renames or deactivates a sectional. */
  updateSection(
    id: string,
    body: UpdateSectionRequest,
  ): Observable<ApiResponse<ItalianVatSection>> {
    return this.http.put<ApiResponse<ItalianVatSection>>(
      `${this.base}/italian-vat/sections/${encodeURIComponent(id)}`,
      body,
    );
  }

  /** Registers takings already split by rate. */
  registerReceiptsByRate(
    body: RegisterReceiptsByRateRequest,
  ): Observable<ApiResponse<ItalianVatRegisterEntry[]>> {
    return this.http.post<ApiResponse<ItalianVatRegisterEntry[]>>(
      `${this.base}/italian-vat/receipts/by-rate`,
      body,
    );
  }

  /** Records the closed days of a period; a day already recorded adds nothing. */
  bridgeCorrispettivi(
    body: BridgeCorrispettiviRequest,
  ): Observable<ApiResponse<ItalianVatBridgeResult>> {
    return this.http.post<ApiResponse<ItalianVatBridgeResult>>(
      `${this.base}/italian-vat/register-bridge/corrispettivi`,
      body,
    );
  }

  /** Plafond of the company as a habitual exporter; nothing is saved or raised. */
  getPlafondExporter(
    query: PlafondExporterQuery = {},
  ): Observable<ApiResponse<ItalianVatExporterPlafond>> {
    return this.http.get<ApiResponse<ItalianVatExporterPlafond>>(
      `${this.base}/italian-vat/plafond/exporter`,
      { params: toHttpParams(query) },
    );
  }

  /** Same computation as the read; an exceeded plafond raises the splafonamento alert, once per period. */
  evaluatePlafondExporter(
    body: PlafondExporterQuery,
  ): Observable<ApiResponse<ItalianVatExporterPlafond>> {
    return this.http.post<ApiResponse<ItalianVatExporterPlafond>>(
      `${this.base}/italian-vat/plafond/exporter/evaluate`,
      body,
    );
  }
}
