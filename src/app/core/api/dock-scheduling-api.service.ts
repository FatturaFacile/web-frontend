import { HttpClient, HttpParams } from '@angular/common/http';
import { inject, Service } from '@angular/core';
import { environment } from '@env';
import { Observable } from 'rxjs';
import { toHttpParams } from '../http/http-params.utils';
import {
  DockAppointment,
  DockAppointmentFilters,
  DockAppointmentPayload,
  DockAvailability,
  DockAvailabilityQuery,
  DockBookingLink,
  DockCallToDockPayload,
  DockCertificate,
  DockDwellFilters,
  DockDwellKpis,
  DockDwellRecord,
  DockEnvelope,
  DockPurchaseOrderBookingPayload,
  DockLookups,
  DockReschedulePayload,
  DockSettings,
  DockSlotEstimate,
  DockSlotEstimateQuery,
  DockYardBoard,
  DockYardCard,
  DockYardDisplay,
  LoadingDock,
  LoadingDockFilters,
  LoadingDockPayload,
} from '../models';

type Envelope<T> = Observable<DockEnvelope<T>>;

/** Endpoints of the dock scheduling and yard management module (Mod 237): docks, appointments, yard, gatehouse and dwell compliance. */
@Service()
export class DockSchedulingApiService {
  private readonly http = inject(HttpClient);
  private readonly base = `${environment.apiBaseUrl}/dock-scheduling`;

  getLookups(): Envelope<DockLookups> {
    return this.http.get<DockEnvelope<DockLookups>>(`${this.base}/lookups`);
  }

  // --- Settings ---

  getSettings(): Envelope<DockSettings> {
    return this.http.get<DockEnvelope<DockSettings>>(`${this.base}/settings`);
  }

  saveSettings(payload: Partial<DockSettings>): Envelope<DockSettings> {
    return this.http.put<DockEnvelope<DockSettings>>(`${this.base}/settings`, payload);
  }

  // --- Loading docks ---

  listDocks(filters: LoadingDockFilters = {}): Envelope<LoadingDock[]> {
    return this.http.get<DockEnvelope<LoadingDock[]>>(`${this.base}/docks`, {
      params: toHttpParams(
        filters.is_active === undefined
          ? filters
          : { ...filters, is_active: filters.is_active ? 1 : 0 },
      ),
    });
  }

  getDock(id: string): Envelope<LoadingDock> {
    return this.http.get<DockEnvelope<LoadingDock>>(`${this.base}/docks/${id}`);
  }

  saveDock(payload: LoadingDockPayload, id: string | null): Envelope<LoadingDock> {
    return id === null
      ? this.http.post<DockEnvelope<LoadingDock>>(`${this.base}/docks`, payload)
      : this.http.put<DockEnvelope<LoadingDock>>(`${this.base}/docks/${id}`, payload);
  }

  deleteDock(id: string): Envelope<null> {
    return this.http.delete<DockEnvelope<null>>(`${this.base}/docks/${id}`);
  }

  getSlotEstimate(query: DockSlotEstimateQuery): Envelope<DockSlotEstimate> {
    return this.http.get<DockEnvelope<DockSlotEstimate>>(`${this.base}/slot-estimate`, {
      params: toHttpParams(query),
    });
  }

  getAvailability(query: DockAvailabilityQuery): Envelope<DockAvailability> {
    const { equipment, ...scalars } = query;
    let params: HttpParams = toHttpParams(scalars);
    for (const item of equipment ?? []) {
      params = params.append('equipment[]', item);
    }
    return this.http.get<DockEnvelope<DockAvailability>>(`${this.base}/availability`, { params });
  }

  // --- Appointments ---

  listAppointments(filters: DockAppointmentFilters = {}): Envelope<DockAppointment[]> {
    return this.http.get<DockEnvelope<DockAppointment[]>>(`${this.base}/appointments`, {
      params: toHttpParams(filters),
    });
  }

  getAppointment(id: string): Envelope<DockAppointment> {
    return this.http.get<DockEnvelope<DockAppointment>>(`${this.base}/appointments/${id}`);
  }

