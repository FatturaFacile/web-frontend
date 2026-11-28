import { HttpClient } from '@angular/common/http';
import { inject, Service } from '@angular/core';
import { environment } from '@env';
import { Observable } from 'rxjs';
import { toHttpParams } from '../http/laravel-http.utils';
import {
  DairyBatchCarePayload,
  DairyBreeder,
  DairyBreederPayload,
  DairyBulkResult,
  DairyCareFilters,
  DairyCareLog,
  DairyCompleteBatchPayload,
  DairyCreateBatchPayload,
  DairyCurvePayload,
  DairyDashboard,
  DairyDelivery,
  DairyDeliveryFilters,
  DairyDeliveryPayload,
  DairyDocumentType,
  DairyEnvelope,
  DairyGenerateSettlementsPayload,
  DairyGradePayload,
  DairyImportFormat,
  DairyImportResult,
  DairyLookups,
  DairyPage,
  DairyPricingGrid,
  DairyPricingGridPayload,
  DairyProcessBatchPayload,
  DairyQualityTest,
  DairyQualityTestPayload,
  DairyRack,
  DairyRackMap,
  DairyRackPayload,
  DairyRecallPayload,
  DairyRecallReport,
  DairyRegulatoryPayload,
  DairyRegulatoryPreview,
  DairySchedulePayload,
  DairySellPayload,
  DairySellResult,
  DairySettlement,
  DairySettlementFilters,
  DairySubmission,
  DairyTank,
  DairyTankPayload,
  DairyTraceQuery,
  DairyTraceResult,
  DairyVatBatch,
  DairyWeightLossCurve,
  DairyWheel,
  DairyWheelFilters,
  DairyWheelTotals,
  DairyAuthority,
} from '../models';

type Envelope<T, M = Record<string, unknown>> = Observable<DairyEnvelope<T, M>>;

/** Endpoints of the dairy and cheese manufacturing vertical (Mod 298). */
@Service()
export class DairyCheeseApiService {
  private readonly http = inject(HttpClient);
  private readonly base = `${environment.apiBaseUrl}/dairy-cheese`;

  getLookups(): Envelope<DairyLookups> {
    return this.http.get<DairyEnvelope<DairyLookups>>(`${this.base}/lookups`);
  }

  getDashboard(date?: string | null): Envelope<DairyDashboard> {
    return this.http.get<DairyEnvelope<DairyDashboard>>(`${this.base}/dashboard`, {
      params: toHttpParams({ date }),
    });
  }

  // --- Breeders and tanks ---

  listBreeders(): Envelope<DairyBreeder[]> {
    return this.http.get<DairyEnvelope<DairyBreeder[]>>(`${this.base}/breeders`);
  }

  createBreeder(payload: DairyBreederPayload): Envelope<DairyBreeder> {
    return this.http.post<DairyEnvelope<DairyBreeder>>(`${this.base}/breeders`, payload);
  }

  updateBreeder(id: string, payload: DairyBreederPayload): Envelope<DairyBreeder> {
    return this.http.put<DairyEnvelope<DairyBreeder>>(`${this.base}/breeders/${id}`, payload);
  }

  deleteBreeder(id: string): Envelope<null> {
    return this.http.delete<DairyEnvelope<null>>(`${this.base}/breeders/${id}`);
  }

  listTanks(): Envelope<DairyTank[]> {
    return this.http.get<DairyEnvelope<DairyTank[]>>(`${this.base}/tanks`);
  }

  createTank(payload: DairyTankPayload): Envelope<DairyTank> {
    return this.http.post<DairyEnvelope<DairyTank>>(`${this.base}/tanks`, payload);
  }

  updateTank(id: string, payload: DairyTankPayload): Envelope<DairyTank> {
    return this.http.put<DairyEnvelope<DairyTank>>(`${this.base}/tanks/${id}`, payload);
  }

  cleanTank(id: string): Envelope<DairyTank> {
    return this.http.post<DairyEnvelope<DairyTank>>(`${this.base}/tanks/${id}/clean`, {});
  }

  // --- Milk collection and quality ---

  listDeliveries(filters: DairyDeliveryFilters = {}): Observable<DairyPage<DairyDelivery>> {
    return this.http.get<DairyPage<DairyDelivery>>(`${this.base}/deliveries`, {
      params: toHttpParams(filters),
    });
  }

  createDelivery(payload: DairyDeliveryPayload): Envelope<DairyDelivery> {
    return this.http.post<DairyEnvelope<DairyDelivery>>(`${this.base}/deliveries`, payload);
  }

  createDeliveriesBulk(rows: DairyDeliveryPayload[]): Envelope<DairyBulkResult> {
    return this.http.post<DairyEnvelope<DairyBulkResult>>(`${this.base}/deliveries/bulk`, {
      rows,
    });
  }

  deleteDelivery(id: string): Envelope<null> {
    return this.http.delete<DairyEnvelope<null>>(`${this.base}/deliveries/${id}`);
  }

