import { HttpErrorResponse } from '@angular/common/http';
import { describe, expect, it } from 'vitest';
import { DL_NOTA_COLUMNS, DlNotaColumn } from '@core';
import { nota, pfn } from './debt-leasing.fixtures';
import {
  alertKey,
  asNumber,
  blankToNull,
  compositionShares,
  defaultAmortizationMethod,
  defaultInterestType,
  errorKey,
  failureOf,
  findingKey,
  frequencyMonths,
  guaranteeStatusColor,
  installmentStatusColor,
  isFloating,
  isSaron,
  isSwissMortgage,
  jurisdictionOf,
  ladderBars,
  loanStatusColor,
  notaIntegrativaCsv,
  severityAlertType,
  utilizationStatus,
  violationKey,
} from './debt-leasing.util';

describe('debt and leasing util', () => {
  describe('errors', () => {
    it('picks the dictionary key of the code of the problem and falls back to the generic one', () => {
      expect(errorKey('loan_closed')).toBe('debtLeasing.error.loan_closed');
      expect(errorKey(undefined)).toBe('debtLeasing.error.generic');
      expect(violationKey('invalid_duration')).toBe('debtLeasing.violation.invalid_duration');
      expect(findingKey('usury_threshold_close')).toBe('debtLeasing.finding.usury_threshold_close');
      expect(alertKey('facility_exceeded')).toBe('debtLeasing.alert.facility_exceeded');
    });

    it('reads the code, the scalar context and the violations of an RFC 7807 refusal', () => {
      const outcome = failureOf(
        new HttpErrorResponse({
          status: 422,
          error: {
            code: 'loan_rules_violated',
            detail: 'The loan breaks the rules',
            context: {
              violations: ['invalid_duration', 'swiss_mortgage_requires_rank'],
              codes: 'invalid_duration, swiss_mortgage_requires_rank',
              nested: { skipped: true },
            },
          },
        }),
      );

      expect(outcome.ok).toBe(false);
      expect(outcome.errorKey).toBe('debtLeasing.error.loan_rules_violated');
      expect(outcome.violations).toEqual(['invalid_duration', 'swiss_mortgage_requires_rank']);
      expect(outcome.params).toEqual({ codes: 'invalid_duration, swiss_mortgage_requires_rank' });
    });

    it('takes the first field error of a validation failure as the detail', () => {
      const outcome = failureOf(
        new HttpErrorResponse({
          status: 422,
          error: { errors: { code: ['The code has already been taken.'] } },
        }),
      );

      expect(outcome.detail).toBe('The code has already been taken.');
      expect(outcome.errorKey).toBe('debtLeasing.error.generic');
      expect(failureOf(new Error('boom')).code).toBeNull();
    });
  });

  describe('loan type rules', () => {
    it('knows the jurisdiction, the index and the usual amortization of a loan type', () => {
      expect(jurisdictionOf('mortgage_it')).toBe('IT');
      expect(jurisdictionOf('swiss_saron_mortgage')).toBe('CH');
      expect(isSwissMortgage('swiss_fixed_rate_mortgage')).toBe(true);
      expect(isSwissMortgage('chirographic_loan')).toBe(false);
      expect(isSaron('floating_saron_compound')).toBe(true);
      expect(isFloating('floating_euribor_3m')).toBe(true);
      expect(isFloating('fixed')).toBe(false);
      expect(defaultInterestType('swiss_saron_mortgage')).toBe('floating_saron_compound');
      expect(defaultInterestType('mortgage_it')).toBe('fixed');
      expect(defaultAmortizationMethod('swiss_fixed_rate_mortgage')).toBe('swiss_direct_indirect');
      expect(defaultAmortizationMethod('mortgage_it')).toBe('french_constant_installment');
    });

    it('converts a frequency to months', () => {
      expect(['monthly', 'quarterly', 'semi_annual', 'annual'].map(frequencyMonths)).toEqual([
        1, 3, 6, 12,
      ]);
    });
  });

  describe('numbers', () => {
    it('reads decimal strings for display maths and treats blanks as zero', () => {
      expect(asNumber('1234.50')).toBe(1234.5);
      expect(asNumber(null)).toBe(0);
      expect(asNumber('')).toBe(0);
      expect(asNumber('abc')).toBe(0);
      expect(blankToNull('  ')).toBeNull();
      expect(blankToNull(' x ')).toBe('x');
    });
  });

  describe('charts', () => {
    it('scales the maturity ladder to the tallest bucket and keeps the bucket order', () => {
      const bars = ladderBars(pfn.maturity_ladder);

      expect(bars.map((bar) => bar.bucket)).toEqual([
        'up_to_12_months',
        'one_to_two_years',
        'two_to_five_years',
        'over_five_years',
      ]);
      expect(bars.map((bar) => bar.percent)).toEqual([50, 25, 100, 100]);
    });

    it('draws empty bars for a ladder without debt', () => {
      expect(ladderBars([]).every((bar) => bar.percent === 0 && bar.amount === '0.00')).toBe(true);
    });

    it('splits the debt between loans, mortgages and leasing in percent', () => {
      const shares = compositionShares(pfn.composition);

      expect(shares.map((share) => share.key)).toEqual(['loans', 'mortgages', 'leasing']);
      expect(shares.map((share) => share.percent)).toEqual([22.7, 68.2, 9.1]);
      expect(
        compositionShares({ loans: '0.00', mortgages: '0.00', leasing: '0.00' }).map(
          (s) => s.percent,
        ),
      ).toEqual([0, 0, 0]);
    });

    it('flags a facility that is nearly exhausted', () => {
      expect(utilizationStatus('40.00')).toBe('success');
      expect(utilizationStatus('80.00')).toBe('normal');
      expect(utilizationStatus('95.00')).toBe('exception');
      expect(utilizationStatus('120.00')).toBe('exception');
    });
  });

  describe('status colours', () => {
    it('maps every status to a colour', () => {
      expect(loanStatusColor('active')).toBe('green');
      expect(installmentStatusColor('overdue')).toBe('red');
      expect(guaranteeStatusColor('called_escussed')).toBe('red');
      expect(severityAlertType('critical')).toBe('error');
      expect(severityAlertType('warning')).toBe('warning');
      expect(severityAlertType('info')).toBe('info');
    });
  });

  describe('Nota Integrativa CSV', () => {
    const columns = Object.fromEntries(
      DL_NOTA_COLUMNS.map((column) => [column, `col:${column}`]),
    ) as Record<DlNotaColumn, string>;

    it('writes the translated headers, one line per contract and year, then the totals', () => {
      const csv = notaIntegrativaCsv(nota.contracts, nota.totals, {
        contract: 'Contract',
        fiscalYear: 'Year',
        total: 'Total',
        columns,
      });
      const lines = csv.split('\r\n');

      expect(lines).toHaveLength(1 + 2 + 2);
      expect(lines[0].startsWith('Contract,Year,col:implicit_asset_value,')).toBe(true);
      expect(lines[0].split(',')).toHaveLength(2 + DL_NOTA_COLUMNS.length);
      expect(lines[1].startsWith('LEA-1,2026,60000.00,')).toBe(true);
      expect(lines[3].startsWith('Total,2026,')).toBe(true);
    });

    it('quotes the cells that hold a separator', () => {
      const csv = notaIntegrativaCsv([{ contract_number: 'A,"B"', rows: [] }], [], {
        contract: 'C;1',
        fiscalYear: 'Y',
        total: 'T',
        columns,
      });

      expect(csv.split('\r\n')[0].startsWith('"C;1",Y,')).toBe(true);
    });
  });
});
