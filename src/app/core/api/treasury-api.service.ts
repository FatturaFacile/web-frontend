import { HttpClient } from '@angular/common/http';
import { inject, Service } from '@angular/core';
import { environment } from '@env';
import { Observable, map } from 'rxjs';
import {
  ApiResponse,
  BankAccountResource,
  BankTransactionResource,
  CashForecastResource,
  CreateBankAccountPayload,
  CreatePaymentBatchPayload,
  PaginatedResponse,
  PaymentBatchResource,
  QueryFilterParams,
} from '../models';
import { ReconciliationTransaction } from '../models/iso20022.model';
import { toHttpParams } from '../http/http-params.utils';

export interface AutoMatchResult {
  processed_transactions: number;
  matched_invoices: number;
}

/** Amounts arrive as fixed-scale strings and unsigned, with the direction aside. */
function toBankTransaction(line: ReconciliationTransaction): BankTransactionResource {
  const amount = Math.abs(Number(line.amount));
  return {
    id: line.id,
    booking_date: line.booking_date,
    value_date: line.value_date,
    amount: line.direction === 'debit' ? -amount : amount,
    currency: line.currency,
    description: line.description,
    reference: line.reference ?? line.qr_reference,
    counterpart_name: line.counterpart_name,
    status: line.reconciled ? 'matched' : 'unmatched',
  };
}

@Service()
export class TreasuryApiService {
  private readonly http = inject(HttpClient);
  private readonly base = `${environment.apiBaseUrl}/treasury`;

  // --- Bank Accounts ---

  /** Without params it returns up to 200 accounts (pickers and balance totals need all of them, not a page). */
  getBankAccounts(params: QueryFilterParams = { per_page: 200 }): Observable<PaginatedResponse<BankAccountResource>> {
    return this.http.get<PaginatedResponse<BankAccountResource>>(`${this.base}/bank-accounts`, {
      params: toHttpParams(params),
    });
  }

  getBankAccount(id: string): Observable<ApiResponse<BankAccountResource>> {
    return this.http.get<ApiResponse<BankAccountResource>>(`${this.base}/bank-accounts/${id}`);
  }

  createBankAccount(payload: CreateBankAccountPayload): Observable<ApiResponse<BankAccountResource>> {
    return this.http.post<ApiResponse<BankAccountResource>>(`${this.base}/bank-accounts`, payload);
  }

  updateBankAccount(id: string, payload: Partial<CreateBankAccountPayload>): Observable<ApiResponse<BankAccountResource>> {
    return this.http.put<ApiResponse<BankAccountResource>>(`${this.base}/bank-accounts/${id}`, payload);
  }

  deleteBankAccount(id: string): Observable<ApiResponse<void>> {
    return this.http.delete<ApiResponse<void>>(`${this.base}/bank-accounts/${id}`);
  }

  // --- Transactions & Auto-reconcile ---

  getBankTransactions(params?: QueryFilterParams): Observable<PaginatedResponse<BankTransactionResource>> {
    const { page, per_page, search, status } = (params ?? {}) as QueryFilterParams & { status?: string };
    return this.http
      .get<PaginatedResponse<ReconciliationTransaction>>(
        `${environment.apiBaseUrl}/banking/reconciliation/transactions`,
        { params: toHttpParams({ status: status ?? 'all', page, per_page, search }) },
      )
      .pipe(map((res) => ({ ...res, data: res.data.map(toBankTransaction) })));
  }

  /** Reconciles the open lines of every imported statement. */
  reconcileTransactionsAutoMatch(): Observable<ApiResponse<AutoMatchResult>> {
    return this.http.post<ApiResponse<AutoMatchResult>>(`${this.base}/reconciliation/auto-match`, {});
  }

  // --- Payment Batches (SEPA / pain.001 / RiBa) ---

  getPaymentBatches(params?: QueryFilterParams): Observable<PaginatedResponse<PaymentBatchResource>> {
    return this.http.get<PaginatedResponse<PaymentBatchResource>>(`${this.base}/payment-batches`, {
      params: params ? toHttpParams(params) : undefined,
    });
  }

  getPaymentBatch(id: string): Observable<ApiResponse<PaymentBatchResource>> {
    return this.http.get<ApiResponse<PaymentBatchResource>>(`${this.base}/payment-batches/${id}`);
  }

  createPaymentBatch(payload: CreatePaymentBatchPayload): Observable<ApiResponse<PaymentBatchResource>> {
    return this.http.post<ApiResponse<PaymentBatchResource>>(`${this.base}/payment-batches`, payload);
  }

  submitPaymentBatchApproval(id: string): Observable<ApiResponse<PaymentBatchResource>> {
    return this.http.post<ApiResponse<PaymentBatchResource>>(`${this.base}/payment-batches/${id}/submit-approval`, {});
  }

  approvePaymentBatch(id: string): Observable<ApiResponse<PaymentBatchResource>> {
    return this.http.post<ApiResponse<PaymentBatchResource>>(`${this.base}/payment-batches/${id}/approve`, {});
  }

  exportPaymentBatch(id: string): Observable<ApiResponse<{ download_url?: string; file_content?: string }>> {
    return this.http.post<ApiResponse<{ download_url?: string; file_content?: string }>>(`${this.base}/payment-batches/${id}/export`, {});
  }

  downloadPaymentBatchXml(id: string): Observable<Blob> {
    return this.http.get(`${this.base}/payment-batches/${id}/download-xml`, {
      responseType: 'blob',
    });
  }

  cancelPaymentBatch(id: string): Observable<ApiResponse<PaymentBatchResource>> {
    return this.http.post<ApiResponse<PaymentBatchResource>>(`${this.base}/payment-batches/${id}/cancel`, {});
  }

  // --- Cash Forecasts & Liquidity ---

  getCashForecasts(params?: QueryFilterParams): Observable<PaginatedResponse<CashForecastResource>> {
    return this.http.get<PaginatedResponse<CashForecastResource>>(`${this.base}/cash-forecasts`, {
      params: params ? toHttpParams(params) : undefined,
    });
  }

  generateCashForecast(horizonDays = 30): Observable<ApiResponse<CashForecastResource>> {
    return this.http.post<ApiResponse<CashForecastResource>>(`${this.base}/cash-forecasts/generate`, {
      horizon_days: horizonDays,
    });
  }
}
