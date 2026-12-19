import { HttpClient } from '@angular/common/http';
import { inject, Service } from '@angular/core';
import { environment } from '@env';
import { Observable } from 'rxjs';
import { toHttpParams } from '../http/http-params.utils';
import {
  ApiResponse,
  CreateFiscalRulePayload,
  FiscalEngineLookupParams,
  FiscalRule,
  FiscalRuleFilters,
  FiscalStampDuty,
  FiscalVatRates,
  FiscalWithholding,
  PaginatedResponse,
  UpdateFiscalRulePayload,
  XmlPreflightReport,
  XmlPreflightRequest,
  XmlSchema,
} from '../models';

/** Country fiscal engines (VAT rates, stamp duty, withholding), preventive XML preflight, and effective-dated fiscal rules. */
@Service()
export class FiscalEngineApiService {
  private readonly http = inject(HttpClient);
  private readonly base = `${environment.apiBaseUrl}/fiscal-engine`;

  /** Lists ISO country codes that have a registered fiscal engine. */
  listCountries(): Observable<ApiResponse<string[]>> {
    return this.http.get<ApiResponse<string[]>>(`${this.base}/countries`);
  }

  /** Lists XML schemas supported by the preventive preflight check. */
  listXmlSchemas(): Observable<ApiResponse<XmlSchema[]>> {
    return this.http.get<ApiResponse<XmlSchema[]>>(`${this.base}/xml-schemas`);
  }

  /** Validates an XML document against a schema without signing or sending it. */
  preflightXml(payload: XmlPreflightRequest): Observable<ApiResponse<XmlPreflightReport>> {
    return this.http.post<ApiResponse<XmlPreflightReport>>(`${this.base}/xml-preflight`, payload);
  }

  /** Retrieves VAT rates in force for a country on the given supply date. */
  getVatRates(
    country: string,
    params?: FiscalEngineLookupParams,
  ): Observable<ApiResponse<FiscalVatRates>> {
    return this.http.get<ApiResponse<FiscalVatRates>>(
      `${this.base}/${encodeURIComponent(country)}/vat-rates`,
      { params: toHttpParams({ ...params }) },
    );
  }

  /** Calculates stamp duty on a document amount without VAT. */
  getStampDuty(
    country: string,
    params?: FiscalEngineLookupParams,
  ): Observable<ApiResponse<FiscalStampDuty>> {
    return this.http.get<ApiResponse<FiscalStampDuty>>(
      `${this.base}/${encodeURIComponent(country)}/stamp-duty`,
      { params: toHttpParams({ ...params }) },
    );
  }

  /** Calculates tax withheld at source on a gross amount. */
  getWithholding(
    country: string,
    params?: FiscalEngineLookupParams,
  ): Observable<ApiResponse<FiscalWithholding>> {
    return this.http.get<ApiResponse<FiscalWithholding>>(
      `${this.base}/${encodeURIComponent(country)}/withholding`,
      { params: toHttpParams({ ...params }) },
    );
  }

  /** Lists effective-dated fiscal rules (global statutory and company-scoped). */
  listRules(filters?: FiscalRuleFilters): Observable<PaginatedResponse<FiscalRule>> {
    return this.http.get<PaginatedResponse<FiscalRule>>(`${this.base}/rules`, {
      params: toHttpParams({ ...filters }),
    });
  }

  /** Retrieves a single fiscal rule by ID. */
  getRule(id: string): Observable<ApiResponse<FiscalRule>> {
    return this.http.get<ApiResponse<FiscalRule>>(`${this.base}/rules/${encodeURIComponent(id)}`);
  }

  /** Creates a new company-scoped fiscal rule. */
  createRule(payload: CreateFiscalRulePayload): Observable<ApiResponse<FiscalRule>> {
    return this.http.post<ApiResponse<FiscalRule>>(`${this.base}/rules`, payload);
  }

  /** Updates an existing company-scoped fiscal rule. */
  updateRule(id: string, payload: UpdateFiscalRulePayload): Observable<ApiResponse<FiscalRule>> {
    return this.http.put<ApiResponse<FiscalRule>>(
      `${this.base}/rules/${encodeURIComponent(id)}`,
      payload,
    );
  }

  /** Deletes a company-scoped fiscal rule. */
  deleteRule(id: string): Observable<ApiResponse<null>> {
    return this.http.delete<ApiResponse<null>>(`${this.base}/rules/${encodeURIComponent(id)}`);
  }
}