  createAppointment(payload: DockAppointmentPayload): Envelope<DockAppointment> {
    return this.http.post<DockEnvelope<DockAppointment>>(`${this.base}/appointments`, payload);
  }

  /** Pending appointment and carrier booking link of a purchase order (`booking_link` is set on the response). */
  bookPurchaseOrderSlot(
    purchaseOrderId: string,
    payload: DockPurchaseOrderBookingPayload,
  ): Envelope<DockAppointment> {
    return this.http.post<DockEnvelope<DockAppointment>>(
      `${this.base}/purchase-orders/${purchaseOrderId}/appointment`,
      payload,
    );
  }

  updateAppointment(
    id: string,
    payload: Partial<DockAppointmentPayload>,
  ): Envelope<DockAppointment> {
    return this.http.put<DockEnvelope<DockAppointment>>(`${this.base}/appointments/${id}`, payload);
  }

  rescheduleAppointment(id: string, payload: DockReschedulePayload): Envelope<DockAppointment> {
    return this.http.post<DockEnvelope<DockAppointment>>(
      `${this.base}/appointments/${id}/reschedule`,
      payload,
    );
  }

  cancelAppointment(id: string, reason?: string): Envelope<DockAppointment> {
    return this.http.post<DockEnvelope<DockAppointment>>(`${this.base}/appointments/${id}/cancel`, {
      reason: reason || undefined,
    });
  }

  createBookingLink(id: string): Envelope<DockBookingLink> {
    return this.http.post<DockEnvelope<DockBookingLink>>(
      `${this.base}/appointments/${id}/booking-link`,
      {},
    );
  }

  // --- Yard and gatehouse ---

  getYardBoard(): Envelope<DockYardBoard> {
    return this.http.get<DockEnvelope<DockYardBoard>>(`${this.base}/yard/board`);
  }

  callToDock(appointmentId: string, payload: DockCallToDockPayload): Envelope<DockYardCard> {
    return this.http.post<DockEnvelope<DockYardCard>>(
      `${this.base}/yard/${appointmentId}/call-to-dock`,
      payload,
    );
  }

  startOperations(appointmentId: string): Envelope<DockYardCard> {
    return this.http.post<DockEnvelope<DockYardCard>>(
      `${this.base}/yard/${appointmentId}/start-operations`,
      {},
    );
  }

  completeOperations(appointmentId: string): Envelope<DockYardCard> {
    return this.http.post<DockEnvelope<DockYardCard>>(
      `${this.base}/yard/${appointmentId}/complete-operations`,
      {},
    );
  }

  gateExit(appointmentId: string): Envelope<DockYardCard> {
    return this.http.post<DockEnvelope<DockYardCard>>(
      `${this.base}/yard/${appointmentId}/gate-exit`,
      {},
    );
  }

  /** Records the force majeure that takes the visit out of the demurrage liability; the reason is mandatory. */
  markForceMajeure(appointmentId: string, reason: string): Envelope<DockYardCard> {
    return this.http.post<DockEnvelope<DockYardCard>>(
      `${this.base}/yard/${appointmentId}/force-majeure`,
      {
        reason,
      },
    );
  }

  getYardDisplay(): Envelope<DockYardDisplay> {
    return this.http.get<DockEnvelope<DockYardDisplay>>(`${this.base}/yard-display`);
  }

  // --- Dwell compliance ---

  listDwellRecords(filters: DockDwellFilters = {}): Envelope<DockDwellRecord[]> {
    return this.http.get<DockEnvelope<DockDwellRecord[]>>(`${this.base}/dwell-records`, {
      params: toHttpParams(filters),
    });
  }

  getDwellKpis(
    filters: Pick<DockDwellFilters, 'date_from' | 'date_to'> = {},
  ): Envelope<DockDwellKpis> {
    return this.http.get<DockEnvelope<DockDwellKpis>>(`${this.base}/dwell-records/kpis`, {
      params: toHttpParams(filters),
    });
  }

  getCertificate(appointmentId: string): Envelope<DockCertificate> {
    return this.http.get<DockEnvelope<DockCertificate>>(
      `${this.base}/dwell-records/${appointmentId}/certificate`,
    );
  }
}
