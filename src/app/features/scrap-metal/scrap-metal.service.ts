import { HttpClient } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { environment } from '@env';
import { Observable } from 'rxjs';

export interface LmeQuote {
  id: string;
  quote_date: string;
  metal_code: string;
  metal_name: string;
  price_usd_per_ton: number;
  eur_usd_rate: number;
  eur_chf_rate: number;
  is_manual_override: boolean;
}

export interface FixingContract {
  id: string;
  contract_number: string;
  supplier_name: string;
  metal_code: string;
  locked_tonnage: number;
  consumed_tonnage: number;
  fixed_price_per_ton: number;
  currency: string;
  valid_from: string;
  valid_until: string;
  status: string;
}

export interface WeighbridgeTicket {
  id: string;
  ticket_number: string;
  direction: 'INBOUND' | 'OUTBOUND';
  status: string;
  license_plate: string;
  driver_name?: string;
  supplier_name?: string;
  is_private_seller: boolean;
  gross_kg: number;
  tare_kg: number;
  net_kg: number;
  payable_net_kg: number;
  currency: string;
  total_amount: number;
  invoice_id?: string;
}

export interface ScrapPurchaseReceipt {
  id: string;
  receipt_number: string;
  weighbridge_ticket_id: string;
  seller_full_name: string;
  id_document_type: string;
  id_document_number: string;
  id_verified: boolean;
  waste_origin_declaration: string;
  payment_method: string;
  currency: string;
  total_amount: number;
  aml_compliant: boolean;
}

@Injectable({ providedIn: 'root' })
export class ScrapMetalService {
  private readonly http = inject(HttpClient);
  private readonly baseUrl = `${environment.apiBaseUrl}/scrap-metal`;

  getDashboard(): Observable<{ data: { active_trucks: WeighbridgeTicket[]; lme_quotes: LmeQuote[]; today_tonnage: number; pending_receipts_count: number } }> {
    return this.http.get<{ data: { active_trucks: WeighbridgeTicket[]; lme_quotes: LmeQuote[]; today_tonnage: number; pending_receipts_count: number } }>(`${this.baseUrl}/dashboard`);
  }

  getTickets(): Observable<{ data: WeighbridgeTicket[] }> {
    return this.http.get<{ data: WeighbridgeTicket[] }>(`${this.baseUrl}/tickets`);
  }

  createTicket(payload: Record<string, unknown>): Observable<{ data: WeighbridgeTicket }> {
    return this.http.post<{ data: WeighbridgeTicket }>(`${this.baseUrl}/tickets`, payload);
  }

  recordSecondWeigh(ticketId: string, tareKg: number, saveToRegistry = true): Observable<{ data: WeighbridgeTicket }> {
    return this.http.post<{ data: WeighbridgeTicket }>(`${this.baseUrl}/tickets/${ticketId}/tare`, { tare_kg: tareKg, save_to_registry: saveToRegistry });
  }

  finalizeTicket(ticketId: string, items: Record<string, unknown>[]): Observable<{ data: WeighbridgeTicket }> {
    return this.http.post<{ data: WeighbridgeTicket }>(`${this.baseUrl}/tickets/${ticketId}/finalize`, { items });
  }

  uploadPhotos(ticketId: string, formData: FormData): Observable<{ data: unknown[] }> {
    return this.http.post<{ data: unknown[] }>(`${this.baseUrl}/tickets/${ticketId}/photos`, formData);
  }

  getAcceptanceReportUrl(ticketId: string): string {
    return `${this.baseUrl}/tickets/${ticketId}/acceptance-report`;
  }

  emitReverseChargeInvoice(ticketId: string): Observable<{ data: { invoice_id: string } }> {
    return this.http.post<{ data: { invoice_id: string } }>(`${this.baseUrl}/tickets/${ticketId}/reverse-charge-invoice`, {});
  }

  lookupVehicleTare(plate: string): Observable<{ data: { tare_kg: number; vehicle_description?: string } | null }> {
    return this.http.get<{ data: { tare_kg: number; vehicle_description?: string } | null }>(`${this.baseUrl}/vehicle-tares/lookup/${encodeURIComponent(plate)}`);
  }

  getLmeQuotes(): Observable<{ data: LmeQuote[] }> {
    return this.http.get<{ data: LmeQuote[] }>(`${this.baseUrl}/lme-quotes`);
  }

  syncLmeQuotes(): Observable<{ message: string }> {
    return this.http.post<{ message: string }>(`${this.baseUrl}/lme-quotes/sync`, {});
  }

  getFixingContracts(): Observable<{ data: FixingContract[] }> {
    return this.http.get<{ data: FixingContract[] }>(`${this.baseUrl}/fixing-contracts`);
  }

  createFixingContract(payload: Record<string, unknown>): Observable<{ data: FixingContract }> {
    return this.http.post<{ data: FixingContract }>(`${this.baseUrl}/fixing-contracts`, payload);
  }

  getPurchaseReceipts(): Observable<{ data: ScrapPurchaseReceipt[] }> {
    return this.http.get<{ data: ScrapPurchaseReceipt[] }>(`${this.baseUrl}/purchase-receipts`);
  }

  createPurchaseReceipt(payload: Record<string, unknown>): Observable<{ data: ScrapPurchaseReceipt }> {
    return this.http.post<{ data: ScrapPurchaseReceipt }>(`${this.baseUrl}/purchase-receipts`, payload);
  }

  verifyReceiptId(receiptId: string, formData: FormData): Observable<{ data: ScrapPurchaseReceipt }> {
    return this.http.post<{ data: ScrapPurchaseReceipt }>(`${this.baseUrl}/purchase-receipts/${receiptId}/verify-id`, formData);
  }
}
