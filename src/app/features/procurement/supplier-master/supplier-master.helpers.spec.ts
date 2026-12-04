import { FormControl, FormGroup } from '@angular/forms';
import {
  EsgQuestion,
  PO_STAGES,
  PoEvaluation,
  RatingSnapshot,
  SupplierProfile,
} from '@domain/procurement/supplier-master.models';
import { describe, expect, it } from 'vitest';
import {
  activeFilterCount,
  applyFieldErrors,
  buildAnswerInput,
  buildProfileInput,
  certificationStateColor,
  chartPoints,
  eligibilityState,
  expiryCountdown,
  exportFileName,
  fieldErrors,
  fromIsoDate,
  groupByPillar,
  isForbidden,
  localAnswerOf,
  messageKeyOf,
  normaliseAlertDays,
  numericInRange,
  onboardingEditable,
  profileToFormValue,
  qrReferenceConsistent,
  questionnaireProgress,
  tiersOrdered,
  timelineOrder,
  toIsoDate,
  weightsValid,
  withholdingAmount,
} from './supplier-master.helpers';

function profile(): SupplierProfile {
  return {
    supplier_id: 's1',
    supplier_code: 'S-1',
    company_name: 'Acme AG',
    currency: 'CHF',
    payment_terms_code: null,
    incoterms: null,
    vat_number: 'IT01234567890',
    fiscal_code: null,
    qualification_status: 'qualified',
    master_status: 'qualified',
    qualification_review_date: '2026-05-10',
    rating_score: null,
    rating_tier: null,
    profile: null,
    addresses: [],
    contacts: [],
  };
}

function question(over: Partial<EsgQuestion>): EsgQuestion {
  return {
    id: 'q1',
    code: 'e_iso14001',
    pillar: 'E',
    question_type: 'boolean',
    weight: 1,
    is_required: true,
    requires_evidence: false,
    options: null,
    numeric_rules: null,
    label_key: 'k',
    answer: null,
    ...over,
  };
}

