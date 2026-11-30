import { HttpClient } from '@angular/common/http';
import { inject, Service } from '@angular/core';
import { environment } from '@env';
import { Observable } from 'rxjs';
import { toHttpParams } from '../http/laravel-http.utils';
import {
  MspAdjustmentPayload,
  MspAsset,
  MspAssetFilters,
  MspAssetLinkPayload,
  MspAssetPayload,
  MspAssetStatus,
  MspBillingLine,
  MspCloudFilters,
  MspCloudPayload,
  MspCloudSubscription,
  MspContract,
  MspContractFilters,
  MspContractPayload,
  MspDashboard,
  MspDeduction,
  MspDeductionPreview,
  MspDeductionPreviewQuery,
  MspDistributorInvoice,
  MspDistributorInvoicePayload,
  MspDistributorLine,
  MspEnvelope,
  MspFinding,
  MspFixPayload,
  MspGenerateRecurringResult,
  MspInvoicePayload,
  MspInvoiceResult,
  MspKpiSnapshot,
  MspLedgerFilters,
  MspMapLinePayload,
  MspPendingBillingGroup,
  MspReconciliationPayload,
  MspReconciliationRun,
  MspReleaseNote,
  MspReleaseNoteStatus,
  MspReleaseNotePayload,
  MspRenewContractPayload,
  MspRenewalPreview,
  MspRenewalProposal,
  MspRenewalProposalPayload,
  MspSeatChangePayload,
  MspSeatEvent,
  MspSeatEventFilters,
  MspSeatPreview,
  MspSeatPreviewQuery,
  MspSlaCredit,
  MspSlaCreditPayload,
  MspSlaMatrix,
  MspSlaMatrixPayload,
  MspSlaScanResult,
  MspSlaTicketFilters,
  MspTicketAssetsPayload,
  MspTicketOverview,
  MspTicketSla,
  MspTopUpPayload,
} from '../models';

type Envelope<T> = Observable<MspEnvelope<T>>;

/** Endpoints of the software house / system integrator / MSP module (Mod 281), `{apiBaseUrl}/msp`. */
@Service()
export class MspApiService {
  private readonly http = inject(HttpClient);
  private readonly base = `${environment.apiBaseUrl}/msp`;

  // --- Dashboard and KPIs ---

  getDashboard(): Envelope<MspDashboard> {
    return this.http.get<MspEnvelope<MspDashboard>>(`${this.base}/dashboard`);
  }

  getKpiHistory(from?: string | null, to?: string | null): Envelope<MspKpiSnapshot[]> {
    return this.http.get<MspEnvelope<MspKpiSnapshot[]>>(`${this.base}/kpis/history`, {
      params: toHttpParams({ from, to }),
    });
  }

  takeKpiSnapshot(): Envelope<MspKpiSnapshot> {
    return this.http.post<MspEnvelope<MspKpiSnapshot>>(`${this.base}/kpis/snapshot`, {});
  }

  // --- Contracts and Monte Ore ---

  listContracts(filters: MspContractFilters = {}): Envelope<MspContract[]> {
    return this.http.get<MspEnvelope<MspContract[]>>(`${this.base}/contracts`, {
      params: toHttpParams({ ...filters }),
    });
  }

  getContract(id: string): Envelope<MspContract> {
    return this.http.get<MspEnvelope<MspContract>>(`${this.base}/contracts/${id}`);
  }

  saveContract(payload: MspContractPayload, id: string | null = null): Envelope<MspContract> {
    return id === null
      ? this.http.post<MspEnvelope<MspContract>>(`${this.base}/contracts`, payload)
      : this.http.put<MspEnvelope<MspContract>>(`${this.base}/contracts/${id}`, payload);
  }

  deleteContract(id: string): Envelope<null> {
    return this.http.delete<MspEnvelope<null>>(`${this.base}/contracts/${id}`);
  }

  activateContract(id: string): Envelope<MspContract> {
    return this.http.post<MspEnvelope<MspContract>>(`${this.base}/contracts/${id}/activate`, {});
  }

  cancelContract(id: string, reason?: string | null): Envelope<MspContract> {
    return this.http.post<MspEnvelope<MspContract>>(`${this.base}/contracts/${id}/cancel`, {
      reason: reason ?? null,
    });
  }

  renewContract(id: string, payload: MspRenewContractPayload): Envelope<MspContract> {
    return this.http.post<MspEnvelope<MspContract>>(`${this.base}/contracts/${id}/renew`, payload);
  }

  listLedger(contractId: string, filters: MspLedgerFilters = {}): Envelope<MspDeduction[]> {
    return this.http.get<MspEnvelope<MspDeduction[]>>(
      `${this.base}/contracts/${contractId}/ledger`,
      { params: toHttpParams({ ...filters }) },
    );
  }

