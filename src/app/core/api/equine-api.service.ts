import { HttpClient } from '@angular/common/http';
import { inject, Service } from '@angular/core';
import { environment } from '@env';
import { Observable } from 'rxjs';
import { toHttpParams } from '../http/laravel-http.utils';
import {
  EqBox,
  EqBoxPayload,
  EqCompliance,
  EqCryoMap,
  EqCycle,
  EqCyclePayload,
  EqDiaryEntry,
  EqDiaryFilters,
  EqDiaryPayload,
  EqDictionary,
  EqDossier,
  EqDossierDetail,
  EqDossierFilters,
  EqDossierPayload,
  EqEnvelope,
  EqExamPayload,
  EqExpense,
  EqExpensePayload,
  EqFarrierLog,
  EqFarrierLogPayload,
  EqFarrierScheduleRow,
  EqFeedingSheetRow,
  EqFoalingPayload,
  EqFoodChainStatus,
  EqInvoiceBatch,
  EqInvoicePayload,
  EqLot,
  EqLotLocationType,
  EqLotPayload,
  EqMedication,
  EqMedicationPayload,
  EqMedicationPreview,
  EqMedicationPreviewPayload,
  EqPpe,
  EqPpeCompletePayload,
  EqPpePayload,
  EqPpeReport,
  EqSharePayload,
  EqShipment,
  EqShipmentPayload,
  EqShipmentStatus,
  EqStraw,
  EqStrawPayload,
  EqSubstance,
  EqSubstanceCategory,
  EqSyndicatePreview,
  EqSyndicatePreviewQuery,
  EqVisit,
  EqVisitFilters,
  EqVisitPayload,
} from '../models';

type Envelope<T> = Observable<EqEnvelope<T>>;

/** Endpoints of the equine clinic, riding school and stable module (Mod 377). */
@Service()
export class EquineApiService {
  private readonly http = inject(HttpClient);
  private readonly base = `${environment.apiBaseUrl}/equine`;

  // --- Dictionary and compliance ---

  getDictionary(): Envelope<EqDictionary> {
    return this.http.get<EqEnvelope<EqDictionary>>(`${this.base}/dictionary`);
  }

  getCompliance(days = 30): Envelope<EqCompliance> {
    return this.http.get<EqEnvelope<EqCompliance>>(`${this.base}/compliance`, {
      params: toHttpParams({ days }),
    });
  }

  // --- Dossiers ---

  listDossiers(filters: EqDossierFilters = {}): Envelope<EqDossier[]> {
    return this.http.get<EqEnvelope<EqDossier[]>>(`${this.base}/dossiers`, {
      params: toHttpParams({ ...filters }),
    });
  }

  getDossier(id: string): Envelope<EqDossierDetail> {
    return this.http.get<EqEnvelope<EqDossierDetail>>(`${this.base}/dossiers/${id}`);
  }

  saveDossier(payload: EqDossierPayload, id: string | null = null): Envelope<EqDossierDetail> {
    return id === null
      ? this.http.post<EqEnvelope<EqDossierDetail>>(`${this.base}/dossiers`, payload)
      : this.http.put<EqEnvelope<EqDossierDetail>>(`${this.base}/dossiers/${id}`, payload);
  }

  setFoodChain(id: string, status: EqFoodChainStatus): Envelope<unknown> {
    return this.http.post<EqEnvelope<unknown>>(`${this.base}/dossiers/${id}/food-chain`, {
      food_chain_status: status,
    });
  }

  saveShares(id: string, shares: EqSharePayload[]): Envelope<unknown> {
    return this.http.put<EqEnvelope<unknown>>(`${this.base}/dossiers/${id}/shares`, { shares });
  }

  // --- Visits and pre-purchase exams ---

  listVisits(filters: EqVisitFilters = {}): Envelope<EqVisit[]> {
    return this.http.get<EqEnvelope<EqVisit[]>>(`${this.base}/visits`, {
      params: toHttpParams({ ...filters }),
    });
  }

  getVisit(id: string): Envelope<EqVisit> {
    return this.http.get<EqEnvelope<EqVisit>>(`${this.base}/visits/${id}`);
  }

  saveVisit(payload: EqVisitPayload): Envelope<EqVisit> {
    return this.http.post<EqEnvelope<EqVisit>>(`${this.base}/visits`, payload);
  }

  savePpe(visitId: string, payload: EqPpePayload): Envelope<EqPpe> {
    return this.http.post<EqEnvelope<EqPpe>>(`${this.base}/visits/${visitId}/ppe`, payload);
  }

  completePpe(id: string, payload: EqPpeCompletePayload): Envelope<EqPpe> {
    return this.http.post<EqEnvelope<EqPpe>>(`${this.base}/ppe/${id}/complete`, payload);
  }

  getPpeReport(id: string): Envelope<EqPpeReport> {
    return this.http.get<EqEnvelope<EqPpeReport>>(`${this.base}/ppe/${id}/report`);
  }

  // --- Medication ---

  listSubstances(category?: EqSubstanceCategory): Envelope<EqSubstance[]> {
    return this.http.get<EqEnvelope<EqSubstance[]>>(`${this.base}/substances`, {
      params: toHttpParams({ category }),
    });
  }

  listLots(locationType?: EqLotLocationType): Envelope<EqLot[]> {
    return this.http.get<EqEnvelope<EqLot[]>>(`${this.base}/medication-lots`, {
      params: toHttpParams({ location_type: locationType }),
    });
  }

  saveLot(payload: EqLotPayload): Envelope<EqLot> {
    return this.http.post<EqEnvelope<EqLot>>(`${this.base}/medication-lots`, payload);
  }

