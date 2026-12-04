import { HttpClient } from '@angular/common/http';
import { inject, Service } from '@angular/core';
import { environment } from '@env';
import { Observable } from 'rxjs';
import { toHttpParams } from '../http/laravel-http.utils';
import {
  SupAllocationPayload,
  SupCatalogs,
  SupComparisonRequest,
  SupDiffDetail,
  SupDiffFilters,
  SupDiffReport,
  SupDiscountFilters,
  SupDiscountPayload,
  SupDiscountRule,
  SupEnvelope,
  SupEtimMapping,
  SupEtimMappingFilters,
  SupEtimMappingPayload,
  SupFacets,
  SupImport,
  SupImportFilters,
  SupImportUpload,
  SupItem,
  SupItemDetail,
  SupItemFilters,
  SupMarginPayload,
  SupMarginSummary,
  SupMatrix,
  SupOriginDocument,
  SupOriginDocumentFilters,
  SupOriginDocumentPayload,
  SupOriginStatus,
  SupOriginStatusFilters,
  SupOriginStatusPayload,
  SupPromotePayload,
  SupPromoteResult,
  SupPurchaseOrderResult,
} from '../models';

type Envelope<T> = Observable<SupEnvelope<T>>;

/** Endpoints of the universal supplier catalogue and price comparison (Mod 205). */
@Service()
export class SupplierCatalogApiService {
  private readonly http = inject(HttpClient);
  private readonly base = `${environment.apiBaseUrl}/supplier-catalog`;

  getCatalogs(): Envelope<SupCatalogs> {
    return this.http.get<SupEnvelope<SupCatalogs>>(`${this.base}/catalogs`);
  }

  // --- Imports ---

  listImports(filters: SupImportFilters = {}): Envelope<SupImport[]> {
    return this.http.get<SupEnvelope<SupImport[]>>(`${this.base}/imports`, {
      params: toHttpParams({ ...filters }),
    });
  }

  getImport(id: string): Envelope<SupImport> {
    return this.http.get<SupEnvelope<SupImport>>(`${this.base}/imports/${id}`);
  }

  uploadImport(upload: SupImportUpload): Envelope<SupImport> {
    return this.http.post<SupEnvelope<SupImport>>(`${this.base}/imports`, this.form(upload));
  }

  deleteImport(id: string): Envelope<null> {
    return this.http.delete<SupEnvelope<null>>(`${this.base}/imports/${id}`);
  }

  /** Uploads a METEL discount family file for a supplier. */
  importMetelDiscounts(supplierId: string, file: File): Envelope<SupImport> {
    const form = new FormData();
    form.append('file', file);
    form.append('supplier_id', supplierId);
    return this.http.post<SupEnvelope<SupImport>>(`${this.base}/discount-matrices/import-metel`, form);
  }

  // --- Catalogue ---

  searchItems(filters: SupItemFilters = {}): Envelope<SupItem[]> {
    return this.http.get<SupEnvelope<SupItem[]>>(`${this.base}/items`, {
      params: this.itemParams(filters),
    });
  }

  getFacets(filters: SupItemFilters = {}): Envelope<SupFacets> {
    return this.http.get<SupEnvelope<SupFacets>>(`${this.base}/items/facets`, {
      params: this.itemParams(filters),
    });
  }

  getItem(id: string): Envelope<SupItemDetail> {
    return this.http.get<SupEnvelope<SupItemDetail>>(`${this.base}/items/${id}`);
  }

  promoteItem(id: string, payload: SupPromotePayload = {}): Envelope<SupPromoteResult> {
    return this.http.post<SupEnvelope<SupPromoteResult>>(`${this.base}/items/${id}/promote`, payload);
  }

  // --- Discount matrix ---

  listDiscountRules(filters: SupDiscountFilters = {}): Envelope<SupDiscountRule[]> {
    return this.http.get<SupEnvelope<SupDiscountRule[]>>(`${this.base}/discount-matrices`, {
      params: toHttpParams({ ...filters }),
    });
  }

  saveDiscountRule(payload: SupDiscountPayload, id: string | null = null): Envelope<SupDiscountRule> {
    return id === null
      ? this.http.post<SupEnvelope<SupDiscountRule>>(`${this.base}/discount-matrices`, payload)
      : this.http.put<SupEnvelope<SupDiscountRule>>(`${this.base}/discount-matrices/${id}`, payload);
  }

  deleteDiscountRule(id: string): Envelope<null> {
    return this.http.delete<SupEnvelope<null>>(`${this.base}/discount-matrices/${id}`);
  }

  // --- ETIM class mappings ---

  listEtimMappings(filters: SupEtimMappingFilters = {}): Envelope<SupEtimMapping[]> {
    return this.http.get<SupEnvelope<SupEtimMapping[]>>(`${this.base}/etim-mappings`, {
      params: toHttpParams({ ...filters }),
    });
  }

  saveEtimMapping(payload: SupEtimMappingPayload, id: string | null = null): Envelope<SupEtimMapping> {
    return id === null
      ? this.http.post<SupEnvelope<SupEtimMapping>>(`${this.base}/etim-mappings`, payload)
      : this.http.put<SupEnvelope<SupEtimMapping>>(`${this.base}/etim-mappings/${id}`, payload);
  }

