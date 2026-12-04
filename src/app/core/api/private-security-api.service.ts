import { HttpClient } from '@angular/common/http';
import { inject, Service } from '@angular/core';
import { environment } from '@env';
import { Observable } from 'rxjs';
import { toHttpParams } from '../http/laravel-http.utils';
import {
  PsAlarm,
  PsAlarmClosePayload,
  PsAlarmFilters,
  PsAlarmPayload,
  PsAlert,
  PsAlertFilters,
  PsBillingQuery,
  PsBillingResult,
  PsContract,
  PsContractFilters,
  PsContractPayload,
  PsDashboard,
  PsEligibility,
  PsEligibilityQuery,
  PsEnvelope,
  PsGuard,
  PsGuardFilters,
  PsGuardPayload,
  PsLicense,
  PsLicensePayload,
  PsMatrixRow,
  PsPatrolProgressRow,
  PsScan,
  PsScanFilters,
  PsShift,
  PsShiftFilters,
  PsShiftPayload,
  PsShiftStatus,
  PsSite,
  PsSitePayload,
  PsTour,
  PsTourPayload,
} from '../models';

type Envelope<T> = Observable<PsEnvelope<T>>;

/** One scan captured by the guard terminal (live or synced later from an offline capture). */
export interface PsScanInput {
  guard_shift_schedule_id: string;
  scanned_nfc_uid?: string;
  qr_code?: string;
  scanned_at: string;
  latitude?: number | null;
  longitude?: number | null;
  client_reference?: string | null;
  anomaly_notes?: string | null;
  photo_evidence_path?: string | null;
}

/** Endpoints of the private security and vigilance module (Mod 282). */
@Service()
export class PrivateSecurityApiService {
  private readonly http = inject(HttpClient);
  private readonly base = `${environment.apiBaseUrl}/private-security`;

  // --- Operations room ---

  getDashboard(): Envelope<PsDashboard> {
    return this.http.get<PsEnvelope<PsDashboard>>(`${this.base}/dashboard`);
  }

  getComplianceMatrix(): Envelope<PsMatrixRow[]> {
    return this.http.get<PsEnvelope<PsMatrixRow[]>>(`${this.base}/compliance-matrix`);
  }

  listAlerts(filters: PsAlertFilters = {}): Envelope<PsAlert[]> {
    return this.http.get<PsEnvelope<PsAlert[]>>(`${this.base}/alerts`, {
      params: toHttpParams({ ...filters }),
    });
  }

  acknowledgeAlert(id: string, resolutionNotes: string | null): Envelope<PsAlert> {
    return this.http.post<PsEnvelope<PsAlert>>(`${this.base}/alerts/${id}/acknowledge`, {
      resolution_notes: resolutionNotes,
    });
  }

  // --- Guards and documents ---

  listGuards(filters: PsGuardFilters = {}): Envelope<PsGuard[]> {
    return this.http.get<PsEnvelope<PsGuard[]>>(`${this.base}/security-guards`, {
      params: toHttpParams({ ...filters }),
    });
  }

  getGuard(id: string): Envelope<PsGuard> {
    return this.http.get<PsEnvelope<PsGuard>>(`${this.base}/security-guards/${id}`);
  }

  saveGuard(payload: PsGuardPayload, id: string | null = null): Envelope<PsGuard> {
    return id === null
      ? this.http.post<PsEnvelope<PsGuard>>(`${this.base}/security-guards`, payload)
      : this.http.put<PsEnvelope<PsGuard>>(`${this.base}/security-guards/${id}`, payload);
  }

  deleteGuard(id: string): Envelope<null> {
    return this.http.delete<PsEnvelope<null>>(`${this.base}/security-guards/${id}`);
  }

  checkEligibility(guardId: string, query: PsEligibilityQuery): Envelope<PsEligibility> {
    return this.http.get<PsEnvelope<PsEligibility>>(
      `${this.base}/security-guards/${guardId}/eligibility`,
      {
        params: toHttpParams({
          service_type: query.service_type,
          requires_armed_guard: query.requires_armed_guard ? 1 : 0,
          until: query.until,
        }),
      },
    );
  }

