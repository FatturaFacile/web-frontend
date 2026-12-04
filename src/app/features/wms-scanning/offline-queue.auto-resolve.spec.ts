import { describe, expect, it } from 'vitest';
import { WsSubmitResult } from '@core';
import { countAutoResolved, tallyResults } from './offline-queue.util';

const result = (uuid: string, overrides: Partial<WsSubmitResult> = {}): WsSubmitResult => ({
  client_event_uuid: uuid,
  sequence_number: 1,
  status: 'processed',
  already_processed: false,
  result: null,
  conflict: null,
  ...overrides,
});

const auto = (policy: 'server_wins' | 'last_write_wins' | 'merge_quantities') => ({
  policy,
  note: 'closed by the policy',
  conflict_code: 'wrong_bin',
});

describe('offline conflict policies in the push answers', () => {
  it('counts the events a policy closed, applied again or dropped', () => {
    expect(
      countAutoResolved([
        result('a'),
        result('b', { status: 'discarded', auto_resolution: auto('server_wins') }),
        result('c', { status: 'resolved', auto_resolution: auto('last_write_wins') }),
        result('d', { status: 'resolved', auto_resolution: auto('merge_quantities') }),
        result('e', { status: 'conflict', conflict: { code: 'wrong_bin', message: 'x' } }),
        result('f', { auto_resolution: null }),
      ]),
    ).toBe(3);
  });

  it('does not count a resend of an event that was closed by a policy', () => {
    expect(
      countAutoResolved([
        result('a', {
          status: 'discarded',
          already_processed: true,
          auto_resolution: auto('server_wins'),
        }),
      ]),
    ).toBe(0);
  });

  it('never shows a policy-closed event as a conflict for the supervisor', () => {
    const answers = [
      result('a', { status: 'discarded', auto_resolution: auto('server_wins') }),
      result('b', { status: 'conflict', conflict: { code: 'wrong_bin', message: 'x' } }),
    ];

    expect(tallyResults(answers)).toEqual({ processed: 1, duplicates: 0, conflicts: 1 });
  });
});
