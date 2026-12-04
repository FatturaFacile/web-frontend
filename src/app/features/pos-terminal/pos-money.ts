import { PosCartLine, PosPriceList, PosProduct } from './pos-terminal.models';

/**
 * Decimal-safe money arithmetic of the POS: every amount is an integer number of cents, quantities are integers of
 * 1/10000 and rates are integers of 1/100 percent. Products go through `BigInt`, so no floating point error can
 * creep into a total. The rounding is half away from zero, like the server.
 */

const TEN = 10n;

/** A decimal as plain text without an exponent. */
function plainDecimal(value: number): string {
  return Number.isFinite(value) ? value.toFixed(8) : '0';
}

/** Parses a decimal (string or number) into an integer of `10^-scale`, rounding half away from zero. */
export function toScaled(value: string | number | null | undefined, scale: number): number {
  if (value === null || value === undefined || value === '') {
    return 0;
  }

  let text = (typeof value === 'number' ? plainDecimal(value) : value).trim().replace(',', '.');
  const negative = text.startsWith('-');
  if (negative || text.startsWith('+')) {
    text = text.slice(1);
  }

  const [integerPart = '', fractionPart = ''] = text.split('.');
  if (!/^\d*$/.test(integerPart) || !/^\d*$/.test(fractionPart)) {
    return 0;
  }

  const fraction = fractionPart.padEnd(scale + 1, '0');
  let scaled =
    BigInt(integerPart || '0') * TEN ** BigInt(scale) + BigInt(fraction.slice(0, scale) || '0');
  if (fraction.charCodeAt(scale) >= 53) {
    scaled += 1n;
  }

  return Number(negative ? -scaled : scaled);
}

export const toCents = (value: string | number | null | undefined): number => toScaled(value, 2);

/** Cents as a decimal string with 2 decimals (`1250` -> `"12.50"`). */
export function centsToDecimal(cents: number): string {
  const negative = cents < 0;
  const absolute = Math.abs(Math.round(cents));
  const text = `${Math.floor(absolute / 100)}.${String(absolute % 100).padStart(2, '0')}`;
  return negative && absolute !== 0 ? `-${text}` : text;
}

/** A quantity of 1/10000 units as a decimal string without trailing zeros (`15000` -> `"1.5"`). */
export function quantityToDecimal(units: number): string {
  const negative = units < 0;
  const absolute = Math.abs(Math.round(units));
  const whole = Math.floor(absolute / 10000);
  const fraction = String(absolute % 10000)
    .padStart(4, '0')
    .replace(/0+$/, '');
  const text = fraction === '' ? String(whole) : `${whole}.${fraction}`;
  return negative && absolute !== 0 ? `-${text}` : text;
}

/** Divides `numerator / divisor` rounding half away from zero (both as `BigInt`). */
function divideRounded(numerator: bigint, divisor: bigint): number {
  const negative = numerator < 0n;
  const absolute = negative ? -numerator : numerator;
  const quotient = (absolute * 2n + divisor) / (divisor * 2n);
  return Number(negative ? -quotient : quotient);
}

/** `quantity * unit price * (1 - discount%)` rounded to cents. */
export function lineNetCents(
  quantity: string,
  unitPriceNet: string,
  discountPercent: string,
): number {
  const units = BigInt(toScaled(quantity, 4));
  const price = BigInt(toScaled(unitPriceNet, 4));
  const discount = Math.min(10000, Math.max(0, toScaled(discountPercent, 2)));
  return divideRounded(units * price * BigInt(10000 - discount), 10n ** 10n);
}

/** VAT of a net amount for a rate in percent, rounded to cents. */
export function vatCents(netCents: number, ratePercent: string): number {
  return divideRounded(BigInt(netCents) * BigInt(toScaled(ratePercent, 2)), 10000n);
}

/** Rounds a cash amount to the nearest 0.05 (Swiss cash rounding), half away from zero. */
export function roundCashCents(cents: number): number {
  const negative = cents < 0;
  const rounded = Math.floor((Math.abs(cents) + 2.5) / 5) * 5;
  return negative ? -rounded : rounded;
}

export interface PosLineAmounts {
  net_cents: number;
  vat_cents: number;
  gross_cents: number;
}

export function computeLine(
  line: Pick<PosCartLine, 'quantity' | 'unit_price_net' | 'discount_percent' | 'vat_rate'>,
): PosLineAmounts {
  const net = lineNetCents(line.quantity, line.unit_price_net, line.discount_percent);
  const vat = vatCents(net, line.vat_rate);
  return { net_cents: net, vat_cents: vat, gross_cents: net + vat };
}

export interface PosVatBucket {
  rate: string;
  net_cents: number;
  vat_cents: number;
  gross_cents: number;
}

export interface PosCartTotals {
  subtotal_net_cents: number;
  total_vat_cents: number;
  total_gross_cents: number;
  vat_breakdown: PosVatBucket[];
  /** Number of units (sum of the quantities, in 1/10000). */
  quantity_units: number;
  /** Gross total rounded to 0.05 when the cash rounding applies, else equal to `total_gross_cents`. */
  payable_cents: number;
  rounding_cents: number;
}

/** Totals of the cart; `cashRounding` is true for the Swiss jurisdiction (0.05 CHF). */
export function computeTotals(
  lines: readonly Pick<
    PosCartLine,
    'quantity' | 'unit_price_net' | 'discount_percent' | 'vat_rate'
  >[],
  cashRounding: boolean,
): PosCartTotals {
  const buckets = new Map<string, PosVatBucket>();
  let net = 0;
  let vat = 0;
  let units = 0;

  for (const line of lines) {
    const amounts = computeLine(line);
    net += amounts.net_cents;
    vat += amounts.vat_cents;
    units += toScaled(line.quantity, 4);

    const rate = centsToDecimal(toScaled(line.vat_rate, 2));
    const bucket = buckets.get(rate) ?? { rate, net_cents: 0, vat_cents: 0, gross_cents: 0 };
    bucket.net_cents += amounts.net_cents;
    bucket.vat_cents += amounts.vat_cents;
    bucket.gross_cents += amounts.gross_cents;
    buckets.set(rate, bucket);
  }

  const gross = net + vat;
  const payable = cashRounding ? roundCashCents(gross) : gross;

  return {
    subtotal_net_cents: net,
    total_vat_cents: vat,
    total_gross_cents: gross,
    vat_breakdown: [...buckets.values()].sort((a, b) => toScaled(a.rate, 2) - toScaled(b.rate, 2)),
    quantity_units: units,
    payable_cents: payable,
    rounding_cents: payable - gross,
  };
}

/**
 * Unit price of a product for a quantity: the tier of the price list with the highest `min_quantity` that the
 * quantity reaches, else the base price of the product.
 */
export function resolveUnitPrice(
  product: Pick<PosProduct, 'id' | 'unit_price_net'>,
  quantity: string,
  priceList: PosPriceList | null | undefined,
): string {
  const units = toScaled(quantity, 4);
  let best: { min: number; price: string } | null = null;

  for (const item of priceList?.items ?? []) {
    if (item.product_id !== product.id) {
      continue;
    }
    const min = toScaled(item.min_quantity, 4);
    if (min <= units && (best === null || min > best.min)) {
      best = { min, price: item.price };
    }
  }

  return best?.price ?? product.unit_price_net;
}
