import { SplitPreviewRequest, SplitPreviewResult } from '@core';

/**
 * Pure helpers of the split payment (art. 17-ter DPR 633/72) of the invoice form. The amounts the API sends are
 * decimal strings: they are summed in whole cents, never as floats. The API stays the authority on whether the split
 * payment applies; these helpers only build its request, read its answer and decide what the form sends.
 */

export type PaAmount = string | number | null | undefined;

/** Whole cents of a decimal amount (`"1234.5"` is 123450); anything that is not a number counts as zero. */
export function toCents(amount: PaAmount): number {
  if (amount === null || amount === undefined || amount === '') {
    return 0;
  }
  const value = typeof amount === 'number' ? amount : Number(String(amount).trim());
  return Number.isFinite(value) ? Math.round(value * 100) : 0;
}

/** Decimal string with two decimals of a number of cents. */
export function fromCents(cents: number): string {
  const sign = cents < 0 ? '-' : '';
  const absolute = Math.abs(Math.round(cents));
  const whole = Math.trunc(absolute / 100);
  const fraction = String(absolute % 100).padStart(2, '0');
  return `${sign}${whole}.${fraction}`;
}

/** Net payable: the document total, less the VAT paid by the administration (split payment) and the withholding tax. */
export function computeNetPayable(
  totalGross: PaAmount,
  splitPaymentVat: PaAmount,
  withholding: PaAmount,
): string {
  return fromCents(toCents(totalGross) - toCents(splitPaymentVat) - toCents(withholding));
}

/** Amounts of the tax preview the split payment request is built from. */
export interface SplitPreviewTotals {
  gross: PaAmount;
  vat: PaAmount;
  withholding?: PaAmount;
}

export interface SplitPreviewInput {
  contactId: string | null;
  reverseCharge: boolean;
  withholdingEnabled: boolean;
  totals: SplitPreviewTotals | null;
  taxRates: number[];
}

/** Body of `POST /public-administration/split-payment/preview`, or null while there is nothing to preview. */
export function buildSplitPreviewRequest(input: SplitPreviewInput): SplitPreviewRequest | null {
  if (!input.contactId || !input.totals || input.taxRates.length === 0) {
    return null;
  }
  const gross = toCents(input.totals.gross);
  if (gross <= 0) {
    return null;
  }
  return {
    contact_id: input.contactId,
    reverse_charge: input.reverseCharge,
    withholding_tax_enabled: input.withholdingEnabled,
    total_gross: fromCents(gross),
    total_tax: fromCents(toCents(input.totals.vat)),
    withholding_amount: fromCents(toCents(input.totals.withholding)),
    items: input.taxRates.map((tax_rate) => ({ tax_rate })),
  };
}

/** A row of the amounts summary card: the dictionary key of its label and its amount. */
export interface SplitSummaryRow {
  key: string;
  amount: string;
  emphasis: boolean;
}

/** Rows of the summary card; the withholding row only shows when there is one. */
export function splitSummaryRows(result: SplitPreviewResult): SplitSummaryRow[] {
  const rows: SplitSummaryRow[] = [
    { key: 'PA.UI.invoice.summary_total', amount: result.total_gross, emphasis: false },
    { key: 'PA.UI.invoice.summary_split_vat', amount: result.split_payment_vat, emphasis: false },
  ];
  if (toCents(result.withholding_amount) !== 0) {
    rows.push({
      key: 'PA.UI.invoice.summary_withholding',
      amount: result.withholding_amount,
      emphasis: false,
    });
  }
  rows.push({
    key: 'PA.UI.invoice.summary_net_payable',
    amount: result.net_payable,
    emphasis: true,
  });
  return rows;
}

export interface SplitChoice {
  /** The customer of the invoice is a public administration. */
  publicAdministration: boolean;
  /** The user changed the split payment toggle (a value the form set itself does not count). */
  userChose: boolean;
  /** Current value of the toggle. */
  value: boolean;
}

/**
 * The `split_payment` to send. The API switches the split payment on for a public administration only when the
 * field is missing, so a value the user did not choose is left out: a default `false` would turn it off.
 */
export function splitPaymentToSend(choice: SplitChoice): boolean | undefined {
  if (choice.publicAdministration && !choice.userChose) {
    return undefined;
  }
  return choice.value;
}

/** Turning the split payment off for a public administration needs the reason of the exemption. */
export function splitExemptionRequired(choice: SplitChoice): boolean {
  return choice.publicAdministration && choice.userChose && !choice.value;
}

/** FatturaPA format of the invoice: FPA12 for a public administration, FPR12 for a private party. */
export function invoiceFormat(publicAdministration: boolean): 'FPA12' | 'FPR12' {
  return publicAdministration ? 'FPA12' : 'FPR12';
}
