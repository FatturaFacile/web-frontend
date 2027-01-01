import { HttpClient } from '@angular/common/http';
import { inject, Service } from '@angular/core';
import { environment } from '@env';
import { map, Observable } from 'rxjs';
import { toHttpParams } from '../http/http-params.utils';
import {
  RtiAdjustPayload,
  RtiBalance,
  RtiBalanceFilters,
  RtiBilling,
  RtiBillingFilters,
  RtiBillingPreview,
  RtiBillingRunPayload,
  RtiCompleteCyclePayload,
  RtiContainerType,
  RtiContainerTypeFilters,
  RtiContainerTypePayload,
  RtiCounterpartyType,
  RtiCycle,
  RtiDashboard,
  RtiDepositBalance,
  RtiDepositEntry,
  RtiDepositFilters,
  RtiDispatchPayload,
  RtiEnvelope,
  RtiGeneratePayload,
  RtiGenerateResult,
  RtiLostPayload,
  RtiMovement,
  RtiMovementFilters,
  RtiOpenCyclePayload,
  RtiPickup,
  RtiPickupFilters,
  RtiPickupPayload,
  RtiPortalDictionary,
  RtiResolvedTerms,
  RtiResolveFilters,
  RtiReturnPayload,
  RtiRule,
  RtiRuleFilters,
  RtiRulePayload,
  RtiSanitationFilters,
  RtiScanResult,
  RtiSchedulePayload,
  RtiStatement,
  RtiStatementSendResult,
  RtiTimeline,
  RtiTransferPayload,
  RtiUnit,
  RtiUnitFilters,
  RtiUnitPayload,
} from '../models';
import {
  RtiDashboardWire,
  RtiPreviewGroupWire,
  RtiStatementWire,
  RtiTermsWire,
  toBillingPreview,
  toDashboard,
  toPortalDictionary,
  toStatement,
  toTerms,
} from './rti-wire';

type Envelope<T> = Observable<RtiEnvelope<T>>;

/** Replaces the data of an envelope with the model of the screens. */
function mapData<W, T>(
  convert: (data: W) => T,
): (source: Observable<RtiEnvelope<W>>) => Envelope<T> {
  return map((envelope) => ({
    ...envelope,
    data: envelope.data === null ? (null as T) : convert(envelope.data as unknown as W),
  }));
}

/** Endpoints of the returnable transport items module (Mod 234): catalog, units, custody ledger, sanitation, billing, pickups and the public portal. */
@Service()
export class RtiApiService {
  private readonly http = inject(HttpClient);
  private readonly base = `${environment.apiBaseUrl}/rti`;
  private readonly portal = `${environment.apiBaseUrl}/public/rti-portal`;

  getDashboard(): Envelope<RtiDashboard> {
    return this.http
      .get<RtiEnvelope<RtiDashboardWire>>(`${this.base}/dashboard`)
      .pipe(mapData(toDashboard));
  }

  // --- Container types and rules ---

  listTypes(filters: RtiContainerTypeFilters = {}): Envelope<RtiContainerType[]> {
    return this.http.get<RtiEnvelope<RtiContainerType[]>>(`${this.base}/container-types`, {
      params: toHttpParams(filters),
    });
  }

  saveType(payload: RtiContainerTypePayload, id: string | null): Envelope<RtiContainerType> {
    return id === null
      ? this.http.post<RtiEnvelope<RtiContainerType>>(`${this.base}/container-types`, payload)
      : this.http.put<RtiEnvelope<RtiContainerType>>(`${this.base}/container-types/${id}`, payload);
  }

  deleteType(id: string): Envelope<null> {
    return this.http.delete<RtiEnvelope<null>>(`${this.base}/container-types/${id}`);
  }

  listRules(filters: RtiRuleFilters = {}): Envelope<RtiRule[]> {
    return this.http.get<RtiEnvelope<RtiRule[]>>(`${this.base}/rules`, {
      params: toHttpParams(filters),
    });
  }

  resolveTerms(filters: RtiResolveFilters): Envelope<RtiResolvedTerms> {
    return this.http
      .get<RtiEnvelope<RtiTermsWire>>(`${this.base}/rules/resolve`, {
        params: toHttpParams(filters),
      })
      .pipe(mapData((terms: RtiTermsWire) => toTerms(terms, filters.rti_container_type_id)));
  }

  saveRule(payload: RtiRulePayload, id: string | null): Envelope<RtiRule> {
    return id === null
      ? this.http.post<RtiEnvelope<RtiRule>>(`${this.base}/rules`, payload)
      : this.http.put<RtiEnvelope<RtiRule>>(`${this.base}/rules/${id}`, payload);
  }

  deleteRule(id: string): Envelope<null> {
    return this.http.delete<RtiEnvelope<null>>(`${this.base}/rules/${id}`);
  }

  // --- Units ---

