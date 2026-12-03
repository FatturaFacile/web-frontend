import { signal } from '@angular/core';
import { of } from 'rxjs';
import { vi } from 'vitest';
import {
  EbillHubSubscription,
  EbillHubTransmission,
  PagoPaBoard,
  PagoPaConfig,
  PagoPaDebtPosition,
  PagoPaFlow,
} from '@core';

/** Stand-in of the translation service: keys come back unchanged so the specs can assert on them. */
export function translateSpy() {
  return {
    instant: vi.fn((key: string) => key),
    translate: vi.fn((key: string) => key),
    currentLanguage: signal('en'),
    setLanguage: vi.fn(() => Promise.resolve({})),
  };
}

export const wrap = <T>(data: T) => of({ success: true, message: 'ok', data });

export function debtPosition(changes: Partial<PagoPaDebtPosition> = {}): PagoPaDebtPosition {
  return {
    id: 'dp-1',
    config_id: 'cfg-1',
    company_id: 'co-1',
    customer_id: 'cu-1',
    invoice_id: 'inv-1',
    invoice_number: 'FT-2028/001',
    iuv: '0123456789012',
    notice_number: '302012345678901234',
    cbill_code: 'A1B2C',
    debtor_fiscal_code: 'RSSMRA80A01H501U',
    debtor_full_name: 'Mario Rossi',
    amount_cents: 12_550,
    currency: 'EUR',
    due_date: '2028-03-31',
    validity_date: null,
    is_installment_plan: false,
    multi_beneficiary_splits: [],
    gpd_sync_status: 'published',
    payment_status: 'unpaid',
    aca_external_id: null,
    app_io_message_id: null,
    has_notice_pdf: true,
    qr_payload: 'PAGOPA|002|302012345678901234|80012345678|12550',
    installments: [],
    created_at: null,
    ...changes,
  };
}

export function flow(changes: Partial<PagoPaFlow> = {}): PagoPaFlow {
  return {
    id: 'fl-1',
    flow_id: '2028-03-31PSP-0001',
    flow_date: '2028-03-31',
    psp_id: 'PSP1',
    psp_name: 'Banca Test',
    iur: 'IUR-0001',
    regulation_date: '2028-04-01',
    total_payments_count: 1,
    total_amount_cents: 12_550,
    matched_bank_transaction_id: null,
    reconciliation_status: 'imported',
    discrepancy_cents: 0,
    ...changes,
  };
}

export function board(changes: Partial<PagoPaBoard> = {}): PagoPaBoard {
  return {
    notices: [debtPosition()],
    receipts: [
      {
        id: 'rt-1',
        debt_position_id: 'dp-1',
        iuv: '0123456789012',
        notice_number: '302012345678901234',
        ccp: 'CCP1',
        psp_id: 'PSP1',
        psp_name: 'Banca Test',
        payment_channel: 'app',
        paid_amount_cents: 12_550,
        fee_cents: 100,
        payment_timestamp: '2028-03-30T10:00:00Z',
        reconciliation_status: 'matched',
      },
    ],
    flows: [flow()],
    credits: [
      {
        id: 'cr-1',
        booking_date: '2028-04-01',
        amount_cents: 12_550,
        description: 'IUR-0001',
        reference: 'IUR-0001',
        counterpart_name: 'Banca Test',
        matched_flow_id: null,
      },
    ],
    links: [
      { debt_position_id: 'dp-1', receipt_id: 'rt-1', flow_id: 'fl-1', credit_id: null, state: 'partial' },
    ],
    summary: { open: 0, partial: 1, discrepancy: 0, reconciled: 0, total_cents: 12_550, reconciled_cents: 0 },
    ...changes,
  };
}

export function config(changes: Partial<PagoPaConfig> = {}): PagoPaConfig {
  return {
    id: 'cfg-1',
    company_id: 'co-1',
    creditor_fiscal_code: '80012345678',
    creditor_name: 'Comune di Test',
    station_id: '80012345678_01',
    intermediary_id: '80012345678',
    application_code: '02',
    aux_digit: '3',
    segregation_code: null,
    cbill_code: 'A1B2C',
    transport: 'rest',
    provider: 'sandbox',
    gpd_base_url: null,
    aca_base_url: null,
    fdr_base_url: null,
    has_credentials: true,
    app_io_service_id: null,
    has_app_io_key: false,
    default_iban: 'IT60X0542811101000000123456',
    secondary_iban: null,
    split_rules: [],
    webhook_path: null,
    is_active: true,
    created_at: null,
    ...changes,
  };
}

export function transmission(changes: Partial<EbillHubTransmission> = {}): EbillHubTransmission {
  return {
    id: 'tx-1',
    biller_profile_id: 'b-1',
    biller_name: 'Muster SA',
    invoice_id: 'inv-1',
    invoice_number: 'RE-2028-001',
    customer_id: 'cu-1',
    customer_name: 'Beispiel AG',
    transaction_id: 'T-1',
    ebill_account_id: '41101000001234567',
    status: 'delivered_to_ebanking',
    rejection_reason_code: null,
    rejection_reason_text: null,
    fallback_method: null,
    fallback_executed_at: null,
    delivered_at: '2028-03-01T10:00:00Z',
    approved_at: null,
    paid_at: null,
    created_at: '2028-03-01T09:00:00Z',
    ...changes,
  };
}

export function subscription(changes: Partial<EbillHubSubscription> = {}): EbillHubSubscription {
  return {
    id: 'sub-1',
    customer_id: 'cu-1',
    biller_profile_id: 'b-1',
    ebill_account_id: '41101000001234567',
    lookup_email: 'info@beispiel.ch',
    lookup_uid: 'CHE-123.456.789',
    subscription_status: 'active',
    standing_approval_active: false,
    last_verified_at: '2028-03-01T10:00:00Z',
    ...changes,
  };
}