  listMedications(dossierId?: string): Envelope<EqMedication[]> {
    return this.http.get<EqEnvelope<EqMedication[]>>(`${this.base}/medications`, {
      params: toHttpParams({ dossier_id: dossierId }),
    });
  }

  previewMedication(payload: EqMedicationPreviewPayload): Envelope<EqMedicationPreview> {
    return this.http.post<EqEnvelope<EqMedicationPreview>>(
      `${this.base}/medications/preview`,
      payload,
    );
  }

  administerMedication(payload: EqMedicationPayload): Envelope<EqMedication> {
    return this.http.post<EqEnvelope<EqMedication>>(`${this.base}/medications`, payload);
  }

  // --- Farrier ---

  getFarrierSchedule(): Envelope<EqFarrierScheduleRow[]> {
    return this.http.get<EqEnvelope<EqFarrierScheduleRow[]>>(`${this.base}/farrier/schedule`);
  }

  saveFarrierLog(payload: EqFarrierLogPayload): Envelope<EqFarrierLog> {
    return this.http.post<EqEnvelope<EqFarrierLog>>(`${this.base}/farrier-logs`, payload);
  }

  // --- Reproduction ---

  listCycles(mareDossierId?: string): Envelope<EqCycle[]> {
    return this.http.get<EqEnvelope<EqCycle[]>>(`${this.base}/reproduction/cycles`, {
      params: toHttpParams({ mare_dossier_id: mareDossierId }),
    });
  }

  getCycle(id: string): Envelope<EqCycle> {
    return this.http.get<EqEnvelope<EqCycle>>(`${this.base}/reproduction/cycles/${id}`);
  }

  saveCycle(payload: EqCyclePayload): Envelope<EqCycle> {
    return this.http.post<EqEnvelope<EqCycle>>(`${this.base}/reproduction/cycles`, payload);
  }

  addExam(cycleId: string, payload: EqExamPayload): Envelope<EqCycle> {
    return this.http.post<EqEnvelope<EqCycle>>(
      `${this.base}/reproduction/cycles/${cycleId}/exams`,
      payload,
    );
  }

  recordFoaling(cycleId: string, payload: EqFoalingPayload): Envelope<EqCycle> {
    return this.http.post<EqEnvelope<EqCycle>>(
      `${this.base}/reproduction/cycles/${cycleId}/foaling`,
      payload,
    );
  }

  // --- Cryo bank ---

  getCryoMap(): Envelope<EqCryoMap> {
    return this.http.get<EqEnvelope<EqCryoMap>>(`${this.base}/cryo/map`);
  }

  saveStraw(payload: EqStrawPayload): Envelope<EqStraw> {
    return this.http.post<EqEnvelope<EqStraw>>(`${this.base}/cryo/straws`, payload);
  }

  listShipments(): Envelope<EqShipment[]> {
    return this.http.get<EqEnvelope<EqShipment[]>>(`${this.base}/cryo/shipments`);
  }

  saveShipment(payload: EqShipmentPayload): Envelope<EqShipment> {
    return this.http.post<EqEnvelope<EqShipment>>(`${this.base}/cryo/shipments`, payload);
  }

  updateShipment(id: string, status: EqShipmentStatus): Envelope<EqShipment> {
    return this.http.put<EqEnvelope<EqShipment>>(`${this.base}/cryo/shipments/${id}`, { status });
  }

  // --- Stable ---

  listBoxes(): Envelope<EqBox[]> {
    return this.http.get<EqEnvelope<EqBox[]>>(`${this.base}/stable/boxes`);
  }

  saveBox(payload: EqBoxPayload, id: string | null = null): Envelope<EqBox> {
    return id === null
      ? this.http.post<EqEnvelope<EqBox>>(`${this.base}/stable/boxes`, payload)
      : this.http.put<EqEnvelope<EqBox>>(`${this.base}/stable/boxes/${id}`, payload);
  }

  assignBox(id: string, dossierId: string | null): Envelope<EqBox> {
    return this.http.post<EqEnvelope<EqBox>>(`${this.base}/stable/boxes/${id}/assign`, {
      dossier_id: dossierId,
    });
  }

  getFeedingSheet(): Envelope<EqFeedingSheetRow[]> {
    return this.http.get<EqEnvelope<EqFeedingSheetRow[]>>(`${this.base}/stable/feeding-sheet`);
  }

  listDiary(filters: EqDiaryFilters = {}): Envelope<EqDiaryEntry[]> {
    return this.http.get<EqEnvelope<EqDiaryEntry[]>>(`${this.base}/stable/diary`, {
      params: toHttpParams({ ...filters }),
    });
  }

  saveDiaryEntry(payload: EqDiaryPayload): Envelope<EqDiaryEntry> {
    return this.http.post<EqEnvelope<EqDiaryEntry>>(`${this.base}/stable/diary`, payload);
  }

  // --- Syndicate billing ---

  getSyndicatePreview(query: EqSyndicatePreviewQuery): Envelope<EqSyndicatePreview> {
    return this.http.get<EqEnvelope<EqSyndicatePreview>>(`${this.base}/syndicate/preview`, {
      params: toHttpParams({ ...query }),
    });
  }

  saveExpense(payload: EqExpensePayload): Envelope<EqExpense> {
    return this.http.post<EqEnvelope<EqExpense>>(`${this.base}/syndicate/expenses`, payload);
  }

  generateInvoices(payload: EqInvoicePayload): Envelope<EqInvoiceBatch> {
    return this.http.post<EqEnvelope<EqInvoiceBatch>>(`${this.base}/syndicate/invoices`, payload);
  }
}