  listUnits(filters: RtiUnitFilters = {}): Envelope<RtiUnit[]> {
    return this.http.get<RtiEnvelope<RtiUnit[]>>(`${this.base}/units`, {
      params: toHttpParams(filters),
    });
  }

  saveUnit(payload: RtiUnitPayload, id: string | null): Envelope<RtiUnit> {
    return id === null
      ? this.http.post<RtiEnvelope<RtiUnit>>(`${this.base}/units`, payload)
      : this.http.put<RtiEnvelope<RtiUnit>>(`${this.base}/units/${id}`, payload);
  }

  deleteUnit(id: string): Envelope<null> {
    return this.http.delete<RtiEnvelope<null>>(`${this.base}/units/${id}`);
  }

  generateUnits(payload: RtiGeneratePayload): Envelope<RtiGenerateResult> {
    return this.http
      .post<RtiEnvelope<RtiUnit[]>>(`${this.base}/units/generate`, payload)
      .pipe(mapData((units: RtiUnit[]) => ({ count: units.length, units })));
  }

  scanUnit(code: string): Envelope<RtiScanResult> {
    return this.http.get<RtiEnvelope<RtiScanResult>>(
      `${this.base}/units/scan/${encodeURIComponent(code)}`,
    );
  }

  getTimeline(id: string): Envelope<RtiTimeline> {
    return this.http.get<RtiEnvelope<RtiTimeline>>(`${this.base}/units/${id}/timeline`);
  }

  getUnit(id: string): Envelope<RtiUnit> {
    return this.http.get<RtiEnvelope<RtiUnit>>(`${this.base}/units/${id}`);
  }

  // --- Custody ledger ---

  listMovements(filters: RtiMovementFilters = {}): Envelope<RtiMovement[]> {
    return this.http.get<RtiEnvelope<RtiMovement[]>>(`${this.base}/movements`, {
      params: toHttpParams(filters),
    });
  }

  dispatch(payload: RtiDispatchPayload): Envelope<RtiMovement[]> {
    return this.http.post<RtiEnvelope<RtiMovement[]>>(`${this.base}/movements/dispatch`, payload);
  }

  registerReturn(payload: RtiReturnPayload): Envelope<RtiMovement[]> {
    return this.http.post<RtiEnvelope<RtiMovement[]>>(`${this.base}/movements/return`, payload);
  }

  transfer(payload: RtiTransferPayload): Envelope<RtiMovement[]> {
    return this.http.post<RtiEnvelope<RtiMovement[]>>(`${this.base}/movements/transfer`, payload);
  }

  adjust(payload: RtiAdjustPayload): Envelope<RtiMovement[]> {
    return this.http
      .post<RtiEnvelope<RtiMovement>>(`${this.base}/movements/adjust`, payload)
      .pipe(mapData((movement: RtiMovement) => [movement]));
  }

  declareLost(payload: RtiLostPayload): Envelope<RtiBilling[]> {
    return this.http
      .post<RtiEnvelope<{ movements: RtiMovement[]; billings: RtiBilling[] }>>(
        `${this.base}/movements/lost`,
        payload,
      )
      .pipe(mapData((result: { billings: RtiBilling[] }) => result.billings));
  }

  // --- Deposits ---

  listDeposits(filters: RtiDepositFilters = {}): Envelope<RtiDepositEntry[]> {
    return this.http.get<RtiEnvelope<RtiDepositEntry[]>>(`${this.base}/deposits`, {
      params: toHttpParams(filters),
    });
  }

  listDepositBalances(filters: RtiDepositFilters = {}): Envelope<RtiDepositBalance[]> {
    return this.http.get<RtiEnvelope<RtiDepositBalance[]>>(`${this.base}/deposits/balances`, {
      params: toHttpParams(filters),
    });
  }

  // --- Balances and statements ---

  listBalances(filters: RtiBalanceFilters = {}): Envelope<RtiBalance[]> {
    return this.http.get<RtiEnvelope<RtiBalance[]>>(`${this.base}/balances`, {
      params: toHttpParams(filters),
    });
  }

  getStatement(type: RtiCounterpartyType, id: string): Envelope<RtiStatement> {
    return this.http
      .get<RtiEnvelope<RtiStatementWire>>(`${this.base}/statements/${type}/${id}`)
      .pipe(mapData(toStatement));
  }

  downloadStatement(type: RtiCounterpartyType, id: string): Observable<Blob> {
    return this.http.get(`${this.base}/statements/${type}/${id}`, {
      params: { format: 'pdf' },
      responseType: 'blob',
    });
  }

  sendStatement(type: RtiCounterpartyType, id: string): Envelope<RtiStatementSendResult> {
    return this.http.post<RtiEnvelope<RtiStatementSendResult>>(
      `${this.base}/statements/${type}/${id}/send`,
      {},
    );
  }

  // --- Sanitation and ADR inspection ---

  listQueue(filters: RtiSanitationFilters = {}): Envelope<RtiUnit[]> {
    return this.http.get<RtiEnvelope<RtiUnit[]>>(`${this.base}/sanitation/queue`, {
      params: toHttpParams(filters),
    });
  }

