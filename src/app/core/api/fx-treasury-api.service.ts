import { HttpClient } from '@angular/common/http';
import { inject, Service } from '@angular/core';
import { environment } from '@env';
import { Observable } from 'rxjs';
import { toHttpParams } from '../http/laravel-http.utils';
import {
  FxAccountingEntry,
  FxAccountMapping,
  FxAllocation,
  FxCashPool,
  FxCashPoolPayload,
  FxComplianceReport,
  FxContract,
  FxContractPayload,
  FxEnvelope,
  FxExposureMatrix,
  FxFinding,
  FxHolding,
  FxHoldingPayload,
  FxLiquidationResult,
  FxMarketRate,
  FxMtmResult,
  FxOptions,
  FxParticipantPayload,
  FxPoolTree,
  FxSafeHarbourRate,
  FxSafeHarbourRatePayload,
  FxScalarStatement,
  FxSecuritiesOverview,
  FxSecurityTransaction,
  FxSensitivityResult,
  FxSettleResult,
  FxSweepResult,
  FxSweepRow,
  FxTransactionPayload,
  FxValuation,
} from '../models';

/** Securities, FX hedging (OIC 32 / FER 27) and group treasury endpoints (Mod 166). */
@Service()
export class FxTreasuryApiService {
  private readonly http = inject(HttpClient);
  private readonly base = `${environment.apiBaseUrl}/fx-hedging`;

  options(): Observable<FxEnvelope<FxOptions>> {
    return this.http.get<FxEnvelope<FxOptions>>(`${this.base}/options`);
  }

  // Exposure and sensitivity
  exposure(asOf?: string, horizonMonths?: number): Observable<FxEnvelope<FxExposureMatrix>> {
    return this.http.get<FxEnvelope<FxExposureMatrix>>(`${this.base}/exposure`, {
      params: toHttpParams({ as_of: asOf, horizon_months: horizonMonths }),
    });
  }

  sensitivity(
    shocks: Record<string, string>,
    asOf?: string,
  ): Observable<FxEnvelope<FxSensitivityResult>> {
    return this.http.get<FxEnvelope<FxSensitivityResult>>(`${this.base}/sensitivity`, {
      params: toHttpParams({ as_of: asOf, shocks }),
    });
  }

  // Contracts
  contracts(filters: object = {}): Observable<FxEnvelope<FxContract[]>> {
    return this.http.get<FxEnvelope<FxContract[]>>(`${this.base}/contracts`, {
      params: toHttpParams(filters),
    });
  }

  createContract(payload: FxContractPayload): Observable<FxEnvelope<FxContract>> {
    return this.http.post<FxEnvelope<FxContract>>(`${this.base}/contracts`, payload);
  }

  updateContract(id: string, payload: FxContractPayload): Observable<FxEnvelope<FxContract>> {
    return this.http.put<FxEnvelope<FxContract>>(`${this.base}/contracts/${id}`, payload);
  }

  contractAction(
    id: string,
    action: 'activate' | 'cancel' | 'expire',
  ): Observable<FxEnvelope<FxContract>> {
    return this.http.post<FxEnvelope<FxContract>>(`${this.base}/contracts/${id}/${action}`, {});
  }

  computeMtm(
    id: string,
    valuationDate: string | null,
    postToLedger: boolean,
  ): Observable<FxEnvelope<FxMtmResult>> {
    return this.http.post<FxEnvelope<FxMtmResult>>(`${this.base}/contracts/${id}/mtm`, {
      valuation_date: valuationDate,
      post_to_ledger: postToLedger,
    });
  }

  valuations(id: string): Observable<FxEnvelope<FxValuation[]>> {
    return this.http.get<FxEnvelope<FxValuation[]>>(`${this.base}/contracts/${id}/valuations`);
  }

  allocations(id: string): Observable<FxEnvelope<FxAllocation[]>> {
    return this.http.get<FxEnvelope<FxAllocation[]>>(`${this.base}/contracts/${id}/allocations`);
  }