  deleteEtimMapping(id: string): Envelope<null> {
    return this.http.delete<SupEnvelope<null>>(`${this.base}/etim-mappings/${id}`);
  }

  /** Files the promoted products without a category under the category of their ETIM class. */
  applyEtimMappings(): Envelope<{ updated: number }> {
    return this.http.post<SupEnvelope<{ updated: number }>>(`${this.base}/etim-mappings/apply`, {});
  }

  // --- Preferential origin ---

  listOriginStatuses(filters: SupOriginStatusFilters = {}): Envelope<SupOriginStatus[]> {
    return this.http.get<SupEnvelope<SupOriginStatus[]>>(`${this.base}/origin-statuses`, {
      params: toHttpParams({ ...filters }),
    });
  }

  saveOriginStatus(payload: SupOriginStatusPayload, id: string | null = null): Envelope<SupOriginStatus> {
    return id === null
      ? this.http.post<SupEnvelope<SupOriginStatus>>(`${this.base}/origin-statuses`, payload)
      : this.http.put<SupEnvelope<SupOriginStatus>>(`${this.base}/origin-statuses/${id}`, payload);
  }

  deleteOriginStatus(id: string): Envelope<null> {
    return this.http.delete<SupEnvelope<null>>(`${this.base}/origin-statuses/${id}`);
  }

  // --- Proofs of origin (EUR.1, REX, approved exporter) ---

  listOriginDocuments(filters: SupOriginDocumentFilters = {}): Envelope<SupOriginDocument[]> {
    return this.http.get<SupEnvelope<SupOriginDocument[]>>(`${this.base}/origin-documents`, {
      params: toHttpParams({ ...filters }),
    });
  }

  /** Multipart body: the scan is optional, the covered articles travel as `item_ids[]`. */
  saveOriginDocument(payload: SupOriginDocumentPayload, id: string | null = null): Envelope<SupOriginDocument> {
    const form = new FormData();
    const { item_ids: itemIds, file, ...fields } = payload;

    for (const [key, value] of Object.entries(fields)) {
      if (value !== undefined) {
        // An empty text reaches the API as null: it clears an optional field.
        form.append(key, value === null ? '' : String(value));
      }
    }
    for (const itemId of itemIds) {
      form.append('item_ids[]', itemId);
    }
    if (file) {
      form.append('file', file);
    }

    return this.http.post<SupEnvelope<SupOriginDocument>>(
      id === null ? `${this.base}/origin-documents` : `${this.base}/origin-documents/${id}`,
      form,
    );
  }

  deleteOriginDocument(id: string): Envelope<null> {
    return this.http.delete<SupEnvelope<null>>(`${this.base}/origin-documents/${id}`);
  }

  downloadOriginDocument(id: string): Observable<Blob> {
    return this.http.get(`${this.base}/origin-documents/${id}/file`, { responseType: 'blob' });
  }

  // --- Comparison ---

  evaluate(request: SupComparisonRequest): Envelope<SupMatrix> {
    return this.http.post<SupEnvelope<SupMatrix>>(`${this.base}/price-comparison/evaluate`, request);
  }

  createPurchaseOrders(
    allocations: SupAllocationPayload[],
  ): Envelope<{ purchase_orders: SupPurchaseOrderResult[] }> {
    return this.http.post<SupEnvelope<{ purchase_orders: SupPurchaseOrderResult[] }>>(
      `${this.base}/price-comparison/create-purchase-orders`,
      { allocations },
    );
  }

  // --- Price diff ---

  listDiffs(filters: SupDiffFilters = {}): Envelope<SupDiffReport[]> {
    return this.http.get<SupEnvelope<SupDiffReport[]>>(`${this.base}/price-diffs`, {
      params: toHttpParams({ ...filters }),
    });
  }

  getDiff(id: string, filters: SupDiffFilters = {}): Envelope<SupDiffDetail> {
    return this.http.get<SupEnvelope<SupDiffDetail>>(`${this.base}/price-diffs/${id}`, {
      params: toHttpParams({ ...filters }),
    });
  }

  recalculateMargins(id: string, payload: SupMarginPayload): Envelope<SupMarginSummary> {
    return this.http.post<SupEnvelope<SupMarginSummary>>(
      `${this.base}/price-diffs/${id}/recalculate-margins`,
      payload,
    );
  }

  /** Multipart body of an upload: mapping and options travel as JSON text. */
  private form(upload: SupImportUpload): FormData {
    const form = new FormData();
    form.append('file', upload.file);
    form.append('supplier_id', upload.supplier_id);
    form.append('format', upload.format);
    form.append('diff_threshold', String(upload.diff_threshold));

    if (upload.currency) {
      form.append('currency', upload.currency);
    }
    if (upload.mapping) {
      form.append('mapping', JSON.stringify(upload.mapping));
    }
    if (upload.options) {
      form.append('options', JSON.stringify(upload.options));
    }

    return form;
  }

  /** Item filters as query parameters; the supplier filter is an array parameter (`supplier_id[]`). */
  private itemParams(filters: SupItemFilters) {
    const { supplier_id: suppliers, ...rest } = filters;
    let params = toHttpParams({ ...rest });

    for (const supplier of suppliers ?? []) {
      params = params.append('supplier_id[]', supplier);
    }

    return params;
  }
}
