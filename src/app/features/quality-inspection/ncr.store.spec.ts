import { HttpErrorResponse } from '@angular/common/http';
import { TestBed } from '@angular/core/testing';
import { of, throwError } from 'rxjs';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { QiNcr, QualityInspectionApiService } from '@core';
import { NcrStore } from './ncr.store';

const envelope = <T>(data: T) => of({ success: true, message: '', data });
const ncr = (id: string, status: QiNcr['status'], extra: Partial<QiNcr> = {}) =>
  ({ id, status, number: id, title: id, ...extra }) as QiNcr;

describe('NcrStore', () => {
  const api = {
    listNcrs: vi.fn(),
    getNcr: vi.fn(),
    createNcr: vi.fn(),
    updateNcr: vi.fn(),
    dispositionNcr: vi.fn(),
    closeNcr: vi.fn(),
    createEightD: vi.fn(),
  };
  let store: InstanceType<typeof NcrStore>;

  beforeEach(() => {
    Object.values(api).forEach((mock) => mock.mockReset());
    api.listNcrs.mockReturnValue(
      envelope([ncr('a', 'open'), ncr('b', 'dispositioned'), ncr('c', 'closed'), ncr('d', 'open')]),
    );
    TestBed.configureTestingModule({
      providers: [NcrStore, { provide: QualityInspectionApiService, useValue: api }],
    });
    store = TestBed.inject(NcrStore);
  });

  it('puts the NCRs in the columns of the board by status', async () => {
    await store.load();

    expect(store.columns().open.map((item) => item.id)).toEqual(['a', 'd']);
    expect(store.columns().dispositioned).toHaveLength(1);
    expect(store.columns().closed).toHaveLength(1);
  });

  it('opens the card at once and refreshes it from the API', async () => {
    await store.load();
    api.getNcr.mockReturnValue(envelope(ncr('a', 'open', { description: 'fresh' })));

    await store.open('a');

    expect(store.selected()?.description).toBe('fresh');
    store.close();
    expect(store.selected()).toBeNull();
  });

  it('moves the card to the next column after the disposition and keeps the drawer on the new state', async () => {
    await store.load();
    api.dispositionNcr.mockReturnValue(
      envelope(
        ncr('a', 'dispositioned', {
          disposition: 'scrap',
          documents: { rework_order_id: null, scrap_writeoff_id: 'w1', supplier_return_id: null },
        }),
      ),
    );

    const outcome = await store.disposition('a', { disposition: 'scrap' });

    expect(outcome.ok).toBe(true);
    expect(api.dispositionNcr).toHaveBeenCalledWith('a', { disposition: 'scrap' });
    expect(store.columns().open.map((item) => item.id)).toEqual(['d']);
    expect(store.columns().dispositioned.map((item) => item.id)).toEqual(['a', 'b']);
    expect(store.selected()?.documents.scrap_writeoff_id).toBe('w1');
  });

  it('answers the concession rule: use as is needs notes', async () => {
    api.dispositionNcr.mockReturnValue(
      throwError(
        () =>
          new HttpErrorResponse({
            status: 422,
            error: {
              code: 'concession_notes_required',
              error_key: 'QI.ERR.concession_notes_required',
            },
          }),
      ),
    );

    const outcome = await store.disposition('a', { disposition: 'use_as_is' });

    expect(outcome.errorKey).toBe('QI.ERR.concession_notes_required');
    expect(store.saving()).toBe(false);
  });

  it('saves the COPQ costs and closes the NCR', async () => {
    await store.load();
    api.updateNcr.mockReturnValue(
      envelope(ncr('b', 'dispositioned', { copq: { total: 50 } as QiNcr['copq'] })),
    );
    api.closeNcr.mockReturnValue(envelope(ncr('b', 'closed')));

    await store.update('b', { scrap_cost: 50 });
    expect(api.updateNcr).toHaveBeenCalledWith('b', { scrap_cost: 50 });
    expect(store.selected()?.copq.total).toBe(50);

    await store.closeNcr('b');
    expect(store.columns().closed.map((item) => item.id)).toContain('b');
  });

  it('adds a new NCR on top of its column', async () => {
    await store.load();
    api.createNcr.mockReturnValue(envelope(ncr('n', 'open')));

    const outcome = await store.create({
      title: 'Crack',
      source_type: 'internal_production',
      severity: 'major',
      quantity: 3,
    });

    expect(outcome.ok).toBe(true);
    expect(store.columns().open[0].id).toBe('n');
  });

  it('starts an 8D for the NCR and answers its id', async () => {
    api.createEightD.mockReturnValue(envelope({ id: 'e1' }));
    api.getNcr.mockReturnValue(
      envelope(
        ncr('a', 'open', {
          eight_d: [{ id: 'e1', number: '8D-1', status: 'open', current_discipline: 'd1' }],
        }),
      ),
    );

    const outcome = await store.startEightD(ncr('a', 'open'), 'NCR a');

    expect(api.createEightD).toHaveBeenCalledWith({ title: 'NCR a', ncr_ids: ['a'] });
    expect(outcome.eightDId).toBe('e1');
    expect(store.selected()?.eight_d).toHaveLength(1);
  });
});
