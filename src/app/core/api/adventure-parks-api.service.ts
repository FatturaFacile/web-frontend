import { HttpClient, HttpParams } from '@angular/common/http';
import { inject, Service } from '@angular/core';
import { environment } from '@env';
import { Observable } from 'rxjs';
import { toHttpParams } from '../http/http-params.utils';
import {
  ApAssignPpePayload,
  ApAvailability,
  ApDailyCheck,
  ApDailyCheckPayload,
  ApDashboard,
  AdventureParksEnvelope,
  ApInspection,
  ApInspectionPayload,
  ApLookups,
  ApPpe,
  ApPpeAlerts,
  ApPpeBatchPayload,
  ApPpeFilters,
  ApPublicWaiver,
  ApQuote,
  ApQuoteParams,
  ApReturnPpePayload,
  ApSchoolBooking,
  ApSchoolBookingPayload,
  ApSignWaiverPayload,
  ApSignWaiverResult,
  ApSizeRange,
  ApTicket,
  ApTicketPayload,
} from '../models';

type Envelope<T> = Observable<AdventureParksEnvelope<T>>;

/** Endpoints of the adventure parks and educational farms module (Mod 299). */
@Service()
export class AdventureParksApiService {
  private readonly http = inject(HttpClient);
  private readonly base = `${environment.apiBaseUrl}/adventure-parks`;

  getLookups(): Envelope<ApLookups> {
    return this.http.get<AdventureParksEnvelope<ApLookups>>(`${this.base}/lookups`);
  }

  // --- Slots, availability and dashboard ---

  getAvailability(date: string): Envelope<ApAvailability> {
    return this.http.get<AdventureParksEnvelope<ApAvailability>>(
      `${this.base}/slots/availability`,
      {
        params: toHttpParams({ date }),
      },
    );
  }

  getDashboard(date: string): Envelope<ApDashboard> {
    return this.http.get<AdventureParksEnvelope<ApDashboard>>(`${this.base}/dashboard`, {
      params: toHttpParams({ date }),
    });
  }

  // --- Tickets and the dressing desk ---

  listTickets(date?: string, status?: string): Envelope<ApTicket[]> {
    return this.http.get<AdventureParksEnvelope<ApTicket[]>>(`${this.base}/tickets`, {
      params: toHttpParams({ date, status }),
    });
  }

  getTicketByCode(code: string): Envelope<ApTicket> {
    return this.http.get<AdventureParksEnvelope<ApTicket>>(
      `${this.base}/tickets/by-code/${encodeURIComponent(code)}`,
    );
  }

  createTicket(payload: ApTicketPayload): Envelope<ApTicket> {
    return this.http.post<AdventureParksEnvelope<ApTicket>>(`${this.base}/tickets`, payload);
  }

  assignPpe(ticketId: string, payload: ApAssignPpePayload): Envelope<ApTicket> {
    return this.http.post<AdventureParksEnvelope<ApTicket>>(
      `${this.base}/tickets/${ticketId}/assign-ppe`,
      payload,
    );
  }

  /** Records the safety briefing given by an instructor; the waiver has to be signed first. */
  recordBriefing(ticketId: string, instructorId: string): Envelope<ApTicket> {
    return this.http.post<AdventureParksEnvelope<ApTicket>>(
      `${this.base}/tickets/${ticketId}/briefing`,
      { instructor_id: instructorId },
    );
  }

  startCourse(ticketId: string): Envelope<ApTicket> {
    return this.http.post<AdventureParksEnvelope<ApTicket>>(
      `${this.base}/tickets/${ticketId}/start-course`,
      {},
    );
  }

  markNoShow(ticketId: string): Envelope<ApTicket> {
    return this.http.post<AdventureParksEnvelope<ApTicket>>(
      `${this.base}/tickets/${ticketId}/no-show`,
      {},
    );
  }

  returnPpe(ticketId: string, payload: ApReturnPpePayload = {}): Envelope<ApTicket> {
    return this.http.post<AdventureParksEnvelope<ApTicket>>(
      `${this.base}/tickets/${ticketId}/return-ppe`,
      payload,
    );
  }

  // --- Public waiver (no login, the ticket token is the credential) ---

  getPublicWaiver(token: string, locale?: string): Envelope<ApPublicWaiver> {
    return this.http.get<AdventureParksEnvelope<ApPublicWaiver>>(
      `${this.base}/public/waiver/${encodeURIComponent(token)}`,
      { params: toHttpParams({ locale }) },
    );
  }

