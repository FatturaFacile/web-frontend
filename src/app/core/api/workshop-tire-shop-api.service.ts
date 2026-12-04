import { HttpClient } from '@angular/common/http';
import { inject, Service } from '@angular/core';
import { environment } from '@env';
import { Observable } from 'rxjs';
import { toHttpParams } from '../http/laravel-http.utils';
import {
  WtsBay,
  WtsBayPayload,
  WtsBookingPayload,
  WtsBookingResult,
  WtsCampaignDispatch,
  WtsCampaignRun,
  WtsCampaignRunResult,
  WtsCampaignSettings,
  WtsChDisposalTariff,
  WtsCheckInPayload,
  WtsCheckInResult,
  WtsDashboard,
  WtsDeposit,
  WtsDepositFilters,
  WtsDictionary,
  WtsEnvelope,
  WtsInvoiceResult,
  WtsLabel,
  WtsLookupFilters,
  WtsLookupResult,
  WtsPfuBracket,
  WtsPickingRow,
  WtsPlanner,
  WtsPlannerQuery,
  WtsProvisionResult,
  WtsRegulatoryPreview,
  WtsRegulatoryQuery,
  WtsServiceEntry,
  WtsServiceEntryPayload,
  WtsSlots,
  WtsSlotsQuery,
  WtsStorageTariff,
  WtsStorageTariffPayload,
  WtsVehicle,
  WtsVehicleFilters,
  WtsVehicleOverview,
  WtsVehiclePayload,
  WtsWarehouseMap,
  WtsWarehouseMapFilters,
  WtsWorkOrder,
  WtsWorkOrderFilters,
  WtsWorkOrderOutcome,
  WtsWorkOrderPayload,
  WtsWorkOrderStatus,
} from '../models';

type Envelope<T> = Observable<WtsEnvelope<T>>;

/**
 * The list endpoints of the API filter on `q`; the contract names the same filter `search`: a caller passes `search` and both are sent so the
 * screens keep working whichever name the backend reads.
 */
export function wtsSearchParams<T extends object>(filters: T & { search?: string }): object {
  const { search, ...rest } = filters;
  return search ? { ...rest, q: search, search } : rest;
}

/** Endpoints of the workshop and tire shop vertical (Mod 124): vehicle registry, tire hotel, bay planner, work orders, booking and campaigns. */
@Service()
export class WorkshopTireShopApiService {
  private readonly http = inject(HttpClient);
  private readonly base = `${environment.apiBaseUrl}/workshop-tire-shop`;

  // --- Reference and set-up ---

  getDictionary(): Envelope<WtsDictionary> {
    return this.http.get<WtsEnvelope<WtsDictionary>>(`${this.base}/dictionary`);
  }

  getDashboard(): Envelope<WtsDashboard> {
    return this.http.get<WtsEnvelope<WtsDashboard>>(`${this.base}/dashboard`);
  }

  provision(): Envelope<WtsProvisionResult> {
    return this.http.post<WtsEnvelope<WtsProvisionResult>>(`${this.base}/setup/provision`, {});
  }

  regulatoryPreview(query: WtsRegulatoryQuery): Envelope<WtsRegulatoryPreview> {
    return this.http.get<WtsEnvelope<WtsRegulatoryPreview>>(`${this.base}/regulatory/preview`, {
      params: toHttpParams(query),
    });
  }

  // --- Vehicles ---

  listVehicles(filters: WtsVehicleFilters = {}): Envelope<WtsVehicle[]> {
    return this.http.get<WtsEnvelope<WtsVehicle[]>>(`${this.base}/vehicles`, {
      params: toHttpParams(wtsSearchParams(filters)),
    });
  }

  createVehicle(payload: WtsVehiclePayload): Envelope<WtsVehicle> {
    return this.http.post<WtsEnvelope<WtsVehicle>>(`${this.base}/vehicles`, payload);
  }

  lookupVehicle(filters: WtsLookupFilters): Envelope<WtsLookupResult> {
    return this.http.get<WtsEnvelope<WtsLookupResult>>(`${this.base}/vehicles/lookup`, {
      params: toHttpParams(filters),
    });
  }

  getVehicle(id: string): Envelope<WtsVehicle> {
    return this.http.get<WtsEnvelope<WtsVehicle>>(`${this.base}/vehicles/${id}`);
  }

  updateVehicle(id: string, payload: Partial<WtsVehiclePayload>): Envelope<WtsVehicle> {
    return this.http.put<WtsEnvelope<WtsVehicle>>(`${this.base}/vehicles/${id}`, payload);
  }

  deleteVehicle(id: string): Envelope<null> {
    return this.http.delete<WtsEnvelope<null>>(`${this.base}/vehicles/${id}`);
  }

