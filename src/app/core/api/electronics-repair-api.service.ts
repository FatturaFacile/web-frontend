import { HttpClient } from '@angular/common/http';
import { inject, Service } from '@angular/core';
import { environment } from '@env';
import { Observable } from 'rxjs';
import { toHttpParams } from '../http/laravel-http.utils';
import {
  ErBillingDealer,
  ErBuyback,
  ErBuybackPayload,
  ErCompletePayload,
  ErCompleteResult,
  ErCredentials,
  ErDealer,
  ErDealerOrder,
  ErDealerOrderPayload,
  ErDealerPayload,
  ErDealerStatus,
  ErDeliverResult,
  ErEnvelope,
  ErFitPartPayload,
  ErIntakePayload,
  ErIntakeResult,
  ErLabels,
  ErLoaner,
  ErLoanerPayload,
  ErLookup,
  ErPublicQuote,
  ErPublicTicket,
  ErQuotePayload,
  ErQuoteUpdate,
  ErReference,
  ErRmaClaim,
  ErRmaPayload,
  ErSendResult,
  ErStats,
  ErTicket,
  ErTicketFilters,
  ErTicketPart,
  ErTicketStatus,
  ErUnclaimed,
  ErVariant,
  ErVariantFilters,
  ErVariantPayload,
  ErWipeLog,
} from '../models';

type Envelope<T> = Observable<ErEnvelope<T>>;

/** Endpoints of the smartphone, PC and electronics repair module (Mod 396), the staff ones and the two public customer pages. */
@Service()
export class ElectronicsRepairApiService {
  private readonly http = inject(HttpClient);
  private readonly base = `${environment.apiBaseUrl}/erepair`;

  getStats(): Envelope<ErStats> {
    return this.http.get<ErEnvelope<ErStats>>(`${this.base}/dashboard/stats`);
  }

  getReference(): Envelope<ErReference> {
    return this.http.get<ErEnvelope<ErReference>>(`${this.base}/reference`);
  }

  lookup(imei: string): Envelope<ErLookup> {
    return this.http.get<ErEnvelope<ErLookup>>(`${this.base}/lookup`, {
      params: toHttpParams({ imei }),
    });
  }

  // --- Tickets ---

  getBoard(): Envelope<{ columns: Record<ErTicketStatus, ErTicket[]> }> {
    return this.http.get<ErEnvelope<{ columns: Record<ErTicketStatus, ErTicket[]> }>>(
      `${this.base}/board`,
    );
  }

  listTickets(filters: ErTicketFilters = {}): Envelope<ErTicket[]> {
    return this.http.get<ErEnvelope<ErTicket[]>>(`${this.base}/tickets`, {
      params: toHttpParams(filters),
    });
  }

  getTicket(id: string): Envelope<ErTicket> {
    return this.http.get<ErEnvelope<ErTicket>>(`${this.base}/tickets/${id}`);
  }

  createTicket(payload: ErIntakePayload): Envelope<ErIntakeResult> {
    return this.http.post<ErEnvelope<ErIntakeResult>>(`${this.base}/tickets`, payload);
  }

  moveTicket(id: string, status: ErTicketStatus): Envelope<ErTicket> {
    return this.http.post<ErEnvelope<ErTicket>>(`${this.base}/tickets/${id}/move`, { status });
  }

  sendQuote(id: string, payload: ErQuotePayload): Envelope<ErQuoteUpdate> {
    const form = new FormData();
    form.append('photo', payload.photo);
    form.append('quote_delta', String(payload.quote_delta));
    if (payload.finding) {
      form.append('finding', payload.finding);
    }
    if (payload.channel) {
      form.append('channel', payload.channel);
    }
    return this.http.post<ErEnvelope<ErQuoteUpdate>>(
      `${this.base}/tickets/${id}/quote-updates`,
      form,
    );
  }

  completeTicket(id: string, payload: ErCompletePayload): Envelope<ErCompleteResult> {
    return this.http.post<ErEnvelope<ErCompleteResult>>(
      `${this.base}/tickets/${id}/complete`,
      payload,
    );
  }

