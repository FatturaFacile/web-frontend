import { HttpClient } from '@angular/common/http';
import { inject, Service } from '@angular/core';
import { environment } from '@env';
import { Observable } from 'rxjs';
import { toHttpParams } from '../http/laravel-http.utils';
import {
  MfcBreakdown,
  MfcCostSheet,
  MfcEntry,
  MfcEntryType,
  MfcEnvelope,
  MfcExportDataset,
  MfcExportFormat,
  MfcNode,
  MfcOrderLedger,
  MfcPaged,
  MfcPostEntryPayload,
  MfcRecalculatePayload,
  MfcReportFilters,
  MfcRule,
  MfcRulePayload,
  MfcRunPayload,
  MfcSettleRequest,
  MfcSettlementPlan,
  MfcValuationMethod,
  MfcVarianceReport,
  MfcVarianceRow,
  MfcVersion,
  MfcVersionStatus,
  MfcWipSchedule,
} from '../models';

/** Manufacturing costing endpoints (Mod 067): standard cost rollup, order cost sheet and ledger, co-product rules, WIP valuation and variance analysis. */
@Service()
export class ManufacturingCostingApiService {
  private readonly http = inject(HttpClient);
  private readonly base = `${environment.apiBaseUrl}/manufacturing/costing`;

  listVersions(
    params: {
      fiscal_year?: number;
      status?: MfcVersionStatus;
      page?: number;
      per_page?: number;
    } = {},
  ): Observable<MfcPaged<MfcVersion>> {
    return this.http.get<MfcPaged<MfcVersion>>(`${this.base}/rollup-versions`, {
      params: toHttpParams(params),
    });
  }

  getVersion(id: string): Observable<MfcEnvelope<MfcVersion>> {
    return this.http.get<MfcEnvelope<MfcVersion>>(`${this.base}/rollup-versions/${id}`);
  }

  runRollup(payload: MfcRunPayload): Observable<MfcEnvelope<MfcVersion>> {
    return this.http.post<MfcEnvelope<MfcVersion>>(`${this.base}/rollup-versions`, payload);
  }

  recalculateRollup(
    id: string,
    payload: MfcRecalculatePayload,
  ): Observable<MfcEnvelope<MfcVersion>> {
    return this.http.put<MfcEnvelope<MfcVersion>>(`${this.base}/rollup-versions/${id}`, payload);
  }

  deleteVersion(id: string): Observable<MfcEnvelope<null>> {
    return this.http.delete<MfcEnvelope<null>>(`${this.base}/rollup-versions/${id}`);
  }

  freezeVersion(id: string): Observable<MfcEnvelope<MfcVersion>> {
    return this.http.post<MfcEnvelope<MfcVersion>>(`${this.base}/rollup-versions/${id}/freeze`, {});
  }

  archiveVersion(id: string): Observable<MfcEnvelope<MfcVersion>> {
    return this.http.post<MfcEnvelope<MfcVersion>>(
      `${this.base}/rollup-versions/${id}/archive`,
      {},
    );
  }

  listVersionItems(
    id: string,
    params: { search?: string; page?: number; per_page?: number } = {},
  ): Observable<MfcPaged<MfcBreakdown>> {
    return this.http.get<MfcPaged<MfcBreakdown>>(`${this.base}/rollup-versions/${id}/items`, {
      params: toHttpParams(params),
    });
  }

  getTree(id: string, rootItemId?: string): Observable<MfcEnvelope<MfcNode[]>> {
    return this.http.get<MfcEnvelope<MfcNode[]>>(`${this.base}/rollup-versions/${id}/tree`, {
      params: toHttpParams(rootItemId === undefined ? {} : { root_item_id: rootItemId }),
    });
  }

  listOrders(
    params: { status?: string; search?: string; page?: number; per_page?: number } = {},
  ): Observable<MfcPaged<MfcOrderLedger>> {
    return this.http.get<MfcPaged<MfcOrderLedger>>(`${this.base}/orders`, {
      params: toHttpParams(params),
    });
  }

