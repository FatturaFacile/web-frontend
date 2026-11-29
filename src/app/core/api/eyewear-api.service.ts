import { HttpClient } from '@angular/common/http';
import { inject, Service } from '@angular/core';
import { environment } from '@env';
import { Observable } from 'rxjs';
import { toHttpParams } from '../http/laravel-http.utils';
import {
  EwBag,
  EwBagFilters,
  EwBagPayload,
  EwBomMatrix,
  EwBomRule,
  EwBomRulePayload,
  EwCaliber,
  EwCaliberPayload,
  EwCatalogFilters,
  EwCatalogModel,
  EwColorway,
  EwColorwayPayload,
  EwComplianceFilters,
  EwComplianceRecord,
  EwCompliancePayload,
  EwEnvelope,
  EwExplodeResult,
  EwLaserFormat,
  EwLaserPreview,
  EwLaserPreviewPayload,
  EwLot,
  EwLotFilters,
  EwLotPayload,
  EwMatrixPayload,
  EwMatrixResult,
  EwModel,
  EwModelFilters,
  EwModelPayload,
  EwOrder,
  EwOrderLineInput,
  EwOrderPayload,
  EwOrderPreview,
  EwPopRule,
  EwPopRulePayload,
  EwReconcilePayload,
  EwReconcileResult,
  EwReference,
  EwStats,
  EwTransferPayload,
  EwTransferResult,
  EwVariant,
  EwVariantFilters,
  EwVariantPatch,
  EwWipRow,
} from '../models';

type Envelope<T> = Observable<EwEnvelope<T>>;

/** Endpoints of the eyewear manufacturing, subcontracting, sample bag and UDI module (Mod 378). */
@Service()
export class EyewearApiService {
  private readonly http = inject(HttpClient);
  private readonly base = `${environment.apiBaseUrl}/eyewear`;

  getStats(): Envelope<EwStats> {
    return this.http.get<EwEnvelope<EwStats>>(`${this.base}/dashboard/stats`);
  }

  getReference(): Envelope<EwReference> {
    return this.http.get<EwEnvelope<EwReference>>(`${this.base}/reference`);
  }

  getWorkInProgress(): Envelope<EwWipRow[]> {
    return this.http.get<EwEnvelope<EwWipRow[]>>(`${this.base}/work-in-progress`);
  }

  // --- Models, calibers, colorways ---

  listModels(filters: EwModelFilters = {}): Envelope<EwModel[]> {
    return this.http.get<EwEnvelope<EwModel[]>>(`${this.base}/models`, {
      params: toHttpParams({ ...filters }),
    });
  }

  getModel(id: string): Envelope<EwModel> {
    return this.http.get<EwEnvelope<EwModel>>(`${this.base}/models/${id}`);
  }

  saveModel(payload: EwModelPayload, id?: string): Envelope<EwModel> {
    return id === undefined
      ? this.http.post<EwEnvelope<EwModel>>(`${this.base}/models`, payload)
      : this.http.put<EwEnvelope<EwModel>>(`${this.base}/models/${id}`, payload);
  }

  deleteModel(id: string): Envelope<null> {
    return this.http.delete<EwEnvelope<null>>(`${this.base}/models/${id}`);
  }

  addCaliber(modelId: string, payload: EwCaliberPayload): Envelope<EwCaliber> {
    return this.http.post<EwEnvelope<EwCaliber>>(
      `${this.base}/models/${modelId}/calibers`,
      payload,
    );
  }

  deleteCaliber(id: string): Envelope<null> {
    return this.http.delete<EwEnvelope<null>>(`${this.base}/calibers/${id}`);
  }

  saveColorway(payload: EwColorwayPayload, modelId: string, id?: string): Envelope<EwColorway> {
    return id === undefined
      ? this.http.post<EwEnvelope<EwColorway>>(`${this.base}/models/${modelId}/colorways`, payload)
      : this.http.put<EwEnvelope<EwColorway>>(`${this.base}/colorways/${id}`, payload);
  }

