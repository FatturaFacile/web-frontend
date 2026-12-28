import { HttpClient } from '@angular/common/http';
import { inject, Service } from '@angular/core';
import { environment } from '@env';
import { Observable } from 'rxjs';
import { toHttpParams } from '../http/http-params.utils';
import {
  ConsAuditEvent,
  ConsCellDetail,
  ConsCoaPreset,
  ConsDictionary,
  ConsEnvelope,
  ConsExecutionResult,
  ConsExportFormat,
  ConsFxRate,
  ConsGoodwill,
  ConsJournal,
  ConsLot,
  ConsLotCalculation,
  ConsLotPayload,
  ConsManualJournalPayload,
  ConsMapping,
  ConsMatrix,
  ConsNode,
  ConsNodePayload,
  ConsPackage,
  ConsPaged,
  ConsPerimeter,
  ConsPerimeterPayload,
  ConsPhase,
  ConsReconciliation,
  ConsStandard,
  ConsStatements,
  ConsTranslation,
  ConsTreeResponse,
  ConsValidation,
} from '../models';

/** Group consolidation endpoints (Mod 383): perimeters, ownership tree, reporting packages, FX translation, eliminations, matrix, statements and exports. */
@Service()
export class GroupConsolidationApiService {
  private readonly http = inject(HttpClient);
  private readonly base = `${environment.apiBaseUrl}/group-consolidation`;

  dictionary(): Observable<ConsEnvelope<ConsDictionary>> {
    return this.http.get<ConsEnvelope<ConsDictionary>>(`${this.base}/dictionary`);
  }

  coaPresets(standard?: ConsStandard): Observable<ConsEnvelope<ConsCoaPreset[]>> {
    return this.http.get<ConsEnvelope<ConsCoaPreset[]>>(`${this.base}/coa-presets`, {
      params: toHttpParams({ standard }),
    });
  }

  listPerimeters(
    params: { page?: number; per_page?: number } = {},
  ): Observable<ConsPaged<ConsPerimeter>> {
    return this.http.get<ConsPaged<ConsPerimeter>>(`${this.base}/perimeters`, {
      params: toHttpParams(params),
    });
  }

  getPerimeter(id: string): Observable<ConsEnvelope<ConsPerimeter>> {
    return this.http.get<ConsEnvelope<ConsPerimeter>>(`${this.base}/perimeters/${id}`);
  }

  createPerimeter(payload: ConsPerimeterPayload): Observable<ConsEnvelope<ConsPerimeter>> {
    return this.http.post<ConsEnvelope<ConsPerimeter>>(`${this.base}/perimeters`, payload);
  }

  updatePerimeter(
    id: string,
    payload: ConsPerimeterPayload,
  ): Observable<ConsEnvelope<ConsPerimeter>> {
    return this.http.put<ConsEnvelope<ConsPerimeter>>(`${this.base}/perimeters/${id}`, payload);
  }

  deletePerimeter(id: string): Observable<ConsEnvelope<null>> {
    return this.http.delete<ConsEnvelope<null>>(`${this.base}/perimeters/${id}`);
  }

  listNodes(perimeterId: string): Observable<ConsEnvelope<ConsNode[]>> {
    return this.http.get<ConsEnvelope<ConsNode[]>>(`${this.base}/perimeters/${perimeterId}/nodes`);
  }

  ownershipTree(perimeterId: string): Observable<ConsTreeResponse> {
    return this.http.get<ConsTreeResponse>(`${this.base}/perimeters/${perimeterId}/ownership-tree`);
  }

  createNode(perimeterId: string, payload: ConsNodePayload): Observable<ConsEnvelope<ConsNode>> {
    return this.http.post<ConsEnvelope<ConsNode>>(
      `${this.base}/perimeters/${perimeterId}/nodes`,
      payload,
    );
  }

  updateNode(nodeId: string, payload: ConsNodePayload): Observable<ConsEnvelope<ConsNode>> {
    return this.http.put<ConsEnvelope<ConsNode>>(`${this.base}/nodes/${nodeId}`, payload);
  }

  deleteNode(nodeId: string): Observable<ConsEnvelope<null>> {
    return this.http.delete<ConsEnvelope<null>>(`${this.base}/nodes/${nodeId}`);
  }