  listCycles(filters: RtiSanitationFilters = {}): Envelope<RtiCycle[]> {
    return this.http.get<RtiEnvelope<RtiCycle[]>>(`${this.base}/sanitation/cycles`, {
      params: toHttpParams(filters),
    });
  }

  openCycle(payload: RtiOpenCyclePayload): Envelope<RtiCycle> {
    return this.http.post<RtiEnvelope<RtiCycle>>(`${this.base}/sanitation/cycles`, payload);
  }

  startCycle(id: string): Envelope<RtiCycle> {
    return this.http.post<RtiEnvelope<RtiCycle>>(`${this.base}/sanitation/cycles/${id}/start`, {});
  }

  completeCycle(id: string, payload: RtiCompleteCyclePayload): Envelope<RtiCycle> {
    return this.http.post<RtiEnvelope<RtiCycle>>(
      `${this.base}/sanitation/cycles/${id}/complete`,
      payload,
    );
  }

  // --- Billing ---

  listBillings(filters: RtiBillingFilters = {}): Envelope<RtiBilling[]> {
    return this.http.get<RtiEnvelope<RtiBilling[]>>(`${this.base}/billings`, {
      params: toHttpParams(filters),
    });
  }

  getBilling(id: string): Envelope<RtiBilling> {
    return this.http.get<RtiEnvelope<RtiBilling>>(`${this.base}/billings/${id}`);
  }

  previewBilling(payload: RtiBillingRunPayload): Envelope<RtiBillingPreview> {
    return this.http
      .post<RtiEnvelope<RtiPreviewGroupWire[]>>(`${this.base}/billings/preview`, payload)
      .pipe(mapData((groups: RtiPreviewGroupWire[]) => toBillingPreview(groups, payload)));
  }

  generateBillings(payload: RtiBillingRunPayload): Envelope<RtiBilling[]> {
    return this.http.post<RtiEnvelope<RtiBilling[]>>(`${this.base}/billings/generate`, payload);
  }

  approveBilling(id: string): Envelope<RtiBilling> {
    return this.http.post<RtiEnvelope<RtiBilling>>(`${this.base}/billings/${id}/approve`, {});
  }

  cancelBilling(id: string): Envelope<RtiBilling> {
    return this.http.post<RtiEnvelope<RtiBilling>>(`${this.base}/billings/${id}/cancel`, {});
  }

  invoiceBilling(id: string): Envelope<RtiBilling> {
    return this.http.post<RtiEnvelope<RtiBilling>>(`${this.base}/billings/${id}/invoice`, {});
  }

  // --- Pickup requests ---

  listPickups(filters: RtiPickupFilters = {}): Envelope<RtiPickup[]> {
    return this.http.get<RtiEnvelope<RtiPickup[]>>(`${this.base}/pickup-requests`, {
      params: toHttpParams(filters),
    });
  }

  createPickup(payload: RtiPickupPayload): Envelope<RtiPickup> {
    return this.http.post<RtiEnvelope<RtiPickup>>(`${this.base}/pickup-requests`, payload);
  }

  schedulePickup(id: string, payload: RtiSchedulePayload): Envelope<RtiPickup> {
    return this.http.post<RtiEnvelope<RtiPickup>>(
      `${this.base}/pickup-requests/${id}/schedule`,
      payload,
    );
  }

  completePickup(id: string): Envelope<RtiPickup> {
    return this.http.post<RtiEnvelope<RtiPickup>>(
      `${this.base}/pickup-requests/${id}/complete`,
      {},
    );
  }

  cancelPickup(id: string): Envelope<RtiPickup> {
    return this.http.post<RtiEnvelope<RtiPickup>>(`${this.base}/pickup-requests/${id}/cancel`, {});
  }

  // --- Public portal (the token of the e-mailed link is the credential) ---

  portalDictionary(): Envelope<RtiPortalDictionary> {
    return this.http
      .get<RtiEnvelope<Record<string, string>>>(`${this.portal}/dictionary`)
      .pipe(mapData(toPortalDictionary));
  }

  portalStatement(token: string): Envelope<RtiStatement> {
    return this.http
      .get<RtiEnvelope<RtiStatementWire>>(`${this.portal}/${encodeURIComponent(token)}`)
      .pipe(mapData(toStatement));
  }

  portalPickups(token: string): Envelope<RtiPickup[]> {
    return this.http.get<RtiEnvelope<RtiPickup[]>>(
      `${this.portal}/${encodeURIComponent(token)}/pickup-requests`,
    );
  }

  portalRequestPickup(token: string, payload: RtiPickupPayload): Envelope<RtiPickup> {
    return this.http.post<RtiEnvelope<RtiPickup>>(
      `${this.portal}/${encodeURIComponent(token)}/pickup-requests`,
      payload,
    );
  }
}