  deleteColorway(id: string): Envelope<null> {
    return this.http.delete<EwEnvelope<null>>(`${this.base}/colorways/${id}`);
  }

  // --- Variants ---

  listVariants(filters: EwVariantFilters = {}): Envelope<EwVariant[]> {
    return this.http.get<EwEnvelope<EwVariant[]>>(`${this.base}/variants`, {
      params: toHttpParams({ ...filters }),
    });
  }

  generateVariants(modelId: string, payload: EwMatrixPayload): Envelope<EwMatrixResult> {
    return this.http.post<EwEnvelope<EwMatrixResult>>(
      `${this.base}/models/${modelId}/variants/generate`,
      payload,
    );
  }

  laserPreview(modelId: string, payload: EwLaserPreviewPayload): Envelope<EwLaserPreview> {
    return this.http.post<EwEnvelope<EwLaserPreview>>(
      `${this.base}/models/${modelId}/laser-preview`,
      payload,
    );
  }

  updateVariant(id: string, patch: EwVariantPatch): Envelope<EwVariant> {
    return this.http.put<EwEnvelope<EwVariant>>(`${this.base}/variants/${id}`, patch);
  }

  // --- Bill of materials ---

  listBomRules(modelId: string): Envelope<EwBomRule[]> {
    return this.http.get<EwEnvelope<EwBomRule[]>>(`${this.base}/models/${modelId}/bom-rules`);
  }

  getBomMatrix(modelId: string): Envelope<EwBomMatrix> {
    return this.http.get<EwEnvelope<EwBomMatrix>>(`${this.base}/models/${modelId}/bom-matrix`);
  }

  saveBomRule(payload: EwBomRulePayload, modelId: string, id?: string): Envelope<EwBomRule> {
    return id === undefined
      ? this.http.post<EwEnvelope<EwBomRule>>(`${this.base}/models/${modelId}/bom-rules`, payload)
      : this.http.put<EwEnvelope<EwBomRule>>(`${this.base}/bom-rules/${id}`, payload);
  }

  deleteBomRule(id: string): Envelope<null> {
    return this.http.delete<EwEnvelope<null>>(`${this.base}/bom-rules/${id}`);
  }

  // --- Production lots ---

  listLots(filters: EwLotFilters = {}): Envelope<EwLot[]> {
    return this.http.get<EwEnvelope<EwLot[]>>(`${this.base}/lots`, {
      params: toHttpParams({ ...filters }),
    });
  }

  getLot(id: string): Envelope<EwLot> {
    return this.http.get<EwEnvelope<EwLot>>(`${this.base}/lots/${id}`);
  }

  explodeLot(payload: EwLotPayload): Envelope<EwExplodeResult> {
    return this.http.post<EwEnvelope<EwExplodeResult>>(`${this.base}/lots/explode`, payload);
  }

  launchLot(payload: EwLotPayload): Envelope<EwLot> {
    return this.http.post<EwEnvelope<EwLot>>(`${this.base}/lots`, payload);
  }

  transferStage(lotId: string, payload: EwTransferPayload): Envelope<EwTransferResult> {
    return this.http.post<EwEnvelope<EwTransferResult>>(
      `${this.base}/lots/${lotId}/transfer`,
      payload,
    );
  }

  /** The laser engraving job (the request is authenticated, so it is fetched as a blob). */
  downloadLaserJob(lotId: string, format: EwLaserFormat): Observable<Blob> {
    return this.http.get(`${this.base}/lots/${lotId}/laser-export`, {
      params: { format },
      responseType: 'blob',
    });
  }

  downloadDdt(transferId: string): Observable<Blob> {
    return this.http.get(`${this.base}/transfers/${transferId}/ddt`, { responseType: 'blob' });
  }

  // --- Sample bags ---

  listBags(filters: EwBagFilters = {}): Envelope<EwBag[]> {
    return this.http.get<EwEnvelope<EwBag[]>>(`${this.base}/sample-bags`, {
      params: toHttpParams({ ...filters }),
    });
  }