  fxRates(perimeterId: string): Observable<ConsEnvelope<ConsFxRate[]>> {
    return this.http.get<ConsEnvelope<ConsFxRate[]>>(
      `${this.base}/perimeters/${perimeterId}/fx-rates`,
    );
  }

  saveFxRates(perimeterId: string, rates: ConsFxRate[]): Observable<ConsEnvelope<ConsFxRate[]>> {
    return this.http.put<ConsEnvelope<ConsFxRate[]>>(
      `${this.base}/perimeters/${perimeterId}/fx-rates`,
      { rates },
    );
  }

  getPackage(nodeId: string): Observable<ConsEnvelope<ConsPackage | null>> {
    return this.http.get<ConsEnvelope<ConsPackage | null>>(`${this.base}/nodes/${nodeId}/package`);
  }

  importPackage(nodeId: string, file: File): Observable<ConsEnvelope<ConsPackage>> {
    const body = new FormData();
    body.append('file', file, file.name);

    return this.http.post<ConsEnvelope<ConsPackage>>(
      `${this.base}/nodes/${nodeId}/package/import`,
      body,
    );
  }

  extractPackage(nodeId: string): Observable<ConsEnvelope<ConsPackage>> {
    return this.http.post<ConsEnvelope<ConsPackage>>(
      `${this.base}/nodes/${nodeId}/package/extract`,
      {},
    );
  }

  deletePackage(nodeId: string): Observable<ConsEnvelope<null>> {
    return this.http.delete<ConsEnvelope<null>>(`${this.base}/nodes/${nodeId}/package`);
  }

  mappings(perimeterId: string): Observable<ConsEnvelope<ConsMapping[]>> {
    return this.http.get<ConsEnvelope<ConsMapping[]>>(
      `${this.base}/perimeters/${perimeterId}/account-mappings`,
    );
  }

  saveMappings(
    perimeterId: string,
    mappings: ConsMapping[],
  ): Observable<ConsEnvelope<ConsMapping[]>> {
    return this.http.put<ConsEnvelope<ConsMapping[]>>(
      `${this.base}/perimeters/${perimeterId}/account-mappings`,
      { mappings },
    );
  }

  validation(perimeterId: string): Observable<ConsEnvelope<ConsValidation>> {
    return this.http.get<ConsEnvelope<ConsValidation>>(
      `${this.base}/perimeters/${perimeterId}/validation`,
    );
  }

  execute(perimeterId: string, finalize = false): Observable<ConsEnvelope<ConsExecutionResult>> {
    return this.http.post<ConsEnvelope<ConsExecutionResult>>(
      `${this.base}/perimeters/${perimeterId}/execute`,
      { finalize },
    );
  }

  finalize(perimeterId: string): Observable<ConsEnvelope<ConsPerimeter>> {
    return this.http.post<ConsEnvelope<ConsPerimeter>>(
      `${this.base}/perimeters/${perimeterId}/finalize`,
      {},
    );
  }

  reopen(perimeterId: string): Observable<ConsEnvelope<ConsPerimeter>> {
    return this.http.post<ConsEnvelope<ConsPerimeter>>(
      `${this.base}/perimeters/${perimeterId}/reopen`,
      {},
    );
  }

  translation(perimeterId: string, lines = false): Observable<ConsEnvelope<ConsTranslation[]>> {
    return this.http.get<ConsEnvelope<ConsTranslation[]>>(
      `${this.base}/perimeters/${perimeterId}/translation`,
      { params: toHttpParams({ lines: lines ? 1 : undefined }) },
    );
  }

  journals(perimeterId: string, phase?: ConsPhase | null): Observable<ConsEnvelope<ConsJournal[]>> {
    return this.http.get<ConsEnvelope<ConsJournal[]>>(
      `${this.base}/perimeters/${perimeterId}/journals`,
      { params: toHttpParams({ phase: phase ?? undefined }) },
    );
  }

  journal(id: string): Observable<ConsEnvelope<ConsJournal>> {
    return this.http.get<ConsEnvelope<ConsJournal>>(`${this.base}/journals/${id}`);
  }

  createJournal(
    perimeterId: string,
    payload: ConsManualJournalPayload,
  ): Observable<ConsEnvelope<ConsJournal>> {
    return this.http.post<ConsEnvelope<ConsJournal>>(
      `${this.base}/perimeters/${perimeterId}/journals`,
      payload,
    );
  }

