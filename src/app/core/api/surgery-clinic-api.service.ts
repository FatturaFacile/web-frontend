import { HttpClient } from '@angular/common/http';
import { inject, Service } from '@angular/core';
import { environment } from '@env';
import { Observable } from 'rxjs';
import { toHttpParams } from '../http/laravel-http.utils';
import {
  ScAvailability,
  ScBillingProfile,
  ScBillingProfilePayload,
  ScBoard,
  ScBookingPayload,
  ScChecklist,
  ScChecklistAnswer,
  ScChecklistPhase,
  ScClaim,
  ScCountsPayload,
  ScDashboard,
  ScDictionary,
  ScDoctorPortal,
  ScDrug,
  ScDrugPayload,
  ScEnvelope,
  ScExportFile,
  ScExportOptions,
  ScFeeOverviewRow,
  ScFeeSplit,
  ScFlowType,
  ScImplantLog,
  ScImplantPayload,
  ScKitCycle,
  ScMasterEntity,
  ScMasterRecord,
  ScPayerInput,
  ScProcedure,
  ScProcedureFilters,
  ScAnesthesiaRecord,
  ScSchedulePayload,
  ScSettlement,
  ScSplitResult,
  ScSterilizePayload,
} from '../models';

type Envelope<T> = Observable<ScEnvelope<T>>;

/** Endpoints of the outpatient surgery clinic module (Mod 309): clinic management and doctor portal. */
@Service()
export class SurgeryClinicApiService {
  private readonly http = inject(HttpClient);
  private readonly base = `${environment.apiBaseUrl}/surgery-clinic`;

  // --- Dictionary, dashboard, board ---

  getDictionary(): Envelope<ScDictionary> {
    return this.http.get<ScEnvelope<ScDictionary>>(`${this.base}/dictionary`);
  }

  getDoctorDictionary(): Envelope<ScDictionary> {
    return this.http.get<ScEnvelope<ScDictionary>>(`${this.base}/doctor-portal/dictionary`);
  }

  getDashboard(): Envelope<ScDashboard> {
    return this.http.get<ScEnvelope<ScDashboard>>(`${this.base}/dashboard`);
  }

  getBoard(date: string | null = null, days = 1): Envelope<ScBoard> {
    return this.http.get<ScEnvelope<ScBoard>>(`${this.base}/board`, {
      params: toHttpParams({ date, days }),
    });
  }

  // --- Master data ---

  listMaster<T extends ScMasterRecord>(
    entity: ScMasterEntity,
    filters: Record<string, string | number | boolean | null> = {},
  ): Envelope<T[]> {
    return this.http.get<ScEnvelope<T[]>>(`${this.base}/master/${entity}`, {
      params: toHttpParams({ per_page: 100, ...filters }),
    });
  }

  saveMaster<T extends ScMasterRecord>(
    entity: ScMasterEntity,
    payload: Record<string, unknown>,
    id: string | null = null,
  ): Envelope<T> {
    return id === null
      ? this.http.post<ScEnvelope<T>>(`${this.base}/master/${entity}`, payload)
      : this.http.put<ScEnvelope<T>>(`${this.base}/master/${entity}/${id}`, payload);
  }

  deleteMaster(entity: ScMasterEntity, id: string): Envelope<null> {
    return this.http.delete<ScEnvelope<null>>(`${this.base}/master/${entity}/${id}`);
  }

  sterilizeKit(id: string, payload: ScSterilizePayload): Envelope<ScKitCycle> {
    return this.http.post<ScEnvelope<ScKitCycle>>(`${this.base}/kits/${id}/sterilize`, payload);
  }

  listKitCycles(id: string): Envelope<ScKitCycle[]> {
    return this.http.get<ScEnvelope<ScKitCycle[]>>(`${this.base}/kits/${id}/cycles`);
  }

  // --- Procedures ---

  listProcedures(filters: ScProcedureFilters = {}): Envelope<ScProcedure[]> {
    return this.http.get<ScEnvelope<ScProcedure[]>>(`${this.base}/procedures`, {
      params: toHttpParams({ ...filters }),
    });
  }

  getProcedure(id: string): Envelope<ScProcedure> {
    return this.http.get<ScEnvelope<ScProcedure>>(`${this.base}/procedures/${id}`);
  }

  scheduleProcedure(payload: ScSchedulePayload): Envelope<ScProcedure> {
    return this.http.post<ScEnvelope<ScProcedure>>(`${this.base}/procedures`, payload);
  }

  checkAvailability(
    payload: ScBookingPayload,
    ignoreProcedureId: string | null = null,
  ): Envelope<ScAvailability> {
    return this.http.post<ScEnvelope<ScAvailability>>(`${this.base}/procedures/availability`, {
      ...payload,
      ...(ignoreProcedureId === null ? {} : { ignore_procedure_id: ignoreProcedureId }),
    });
  }

  rescheduleProcedure(id: string, payload: Partial<ScBookingPayload>): Envelope<ScProcedure> {
    return this.http.put<ScEnvelope<ScProcedure>>(`${this.base}/procedures/${id}`, payload);
  }

  cancelProcedure(id: string, reason: string | null = null): Envelope<ScProcedure> {
    return this.http.post<ScEnvelope<ScProcedure>>(`${this.base}/procedures/${id}/cancel`, {
      reason,
    });
  }

  advanceProcedure(
    id: string,
    target: 'checked_in' | 'in_surgery' | 'completed',
  ): Envelope<ScProcedure> {
    return this.http.post<ScEnvelope<ScProcedure>>(`${this.base}/procedures/${id}/advance`, {
      target,
    });
  }

