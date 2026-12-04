import { signal } from '@angular/core';
import { of } from 'rxjs';
import { vi } from 'vitest';
import { GrDashboardAsset, GrInvoiceCheck, GrMatrixRow, GrQuota } from '@core';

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

export const paged = <T>(data: T[]) =>
  of({
    success: true,
    message: 'ok',
    data,
    meta: { current_page: 1, per_page: 25, total: data.length, last_page: 1 },
  });

export function dashboardAsset(changes: Partial<GrDashboardAsset> = {}): GrDashboardAsset {
  return {
    dossier_id: 'd-1',
    project_id: 'p-1',
    project_code: 'T50-001',
    project_title: 'Packaging line 4',
    fixed_asset_id: 'a-1',
    investment_amount: 1000000,
    tax_credit_amount: 350000,
    status: 'active',
    pillars: {
      order: { light: 'green', reason: 'orders_annotated' },
      invoices: { light: 'red', reason: 'invoice_anomalies' },
      delivery: { light: 'green', reason: 'interconnected' },
      appraisal: { light: 'amber', reason: 'appraisal_partial' },
      f24_oic16: { light: 'red', reason: 'not_synchronised' },
    },
    overall: 'red',
    ...changes,
  };
}

export function invoiceCheck(changes: Partial<GrInvoiceCheck> = {}): GrInvoiceCheck {
  return {
    id: 'c-1',
    project_id: 'p-1',
    dossier_id: null,
    purchase_order_id: null,
    inbound_invoice_id: null,
    invoice_number: 'FT-1',
    supplier_name: 'Acme Srl',
    expected_cup_code: 'J12F24000010001',
    expected_statutory_clause: 'Art. 38 D.L. 19/2024',
    cup_found: false,
    clause_found: true,
    xml_matched_fields: [{ field: 'DatiOrdineAcquisto/CodiceCUP', value: 'WRONG', matched: false }],
    xml_snippet: '<CodiceCUP>WRONG</CodiceCUP>',
    compliance_status: 'missing_cup',
    regularization_document_type: null,
    regularization_notes: null,
    regularization_draft: null,
    resolved_at: null,
    created_at: '2026-03-01T10:00:00+00:00',
    ...changes,
  };
}

export function matrixRow(changes: Partial<GrMatrixRow> = {}): GrMatrixRow {
  return {
    id: 't-1',
    employee_id: '11111111-2222-3333-4444-555555555555',
    contribution_type: 'Innosuisse_InKind_CH',
    role_category: 'researcher',
    hours_logged: 80,
    hours_all_projects: 120,
    worked_hours: 160,
    remaining_hours: 40,
    attendance_pct: 75,
    actual_hourly_employer_cost: 128,
    innosuisse_max_hourly_cap: 110,
    applied_hourly_rate: 110,
    cap_applied: true,
    total_eligible_cost: 8800,
    double_dipping_verified: true,
    status: 'draft',
    researcher_signed: false,
    pm_signed: false,
    ...changes,
  };
}

export function quota(changes: Partial<GrQuota> = {}): GrQuota {
  return {
    id: 'q-1',
    project_id: 'p-1',
    dossier_id: 'd-1',
    tax_code: '7072',
    installment_year: 2027,
    installment_number: 1,
    total_installments: 5,
    allocated_quota_amount: 70000,
    utilized_amount: 0,
    available_balance: 70000,
    unlock_condition_met: true,
    status: 'available',
    ...changes,
  };
}