  deliverTicket(id: string, invoiceId?: string): Envelope<ErDeliverResult> {
    return this.http.post<ErEnvelope<ErDeliverResult>>(`${this.base}/tickets/${id}/deliver`, {
      invoice_id: invoiceId ?? null,
    });
  }

  revealCredentials(id: string): Envelope<ErCredentials> {
    return this.http.post<ErEnvelope<ErCredentials>>(
      `${this.base}/tickets/${id}/credentials/reveal`,
      {},
    );
  }

  getWipeLogs(id: string): Envelope<ErWipeLog[]> {
    return this.http.get<ErEnvelope<ErWipeLog[]>>(`${this.base}/tickets/${id}/wipe-logs`);
  }

  assignLoaner(id: string, loanerId: string): Envelope<ErTicket> {
    return this.http.post<ErEnvelope<ErTicket>>(`${this.base}/tickets/${id}/loaner`, {
      loaner_device_id: loanerId,
    });
  }

  returnLoaner(id: string): Envelope<ErTicket> {
    return this.http.post<ErEnvelope<ErTicket>>(`${this.base}/tickets/${id}/loaner/return`, {});
  }

  getLabels(id: string): Envelope<ErLabels> {
    return this.http.get<ErEnvelope<ErLabels>>(`${this.base}/tickets/${id}/labels`);
  }

  // --- Parts and RMA ---

  listVariants(filters: ErVariantFilters = {}): Envelope<ErVariant[]> {
    return this.http.get<ErEnvelope<ErVariant[]>>(`${this.base}/parts`, {
      params: toHttpParams(filters),
    });
  }

  saveVariant(payload: ErVariantPayload, id?: string): Envelope<ErVariant> {
    return id
      ? this.http.put<ErEnvelope<ErVariant>>(`${this.base}/parts/${id}`, payload)
      : this.http.post<ErEnvelope<ErVariant>>(`${this.base}/parts`, payload);
  }

  adjustStock(id: string, delta: number): Envelope<ErVariant> {
    return this.http.post<ErEnvelope<ErVariant>>(`${this.base}/parts/${id}/stock`, { delta });
  }

  fitPart(ticketId: string, payload: ErFitPartPayload): Envelope<ErTicketPart> {
    return this.http.post<ErEnvelope<ErTicketPart>>(
      `${this.base}/tickets/${ticketId}/parts`,
      payload,
    );
  }

  removePart(id: string): Envelope<null> {
    return this.http.delete<ErEnvelope<null>>(`${this.base}/ticket-parts/${id}`);
  }

  flagDefective(id: string, note: string | null): Envelope<ErRmaClaim> {
    return this.http.post<ErEnvelope<ErRmaClaim>>(`${this.base}/ticket-parts/${id}/defective`, {
      note,
    });
  }

  listClaims(status?: string): Envelope<ErRmaClaim[]> {
    return this.http.get<ErEnvelope<ErRmaClaim[]>>(`${this.base}/rma-claims`, {
      params: toHttpParams({ status, per_page: 100 }),
    });
  }

  updateClaim(id: string, payload: ErRmaPayload): Envelope<ErRmaClaim> {
    return this.http.put<ErEnvelope<ErRmaClaim>>(`${this.base}/rma-claims/${id}`, payload);
  }

  // --- Loaners ---

  listLoaners(): Envelope<ErLoaner[]> {
    return this.http.get<ErEnvelope<ErLoaner[]>>(`${this.base}/loaners`);
  }

  saveLoaner(payload: ErLoanerPayload, id?: string): Envelope<ErLoaner> {
    return id
      ? this.http.put<ErEnvelope<ErLoaner>>(`${this.base}/loaners/${id}`, payload)
      : this.http.post<ErEnvelope<ErLoaner>>(`${this.base}/loaners`, payload);
  }

  deleteLoaner(id: string): Envelope<null> {
    return this.http.delete<ErEnvelope<null>>(`${this.base}/loaners/${id}`);
  }

  // --- B2B dealers ---