  recordCounts(id: string, payload: ScCountsPayload): Envelope<ScProcedure> {
    return this.http.post<ScEnvelope<ScProcedure>>(`${this.base}/procedures/${id}/counts`, payload);
  }

  saveAnesthesia(id: string, record: ScAnesthesiaRecord): Envelope<ScProcedure> {
    return this.http.put<ScEnvelope<ScProcedure>>(
      `${this.base}/procedures/${id}/anesthesia`,
      record,
    );
  }

  // --- WHO checklist, implants, drugs ---

  getChecklists(id: string): Envelope<ScChecklist[]> {
    return this.http.get<ScEnvelope<ScChecklist[]>>(`${this.base}/procedures/${id}/checklists`);
  }

  completeChecklist(
    id: string,
    phase: ScChecklistPhase,
    items: ScChecklistAnswer[],
  ): Envelope<ScProcedure> {
    return this.http.post<ScEnvelope<ScProcedure>>(
      `${this.base}/procedures/${id}/checklists/${phase}/complete`,
      { items },
    );
  }

  listImplants(id: string): Envelope<ScImplantLog[]> {
    return this.http.get<ScEnvelope<ScImplantLog[]>>(`${this.base}/procedures/${id}/implants`);
  }

  logImplant(id: string, payload: ScImplantPayload): Envelope<ScImplantLog> {
    return this.http.post<ScEnvelope<ScImplantLog>>(
      `${this.base}/procedures/${id}/implants`,
      payload,
    );
  }

  listDrugs(id: string): Envelope<ScDrug[]> {
    return this.http.get<ScEnvelope<ScDrug[]>>(`${this.base}/procedures/${id}/drugs`);
  }

  logDrug(id: string, payload: ScDrugPayload): Envelope<ScDrug> {
    return this.http.post<ScEnvelope<ScDrug>>(`${this.base}/procedures/${id}/drugs`, payload);
  }

  getNarcoticsRegister(from: string | null = null, to: string | null = null): Envelope<ScDrug[]> {
    return this.http.get<ScEnvelope<ScDrug[]>>(`${this.base}/narcotics-register`, {
      params: toHttpParams({ from, to }),
    });
  }

  // --- Billing ---

  getBillingProfile(): Envelope<ScBillingProfile> {
    return this.http.get<ScEnvelope<ScBillingProfile>>(`${this.base}/billing/profile`);
  }

  saveBillingProfile(payload: ScBillingProfilePayload): Envelope<ScBillingProfile> {
    return this.http.put<ScEnvelope<ScBillingProfile>>(`${this.base}/billing/profile`, payload);
  }

  listClaims(id: string): Envelope<ScClaim[]> {
    return this.http.get<ScEnvelope<ScClaim[]>>(`${this.base}/procedures/${id}/claims`);
  }

  previewBilling(id: string, payers: ScPayerInput[]): Envelope<ScSplitResult> {
    return this.http.post<ScEnvelope<ScSplitResult>>(
      `${this.base}/procedures/${id}/billing/preview`,
      {
        payers,
      },
    );
  }

  splitBilling(id: string, payers: ScPayerInput[]): Envelope<ScSplitResult> {
    return this.http.post<ScEnvelope<ScSplitResult>>(
      `${this.base}/procedures/${id}/billing/split`,
      {
        payers,
      },
    );
  }

  invoiceClaims(id: string, payerContacts: Record<string, string>): Envelope<ScClaim[]> {
    return this.http.post<ScEnvelope<ScClaim[]>>(`${this.base}/procedures/${id}/billing/invoice`, {
      payer_contacts: payerContacts,
    });
  }

  exportFlow(
    id: string,
    flow: ScFlowType,
    options: ScExportOptions = {},
  ): Envelope<ScExportFile[]> {
    return this.http.post<ScEnvelope<ScExportFile[]>>(
      `${this.base}/procedures/${id}/billing/export`,
      {
        ...options,
        flow,
      },
    );
  }

  downloadPayload(claimId: string): Observable<Blob> {
    return this.http.get(`${this.base}/claims/${claimId}/payload`, { responseType: 'blob' });
  }

  // --- Fees ---

  listFeeSplits(filters: Record<string, string | number | null> = {}): Envelope<ScFeeSplit[]> {
    return this.http.get<ScEnvelope<ScFeeSplit[]>>(`${this.base}/fees/splits`, {
      params: toHttpParams({ ...filters }),
    });
  }

  getFeeOverview(): Envelope<ScFeeOverviewRow[]> {
    return this.http.get<ScEnvelope<ScFeeOverviewRow[]>>(`${this.base}/fees/overview`);
  }

  calculateFees(id: string): Envelope<ScFeeSplit[]> {
    return this.http.post<ScEnvelope<ScFeeSplit[]>>(
      `${this.base}/procedures/${id}/fees/calculate`,
      {},
    );
  }

  reconcileFees(): Envelope<{ changed: number }> {
    return this.http.post<ScEnvelope<{ changed: number }>>(`${this.base}/fees/reconcile`, {});
  }

  settleFees(staffId: string): Envelope<ScSettlement> {
    return this.http.post<ScEnvelope<ScSettlement>>(`${this.base}/fees/settle/${staffId}`, {});
  }

  listSettlements(staffMemberId: string | null = null): Envelope<ScSettlement[]> {
    return this.http.get<ScEnvelope<ScSettlement[]>>(`${this.base}/fees/settlements`, {
      params: toHttpParams({ staff_member_id: staffMemberId }),
    });
  }

  getDoctorPortal(staffMemberId: string | null = null): Envelope<ScDoctorPortal> {
    return this.http.get<ScEnvelope<ScDoctorPortal>>(`${this.base}/doctor-portal`, {
      params: toHttpParams({ staff_member_id: staffMemberId }),
    });
  }
}
