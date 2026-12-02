import { HttpErrorResponse } from '@angular/common/http';
import { describe, expect, it } from 'vitest';
import {
  alertRoute,
  attempt,
  attemptPlain,
  colorOf,
  disciplineStepIndex,
  isNcrOpen,
  isUuid,
  ncrStepIndex,
  numberOrNull,
  qmcEnumLabelKeys,
  qmcErrorText,
  qmcLabel,
  QMC_ENUM_VALUES,
  splitList,
  textOrNull,
  upsert,
  uuidOrNull,
  workOrderActions,
} from './qmc.util';

describe('qmc util', () => {
  it('builds the dictionary key of an enumeration label', () => {
    expect(qmcLabel('WO_KIND', 'breakdown')).toBe('QMC.V.WO_KIND.breakdown');
    expect(qmcLabel('NCR_STATUS', null)).toBe('QMC.V.NCR_STATUS.');
  });

  it('lists a label key per value of every enumeration', () => {
    const keys = qmcEnumLabelKeys();
    const expected = Object.values(QMC_ENUM_VALUES).reduce(
      (total, values) => total + values.length,
      0,
    );

    expect(keys).toHaveLength(expected);
    expect(new Set(keys).size).toBe(keys.length);
    expect(keys).toContain('QMC.V.CALIBRATION_STATUS.out_of_service');
    expect(keys).toContain('QMC.V.WO_STATUS.waiting_parts');
  });

  it('converts form values for the API', () => {
    expect(numberOrNull('')).toBeNull();
    expect(numberOrNull(null)).toBeNull();
    expect(numberOrNull('4.5')).toBe(4.5);
    expect(numberOrNull('abc')).toBeNull();
    expect(numberOrNull(0)).toBe(0);
    expect(textOrNull('  ')).toBeNull();
    expect(textOrNull(' x ')).toBe('x');
    expect(isUuid('11111111-1111-4111-8111-111111111111')).toBe(true);
    expect(isUuid('nope')).toBe(false);
    expect(uuidOrNull(' 11111111-1111-4111-8111-111111111111 ')).toBe(
      '11111111-1111-4111-8111-111111111111',
    );
    expect(uuidOrNull('nope')).toBeNull();
    expect(splitList('a, b;\n c,,')).toEqual(['a', 'b', 'c']);
  });

  it('replaces an item by id or puts the new one first', () => {
    const items = [
      { id: 'a', v: 1 },
      { id: 'b', v: 2 },
    ];

    expect(upsert(items, { id: 'b', v: 9 })).toEqual([
      { id: 'a', v: 1 },
      { id: 'b', v: 9 },
    ]);
    expect(upsert(items, { id: 'c', v: 3 })[0]).toEqual({ id: 'c', v: 3 });
  });

  it('reads the workflow position of an NCR and of an 8D', () => {
    expect(ncrStepIndex('draft')).toBe(0);
    expect(ncrStepIndex('verification')).toBe(5);
    expect(ncrStepIndex('cancelled')).toBe(-1);
    expect(isNcrOpen('closed')).toBe(false);
    expect(isNcrOpen('open')).toBe(true);
    expect(disciplineStepIndex(4)).toBe(3);
    expect(disciplineStepIndex(0)).toBe(0);
    expect(disciplineStepIndex(12)).toBe(7);
  });

  it('offers the actions each work order status allows', () => {
    expect(workOrderActions('scheduled')).toMatchObject({
      start: true,
      complete: false,
      cancel: true,
      tasks: false,
    });
    expect(workOrderActions('in_progress')).toMatchObject({
      start: false,
      waitParts: true,
      complete: true,
      tasks: true,
    });
    expect(workOrderActions('waiting_parts')).toMatchObject({ start: true, complete: true });
    expect(workOrderActions('completed')).toMatchObject({
      verify: true,
      cancel: false,
      edit: false,
    });
    expect(workOrderActions('verified')).toMatchObject({ verify: false, cancel: false });
  });

  it('routes an alert to the screen of its record', () => {
    expect(alertRoute({ type: 'calibration_overdue' })).toBe('/qmc/instruments');
    expect(alertRoute({ type: 'breakdown_open' })).toBe('/qmc/work-orders');
    expect(alertRoute({ type: 'eight_d_overdue' })).toBe('/qmc/eight-d');
    expect(alertRoute({ type: 'capa_overdue' })).toBe('/qmc/ncrs');
    expect(alertRoute({ type: 'condition_critical' })).toBe('/qmc/plans');
  });

  it('falls back to the default colour', () => {
    expect(colorOf({ a: 'red' }, 'a')).toBe('red');
    expect(colorOf({ a: 'red' }, 'b')).toBe('default');
    expect(colorOf({ a: 'red' }, null)).toBe('default');
  });

  it('takes the most specific message of a failed call', () => {
    const failure = (error: unknown, status = 422) => new HttpErrorResponse({ status, error });

    expect(
      qmcErrorText(
        failure({ errors: { x: ['Field error'] }, detail: 'Detail', message: 'Message' }),
      ),
    ).toBe('Field error');
    expect(qmcErrorText(failure({ detail: 'Detail', message: 'Message' }))).toBe('Detail');
    expect(qmcErrorText(failure({ message: 'Message' }))).toBe('Message');
    expect(qmcErrorText(failure({ title: 'Title' }))).toBe('Title');
    expect(qmcErrorText(failure('plain text'))).toBeNull();
    expect(qmcErrorText(new Error('x'))).toBeNull();
  });

  it('turns a call into an outcome', async () => {
    const ok = await attempt(() => Promise.resolve({ data: { id: 1 }, message: 'Done' }));
    const bad = await attempt(() =>
      Promise.reject(new HttpErrorResponse({ status: 422, error: { message: 'No' } })),
    );
    const plain = await attemptPlain(() => Promise.resolve(5));

    expect(ok).toEqual({ ok: true, data: { id: 1 }, message: 'Done', error: null });
    expect(bad).toEqual({ ok: false, data: null, message: null, error: 'No' });
    expect(plain).toEqual({ ok: true, data: 5, message: null, error: null });
  });
});