  listQualityTests(
    filters: { breeder_id?: string | null; period?: string | null } = {},
  ): Envelope<DairyQualityTest[]> {
    return this.http.get<DairyEnvelope<DairyQualityTest[]>>(`${this.base}/quality-tests`, {
      params: toHttpParams(filters),
    });
  }

  createQualityTest(payload: DairyQualityTestPayload): Envelope<DairyQualityTest> {
    return this.http.post<DairyEnvelope<DairyQualityTest>>(`${this.base}/quality-tests`, payload);
  }

  /** Uploads a laboratory file; `commit` false only previews the rows. */
  importQualityTests(
    file: File,
    format: DairyImportFormat,
    commit: boolean,
  ): Envelope<DairyImportResult> {
    const form = new FormData();
    form.append('file', file);
    form.append('format', format);
    form.append('commit', commit ? '1' : '0');
    return this.http.post<DairyEnvelope<DairyImportResult>>(
      `${this.base}/quality-tests/import`,
      form,
    );
  }

  listPricingGrids(): Envelope<DairyPricingGrid[]> {
    return this.http.get<DairyEnvelope<DairyPricingGrid[]>>(`${this.base}/pricing-grids`);
  }

  createPricingGrid(payload: DairyPricingGridPayload): Envelope<DairyPricingGrid> {
    return this.http.post<DairyEnvelope<DairyPricingGrid>>(`${this.base}/pricing-grids`, payload);
  }

  updatePricingGrid(id: string, payload: DairyPricingGridPayload): Envelope<DairyPricingGrid> {
    return this.http.put<DairyEnvelope<DairyPricingGrid>>(
      `${this.base}/pricing-grids/${id}`,
      payload,
    );
  }

  deletePricingGrid(id: string): Envelope<null> {
    return this.http.delete<DairyEnvelope<null>>(`${this.base}/pricing-grids/${id}`);
  }

  listSettlements(filters: DairySettlementFilters = {}): Envelope<DairySettlement[]> {
    return this.http.get<DairyEnvelope<DairySettlement[]>>(`${this.base}/settlements`, {
      params: toHttpParams(filters),
    });
  }

  generateSettlements(
    payload: DairyGenerateSettlementsPayload,
  ): Envelope<{ settlements: DairySettlement[] }> {
    return this.http.post<DairyEnvelope<{ settlements: DairySettlement[] }>>(
      `${this.base}/settlements/generate`,
      payload,
    );
  }

  getSettlement(id: string): Envelope<DairySettlement> {
    return this.http.get<DairyEnvelope<DairySettlement>>(`${this.base}/settlements/${id}`);
  }

  approveSettlement(id: string): Envelope<DairySettlement> {
    return this.http.post<DairyEnvelope<DairySettlement>>(
      `${this.base}/settlements/${id}/approve`,
      {},
    );
  }

  createSettlementDocument(id: string, documentType: DairyDocumentType): Envelope<DairySettlement> {
    return this.http.post<DairyEnvelope<DairySettlement>>(
      `${this.base}/settlements/${id}/document`,
      { document_type: documentType },
    );
  }

  // --- Vat batches ---

  listVatBatches(): Envelope<DairyVatBatch[]> {
    return this.http.get<DairyEnvelope<DairyVatBatch[]>>(`${this.base}/vat-batches`);
  }

  getVatBatch(id: string): Envelope<DairyVatBatch> {
    return this.http.get<DairyEnvelope<DairyVatBatch>>(`${this.base}/vat-batches/${id}`);
  }

  createVatBatch(payload: DairyCreateBatchPayload): Envelope<DairyVatBatch> {
    return this.http.post<DairyEnvelope<DairyVatBatch>>(`${this.base}/vat-batches`, payload);
  }

  processVatBatch(id: string, payload: DairyProcessBatchPayload): Envelope<DairyVatBatch> {
    return this.http.put<DairyEnvelope<DairyVatBatch>>(
      `${this.base}/vat-batches/${id}/process`,
      payload,
    );
  }

  completeVatBatch(id: string, payload: DairyCompleteBatchPayload): Envelope<DairyVatBatch> {
    return this.http.post<DairyEnvelope<DairyVatBatch>>(
      `${this.base}/vat-batches/${id}/complete`,
      payload,
    );
  }

  // --- Aging cellar ---

  getRackMap(): Envelope<DairyRackMap> {
    return this.http.get<DairyEnvelope<DairyRackMap>>(`${this.base}/racks`);
  }

  createRack(payload: DairyRackPayload): Envelope<DairyRack> {
    return this.http.post<DairyEnvelope<DairyRack>>(`${this.base}/racks`, payload);
  }

  updateRack(id: string, payload: DairyRackPayload): Envelope<DairyRack> {
    return this.http.put<DairyEnvelope<DairyRack>>(`${this.base}/racks/${id}`, payload);
  }