  listDealers(): Envelope<ErDealer[]> {
    return this.http.get<ErEnvelope<ErDealer[]>>(`${this.base}/dealers`, {
      params: toHttpParams({ per_page: 100 }),
    });
  }

  saveDealer(payload: ErDealerPayload, id?: string): Envelope<ErDealer> {
    return id
      ? this.http.put<ErEnvelope<ErDealer>>(`${this.base}/dealers/${id}`, payload)
      : this.http.post<ErEnvelope<ErDealer>>(`${this.base}/dealers`, payload);
  }

  deleteDealer(id: string): Envelope<null> {
    return this.http.delete<ErEnvelope<null>>(`${this.base}/dealers/${id}`);
  }

  listDealerOrders(dealerId?: string): Envelope<ErDealerOrder[]> {
    return this.http.get<ErEnvelope<ErDealerOrder[]>>(`${this.base}/dealer-orders`, {
      params: toHttpParams({ dealer_id: dealerId, per_page: 100 }),
    });
  }

  submitDealerOrder(dealerId: string, payload: ErDealerOrderPayload): Envelope<ErDealerOrder> {
    return this.http.post<ErEnvelope<ErDealerOrder>>(
      `${this.base}/dealers/${dealerId}/orders`,
      payload,
    );
  }

  setDealerOrderStatus(id: string, status: ErDealerStatus): Envelope<ErDealerOrder> {
    return this.http.put<ErEnvelope<ErDealerOrder>>(`${this.base}/dealer-orders/${id}/status`, {
      status,
    });
  }

  getBilling(month: string, dealerId?: string): Envelope<{ month: string; dealers: ErBillingDealer[] }> {
    return this.http.get<ErEnvelope<{ month: string; dealers: ErBillingDealer[] }>>(
      `${this.base}/dealer-billing`,
      { params: toHttpParams({ month, dealer_id: dealerId }) },
    );
  }

  closeBilling(dealerId: string, month: string): Envelope<{ closed: number }> {
    return this.http.post<ErEnvelope<{ closed: number }>>(`${this.base}/dealer-billing/close`, {
      dealer_id: dealerId,
      month,
    });
  }

  // --- Unclaimed devices and buyback ---

  listUnclaimed(): Envelope<ErUnclaimed[]> {
    return this.http.get<ErEnvelope<ErUnclaimed[]>>(`${this.base}/unclaimed`);
  }

  runReminders(): Envelope<ErSendResult> {
    return this.http.post<ErEnvelope<ErSendResult>>(`${this.base}/unclaimed/reminders/run`, {});
  }

  listBuybacks(): Envelope<ErBuyback[]> {
    return this.http.get<ErEnvelope<ErBuyback[]>>(`${this.base}/buybacks`, {
      params: toHttpParams({ per_page: 100 }),
    });
  }

  recordBuyback(payload: ErBuybackPayload): Envelope<ErBuyback> {
    return this.http.post<ErEnvelope<ErBuyback>>(`${this.base}/buybacks`, payload);
  }

  downloadDeed(id: string): Observable<Blob> {
    return this.http.get(`${this.base}/buybacks/${id}/deed`, { responseType: 'blob' });
  }

  // --- Public customer pages (no sign-in, the token selects the company) ---

  getPublicTicket(token: string): Envelope<ErPublicTicket> {
    return this.http.get<ErEnvelope<ErPublicTicket>>(`${this.base}/public/tickets/${token}`);
  }

  getPublicQuote(token: string): Envelope<ErPublicQuote> {
    return this.http.get<ErEnvelope<ErPublicQuote>>(`${this.base}/public/quotes/${token}`);
  }

  answerPublicQuote(token: string, approve: boolean): Envelope<ErPublicQuote> {
    return this.http.post<ErEnvelope<ErPublicQuote>>(
      `${this.base}/public/quotes/${token}/${approve ? 'approve' : 'reject'}`,
      {},
    );
  }

  publicQuotePhotoUrl(token: string): string {
    return `${this.base}/public/quotes/${token}/photo`;
  }
}