  createAdjustment(contractId: string, payload: MspAdjustmentPayload): Envelope<MspDeduction> {
    return this.http.post<MspEnvelope<MspDeduction>>(
      `${this.base}/contracts/${contractId}/adjustments`,
      payload,
    );
  }

  createTopUp(contractId: string, payload: MspTopUpPayload): Envelope<MspDeduction> {
    return this.http.post<MspEnvelope<MspDeduction>>(
      `${this.base}/contracts/${contractId}/top-ups`,
      payload,
    );
  }

  reverseDeduction(id: string, reason: string): Envelope<MspDeduction> {
    return this.http.post<MspEnvelope<MspDeduction>>(`${this.base}/deductions/${id}/reverse`, {
      reason,
    });
  }

  previewContractDeduction(
    contractId: string,
    query: MspDeductionPreviewQuery,
  ): Envelope<MspDeductionPreview> {
    return this.http.get<MspEnvelope<MspDeductionPreview>>(
      `${this.base}/contracts/${contractId}/deduction-preview`,
      { params: toHttpParams({ ...query }) },
    );
  }

  getRenewalPreview(contractId: string): Envelope<MspRenewalPreview> {
    return this.http.get<MspEnvelope<MspRenewalPreview>>(
      `${this.base}/contracts/${contractId}/renewal-preview`,
    );
  }

  createRenewalProposal(
    contractId: string,
    payload: MspRenewalProposalPayload = {},
  ): Envelope<MspRenewalProposal> {
    return this.http.post<MspEnvelope<MspRenewalProposal>>(
      `${this.base}/contracts/${contractId}/renewal-proposals`,
      payload,
    );
  }

  listRenewalProposals(contractId: string): Envelope<MspRenewalProposal[]> {
    return this.http.get<MspEnvelope<MspRenewalProposal[]>>(`${this.base}/renewal-proposals`, {
      params: toHttpParams({ contract_id: contractId }),
    });
  }

  // --- SLA ---

  listSlaMatrices(): Envelope<MspSlaMatrix[]> {
    return this.http.get<MspEnvelope<MspSlaMatrix[]>>(`${this.base}/sla-matrices`);
  }

  saveSlaMatrix(payload: MspSlaMatrixPayload, id: string | null = null): Envelope<MspSlaMatrix> {
    return id === null
      ? this.http.post<MspEnvelope<MspSlaMatrix>>(`${this.base}/sla-matrices`, payload)
      : this.http.put<MspEnvelope<MspSlaMatrix>>(`${this.base}/sla-matrices/${id}`, payload);
  }

  deleteSlaMatrix(id: string): Envelope<null> {
    return this.http.delete<MspEnvelope<null>>(`${this.base}/sla-matrices/${id}`);
  }

  listSlaTickets(filters: MspSlaTicketFilters = {}): Envelope<MspTicketSla[]> {
    return this.http.get<MspEnvelope<MspTicketSla[]>>(`${this.base}/sla/tickets`, {
      params: toHttpParams({ ...filters }),
    });
  }

  getSlaByTicket(ticketId: string): Envelope<MspTicketSla> {
    return this.http.get<MspEnvelope<MspTicketSla>>(
      `${this.base}/sla/tickets/by-ticket/${ticketId}`,
    );
  }

  scanSla(): Envelope<MspSlaScanResult> {
    return this.http.post<MspEnvelope<MspSlaScanResult>>(`${this.base}/sla/scan`, {});
  }

  listSlaCredits(contractId?: string | null): Envelope<MspSlaCredit[]> {
    return this.http.get<MspEnvelope<MspSlaCredit[]>>(`${this.base}/sla/credits`, {
      params: toHttpParams({ contract_id: contractId }),
    });
  }

  computeSlaCredit(payload: MspSlaCreditPayload): Envelope<MspSlaCredit> {
    return this.http.post<MspEnvelope<MspSlaCredit>>(`${this.base}/sla/credits/compute`, payload);
  }

  applySlaCredit(id: string): Envelope<MspSlaCredit> {
    return this.http.post<MspEnvelope<MspSlaCredit>>(`${this.base}/sla/credits/${id}/apply`, {});
  }

  waiveSlaCredit(id: string): Envelope<MspSlaCredit> {
    return this.http.post<MspEnvelope<MspSlaCredit>>(`${this.base}/sla/credits/${id}/waive`, {});
  }

  // --- Cloud / SaaS subscriptions ---

  listSubscriptions(filters: MspCloudFilters = {}): Envelope<MspCloudSubscription[]> {
    return this.http.get<MspEnvelope<MspCloudSubscription[]>>(`${this.base}/cloud-subscriptions`, {
      params: toHttpParams({ ...filters }),
    });
  }

  getSubscription(id: string): Envelope<MspCloudSubscription> {
    return this.http.get<MspEnvelope<MspCloudSubscription>>(
      `${this.base}/cloud-subscriptions/${id}`,
    );
  }