  getSizeRecommendation(
    heightCm: number,
    weightKg: number,
  ): Envelope<{ size: ApSizeRange['value'] }> {
    return this.http.get<AdventureParksEnvelope<{ size: ApSizeRange['value'] }>>(
      `${this.base}/public/size-recommendation`,
      { params: toHttpParams({ height_cm: heightCm, weight_kg: weightKg }) },
    );
  }

  signWaiver(token: string, payload: ApSignWaiverPayload): Envelope<ApSignWaiverResult> {
    return this.http.post<AdventureParksEnvelope<ApSignWaiverResult>>(
      `${this.base}/public/waiver/${encodeURIComponent(token)}/sign`,
      payload,
    );
  }

  // --- PPE registry ---

  listPpe(filters: ApPpeFilters = {}): Envelope<ApPpe[]> {
    return this.http.get<AdventureParksEnvelope<ApPpe[]>>(`${this.base}/ppe`, {
      params: toHttpParams({ ...filters }),
    });
  }

  createPpeBatch(payload: ApPpeBatchPayload): Envelope<ApPpe[]> {
    return this.http.post<AdventureParksEnvelope<ApPpe[]>>(`${this.base}/ppe/batch`, payload);
  }

  listInspections(ppeId: string): Envelope<ApInspection[]> {
    return this.http.get<AdventureParksEnvelope<ApInspection[]>>(
      `${this.base}/ppe/${ppeId}/inspections`,
    );
  }

  createInspection(ppeId: string, payload: ApInspectionPayload): Envelope<ApInspection> {
    return this.http.post<AdventureParksEnvelope<ApInspection>>(
      `${this.base}/ppe/${ppeId}/inspections`,
      payload,
    );
  }

  getPpeAlerts(): Envelope<ApPpeAlerts> {
    return this.http.get<AdventureParksEnvelope<ApPpeAlerts>>(`${this.base}/ppe/alerts`);
  }

  getDailyCheck(date: string): Envelope<ApDailyCheck | null> {
    return this.http.get<AdventureParksEnvelope<ApDailyCheck | null>>(
      `${this.base}/courses/daily-opening-check`,
      { params: toHttpParams({ date }) },
    );
  }

  saveDailyCheck(payload: ApDailyCheckPayload): Envelope<ApDailyCheck> {
    return this.http.post<AdventureParksEnvelope<ApDailyCheck>>(
      `${this.base}/courses/daily-opening-check`,
      payload,
    );
  }

  // --- Educational farm and school trips ---

  listSchoolBookings(status?: string): Envelope<ApSchoolBooking[]> {
    return this.http.get<AdventureParksEnvelope<ApSchoolBooking[]>>(
      `${this.base}/school-bookings`,
      {
        params: toHttpParams({ status }),
      },
    );
  }

  quoteSchoolBooking(params: ApQuoteParams): Envelope<ApQuote> {
    let query = new HttpParams()
      .set('paying_students', String(params.paying_students))
      .set('disabled_students', String(params.disabled_students))
      .set('accompanying_teachers', String(params.accompanying_teachers));
    for (const id of params.workshop_ids) {
      query = query.append('workshop_ids[]', id);
    }
    return this.http.get<AdventureParksEnvelope<ApQuote>>(`${this.base}/school-bookings/quote`, {
      params: query,
    });
  }

  createSchoolBooking(payload: ApSchoolBookingPayload): Envelope<ApSchoolBooking> {
    return this.http.post<AdventureParksEnvelope<ApSchoolBooking>>(
      `${this.base}/school-bookings`,
      payload,
    );
  }

  updateSchoolBooking(id: string, payload: ApSchoolBookingPayload): Envelope<ApSchoolBooking> {
    return this.http.put<AdventureParksEnvelope<ApSchoolBooking>>(
      `${this.base}/school-bookings/${id}`,
      payload,
    );
  }

  /** Only a draft can be deleted. */
  deleteSchoolBooking(id: string): Observable<unknown> {
    return this.http.delete(`${this.base}/school-bookings/${id}`);
  }

  confirmSchoolBooking(id: string): Envelope<ApSchoolBooking> {
    return this.http.post<AdventureParksEnvelope<ApSchoolBooking>>(
      `${this.base}/school-bookings/${id}/confirm`,
      {},
    );
  }

  completeSchoolBooking(id: string): Envelope<ApSchoolBooking> {
    return this.http.post<AdventureParksEnvelope<ApSchoolBooking>>(
      `${this.base}/school-bookings/${id}/complete`,
      {},
    );
  }

  generateFatturaPa(id: string): Envelope<ApSchoolBooking> {
    return this.http.post<AdventureParksEnvelope<ApSchoolBooking>>(
      `${this.base}/school-bookings/${id}/generate-fattura-pa`,
      {},
    );
  }
}