  getBag(id: string): Envelope<EwBag> {
    return this.http.get<EwEnvelope<EwBag>>(`${this.base}/sample-bags/${id}`);
  }

  assignBag(payload: EwBagPayload): Envelope<EwBag> {
    return this.http.post<EwEnvelope<EwBag>>(`${this.base}/sample-bags`, payload);
  }

  reconcileBag(id: string, payload: EwReconcilePayload): Envelope<EwReconcileResult> {
    return this.http.post<EwEnvelope<EwReconcileResult>>(
      `${this.base}/sample-bags/${id}/reconcile`,
      payload,
    );
  }

  // --- Trade fair ---

  getCatalog(filters: EwCatalogFilters = {}): Envelope<EwCatalogModel[]> {
    return this.http.get<EwEnvelope<EwCatalogModel[]>>(`${this.base}/trade-fair/catalog`, {
      params: toHttpParams({ ...filters }),
    });
  }

  lookupBarcode(barcode: string): Envelope<EwVariant> {
    return this.http.get<EwEnvelope<EwVariant>>(`${this.base}/trade-fair/lookup`, {
      params: { barcode },
    });
  }

  previewOrder(lines: EwOrderLineInput[]): Envelope<EwOrderPreview> {
    return this.http.post<EwEnvelope<EwOrderPreview>>(`${this.base}/trade-fair/preview`, { lines });
  }

  listOrders(
    filters: { campaign?: string; search?: string; per_page?: number } = {},
  ): Envelope<EwOrder[]> {
    return this.http.get<EwEnvelope<EwOrder[]>>(`${this.base}/trade-fair/orders`, {
      params: toHttpParams({ ...filters }),
    });
  }

  submitOrder(payload: EwOrderPayload): Envelope<EwOrder> {
    return this.http.post<EwEnvelope<EwOrder>>(`${this.base}/trade-fair/orders`, payload);
  }

  listPopRules(): Envelope<EwPopRule[]> {
    return this.http.get<EwEnvelope<EwPopRule[]>>(`${this.base}/pop-rules`);
  }

  savePopRule(payload: EwPopRulePayload, id?: string): Envelope<EwPopRule> {
    return id === undefined
      ? this.http.post<EwEnvelope<EwPopRule>>(`${this.base}/pop-rules`, payload)
      : this.http.put<EwEnvelope<EwPopRule>>(`${this.base}/pop-rules/${id}`, payload);
  }

  deletePopRule(id: string): Envelope<null> {
    return this.http.delete<EwEnvelope<null>>(`${this.base}/pop-rules/${id}`);
  }

  // --- Compliance ---

  listCompliance(filters: EwComplianceFilters = {}): Envelope<EwComplianceRecord[]> {
    return this.http.get<EwEnvelope<EwComplianceRecord[]>>(`${this.base}/compliance`, {
      params: toHttpParams({ ...filters }),
    });
  }

  getCompliance(id: string): Envelope<EwComplianceRecord> {
    return this.http.get<EwEnvelope<EwComplianceRecord>>(`${this.base}/compliance/${id}`);
  }

  generateCompliance(payload: EwCompliancePayload): Envelope<EwComplianceRecord> {
    return this.http.post<EwEnvelope<EwComplianceRecord>>(
      `${this.base}/compliance/generate`,
      payload,
    );
  }

  downloadDeclaration(id: string, locale: string): Observable<Blob> {
    return this.http.get(`${this.base}/compliance/${id}/declaration`, {
      params: { locale },
      responseType: 'blob',
    });
  }

  downloadUdiLabels(id: string): Observable<Blob> {
    return this.http.get(`${this.base}/compliance/${id}/udi-labels`, { responseType: 'blob' });
  }

  downloadLeaflet(id: string, locale: string): Observable<Blob> {
    return this.http.get(`${this.base}/compliance/${id}/leaflet`, {
      params: { locale },
      responseType: 'blob',
    });
  }
}
