import { HttpErrorResponse } from '@angular/common/http';
import { describe, expect, it } from 'vitest';
import { BpEffect } from '@core';
import {
  actionsFor,
  addDays,
  blankToNull,
  canMoveTo,
  directionOf,
  errorKey,
  exceeds,
  failureOf,
  isBill,
  isCheck,
  kindsFor,
  listStatusColor,
  listTypesFor,
  progressColor,
  recoveryColor,
  stampColor,
  statusColor,
  sumAmounts,
  todayParam,
} from './bills-portfolio.util';

function effect(overrides: Partial<BpEffect>): BpEffect {
  return {
    id: 'e1',
    protocol_number: 'EF-1',
    effect_type: 'PAGHERO',
    direction: 'ATTIVO',
    status: 'IN_PORTAFOGLIO',
    allowed_transitions: [],
    effect_number: '1',
    issue_date: '2028-01-01',
    due_date: '2028-03-01',
    amount: '1000.00',
    currency: 'EUR',
    current_list_id: null,
    ...overrides,
  } as BpEffect;
}

describe('bills portfolio util', () => {
  it('builds the translation key of an error code', () => {
    expect(errorKey('castelletto_exceeded')).toBe('portfolio.error.castelletto_exceeded');
    expect(errorKey(null)).toBe('portfolio.error.generic');
  });

  it('reads the code and the field errors of a problem', async () => {
    const outcome = await failureOf(
      new HttpErrorResponse({
        status: 422,
        error: { code: 'illegal_transition', detail: 'No', errors: { amount: ['Too high'] } },
      }),
    );

    expect(outcome.ok).toBe(false);
    expect(outcome.errorKey).toBe('portfolio.error.illegal_transition');
    expect(outcome.detail).toBe('Too high');
    expect(outcome.errors).toEqual({ amount: ['Too high'] });
  });

  it('falls back to the generic error when the answer is not a problem', async () => {
    const outcome = await failureOf(new Error('network'));

    expect(outcome.errorKey).toBe('portfolio.error.generic');
  });

  it('sums decimal amounts without float drift and compares them in cents', () => {
    expect(sumAmounts(['0.10', '0.20', 0.3, null, undefined])).toBe('0.60');
    expect(sumAmounts([])).toBe('0.00');
    expect(exceeds('10.01', '10.00')).toBe(true);
    expect(exceeds('10.00', '10.00')).toBe(false);
  });

  it('moves dates by days across month ends and leap years', () => {
    expect(addDays('2028-02-28', 1)).toBe('2028-02-29');
    expect(addDays('2028-12-31', 1)).toBe('2029-01-01');
    expect(todayParam(new Date(2028, 0, 5))).toBe('2028-01-05');
  });

  it('turns blank text into null', () => {
    expect(blankToNull('  ')).toBeNull();
    expect(blankToNull(' x ')).toBe('x');
    expect(blankToNull(undefined)).toBeNull();
  });

  it('tells checks from bills and the direction of the instrument', () => {
    expect(isCheck('ASSEGNO_BANCARIO')).toBe(true);
    expect(isCheck('ASSEGNO_CIRCOLARE')).toBe(true);
    expect(isBill('PAGHERO')).toBe(true);
    expect(isBill('TRATTA_ACCETTATA')).toBe(true);
    expect(directionOf('CAMBIALE_PASSIVA')).toBe('PASSIVO');
    expect(directionOf('PAGHERO')).toBe('ATTIVO');
  });

  it('colours statuses, stamp duty, lists, recovery and the castelletto light', () => {
    expect(statusColor('INCASSATO')).toBe('green');
    expect(statusColor('PROTESTATO')).toBe('volcano');
    expect(stampColor('REGOLARE')).toBe('green');
    expect(stampColor('INSUFFICIENTE')).toBe('red');
    expect(stampColor('NON_DOVUTO')).toBe('default');
    expect(listStatusColor('CHIUSA')).toBe('green');
    expect(recoveryColor('IN_RECUPERO_LEGALE')).toBe('volcano');
    expect(progressColor('RED')).toBe('#f5222d');
  });

  it('follows the transitions the API allows', () => {
    const vault = effect({
      allowed_transitions: ['GIRATO_A_FORNITORE', 'PRESENTATO_ALLO_SCONTO', 'INCASSATO'],
    });

    expect(canMoveTo(vault, 'GIRATO_A_FORNITORE')).toBe(true);
    expect(canMoveTo(vault, 'INSOLUTO')).toBe(false);
  });

  it('offers the discount list to a bill in the vault and the deposit list to a check', () => {
    const bill = effect({
      allowed_transitions: [
        'PRESENTATO_ALLO_SCONTO',
        'PRESENTATO_AL_SBF',
        'PRESENTATO_AL_DOPO_INCASSO',
      ],
    });
    const check = effect({
      effect_type: 'ASSEGNO_BANCARIO',
      allowed_transitions: ['VERSATO_IN_BANCA', 'PRESENTATO_AL_SBF'],
    });

    expect(listTypesFor(bill)).toEqual([
      'DISTINTA_SCONTO',
      'DISTINTA_SBF',
      'DISTINTA_DOPO_INCASSO',
    ]);
    expect(listTypesFor(check)).toEqual(['DISTINTA_SBF', 'DISTINTA_VERSAMENTO_ASSEGNI']);
  });

  it('lists the actions of an effect by its allowed moves', () => {
    const vault = effect({ allowed_transitions: ['GIRATO_A_FORNITORE', 'RINNOVATO', 'INCASSATO'] });
    const atBank = effect({
      status: 'PRESENTATO_ALLO_SCONTO',
      current_list_id: 'l1',
      allowed_transitions: ['INCASSATO', 'RICHIAMATO', 'INSOLUTO', 'PROTESTATO'],
    });
    const check = effect({ effect_type: 'ASSEGNO_BANCARIO', allowed_transitions: ['INCASSATO'] });

    expect(actionsFor(vault)).toEqual(['details', 'scans', 'print', 'endorse', 'renew', 'settle']);
    expect(actionsFor(atBank)).toEqual(['details', 'scans', 'print', 'return']);
    expect(actionsFor(check)).not.toContain('print');
  });

  it('lets an unpaid or protested effect be collected again', () => {
    const unpaid = effect({
      status: 'INSOLUTO',
      allowed_transitions: ['PROTESTATO', 'INCASSATO', 'RINNOVATO'],
    });

    expect(actionsFor(unpaid)).toContain('settle');
    expect(kindsFor(unpaid)).toEqual(['PROTESTATO']);
  });

  it('knows the kinds of case an effect can open', () => {
    const atBank = effect({
      allowed_transitions: ['INCASSATO', 'RICHIAMATO', 'INSOLUTO', 'PROTESTATO'],
    });

    expect(kindsFor(atBank)).toEqual(['RICHIAMO', 'INSOLUTO', 'PROTESTATO']);
    expect(kindsFor(effect({ allowed_transitions: ['INCASSATO'] }))).toEqual([]);
  });
});