  saveSubscription(
    payload: MspCloudPayload,
    id: string | null = null,
  ): Envelope<MspCloudSubscription> {
    return id === null
      ? this.http.post<MspEnvelope<MspCloudSubscription>>(
          `${this.base}/cloud-subscriptions`,
          payload,
        )
      : this.http.put<MspEnvelope<MspCloudSubscription>>(
          `${this.base}/cloud-subscriptions/${id}`,
          payload,
        );
  }

  cancelSubscription(id: string): Envelope<MspCloudSubscription> {
    return this.http.post<MspEnvelope<MspCloudSubscription>>(
      `${this.base}/cloud-subscriptions/${id}/cancel`,
      {},
    );
  }

  listSeatEventsOf(subscriptionId: string): Envelope<MspSeatEvent[]> {
    return this.http.get<MspEnvelope<MspSeatEvent[]>>(
      `${this.base}/cloud-subscriptions/${subscriptionId}/seat-events`,
    );
  }

  previewSeatChange(subscriptionId: string, query: MspSeatPreviewQuery): Envelope<MspSeatPreview> {
    return this.http.get<MspEnvelope<MspSeatPreview>>(
      `${this.base}/cloud-subscriptions/${subscriptionId}/seat-preview`,
      { params: toHttpParams({ ...query }) },
    );
  }

  changeSeats(subscriptionId: string, payload: MspSeatChangePayload): Envelope<MspSeatEvent> {
    return this.http.post<MspEnvelope<MspSeatEvent>>(
      `${this.base}/cloud-subscriptions/${subscriptionId}/seat-changes`,
      payload,
    );
  }

  listSeatEvents(filters: MspSeatEventFilters = {}): Envelope<MspSeatEvent[]> {
    return this.http.get<MspEnvelope<MspSeatEvent[]>>(`${this.base}/seat-events`, {
      params: toHttpParams({ ...filters }),
    });
  }

  approveSeatEvent(id: string): Envelope<MspSeatEvent> {
    return this.http.post<MspEnvelope<MspSeatEvent>>(`${this.base}/seat-events/${id}/approve`, {});
  }

  rejectSeatEvent(id: string): Envelope<MspSeatEvent> {
    return this.http.post<MspEnvelope<MspSeatEvent>>(`${this.base}/seat-events/${id}/reject`, {});
  }

  // --- Billing ---

  listPendingBilling(): Envelope<MspPendingBillingGroup[]> {
    return this.http.get<MspEnvelope<MspPendingBillingGroup[]>>(
      `${this.base}/billing/pending-lines`,
    );
  }

  listBillingLines(
    filters: { status?: string | null; customer_id?: string | null; page?: number } = {},
  ): Envelope<MspBillingLine[]> {
    return this.http.get<MspEnvelope<MspBillingLine[]>>(`${this.base}/billing/lines`, {
      params: toHttpParams({ ...filters }),
    });
  }

  generateRecurring(asOf?: string | null): Envelope<MspGenerateRecurringResult> {
    return this.http.post<MspEnvelope<MspGenerateRecurringResult>>(
      `${this.base}/billing/generate-recurring`,
      asOf ? { as_of: asOf } : {},
    );
  }

  createDraftInvoice(payload: MspInvoicePayload): Envelope<MspInvoiceResult> {
    return this.http.post<MspEnvelope<MspInvoiceResult>>(`${this.base}/billing/invoices`, payload);
  }

  // --- Distributor invoices and reconciliation ---

  listDistributorInvoices(
    filters: { vendor?: string | null; page?: number } = {},
  ): Envelope<MspDistributorInvoice[]> {
    return this.http.get<MspEnvelope<MspDistributorInvoice[]>>(
      `${this.base}/distributor-invoices`,
      { params: toHttpParams({ ...filters }) },
    );
  }

  getDistributorInvoice(id: string): Envelope<MspDistributorInvoice> {
    return this.http.get<MspEnvelope<MspDistributorInvoice>>(
      `${this.base}/distributor-invoices/${id}`,
    );
  }

  createDistributorInvoice(payload: MspDistributorInvoicePayload): Envelope<MspDistributorInvoice> {
    return this.http.post<MspEnvelope<MspDistributorInvoice>>(
      `${this.base}/distributor-invoices`,
      payload,
    );
  }

  deleteDistributorInvoice(id: string): Envelope<null> {
    return this.http.delete<MspEnvelope<null>>(`${this.base}/distributor-invoices/${id}`);
  }

  mapDistributorLine(id: string, payload: MspMapLinePayload): Envelope<MspDistributorLine> {
    return this.http.put<MspEnvelope<MspDistributorLine>>(
      `${this.base}/distributor-lines/${id}`,
      payload,
    );
  }