  deleteJournal(id: string): Observable<ConsEnvelope<null>> {
    return this.http.delete<ConsEnvelope<null>>(`${this.base}/journals/${id}`);
  }

  reconciliation(perimeterId: string): Observable<ConsEnvelope<ConsReconciliation>> {
    return this.http.get<ConsEnvelope<ConsReconciliation>>(
      `${this.base}/perimeters/${perimeterId}/reconciliation`,
    );
  }

  lots(perimeterId: string): Observable<ConsEnvelope<ConsLot[]>> {
    return this.http.get<ConsEnvelope<ConsLot[]>>(
      `${this.base}/perimeters/${perimeterId}/inventory-eliminations`,
    );
  }

  createLot(perimeterId: string, payload: ConsLotPayload): Observable<ConsEnvelope<ConsLot>> {
    return this.http.post<ConsEnvelope<ConsLot>>(
      `${this.base}/perimeters/${perimeterId}/inventory-eliminations`,
      payload,
    );
  }

  /** Creates lots from the intragroup sales of the general ledger. */
  importLots(perimeterId: string): Observable<ConsEnvelope<ConsLot[]>> {
    return this.http.post<ConsEnvelope<ConsLot[]>>(
      `${this.base}/perimeters/${perimeterId}/inventory-eliminations/import-sources`,
      {},
    );
  }

  updateLot(lotId: string, payload: ConsLotPayload): Observable<ConsEnvelope<ConsLot>> {
    return this.http.put<ConsEnvelope<ConsLot>>(
      `${this.base}/inventory-eliminations/${lotId}`,
      payload,
    );
  }

  deleteLot(lotId: string): Observable<ConsEnvelope<null>> {
    return this.http.delete<ConsEnvelope<null>>(`${this.base}/inventory-eliminations/${lotId}`);
  }

  calculateLots(perimeterId: string): Observable<ConsEnvelope<ConsLotCalculation>> {
    return this.http.post<ConsEnvelope<ConsLotCalculation>>(
      `${this.base}/perimeters/${perimeterId}/inventory-eliminations/calculate`,
      {},
    );
  }

  goodwill(perimeterId: string): Observable<ConsEnvelope<ConsGoodwill[]>> {
    return this.http.get<ConsEnvelope<ConsGoodwill[]>>(
      `${this.base}/perimeters/${perimeterId}/goodwill`,
    );
  }

  recordImpairment(
    perimeterId: string,
    nodeId: string,
    payload: { amount: string; reason: string },
  ): Observable<ConsEnvelope<ConsGoodwill>> {
    return this.http.post<ConsEnvelope<ConsGoodwill>>(
      `${this.base}/perimeters/${perimeterId}/goodwill/${nodeId}/impairments`,
      payload,
    );
  }

  matrix(perimeterId: string): Observable<ConsEnvelope<ConsMatrix>> {
    return this.http.get<ConsEnvelope<ConsMatrix>>(`${this.base}/perimeters/${perimeterId}/matrix`);
  }

  matrixCell(
    perimeterId: string,
    accountCode: string,
    column: string,
  ): Observable<ConsEnvelope<ConsCellDetail>> {
    return this.http.get<ConsEnvelope<ConsCellDetail>>(
      `${this.base}/perimeters/${perimeterId}/matrix/cell`,
      { params: toHttpParams({ account_code: accountCode, column }) },
    );
  }

  statements(perimeterId: string): Observable<ConsEnvelope<ConsStatements>> {
    return this.http.get<ConsEnvelope<ConsStatements>>(
      `${this.base}/perimeters/${perimeterId}/statements`,
    );
  }

  auditTrail(perimeterId: string): Observable<ConsEnvelope<ConsAuditEvent[]>> {
    return this.http.get<ConsEnvelope<ConsAuditEvent[]>>(
      `${this.base}/perimeters/${perimeterId}/audit-trail`,
    );
  }

  exportFile(perimeterId: string, format: ConsExportFormat): Observable<Blob> {
    return this.http.get(`${this.base}/perimeters/${perimeterId}/export/${format}`, {
      responseType: 'blob',
    });
  }
}