  getCostSheet(orderId: string): Observable<MfcEnvelope<MfcCostSheet>> {
    return this.http.get<MfcEnvelope<MfcCostSheet>>(`${this.base}/orders/${orderId}`);
  }

  listEntries(orderId: string, entryType?: MfcEntryType): Observable<MfcEnvelope<MfcEntry[]>> {
    return this.http.get<MfcEnvelope<MfcEntry[]>>(`${this.base}/orders/${orderId}/entries`, {
      params: toHttpParams(entryType === undefined ? {} : { entry_type: entryType }),
    });
  }

  postEntry(orderId: string, payload: MfcPostEntryPayload): Observable<MfcEnvelope<MfcEntry>> {
    return this.http.post<MfcEnvelope<MfcEntry>>(`${this.base}/orders/${orderId}/entries`, payload);
  }

  listVariances(orderId: string): Observable<MfcEnvelope<MfcVarianceRow[]>> {
    return this.http.get<MfcEnvelope<MfcVarianceRow[]>>(`${this.base}/orders/${orderId}/variances`);
  }

  updateLedger(
    orderId: string,
    valuationMethod: MfcValuationMethod,
    postToGl?: boolean,
  ): Observable<MfcEnvelope<MfcOrderLedger>> {
    return this.http.patch<MfcEnvelope<MfcOrderLedger>>(`${this.base}/orders/${orderId}/ledger`, {
      valuation_method: valuationMethod,
      ...(postToGl === undefined ? {} : { post_to_gl: postToGl }),
    });
  }

  previewSettlement(
    orderId: string,
    request: MfcSettleRequest,
  ): Observable<MfcEnvelope<MfcSettlementPlan>> {
    return this.http.post<MfcEnvelope<MfcSettlementPlan>>(
      `${this.base}/orders/${orderId}/settlement/preview`,
      request,
    );
  }

  settle(orderId: string, request: MfcSettleRequest): Observable<MfcEnvelope<MfcSettlementPlan>> {
    return this.http.post<MfcEnvelope<MfcSettlementPlan>>(
      `${this.base}/orders/${orderId}/settle`,
      request,
    );
  }

  listRules(bomId?: string): Observable<MfcEnvelope<MfcRule[]>> {
    return this.http.get<MfcEnvelope<MfcRule[]>>(`${this.base}/co-product-rules`, {
      params: toHttpParams(bomId === undefined ? {} : { bom_id: bomId }),
    });
  }

  saveRule(payload: MfcRulePayload, id?: string): Observable<MfcEnvelope<MfcRule>> {
    return id === undefined
      ? this.http.post<MfcEnvelope<MfcRule>>(`${this.base}/co-product-rules`, payload)
      : this.http.put<MfcEnvelope<MfcRule>>(`${this.base}/co-product-rules/${id}`, payload);
  }

  deleteRule(id: string): Observable<MfcEnvelope<null>> {
    return this.http.delete<MfcEnvelope<null>>(`${this.base}/co-product-rules/${id}`);
  }

  getVarianceReport(filters: MfcReportFilters = {}): Observable<MfcEnvelope<MfcVarianceReport>> {
    return this.http.get<MfcEnvelope<MfcVarianceReport>>(`${this.base}/reports/variance-analysis`, {
      params: toHttpParams({ ...filters }),
    });
  }

  getWipValuation(filters: MfcReportFilters = {}): Observable<MfcEnvelope<MfcWipSchedule>> {
    return this.http.get<MfcEnvelope<MfcWipSchedule>>(`${this.base}/reports/wip-valuation`, {
      params: toHttpParams({ ...filters }),
    });
  }

  exportReport(
    dataset: MfcExportDataset,
    format: MfcExportFormat,
    filters: MfcReportFilters = {},
  ): Observable<Blob> {
    return this.http.get(`${this.base}/reports/export`, {
      params: toHttpParams({ ...filters, dataset, format }),
      responseType: 'blob',
    });
  }
}
