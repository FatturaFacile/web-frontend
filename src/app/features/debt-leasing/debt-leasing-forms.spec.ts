import { describe, expect, it } from 'vitest';
import { guarantee, lease, loan, swissLoan } from './debt-leasing.fixtures';
import {
  emptyFacilityForm,
  emptyGuaranteeForm,
  facilityPayloadOf,
  guaranteeFormOf,
  guaranteePayloadOf,
  transitionPayloadOf,
} from './guarantee-form';
import { emptyLeasingForm, leasingFormOf, leasingPayloadOf } from './leasing-form';
import { emptyLoanForm, loanFormOf, loanPayloadOf } from './loan-form';
import { rateInputsOf } from './reference-rates.util';

describe('loan form', () => {
  it('sends a fixed Italian loan without the Swiss and SARON fields', () => {
    const payload = loanPayloadOf({
      ...emptyLoanForm(),
      code: ' MUT-1 ',
      bank_partner_id: 'bank',
      currency: 'eur',
      principal_amount: '50000',
      disbursement_date: '2026-01-01',
      first_installment_date: '2026-02-01',
      base_rate_percent: '4.5',
      saron_lookback_days: '7',
      saron_observation_shift: true,
      amortization_months: '120',
      amortizing_amount: '1000',
    });

    expect(payload.code).toBe('MUT-1');
    expect(payload.currency).toBe('EUR');
    expect(payload.duration_months).toBe(60);
    expect(payload.mortgage_rank).toBe('none');
    expect(payload.base_rate_percent).toBe('4.5');
    expect(payload.saron_lookback_days).toBeNull();
    expect(payload.saron_observation_shift).toBeNull();
    expect(payload.amortization_mode).toBeNull();
    expect(payload.amortization_months).toBeNull();
    expect(payload.amortizing_amount).toBeNull();
    expect(payload.description).toBeNull();
  });

  it('sends the SARON parameters, the rank and the indirect amortization of a Swiss mortgage', () => {
    const payload = loanPayloadOf({
      ...loanFormOf(swissLoan),
      base_rate_percent: '2.5',
      saron_lookback_days: '5',
      saron_observation_shift: true,
      amortization_months: '120',
      amortizing_amount: '20000.00',
    });

    expect(payload.mortgage_rank).toBe('second_rank');
    expect(payload.base_rate_percent).toBeNull();
    expect(payload.saron_lookback_days).toBe(5);
    expect(payload.saron_observation_shift).toBe(true);
    expect(payload.amortization_mode).toBe('indirect');
    expect(payload.amortization_months).toBe(120);
    expect(payload.amortizing_amount).toBe('20000.00');
  });

  it('turns a saved loan back into the wizard value', () => {
    const value = loanFormOf(loan);

    expect(value.code).toBe('MUT-2026-01');
    expect(value.duration_months).toBe('24');
    expect(value.base_rate_percent).toBe('4.2000');
    expect(value.floor_rate_percent).toBe('');
    expect(value.bank_partner_id).toBe(loan.bank_partner_id);
  });
});

describe('leasing form', () => {
  it('builds the payload and reads a saved lease back', () => {
    const value = leasingFormOf(lease);
    const payload = leasingPayloadOf({ ...value, notes: '  ', description: ' Truck ' });

    expect(value.monthly_installments_count).toBe('48');
    expect(payload.accounting_method).toBe('financial_commitment_oic12');
    expect(payload.monthly_installments_count).toBe(48);
    expect(payload.useful_life_months).toBe(60);
    expect(payload.notes).toBeNull();
    expect(payload.description).toBe('Truck');
    expect(emptyLeasingForm('CHF').currency).toBe('CHF');
  });
});

describe('guarantee forms', () => {
  it('sends the renewal notice only when the guarantee renews automatically', () => {
    const renewing = guaranteePayloadOf(guaranteeFormOf(guarantee));
    const fixedTerm = guaranteePayloadOf({
      ...guaranteeFormOf(guarantee),
      auto_renewal_flag: false,
      auto_renewal_notice_days: '45',
    });

    expect(renewing.auto_renewal_flag).toBe(true);
    expect(renewing.auto_renewal_notice_days).toBe(30);
    expect(fixedTerm.auto_renewal_notice_days).toBe(0);
    expect(emptyGuaranteeForm().guarantee_purpose).toBe('performance_bond');
  });

  it('builds the facility payload with blanks as null', () => {
    const payload = facilityPayloadOf({
      ...emptyFacilityForm(),
      code: ' CAST-9 ',
      issuer_bank_id: 'bank',
      ceiling_amount: '100000',
    });

    expect(payload).toMatchObject({
      code: 'CAST-9',
      ceiling_amount: '100000',
      valid_from: null,
      is_active: true,
    });
  });

  it('sends the called amount only for an escussion', () => {
    const value = { event_date: '2026-12-02', called_amount: '1000', notes: '' };

    expect(transitionPayloadOf('release', value)).toEqual({
      event_date: '2026-12-02',
      called_amount: null,
      notes: null,
    });
    expect(transitionPayloadOf('call', value).called_amount).toBe('1000');
  });
});

describe('reference rate rows', () => {
  it('skips the rows without a date or a number and keeps the category only for the TEGM', () => {
    const rows = rateInputsOf([
      {
        benchmark: 'saron',
        category: 'loan',
        fixing_date: '2026-11-30',
        rate_percent: '0,45',
        source: ' SNB ',
      },
      {
        benchmark: 'tegm_it',
        category: 'mortgage',
        fixing_date: '2026-10-01',
        rate_percent: '7.2',
        source: '',
      },
      {
        benchmark: 'euribor_3m',
        category: 'loan',
        fixing_date: '',
        rate_percent: '2.1',
        source: '',
      },
      {
        benchmark: 'euribor_6m',
        category: 'loan',
        fixing_date: '2026-11-30',
        rate_percent: 'abc',
        source: '',
      },
      {
        benchmark: 'euribor_6m',
        category: 'loan',
        fixing_date: '2026-11-30',
        rate_percent: '',
        source: '',
      },
    ]);

    expect(rows).toEqual([
      {
        benchmark: 'saron',
        category: null,
        fixing_date: '2026-11-30',
        rate_percent: '0.45',
        source: 'SNB',
      },
      {
        benchmark: 'tegm_it',
        category: 'mortgage',
        fixing_date: '2026-10-01',
        rate_percent: '7.2',
        source: null,
      },
    ]);
  });
});