  allocate(
    id: string,
    payload: { item_type: string; item_id: string; allocated_amount: string },
  ): Observable<FxEnvelope<FxAllocation>> {
    return this.http.post<FxEnvelope<FxAllocation>>(
      `${this.base}/contracts/${id}/allocations`,
      payload,
    );
  }

  cancelAllocation(id: string): Observable<FxEnvelope<FxAllocation>> {
    return this.http.delete<FxEnvelope<FxAllocation>>(`${this.base}/allocations/${id}`);
  }

  settle(
    id: string,
    payload: {
      settlement_date: string;
      allocation_id?: string | null;
      amount?: string | null;
      spot_rate?: string | null;
      post_to_ledger?: boolean;
    },
  ): Observable<FxEnvelope<FxSettleResult>> {
    return this.http.post<FxEnvelope<FxSettleResult>>(
      `${this.base}/contracts/${id}/settle`,
      payload,
    );
  }

  entries(id: string): Observable<FxEnvelope<FxAccountingEntry[]>> {
    return this.http.get<FxEnvelope<FxAccountingEntry[]>>(
      `${this.base}/contracts/${id}/accounting-entries`,
    );
  }

  postEntry(id: string, entryId: string): Observable<FxEnvelope<FxAccountingEntry>> {
    return this.http.post<FxEnvelope<FxAccountingEntry>>(
      `${this.base}/contracts/${id}/accounting-entries/${entryId}/post`,
      {},
    );
  }

  // Securities
  securitiesOverview(asOf?: string): Observable<FxEnvelope<FxSecuritiesOverview>> {
    return this.http.get<FxEnvelope<FxSecuritiesOverview>>(`${this.base}/securities/overview`, {
      params: toHttpParams({ as_of: asOf }),
    });
  }

  holdings(filters: object = {}): Observable<FxEnvelope<FxHolding[]>> {
    return this.http.get<FxEnvelope<FxHolding[]>>(`${this.base}/securities/holdings`, {
      params: toHttpParams(filters),
    });
  }

  createHolding(payload: FxHoldingPayload): Observable<FxEnvelope<FxHolding>> {
    return this.http.post<FxEnvelope<FxHolding>>(`${this.base}/securities/holdings`, payload);
  }

  updateHolding(id: string, payload: FxHoldingPayload): Observable<FxEnvelope<FxHolding>> {
    return this.http.put<FxEnvelope<FxHolding>>(`${this.base}/securities/holdings/${id}`, payload);
  }

  holdingTransactions(id: string): Observable<FxEnvelope<FxSecurityTransaction[]>> {
    return this.http.get<FxEnvelope<FxSecurityTransaction[]>>(
      `${this.base}/securities/holdings/${id}/transactions`,
    );
  }

  recordTransaction(
    id: string,
    payload: FxTransactionPayload,
  ): Observable<FxEnvelope<{ transaction: FxSecurityTransaction; holding: FxHolding }>> {
    return this.http.post<FxEnvelope<{ transaction: FxSecurityTransaction; holding: FxHolding }>>(
      `${this.base}/securities/holdings/${id}/transactions`,
      payload,
    );
  }

  revalue(payload: {
    as_of?: string | null;
    record_year_end?: boolean;
    prices?: Record<string, string>;
  }): Observable<FxEnvelope<FxSecuritiesOverview & { revalued: number }>> {
    return this.http.post<FxEnvelope<FxSecuritiesOverview & { revalued: number }>>(
      `${this.base}/securities/revalue`,
      payload,
    );
  }

  // Cash pools
  pools(): Observable<FxEnvelope<FxCashPool[]>> {
    return this.http.get<FxEnvelope<FxCashPool[]>>(`${this.base}/cash-pools`);
  }

  createPool(payload: FxCashPoolPayload): Observable<FxEnvelope<FxCashPool>> {
    return this.http.post<FxEnvelope<FxCashPool>>(`${this.base}/cash-pools`, payload);
  }

  poolAction(
    id: string,
    action: 'activate' | 'suspend' | 'close',
  ): Observable<FxEnvelope<unknown>> {
    return this.http.post<FxEnvelope<unknown>>(`${this.base}/cash-pools/${id}/${action}`, {});
  }