describe('supplier master helpers', () => {
  it('formats the expiry countdown', () => {
    expect(expiryCountdown(null).key).toBe('supplier_master.cert.noExpiry');
    expect(expiryCountdown(0).key).toBe('supplier_master.cert.expiresToday');
    expect(expiryCountdown(12)).toEqual({ key: 'supplier_master.cert.daysLeft', days: 12 });
    expect(expiryCountdown(-3)).toEqual({ key: 'supplier_master.cert.expiredAgo', days: 3 });
  });

  it('converts dates without a timezone shift', () => {
    const date = fromIsoDate('2026-03-05');
    expect(date?.getDate()).toBe(5);
    expect(toIsoDate(date)).toBe('2026-03-05');
    expect(fromIsoDate('x')).toBeNull();
    expect(toIsoDate(null)).toBeNull();
  });

  it('checks the QR reference against the IBAN type', () => {
    expect(qrReferenceConsistent(true, 'QRR')).toBe(true);
    expect(qrReferenceConsistent(true, 'SCOR')).toBe(false);
    expect(qrReferenceConsistent(false, 'QRR')).toBe(false);
    expect(qrReferenceConsistent(false, 'NON')).toBe(true);
    expect(qrReferenceConsistent(null, 'QRR')).toBe(true);
  });

  it('computes the withholding tax', () => {
    expect(withholdingAmount(1000, 20, 100)).toBe(200);
    expect(withholdingAmount(1000, 20, 50)).toBe(100);
  });

  it('sends only the fields of the selected country', () => {
    const value = profileToFormValue(profile());
    value.country_code = 'CH';
    value.uid_number = ' CHE-123.456.789 ';
    value.partita_iva = '01234567890';
    value.iban = 'CH93 0076 2011 6238 5295 7';
    const ch = buildProfileInput(value);
    expect(ch.uid_number).toBe('CHE-123.456.789');
    expect(ch.partita_iva).toBeUndefined();

    value.country_code = 'IT';
    value.withholding_enabled = false;
    value.withholding_rate = 20;
    const it = buildProfileInput(value);
    expect(it.partita_iva).toBe('01234567890');
    expect(it.uid_number).toBeUndefined();
    expect(it.withholding_rate).toBeNull();
  });

  it('starts a profile-less supplier from the procurement data', () => {
    const value = profileToFormValue(profile());
    expect(value.legal_name).toBe('Acme AG');
    expect(value.country_code).toBe('CH');
    expect(value.qualification_status).toBe('qualified');
    expect(value.qualification_review_date?.getFullYear()).toBe(2026);
  });

  it('keeps the withholding data when enabled', () => {
    const value = profileToFormValue(profile());
    value.country_code = 'IT';
    value.withholding_enabled = true;
    value.withholding_rate = 20;
    value.withholding_reason_code = 'A';
    value.withholding_taxable_base_percent = 100;
    const input = buildProfileInput(value);
    expect(input.withholding_rate).toBe(20);
    expect(input.withholding_reason_code).toBe('A');
  });

  it('maps the API field errors and keys', () => {
    const err = {
      error: { errors: { legal_name: ['supplier_master.validation.uid_invalid'], x: ['b'] } },
    };
    expect(fieldErrors(err)).toEqual({
      legal_name: 'supplier_master.validation.uid_invalid',
      x: 'b',
    });
    expect(messageKeyOf('supplier_master.validation.iban_invalid')).toBe(
      'supplier_master.validation.iban_invalid',
    );
    expect(messageKeyOf('Plain text')).toBeNull();
    expect(isForbidden({ status: 403 })).toBe(true);
    expect(isForbidden({ status: 422 })).toBe(false);

    const form = new FormGroup({ legal_name: new FormControl('') });
    const unmapped = applyFieldErrors(form, { legal_name: 'm', other: 'z' });
    expect(form.controls.legal_name.errors).toEqual({ serverError: 'm' });
    expect(unmapped).toEqual(['z']);
  });

  it('orders the timeline by expiry with undated documents last', () => {
    const ordered = timelineOrder([
      { id: '1', document_type: 'a', expires_at: null },
      { id: '2', document_type: 'b', expires_at: '2027-01-01' },
      { id: '3', document_type: 'c', expires_at: '2026-01-01' },
    ] as never);
    expect(ordered.map((c) => c.id)).toEqual(['3', '2', '1']);
    expect(certificationStateColor('expired')).toBe('error');
    expect(certificationStateColor('valid')).toBe('success');
  });

  it('groups the questions by pillar and reads stored answers', () => {
    const groups = groupByPillar([
      question({ id: 'a', pillar: 'G' }),
      question({ id: 'b', pillar: 'E' }),
    ]);
    expect(groups.map((g) => g.pillar)).toEqual(['E', 'G']);

    const multi = question({
      question_type: 'multiple_choice',
      answer: { value: ['audit', 'certifications'], evidence_attachment_id: null, score: 1 },
    });
    expect(localAnswerOf(multi).value).toEqual(['audit', 'certifications']);
    const bool = question({ answer: { value: [true], evidence_attachment_id: 'e1', score: 1 } });
    expect(localAnswerOf(bool)).toEqual({ value: true, evidence: 'e1' });
  });

  it('builds answer inputs and the progress of the questionnaire', () => {
    const file = question({ id: 'f', question_type: 'file', requires_evidence: true });
    expect(buildAnswerInput(file, { value: null, evidence: 'att' })).toEqual({
      question_id: 'f',
      value: true,
      evidence_attachment_id: 'att',
    });

    const questions = [question({ id: 'a' }), file, question({ id: 'o', is_required: false })];
    const open = questionnaireProgress(questions, { a: { value: true, evidence: null } });
    expect(open).toMatchObject({
      requiredTotal: 2,
      requiredAnswered: 1,
      evidenceMissing: 1,
      complete: false,
    });
    const done = questionnaireProgress(questions, {
      a: { value: false, evidence: null },
      f: { value: null, evidence: 'att' },
    });
    expect(done.complete).toBe(true);
  });

  it('validates numeric bounds and the editable statuses', () => {
    const numeric = question({
      question_type: 'numeric',
      numeric_rules: { min: 0, max: 20, higher_is_better: false },
    });
    expect(numericInRange(numeric, 5)).toBe(true);
    expect(numericInRange(numeric, 21)).toBe(false);
    expect(numericInRange(numeric, null)).toBe(true);
    expect(onboardingEditable('draft')).toBe(true);
    expect(onboardingEditable('in_progress')).toBe(true);
    expect(onboardingEditable('submitted')).toBe(false);
  });

  it('treats the payment stage like any other stage of the eligibility gate', () => {
    expect(PO_STAGES).toContain('payment');
    const payment: PoEvaluation = {
      supplier_id: 's',
      stage: 'payment',
      mode: 'block',
      eligible: false,
      issues: [{ code: 'certification_expired', document_type: 'durc', severity: 'block' }],
      override: null,
      rating: { score: null, tier: null },
    };
    expect(eligibilityState(payment)).toBe('blocked');
    expect(eligibilityState({ ...payment, mode: 'warn', eligible: true })).toBe('warn');
  });

  it('derives the eligibility state of a stage', () => {
    const base: PoEvaluation = {
      supplier_id: 's',
      stage: 'issue',
      mode: 'block',
      eligible: true,
      issues: [],
      override: null,
      rating: { score: null, tier: null },
    };
    expect(eligibilityState(base)).toBe('ok');
    const issue = { code: 'certification_expired' as const, severity: 'block' as const };
    expect(eligibilityState({ ...base, issues: [issue], eligible: false })).toBe('blocked');
    expect(eligibilityState({ ...base, issues: [issue], mode: 'warn' })).toBe('warn');
    expect(
      eligibilityState({
        ...base,
        issues: [issue],
        override: { id: 'o', reason: 'r', valid_until: null },
      }),
    ).toBe('overridden');
  });

  it('validates the settings inputs', () => {
    expect(
      weightsValid({ weight_otif: 35, weight_quality: 30, weight_price: 20, weight_compliance: 15 }),
    ).toBe(true);
    expect(
      weightsValid({ weight_otif: 40, weight_quality: 30, weight_price: 20, weight_compliance: null }),
    ).toBe(false);
    expect(tiersOrdered(85, 70, 50)).toBe(true);
    expect(tiersOrdered(70, 70, 50)).toBe(false);
    expect(tiersOrdered(null, 70, 50)).toBe(false);
    expect(normaliseAlertDays([15, 30, 0, 30, null, 400, 1.5])).toEqual([30, 15, 0]);
  });

  it('counts the active filters and names the export', () => {
    expect(activeFilterCount({ country: 'CH', search: '', po_blocked: true })).toBe(2);
    expect(exportFileName('csv', new Date(2026, 0, 2, 3, 4))).toBe(
      'supplier-registry-20260102-0304.csv',
    );
  });

  it('plots the rating history oldest first', () => {
    const history = [
      { id: 'b', calculated_at: '2026-02-01T00:00:00Z', score: 100 },
      { id: 'a', calculated_at: '2026-01-01T00:00:00Z', score: 0 },
    ] as RatingSnapshot[];
    const points = chartPoints(history, 100, 100, 10);
    expect(points[0]?.snapshot.id).toBe('a');
    expect(points[0]?.y).toBe(90);
    expect(points[1]?.y).toBe(10);
    expect(points[1]?.x).toBe(90);
  });
});