  listReconciliationRuns(): Envelope<MspReconciliationRun[]> {
    return this.http.get<MspEnvelope<MspReconciliationRun[]>>(`${this.base}/reconciliation/runs`);
  }

  getReconciliationRun(id: string): Envelope<MspReconciliationRun> {
    return this.http.get<MspEnvelope<MspReconciliationRun>>(
      `${this.base}/reconciliation/runs/${id}`,
    );
  }

  runReconciliation(payload: MspReconciliationPayload): Envelope<MspReconciliationRun> {
    return this.http.post<MspEnvelope<MspReconciliationRun>>(
      `${this.base}/reconciliation/runs`,
      payload,
    );
  }

  fixFinding(id: string, payload: MspFixPayload): Envelope<MspFinding> {
    return this.http.post<MspEnvelope<MspFinding>>(
      `${this.base}/reconciliation/findings/${id}/fix`,
      payload,
    );
  }

  // --- CMDB ---

  listAssets(filters: MspAssetFilters = {}): Envelope<MspAsset[]> {
    return this.http.get<MspEnvelope<MspAsset[]>>(`${this.base}/assets`, {
      params: toHttpParams({ ...filters }),
    });
  }

  listExpiringAssets(days = 60): Envelope<MspAsset[]> {
    return this.http.get<MspEnvelope<MspAsset[]>>(`${this.base}/assets/expiring`, {
      params: toHttpParams({ days }),
    });
  }

  getAsset(id: string): Envelope<MspAsset> {
    return this.http.get<MspEnvelope<MspAsset>>(`${this.base}/assets/${id}`);
  }

  saveAsset(payload: MspAssetPayload, id: string | null = null): Envelope<MspAsset> {
    return id === null
      ? this.http.post<MspEnvelope<MspAsset>>(`${this.base}/assets`, payload)
      : this.http.put<MspEnvelope<MspAsset>>(`${this.base}/assets/${id}`, payload);
  }

  deleteAsset(id: string): Envelope<null> {
    return this.http.delete<MspEnvelope<null>>(`${this.base}/assets/${id}`);
  }

  transitionAsset(id: string, status: MspAssetStatus): Envelope<MspAsset> {
    return this.http.post<MspEnvelope<MspAsset>>(`${this.base}/assets/${id}/transition`, {
      status,
    });
  }

  linkAsset(id: string, payload: MspAssetLinkPayload): Envelope<MspAsset> {
    return this.http.post<MspEnvelope<MspAsset>>(`${this.base}/assets/${id}/links`, payload);
  }

  unlinkAsset(id: string, type: MspAssetLinkPayload['type'], linkedId: string): Envelope<MspAsset> {
    return this.http.delete<MspEnvelope<MspAsset>>(
      `${this.base}/assets/${id}/links/${type}/${linkedId}`,
    );
  }

  // --- Release notes ---

  listReleaseNotes(status?: MspReleaseNoteStatus | null): Envelope<MspReleaseNote[]> {
    return this.http.get<MspEnvelope<MspReleaseNote[]>>(`${this.base}/release-notes`, {
      params: toHttpParams({ status }),
    });
  }

  saveReleaseNote(
    payload: MspReleaseNotePayload,
    id: string | null = null,
  ): Envelope<MspReleaseNote> {
    return id === null
      ? this.http.post<MspEnvelope<MspReleaseNote>>(`${this.base}/release-notes`, payload)
      : this.http.put<MspEnvelope<MspReleaseNote>>(`${this.base}/release-notes/${id}`, payload);
  }

  deleteReleaseNote(id: string): Envelope<null> {
    return this.http.delete<MspEnvelope<null>>(`${this.base}/release-notes/${id}`);
  }

  publishReleaseNote(id: string): Envelope<MspReleaseNote> {
    return this.http.post<MspEnvelope<MspReleaseNote>>(
      `${this.base}/release-notes/${id}/publish`,
      {},
    );
  }

  // --- Helpdesk ticket integration ---

  getTicketOverview(ticketId: string): Envelope<MspTicketOverview> {
    return this.http.get<MspEnvelope<MspTicketOverview>>(`${this.base}/tickets/${ticketId}`);
  }

  previewTicketDeduction(
    ticketId: string,
    minutes: number,
    priority?: string | null,
  ): Envelope<MspDeductionPreview> {
    return this.http.get<MspEnvelope<MspDeductionPreview>>(
      `${this.base}/tickets/${ticketId}/deduction-preview`,
      { params: toHttpParams({ minutes, priority }) },
    );
  }

  setTicketAssets(ticketId: string, payload: MspTicketAssetsPayload): Envelope<MspTicketOverview> {
    return this.http.put<MspEnvelope<MspTicketOverview>>(
      `${this.base}/tickets/${ticketId}/assets`,
      payload,
    );
  }
}
