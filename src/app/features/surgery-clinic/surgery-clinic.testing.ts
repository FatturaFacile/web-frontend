import { signal } from '@angular/core';
import { of } from 'rxjs';
import { vi } from 'vitest';
import { ScChecklist, ScChecklistPhase, ScProcedure } from '@core';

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

export function procedure(changes: Partial<ScProcedure> = {}): ScProcedure {
  return {
    id: 'p-1',
    procedure_code: 'SRG-2028-AAAAA',
    patient_reference: 'PT-ABC123',
    patient_name: 'Anna Rossi',
    jurisdiction: 'CH',
    care_setting: 'ambulatory',
    tariff_system: 'tarmed',
    tariff_code: '31.0010',
    procedure_name: 'Knee arthroscopy',
    status: 'checked_in',
    operating_room_id: 'r-1',
    recovery_room_id: 'b-1',
    lead_surgeon_id: 's-1',
    assistant_surgeon_id: null,
    anesthesiologist_id: 's-2',
    scrub_nurse_id: 's-3',
    sterile_instrument_kit_id: 'k-1',
    prep_start_at: '2028-03-01T07:45:00+00:00',
    surgery_start_at: '2028-03-01T08:00:00+00:00',
    surgery_end_at: '2028-03-01T09:00:00+00:00',
    blocked_until_at: '2028-03-01T09:35:00+00:00',
    recovery_start_at: '2028-03-01T09:00:00+00:00',
    recovery_end_at: '2028-03-01T10:00:00+00:00',
    prep_minutes: 15,
    duration_minutes: 60,
    turnover_minutes: 15,
    sanitization_minutes: 20,
    recovery_minutes: 60,
    counts: {
      gauze_initial: null,
      gauze_final: null,
      instruments_initial: null,
      instruments_final: null,
      reconciled: false,
      mismatch: false,
    },
    incision_at: null,
    closed_at: null,
    billable_amount: 1200,
    room_rental_amount: 200,
    materials_amount: 100,
    currency: 'CHF',
    invoice_id: null,
    customer_id: 'c-1',
    created_at: null,
    ...changes,
  };
}

const ITEMS: Record<ScChecklistPhase, { key: string; mandatory: boolean }[]> = {
  sign_in: [
    { key: 'identity_confirmed', mandatory: true },
    { key: 'site_marked', mandatory: true },
    { key: 'allergies_known', mandatory: false },
  ],
  time_out: [
    { key: 'team_introduced', mandatory: true },
    { key: 'antibiotic_given', mandatory: true },
  ],
  sign_out: [
    { key: 'counts_correct', mandatory: true },
    { key: 'specimen_labelled', mandatory: false },
  ],
};

export function checklist(
  phase: ScChecklistPhase,
  status: 'open' | 'completed' = 'open',
): ScChecklist {
  return {
    id: `c-${phase}`,
    surgical_procedure_id: 'p-1',
    phase,
    items: ITEMS[phase].map((item) => ({ ...item, checked: status === 'completed', note: null })),
    status,
    completed_at: status === 'completed' ? '2028-03-01T07:50:00+00:00' : null,
    signed_by: null,
    signature_hash: null,
  };
}

export function checklists(done: ScChecklistPhase[] = []): ScChecklist[] {
  return (['sign_in', 'time_out', 'sign_out'] as const).map((phase) =>
    checklist(phase, done.includes(phase) ? 'completed' : 'open'),
  );
}