  saveLicense(
    guardId: string,
    payload: PsLicensePayload,
    licenseId: string | null = null,
  ): Envelope<PsLicense> {
    return licenseId === null
      ? this.http.post<PsEnvelope<PsLicense>>(
          `${this.base}/security-guards/${guardId}/firearm-licenses`,
          payload,
        )
      : this.http.put<PsEnvelope<PsLicense>>(
          `${this.base}/security-guards/${guardId}/firearm-licenses/${licenseId}`,
          payload,
        );
  }

  deleteLicense(guardId: string, licenseId: string): Envelope<null> {
    return this.http.delete<PsEnvelope<null>>(
      `${this.base}/security-guards/${guardId}/firearm-licenses/${licenseId}`,
    );
  }

  // --- Sites ---

  listSites(): Envelope<PsSite[]> {
    return this.http.get<PsEnvelope<PsSite[]>>(`${this.base}/sites`, {
      params: toHttpParams({ per_page: 200 }),
    });
  }

  saveSite(payload: PsSitePayload, id: string | null = null): Envelope<PsSite> {
    return id === null
      ? this.http.post<PsEnvelope<PsSite>>(`${this.base}/sites`, payload)
      : this.http.put<PsEnvelope<PsSite>>(`${this.base}/sites/${id}`, payload);
  }

  // --- Shifts ---

  listShifts(filters: PsShiftFilters = {}): Envelope<PsShift[]> {
    return this.http.get<PsEnvelope<PsShift[]>>(`${this.base}/guard-shifts`, {
      params: toHttpParams({ ...filters }),
    });
  }

  saveShift(payload: PsShiftPayload, id: string | null = null): Envelope<PsShift> {
    return id === null
      ? this.http.post<PsEnvelope<PsShift>>(`${this.base}/guard-shifts`, payload)
      : this.http.put<PsEnvelope<PsShift>>(`${this.base}/guard-shifts/${id}`, payload);
  }

  deleteShift(id: string): Envelope<null> {
    return this.http.delete<PsEnvelope<null>>(`${this.base}/guard-shifts/${id}`);
  }

  changeShiftStatus(
    id: string,
    status: PsShiftStatus,
    handoverNotes: string | null = null,
  ): Envelope<PsShift> {
    return this.http.post<PsEnvelope<PsShift>>(`${this.base}/guard-shifts/${id}/status`, {
      status,
      handover_notes: handoverNotes,
    });
  }

  triggerManDown(id: string): Envelope<PsShift> {
    return this.http.post<PsEnvelope<PsShift>>(`${this.base}/guard-shifts/${id}/man-down`, {});
  }

  acknowledgeManDown(id: string, resolutionNotes: string | null): Envelope<PsShift> {
    return this.http.post<PsEnvelope<PsShift>>(
      `${this.base}/guard-shifts/${id}/man-down/acknowledge`,
      { resolution_notes: resolutionNotes },
    );
  }

  getPatrolProgress(shiftId: string): Envelope<PsPatrolProgressRow[]> {
    return this.http.get<PsEnvelope<PsPatrolProgressRow[]>>(
      `${this.base}/guard-shifts/${shiftId}/patrol-progress`,
    );
  }

  // --- Patrol tours and scans ---

  listTours(): Envelope<PsTour[]> {
    return this.http.get<PsEnvelope<PsTour[]>>(`${this.base}/patrol-tours`, {
      params: toHttpParams({ per_page: 200 }),
    });
  }

  getTour(id: string): Envelope<PsTour> {
    return this.http.get<PsEnvelope<PsTour>>(`${this.base}/patrol-tours/${id}`);
  }

  saveTour(payload: PsTourPayload, id: string | null = null): Envelope<PsTour> {
    return id === null
      ? this.http.post<PsEnvelope<PsTour>>(`${this.base}/patrol-tours`, payload)
      : this.http.put<PsEnvelope<PsTour>>(`${this.base}/patrol-tours/${id}`, payload);
  }

  deleteTour(id: string): Envelope<null> {
    return this.http.delete<PsEnvelope<null>>(`${this.base}/patrol-tours/${id}`);
  }

