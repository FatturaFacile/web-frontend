import { describe, expect, it } from 'vitest';
import {
  blankDeviceForm,
  closureStatusColor,
  deviceFormErrors,
  deviceFormOf,
  devicePayloadOf,
  deviceStatusColor,
  formatDelta,
  formatUidMwst,
  fromCents,
  isFinalTerminalStatus,
  isValidLotteryCode,
  isValidTaxId,
  isValidUidMwst,
  normalizeLotteryCode,
  originalReferenceOf,
  roundToFiveRappen,
  swissRounding,
  terminalStatusColor,
  toCents,
  transmissionStatusColor,
} from './fiscal-printers.util';
import { italianDevice, receipt, swissDevice } from './fiscal-printers.testing';

describe('Swiss 5-Rappen rounding', () => {
  it.each([
    [1000, 1000],
    [1001, 1000],
    [1002, 1000],
    [1003, 1005],
    [1004, 1005],
    [1007, 1005],
    [1008, 1010],
    [0, 0],
    [-1003, -1005],
  ])('rounds %i cents to %i', (cents, expected) => {
    expect(roundToFiveRappen(cents)).toBe(expected);
  });

  it('rounds the cash portion only and keeps the electronic amount exact', () => {
    const result = swissRounding(toCents('22.23'), toCents('10.03'));

    expect(result.roundedCashCents).toBe(1005);
    expect(result.deltaCents).toBe(2);
    expect(result.electronicCents).toBe(1220);
    expect(formatDelta(result.deltaCents)).toBe('+0.02');
  });

  it('shows a negative adjustment and clamps the cash to the total', () => {
    expect(formatDelta(swissRounding(1002, 1002).deltaCents)).toBe('-0.02');
    expect(swissRounding(500, 900).cashCents).toBe(500);
    expect(fromCents(1005)).toBe('10.05');
  });
});

describe('lottery code', () => {
  it('upper-cases a scanned code and drops what is not alphanumeric', () => {
    expect(normalizeLotteryCode('ab12-cd34 xx')).toBe('AB12CD34');
  });

  it('accepts exactly eight uppercase alphanumeric characters', () => {
    expect(isValidLotteryCode('AB12CD34')).toBe(true);
    expect(isValidLotteryCode('AB12CD3')).toBe(false);
    expect(isValidLotteryCode('ab12cd34')).toBe(false);
    expect(isValidLotteryCode('AB12CD34X')).toBe(false);
  });
});

describe('tax identifiers', () => {
  it('accepts a codice fiscale and a partita IVA', () => {
    expect(isValidTaxId('RSSMRA80A01H501U')).toBe(true);
    expect(isValidTaxId('12345678901')).toBe(true);
    expect(isValidTaxId('12345')).toBe(false);
  });

  it('validates the UID check digit with the mod-11 weights', () => {
    expect(isValidUidMwst('CHE-116.268.023 MWST')).toBe(true);
    expect(isValidUidMwst('CHE-116.268.023')).toBe(true);
    expect(isValidUidMwst('CHE-116.268.024 MWST')).toBe(false);
    expect(isValidUidMwst('XYZ-116.268.023')).toBe(false);
  });

  it('formats the digits typed so far', () => {
    expect(formatUidMwst('116268023')).toBe('CHE-116.268.023 MWST');
    expect(formatUidMwst('1162')).toBe('CHE-116.2');
    expect(formatUidMwst('')).toBe('');
  });
});

describe('device form', () => {
  it('converts a device to the form and back to the payload of its country', () => {
    const payload = devicePayloadOf(deviceFormOf(italianDevice()));

    expect(payload.matricola_rt).toBe('99IEC000123');
    expect(payload.uid_mwst).toBeNull();
    expect(payload.vat_department_mapping['N4']).toBe(8);
    expect(payload.driver_config).toBeNull();
  });

  it('keeps the UID and drops the Italian fields for a Swiss device', () => {
    const payload = devicePayloadOf(deviceFormOf(swissDevice()));

    expect(payload.uid_mwst).toBe('CHE-116.268.023 MWST');
    expect(payload.matricola_rt).toBeNull();
    expect(payload.vat_department_mapping).toEqual({});
    expect(payload.payment_terminal_config?.provider).toBe('TwintQr');
  });

  it('sends the cloud credentials only when typed', () => {
    const form = { ...blankDeviceForm('IT'), ade_client_id: 'client', ade_client_secret: 'secret' };

    expect(devicePayloadOf(form).driver_config).toEqual({
      ade_client_id: 'client',
      ade_client_secret: 'secret',
    });
  });

  it('reports what blocks the save', () => {
    const errors = deviceFormErrors(blankDeviceForm('IT'));

    expect(errors).toContain('FISCAL_PRINTERS.ERR.name_required');
    expect(errors).toContain('FISCAL_PRINTERS.ERR.address_required');
    expect(errors).toContain('FISCAL_PRINTERS.ERR.matricola_required');
    expect(deviceFormErrors(blankDeviceForm('CH'))).toContain('FISCAL_PRINTERS.ERR.uid_invalid');
    expect(deviceFormErrors(deviceFormOf(italianDevice()))).toEqual([]);
    expect(deviceFormErrors(deviceFormOf(swissDevice()))).toEqual([]);
  });

  it('refuses a mapping with a repeated department', () => {
    const form = deviceFormOf(italianDevice());
    form.mapping = { ...form.mapping, '10': 1 };

    expect(deviceFormErrors(form)).toContain('FISCAL_PRINTERS.ERR.mapping_invalid');
  });

  it('asks for the terminal host or id of a card provider', () => {
    const form = { ...deviceFormOf(italianDevice()), terminal_provider: 'SixEp2' };

    expect(deviceFormErrors(form)).toContain('FISCAL_PRINTERS.ERR.terminal_incomplete');
    expect(deviceFormErrors({ ...form, terminal_host: '10.0.0.9' })).toEqual([]);
  });
});

describe('references and colours', () => {
  it('pre-fills the reference of the original receipt', () => {
    expect(originalReferenceOf(receipt(), italianDevice())).toEqual({
      matricola: '99IEC000123',
      date: '2027-01-18',
      zNumber: '12',
      receiptNumber: '34',
    });
  });

  it('maps statuses to colours', () => {
    expect(deviceStatusColor('Online')).toBe('green');
    expect(deviceStatusColor('ZClosureRequired')).toBe('gold');
    expect(deviceStatusColor('Error')).toBe('red');
    expect(closureStatusColor('Accepted')).toBe('green');
    expect(closureStatusColor('Rejected')).toBe('red');
    expect(transmissionStatusColor('Simulated')).toBe('purple');
    expect(terminalStatusColor('Declined')).toBe('red');
    expect(terminalStatusColor('AwaitingCustomer')).toBe('processing');
  });

  it('knows the final terminal statuses', () => {
    expect(isFinalTerminalStatus('Approved')).toBe(true);
    expect(isFinalTerminalStatus('Timeout')).toBe(true);
    expect(isFinalTerminalStatus('Initiated')).toBe(false);
    expect(isFinalTerminalStatus('AwaitingCustomer')).toBe(false);
  });
});