  getVehicleOverview(id: string): Envelope<WtsVehicleOverview> {
    return this.http.get<WtsEnvelope<WtsVehicleOverview>>(`${this.base}/vehicles/${id}/overview`);
  }

  listServiceHistory(id: string, page = 1): Envelope<WtsServiceEntry[]> {
    return this.http.get<WtsEnvelope<WtsServiceEntry[]>>(
      `${this.base}/vehicles/${id}/service-history`,
      {
        params: toHttpParams({ page }),
      },
    );
  }

  addServiceEntry(id: string, payload: WtsServiceEntryPayload): Envelope<WtsServiceEntry> {
    return this.http.post<WtsEnvelope<WtsServiceEntry>>(
      `${this.base}/vehicles/${id}/service-history`,
      payload,
    );
  }

  // --- Tire hotel ---

  listDeposits(filters: WtsDepositFilters = {}): Envelope<WtsDeposit[]> {
    return this.http.get<WtsEnvelope<WtsDeposit[]>>(`${this.base}/tire-deposits`, {
      params: toHttpParams(wtsSearchParams(filters)),
    });
  }

  checkIn(payload: WtsCheckInPayload): Envelope<WtsCheckInResult> {
    return this.http.post<WtsEnvelope<WtsCheckInResult>>(`${this.base}/tire-deposits`, payload);
  }

  getPickingQueue(status?: string): Envelope<WtsPickingRow[]> {
    return this.http.get<WtsEnvelope<WtsPickingRow[]>>(`${this.base}/tire-deposits/picking-queue`, {
      params: toHttpParams({ status }),
    });
  }

  getWarehouseMap(filters: WtsWarehouseMapFilters = {}): Envelope<WtsWarehouseMap> {
    return this.http.get<WtsEnvelope<WtsWarehouseMap>>(`${this.base}/tire-deposits/warehouse-map`, {
      params: toHttpParams(filters),
    });
  }

  getDeposit(id: string): Envelope<WtsDeposit> {
    return this.http.get<WtsEnvelope<WtsDeposit>>(`${this.base}/tire-deposits/${id}`);
  }

  getLabels(id: string): Envelope<{ labels: WtsLabel[] }> {
    return this.http.get<WtsEnvelope<{ labels: WtsLabel[] }>>(
      `${this.base}/tire-deposits/${id}/labels`,
    );
  }

  getReceipt(id: string): Envelope<{ receipt_html: string }> {
    return this.http.get<WtsEnvelope<{ receipt_html: string }>>(
      `${this.base}/tire-deposits/${id}/receipt`,
    );
  }

  requestPicking(
    id: string,
    body: { work_order_id?: string; due_at?: string } = {},
  ): Envelope<WtsDeposit> {
    return this.http.post<WtsEnvelope<WtsDeposit>>(
      `${this.base}/tire-deposits/${id}/request-picking`,
      body,
    );
  }

  prepareDeposit(id: string): Envelope<WtsDeposit> {
    return this.http.post<WtsEnvelope<WtsDeposit>>(`${this.base}/tire-deposits/${id}/prepare`, {});
  }

  checkOut(id: string, notes?: string): Envelope<WtsDeposit> {
    return this.http.post<WtsEnvelope<WtsDeposit>>(
      `${this.base}/tire-deposits/${id}/check-out`,
      notes ? { notes } : {},
    );
  }

  returnToRack(id: string): Envelope<WtsDeposit> {
    return this.http.post<WtsEnvelope<WtsDeposit>>(
      `${this.base}/tire-deposits/${id}/return-to-rack`,
      {},
    );
  }

  disposeDeposit(id: string): Envelope<WtsDeposit> {
    return this.http.post<WtsEnvelope<WtsDeposit>>(`${this.base}/tire-deposits/${id}/dispose`, {});
  }

  // --- Tariffs ---

  listStorageTariffs(): Envelope<WtsStorageTariff[]> {
    return this.http.get<WtsEnvelope<WtsStorageTariff[]>>(`${this.base}/storage-tariffs`);
  }

  createStorageTariff(payload: WtsStorageTariffPayload): Envelope<WtsStorageTariff> {
    return this.http.post<WtsEnvelope<WtsStorageTariff>>(`${this.base}/storage-tariffs`, payload);
  }

  updateStorageTariff(id: string, payload: WtsStorageTariffPayload): Envelope<WtsStorageTariff> {
    return this.http.put<WtsEnvelope<WtsStorageTariff>>(
      `${this.base}/storage-tariffs/${id}`,
      payload,
    );
  }

  listPfuTariffs(): Envelope<WtsPfuBracket[]> {
    return this.http.get<WtsEnvelope<WtsPfuBracket[]>>(`${this.base}/tariffs/pfu`);
  }