  addParticipant(id: string, payload: FxParticipantPayload): Observable<FxEnvelope<unknown>> {
    return this.http.post<FxEnvelope<unknown>>(
      `${this.base}/cash-pools/${id}/participants`,
      payload,
    );
  }

  removeParticipant(id: string, participantId: string): Observable<FxEnvelope<null>> {
    return this.http.delete<FxEnvelope<null>>(
      `${this.base}/cash-pools/${id}/participants/${participantId}`,
    );
  }

  poolTree(id: string, asOf?: string): Observable<FxEnvelope<FxPoolTree>> {
    return this.http.get<FxEnvelope<FxPoolTree>>(`${this.base}/cash-pools/${id}/tree`, {
      params: toHttpParams({ as_of: asOf }),
    });
  }

  sweep(id: string, sweepDate: string, simulate: boolean): Observable<FxEnvelope<FxSweepResult>> {
    return this.http.post<FxEnvelope<FxSweepResult>>(`${this.base}/cash-pools/${id}/sweeps`, {
      sweep_date: sweepDate,
      simulate,
    });
  }

  sweeps(id: string): Observable<FxEnvelope<FxSweepRow[]>> {
    return this.http.get<FxEnvelope<FxSweepRow[]>>(`${this.base}/cash-pools/${id}/sweeps`);
  }

  scalarStatement(
    id: string,
    from: string,
    to: string,
  ): Observable<FxEnvelope<FxScalarStatement[]>> {
    return this.http.get<FxEnvelope<FxScalarStatement[]>>(
      `${this.base}/cash-pools/${id}/scalar-statement`,
      { params: toHttpParams({ from, to }) },
    );
  }

  liquidate(
    id: string,
    year: number,
    quarter: number,
    simulate: boolean,
  ): Observable<FxEnvelope<FxLiquidationResult>> {
    return this.http.post<FxEnvelope<FxLiquidationResult>>(
      `${this.base}/cash-pools/${id}/liquidations`,
      { year, quarter, simulate },
    );
  }

  // Compliance and mapping
  safeHarbourRates(fiscalYear?: number): Observable<FxEnvelope<FxSafeHarbourRate[]>> {
    return this.http.get<FxEnvelope<FxSafeHarbourRate[]>>(`${this.base}/safe-harbour-rates`, {
      params: toHttpParams({ fiscal_year: fiscalYear }),
    });
  }

  saveSafeHarbourRate(
    payload: FxSafeHarbourRatePayload,
  ): Observable<FxEnvelope<FxSafeHarbourRate>> {
    return this.http.post<FxEnvelope<FxSafeHarbourRate>>(
      `${this.base}/safe-harbour-rates`,
      payload,
    );
  }

  findings(): Observable<FxEnvelope<FxFinding[]>> {
    return this.http.get<FxEnvelope<FxFinding[]>>(`${this.base}/compliance/findings`);
  }

  report(year: number): Observable<FxEnvelope<FxComplianceReport>> {
    return this.http.get<FxEnvelope<FxComplianceReport>>(`${this.base}/compliance/report`, {
      params: toHttpParams({ year }),
    });
  }

  accountMappings(): Observable<FxEnvelope<FxAccountMapping[]>> {
    return this.http.get<FxEnvelope<FxAccountMapping[]>>(`${this.base}/account-mappings`);
  }

  saveAccountMappings(
    mappings: { role: string; account_id: string }[],
  ): Observable<FxEnvelope<FxAccountMapping[]>> {
    return this.http.put<FxEnvelope<FxAccountMapping[]>>(`${this.base}/account-mappings`, {
      mappings,
    });
  }

  marketRates(): Observable<FxEnvelope<FxMarketRate[]>> {
    return this.http.get<FxEnvelope<FxMarketRate[]>>(`${this.base}/market-rates`);
  }

  storeMarketRate(payload: {
    rate_date: string;
    base_currency: string;
    quote_currency: string;
    rate: string;
    tenor_days?: number;
  }): Observable<FxEnvelope<FxMarketRate>> {
    return this.http.post<FxEnvelope<FxMarketRate>>(`${this.base}/market-rates`, payload);
  }
}
