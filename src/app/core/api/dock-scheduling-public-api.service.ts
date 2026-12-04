import { HttpClient, HttpContext } from '@angular/common/http';
import { inject, Service } from '@angular/core';
import { environment } from '@env';
import { Observable } from 'rxjs';
import { handleErrorsLocally } from '../http/error-handling.context';
import { HANDLED_ERROR_STATUSES } from '../interceptors/error.interceptor';
import { toHttpParams } from '../http/laravel-http.utils';
import {
  DockAccessPass,
  DockEnvelope,
  DockKioskAppointment,
  DockKioskCheckInPayload,
  DockKioskCheckInResult,
  DockKioskCredential,
  DockPortalBooking,
  DockPortalConfirmPayload,
  DockPublicDictionary,
  DockPublicScope,
} from '../models';

type Envelope<T> = Observable<DockEnvelope<T>>;

/** Statuses the public pages answer inline (translated), so the global error interceptor stays silent. */
const HANDLED = [401, 403, 404, 409, 410, 422, 429];
const LOCAL_ERRORS: HttpContext = handleErrorsLocally(...HANDLED).set(
  HANDLED_ERROR_STATUSES,
  HANDLED,
);

/**
 * Anonymous endpoints of the carrier self-booking portal and of the gatehouse kiosk (Mod 237). The credential is the unguessable token, the QR
 * code or the booking reference with the plate; there is no session.
 */
@Service()
export class DockSchedulingPublicApiService {
  private readonly http = inject(HttpClient);
  private readonly booking = `${environment.apiBaseUrl}/public/dock-booking`;
  private readonly kiosk = `${environment.apiBaseUrl}/public/dock-kiosk`;
  private readonly dictionaryUrl = `${environment.apiBaseUrl}/public/dock-scheduling/dictionary`;

  getDictionary(locale: string, scope: DockPublicScope): Envelope<DockPublicDictionary> {
    return this.http.get<DockEnvelope<DockPublicDictionary>>(this.dictionaryUrl, {
      params: toHttpParams({ locale, scope }),
      context: LOCAL_ERRORS,
    });
  }

  getBooking(token: string, locale: string, date?: string): Envelope<DockPortalBooking> {
    return this.http.get<DockEnvelope<DockPortalBooking>>(
      `${this.booking}/${encodeURIComponent(token)}`,
      {
        params: toHttpParams({ locale, date }),
        context: LOCAL_ERRORS,
      },
    );
  }

  confirmBooking(token: string, payload: DockPortalConfirmPayload): Envelope<DockAccessPass> {
    return this.http.post<DockEnvelope<DockAccessPass>>(
      `${this.booking}/${encodeURIComponent(token)}/confirm`,
      payload,
      { context: LOCAL_ERRORS },
    );
  }

  getPass(token: string): Envelope<DockAccessPass> {
    return this.http.get<DockEnvelope<DockAccessPass>>(
      `${this.booking}/${encodeURIComponent(token)}/pass`,
      { context: LOCAL_ERRORS },
    );
  }

  kioskLookup(credential: DockKioskCredential): Envelope<DockKioskAppointment> {
    return this.http.post<DockEnvelope<DockKioskAppointment>>(`${this.kiosk}/lookup`, credential, {
      context: LOCAL_ERRORS,
    });
  }

  kioskCheckIn(payload: DockKioskCheckInPayload): Envelope<DockKioskCheckInResult> {
    return this.http.post<DockEnvelope<DockKioskCheckInResult>>(`${this.kiosk}/check-in`, payload, {
      context: LOCAL_ERRORS,
    });
  }
}
