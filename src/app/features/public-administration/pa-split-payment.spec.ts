import { SplitPreviewResult } from '@core';
import { describe, expect, it } from 'vitest';
import {
  buildSplitPreviewRequest,
  computeNetPayable,
  fromCents,
  invoiceFormat,
  splitExemptionRequired,
  splitPaymentToSend,
  splitSummaryRows,
  toCents,
} from './pa-split-payment';

describe('split payment helpers', () => {
  it('sums decimal strings in whole cents', () => {
    expect(toCents('0.1')).toBe(10);
    expect(toCents('1234.56')).toBe(123456);
    expect(toCents(null)).toBe(0);
    expect(toCents('abc')).toBe(0);
    expect(fromCents(123456)).toBe('1234.56');
    expect(fromCents(-5)).toBe('-0.05');
    expect(toCents('0.1') + toCents('0.2')).toBe(30);
  });

  it('subtracts the split VAT and the withholding from the total', () => {
    expect(computeNetPayable('1220.00', '220.00', '0')).toBe('1000.00');
    expect(computeNetPayable('1220.00', '220.00', '200.00')).toBe('800.00');
    expect(computeNetPayable('100.10', null, undefined)).toBe('100.10');
  });

  it('builds the preview request from the tax preview, or none without a customer or an amount', () => {
    const input = {
      contactId: 'c1',
      reverseCharge: false,
      withholdingEnabled: true,
      totals: { gross: '1220.00', vat: '220', withholding: '200' },
      taxRates: [22, 22],
    };

    expect(buildSplitPreviewRequest(input)).toEqual({
      contact_id: 'c1',
      reverse_charge: false,
      withholding_tax_enabled: true,
      total_gross: '1220.00',
      total_tax: '220.00',
      withholding_amount: '200.00',
      items: [{ tax_rate: 22 }, { tax_rate: 22 }],
    });
    expect(buildSplitPreviewRequest({ ...input, contactId: null })).toBeNull();
    expect(buildSplitPreviewRequest({ ...input, totals: null })).toBeNull();
    expect(buildSplitPreviewRequest({ ...input, taxRates: [] })).toBeNull();
    expect(buildSplitPreviewRequest({ ...input, totals: { gross: '0', vat: '0' } })).toBeNull();
  });

  const result: SplitPreviewResult = {
    public_administration: true,
    applies: true,
    reason: null,
    reason_label: null,
    total_gross: '1220.00',
    split_payment_vat: '220.00',
    withholding_amount: '0.00',
    net_payable: '1000.00',
  };

  it('lists the summary rows with dictionary keys and hides an empty withholding', () => {
    const rows = splitSummaryRows(result);

    expect(rows.map((row) => row.key)).toEqual([
      'PA.UI.invoice.summary_total',
      'PA.UI.invoice.summary_split_vat',
      'PA.UI.invoice.summary_net_payable',
    ]);
    expect(rows.at(-1)).toMatchObject({ amount: '1000.00', emphasis: true });

    const withWithholding = splitSummaryRows({
      ...result,
      withholding_amount: '200.00',
      net_payable: '800.00',
    });
    expect(withWithholding.map((row) => row.key)).toContain('PA.UI.invoice.summary_withholding');
  });

  it('leaves the split payment out for a public administration unless the user chose it', () => {
    expect(
      splitPaymentToSend({ publicAdministration: true, userChose: false, value: true }),
    ).toBeUndefined();
    expect(
      splitPaymentToSend({ publicAdministration: true, userChose: false, value: false }),
    ).toBeUndefined();
    expect(splitPaymentToSend({ publicAdministration: true, userChose: true, value: false })).toBe(
      false,
    );
    expect(splitPaymentToSend({ publicAdministration: true, userChose: true, value: true })).toBe(
      true,
    );
    expect(
      splitPaymentToSend({ publicAdministration: false, userChose: false, value: false }),
    ).toBe(false);
  });

  it('requires the exemption reason only when the user turns the split payment off for a public administration', () => {
    expect(
      splitExemptionRequired({ publicAdministration: true, userChose: true, value: false }),
    ).toBe(true);
    expect(
      splitExemptionRequired({ publicAdministration: true, userChose: false, value: false }),
    ).toBe(false);
    expect(
      splitExemptionRequired({ publicAdministration: true, userChose: true, value: true }),
    ).toBe(false);
    expect(
      splitExemptionRequired({ publicAdministration: false, userChose: true, value: false }),
    ).toBe(false);
  });

  it('names the FatturaPA format', () => {
    expect(invoiceFormat(true)).toBe('FPA12');
    expect(invoiceFormat(false)).toBe('FPR12');
  });
});