  listScans(filters: PsScanFilters = {}): Envelope<PsScan[]> {
    return this.http.get<PsEnvelope<PsScan[]>>(`${this.base}/patrol-scans`, {
      params: toHttpParams({ ...filters }),
    });
  }

  recordScans(scans: PsScanInput[]): Envelope<PsScan[]> {
    return this.http.post<PsEnvelope<PsScan[]>>(`${this.base}/patrol-scans`, { scans });
  }

  evaluateMissedCheckpoints(): Envelope<PsScan[]> {
    return this.http.post<PsEnvelope<PsScan[]>>(`${this.base}/patrol-tours/evaluate-missed`, {});
  }

  // --- Alarm interventions ---

  listAlarms(filters: PsAlarmFilters = {}): Envelope<PsAlarm[]> {
    return this.http.get<PsEnvelope<PsAlarm[]>>(`${this.base}/alarm-interventions`, {
      params: toHttpParams({ ...filters }),
    });
  }

  getAlarm(id: string): Envelope<PsAlarm> {
    return this.http.get<PsEnvelope<PsAlarm>>(`${this.base}/alarm-interventions/${id}`);
  }

  saveAlarm(payload: PsAlarmPayload, id: string | null = null): Envelope<PsAlarm> {
    return id === null
      ? this.http.post<PsEnvelope<PsAlarm>>(`${this.base}/alarm-interventions`, payload)
      : this.http.put<PsEnvelope<PsAlarm>>(`${this.base}/alarm-interventions/${id}`, payload);
  }

  dispatchAlarm(
    id: string,
    guardId: string,
    dispatchedAt: string | null = null,
    shiftId: string | null = null,
  ): Envelope<PsAlarm> {
    return this.http.post<PsEnvelope<PsAlarm>>(`${this.base}/alarm-interventions/${id}/dispatch`, {
      assigned_guard_id: guardId,
      guard_dispatched_at: dispatchedAt,
      guard_shift_schedule_id: shiftId,
    });
  }

  arriveAlarm(id: string, arrivedAt: string | null = null): Envelope<PsAlarm> {
    return this.http.post<PsEnvelope<PsAlarm>>(`${this.base}/alarm-interventions/${id}/arrive`, {
      guard_arrived_at: arrivedAt,
    });
  }

  closeAlarm(id: string, payload: PsAlarmClosePayload): Envelope<PsAlarm> {
    return this.http.post<PsEnvelope<PsAlarm>>(
      `${this.base}/alarm-interventions/${id}/close`,
      payload,
    );
  }

  signAlarm(id: string, signature: string, signerName: string): Envelope<PsAlarm> {
    return this.http.post<PsEnvelope<PsAlarm>>(`${this.base}/alarm-interventions/${id}/sign`, {
      customer_signature_data: signature,
      customer_signer_name: signerName,
    });
  }

  // --- Contracts and billing ---

  listContracts(filters: PsContractFilters = {}): Envelope<PsContract[]> {
    return this.http.get<PsEnvelope<PsContract[]>>(`${this.base}/vigilance-contracts`, {
      params: toHttpParams({ ...filters }),
    });
  }

  saveContract(payload: PsContractPayload, id: string | null = null): Envelope<PsContract> {
    return id === null
      ? this.http.post<PsEnvelope<PsContract>>(`${this.base}/vigilance-contracts`, payload)
      : this.http.put<PsEnvelope<PsContract>>(`${this.base}/vigilance-contracts/${id}`, payload);
  }

  deleteContract(id: string): Envelope<null> {
    return this.http.delete<PsEnvelope<null>>(`${this.base}/vigilance-contracts/${id}`);
  }

  previewBilling(query: PsBillingQuery): Envelope<PsBillingResult> {
    return this.http.post<PsEnvelope<PsBillingResult>>(`${this.base}/billing/preview`, query);
  }

  generateBilling(query: PsBillingQuery): Envelope<PsBillingResult> {
    return this.http.post<PsEnvelope<PsBillingResult>>(`${this.base}/billing/generate`, query);
  }
}