  listWheels(
    filters: DairyWheelFilters = {},
  ): Observable<DairyPage<DairyWheel, { totals: DairyWheelTotals }>> {
    return this.http.get<DairyPage<DairyWheel, { totals: DairyWheelTotals }>>(
      `${this.base}/wheels`,
      { params: toHttpParams(filters) },
    );
  }

  getWheel(id: string): Envelope<DairyWheel> {
    return this.http.get<DairyEnvelope<DairyWheel>>(`${this.base}/wheels/${id}`);
  }

  moveWheel(id: string, rackId: string, position?: string | null): Envelope<DairyWheel> {
    return this.http.post<DairyEnvelope<DairyWheel>>(`${this.base}/wheels/${id}/move`, {
      rack_id: rackId,
      position: position ?? null,
    });
  }

  weighWheel(id: string, weightKg: number): Envelope<DairyWheel> {
    return this.http.post<DairyEnvelope<DairyWheel>>(`${this.base}/wheels/${id}/weigh`, {
      weight_kg: weightKg,
    });
  }

  gradeWheel(id: string, payload: DairyGradePayload): Envelope<DairyWheel> {
    return this.http.post<DairyEnvelope<DairyWheel>>(`${this.base}/wheels/${id}/grade`, payload);
  }

  sellWheels(payload: DairySellPayload): Envelope<DairySellResult> {
    return this.http.post<DairyEnvelope<DairySellResult>>(`${this.base}/wheels/sell`, payload);
  }

  listCurves(): Envelope<DairyWeightLossCurve[]> {
    return this.http.get<DairyEnvelope<DairyWeightLossCurve[]>>(`${this.base}/weight-loss-curves`);
  }

  createCurve(payload: DairyCurvePayload): Envelope<DairyWeightLossCurve> {
    return this.http.post<DairyEnvelope<DairyWeightLossCurve>>(
      `${this.base}/weight-loss-curves`,
      payload,
    );
  }

  updateCurve(id: string, payload: DairyCurvePayload): Envelope<DairyWeightLossCurve> {
    return this.http.put<DairyEnvelope<DairyWeightLossCurve>>(
      `${this.base}/weight-loss-curves/${id}`,
      payload,
    );
  }

  listCareLogs(filters: DairyCareFilters = {}): Envelope<DairyCareLog[]> {
    return this.http.get<DairyEnvelope<DairyCareLog[]>>(`${this.base}/care-logs`, {
      params: toHttpParams({ ...filters, overdue: filters.overdue ? 1 : undefined }),
    });
  }

  scheduleCare(payload: DairySchedulePayload): Envelope<DairyCareLog> {
    return this.http.post<DairyEnvelope<DairyCareLog>>(`${this.base}/care-logs`, payload);
  }

  executeCare(id: string, notes?: string | null): Envelope<DairyCareLog> {
    return this.http.post<DairyEnvelope<DairyCareLog>>(`${this.base}/care-logs/${id}/execute`, {
      notes: notes ?? null,
    });
  }

  executeCareBatch(payload: DairyBatchCarePayload): Envelope<DairyCareLog> {
    return this.http.post<DairyEnvelope<DairyCareLog>>(
      `${this.base}/care-logs/execute-batch`,
      payload,
    );
  }

  // --- Regulatory filings and traceability ---

  listSubmissions(authority?: DairyAuthority | null): Envelope<DairySubmission[]> {
    return this.http.get<DairyEnvelope<DairySubmission[]>>(`${this.base}/regulatory/submissions`, {
      params: toHttpParams({ authority }),
    });
  }

  previewFiling(payload: DairyRegulatoryPayload): Envelope<DairyRegulatoryPreview> {
    return this.http.post<DairyEnvelope<DairyRegulatoryPreview>>(
      `${this.base}/regulatory/preview`,
      payload,
    );
  }

  generateFiling(payload: DairyRegulatoryPayload): Envelope<DairySubmission> {
    return this.http.post<DairyEnvelope<DairySubmission>>(
      `${this.base}/regulatory/generate`,
      payload,
    );
  }

  downloadSubmission(id: string): Observable<Blob> {
    return this.http.get(`${this.base}/regulatory/submissions/${id}/download`, {
      responseType: 'blob',
    });
  }

  markSubmitted(id: string): Envelope<DairySubmission> {
    return this.http.post<DairyEnvelope<DairySubmission>>(
      `${this.base}/regulatory/submissions/${id}/mark-submitted`,
      {},
    );
  }

  trace(query: DairyTraceQuery): Envelope<DairyTraceResult> {
    return this.http.get<DairyEnvelope<DairyTraceResult>>(`${this.base}/traceability`, {
      params: toHttpParams(query),
    });
  }

  recallReport(payload: DairyRecallPayload): Envelope<DairyRecallReport> {
    return this.http.post<DairyEnvelope<DairyRecallReport>>(
      `${this.base}/traceability/recall-report`,
      payload,
    );
  }
}