  listChDisposalTariffs(): Envelope<WtsChDisposalTariff[]> {
    return this.http.get<WtsEnvelope<WtsChDisposalTariff[]>>(`${this.base}/tariffs/ch-disposal`);
  }

  // --- Work orders ---

  listWorkOrders(filters: WtsWorkOrderFilters = {}): Envelope<WtsWorkOrder[]> {
    return this.http.get<WtsEnvelope<WtsWorkOrder[]>>(`${this.base}/work-orders`, {
      params: toHttpParams(wtsSearchParams(filters)),
    });
  }

  createWorkOrder(payload: WtsWorkOrderPayload): Envelope<WtsWorkOrderOutcome> {
    return this.http.post<WtsEnvelope<WtsWorkOrderOutcome>>(`${this.base}/work-orders`, payload);
  }

  getWorkOrder(id: string): Envelope<WtsWorkOrder> {
    return this.http.get<WtsEnvelope<WtsWorkOrder>>(`${this.base}/work-orders/${id}`);
  }

  updateWorkOrder(id: string, payload: WtsWorkOrderPayload): Envelope<WtsWorkOrderOutcome> {
    return this.http.put<WtsEnvelope<WtsWorkOrderOutcome>>(
      `${this.base}/work-orders/${id}`,
      payload,
    );
  }

  transitionWorkOrder(id: string, status: WtsWorkOrderStatus): Envelope<WtsWorkOrderOutcome> {
    return this.http.post<WtsEnvelope<WtsWorkOrderOutcome>>(
      `${this.base}/work-orders/${id}/transition`,
      {
        status,
      },
    );
  }

  previewInvoice(id: string, invoiceDate?: string): Envelope<WtsInvoiceResult> {
    return this.http.post<WtsEnvelope<WtsInvoiceResult>>(
      `${this.base}/work-orders/${id}/invoice-preview`,
      invoiceDate ? { invoice_date: invoiceDate } : {},
    );
  }

  createInvoice(id: string, invoiceDate?: string): Envelope<WtsInvoiceResult> {
    return this.http.post<WtsEnvelope<WtsInvoiceResult>>(
      `${this.base}/work-orders/${id}/invoice`,
      invoiceDate ? { invoice_date: invoiceDate } : {},
    );
  }

  // --- Planner, bays and booking ---

  getPlanner(query: WtsPlannerQuery): Envelope<WtsPlanner> {
    return this.http.get<WtsEnvelope<WtsPlanner>>(`${this.base}/planner`, {
      params: toHttpParams(query),
    });
  }

  listBays(): Envelope<WtsBay[]> {
    return this.http.get<WtsEnvelope<WtsBay[]>>(`${this.base}/bays`);
  }

  createBay(payload: WtsBayPayload): Envelope<WtsBay> {
    return this.http.post<WtsEnvelope<WtsBay>>(`${this.base}/bays`, payload);
  }

  updateBay(id: string, payload: WtsBayPayload): Envelope<WtsBay> {
    return this.http.put<WtsEnvelope<WtsBay>>(`${this.base}/bays/${id}`, payload);
  }

  getSlots(query: WtsSlotsQuery): Envelope<WtsSlots> {
    return this.http.get<WtsEnvelope<WtsSlots>>(`${this.base}/booking/slots`, {
      params: toHttpParams(query),
    });
  }

  book(payload: WtsBookingPayload): Envelope<WtsBookingResult> {
    return this.http.post<WtsEnvelope<WtsBookingResult>>(`${this.base}/booking`, payload);
  }

  // --- Campaigns ---

  getCampaignSettings(): Envelope<WtsCampaignSettings> {
    return this.http.get<WtsEnvelope<WtsCampaignSettings>>(`${this.base}/campaigns/settings`);
  }

  saveCampaignSettings(payload: Partial<WtsCampaignSettings>): Envelope<WtsCampaignSettings> {
    return this.http.put<WtsEnvelope<WtsCampaignSettings>>(
      `${this.base}/campaigns/settings`,
      payload,
    );
  }

  listCampaignRuns(page = 1): Envelope<WtsCampaignRun[]> {
    return this.http.get<WtsEnvelope<WtsCampaignRun[]>>(`${this.base}/campaigns/runs`, {
      params: toHttpParams({ page }),
    });
  }

  runCampaign(body: { dry_run?: boolean; date?: string } = {}): Envelope<WtsCampaignRunResult> {
    return this.http.post<WtsEnvelope<WtsCampaignRunResult>>(`${this.base}/campaigns/run`, body);
  }

  listCampaignDispatches(runId: string): Envelope<WtsCampaignDispatch[]> {
    return this.http.get<WtsEnvelope<WtsCampaignDispatch[]>>(
      `${this.base}/campaigns/runs/${runId}/dispatches`,
    );
  }
}
