import { describe, expect, it } from 'vitest';
import { restoreState } from './restore-state';

describe('restoreState', () => {
  const defaults = {
    text: 'a',
    flag: false,
    count: 1,
    list: [1],
    map: {} as Record<string, string>,
    rate: null as number | null,
  };

  it('takes the stored values of the right kind', () => {
    const payload = { text: 'b', flag: true, count: 2, list: [], map: { x: 'y' }, rate: 8.1 };

    expect(restoreState(defaults, payload)).toEqual(payload);
  });

  it('keeps the default of a value of another kind and ignores unknown names', () => {
    const payload = { text: 1, flag: 'yes', count: null, list: {}, map: [], rate: 'x', other: 1 };

    expect(restoreState(defaults, payload)).toEqual(defaults);
  });
});
