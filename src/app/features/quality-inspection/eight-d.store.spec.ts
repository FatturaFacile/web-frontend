import { HttpErrorResponse } from '@angular/common/http';
import { TestBed } from '@angular/core/testing';
import { of, throwError } from 'rxjs';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { QiEightD, QualityInspectionApiService } from '@core';
import { EightDStore } from './eight-d.store';

const envelope = <T>(data: T) => of({ success: true, message: '', data });
const eightD = (
  id: string,
  discipline: QiEightD['current_discipline'],
  extra: Partial<QiEightD> = {},
) =>
  ({
    id,
    number: id,
    current_discipline: discipline,
    status: 'open',
    actions: [],
    ncrs: [],
    ...extra,
  }) as QiEightD;

describe('EightDStore', () => {
  const api = {
    listEightD: vi.fn(),
    getEightD: vi.fn(),
    createEightD: vi.fn(),
    updateEightD: vi.fn(),
    linkEightDNcr: vi.fn(),
    addEightDAction: vi.fn(),
    updateEightDAction: vi.fn(),
    removeEightDAction: vi.fn(),
    advanceEightD: vi.fn(),
    verifyEightD: vi.fn(),
    listNcrs: vi.fn(),
  };
  let store: InstanceType<typeof EightDStore>;

  beforeEach(() => {
    Object.values(api).forEach((mock) => mock.mockReset());
    api.listEightD.mockReturnValue(
      envelope([eightD('a', 'd1'), eightD('b', 'd4'), eightD('c', 'd4')]),
    );
    TestBed.configureTestingModule({
      providers: [EightDStore, { provide: QualityInspectionApiService, useValue: api }],
    });
    store = TestBed.inject(EightDStore);
  });

  it('puts the investigations in the column of their discipline', async () => {
    await store.load();

    expect(store.columns().d1.map((item) => item.id)).toEqual(['a']);
    expect(store.columns().d4).toHaveLength(2);
    expect(store.columns().d8).toHaveLength(0);
  });

  it('creates an investigation from NCRs and answers its id', async () => {
    api.createEightD.mockReturnValue(envelope(eightD('n', 'd1')));

    const outcome = await store.create({ title: 'Crack', ncr_ids: ['x'], lead_owner_id: null });

    expect(outcome.ok).toBe(true);
    expect(outcome.id).toBe('n');
    expect(api.createEightD).toHaveBeenCalledWith({
      title: 'Crack',
      ncr_ids: ['x'],
      lead_owner_id: null,
    });
  });

  it('opens one investigation and keeps the answer of every write as the current one', async () => {
    api.getEightD.mockReturnValue(envelope(eightD('b', 'd4')));
    await store.load();
    await store.open('b');
    expect(store.current()?.id).toBe('b');

    api.addEightDAction.mockReturnValue(
      envelope(
        eightD('b', 'd4', {
          actions: [
            {
              id: 't1',
              kind: 'corrective',
              description: 'Fix',
              assignee_id: null,
              due_date: null,
              status: 'open',
              completed_at: null,
              is_overdue: false,
            },
          ],
        }),
      ),
    );
    const outcome = await store.addAction('b', {
      kind: 'corrective',
      description: 'Fix',
      assignee_id: null,
      due_date: null,
    });

    expect(outcome.ok).toBe(true);
    expect(store.current()?.actions).toHaveLength(1);
    expect(store.items().find((item) => item.id === 'b')?.actions).toHaveLength(1);
  });

  it('updates and removes tasks through the API', async () => {
    api.updateEightDAction.mockReturnValue(envelope(eightD('b', 'd4')));
    api.removeEightDAction.mockReturnValue(envelope(eightD('b', 'd4')));

    await store.updateAction('b', 't1', { status: 'completed' });
    await store.removeAction('b', 't1');

    expect(api.updateEightDAction).toHaveBeenCalledWith('b', 't1', { status: 'completed' });
    expect(api.removeEightDAction).toHaveBeenCalledWith('b', 't1');
  });

  it('advances one discipline and moves the card to the next column', async () => {
    await store.load();
    api.advanceEightD.mockReturnValue(envelope(eightD('a', 'd2')));

    const outcome = await store.advance('a');

    expect(outcome.ok).toBe(true);
    expect(store.columns().d1).toHaveLength(0);
    expect(store.columns().d2.map((item) => item.id)).toEqual(['a']);
  });

  it('answers an incomplete discipline with QI.ERR.discipline_incomplete', async () => {
    api.advanceEightD.mockReturnValue(
      throwError(
        () =>
          new HttpErrorResponse({
            status: 422,
            error: { code: 'discipline_incomplete', error_key: 'QI.ERR.discipline_incomplete' },
          }),
      ),
    );

    const outcome = await store.advance('a');

    expect(outcome.ok).toBe(false);
    expect(outcome.errorKey).toBe('QI.ERR.discipline_incomplete');
    expect(store.saving()).toBe(false);
  });

  it('closes the investigation on an effective verification and returns it to D4 otherwise', async () => {
    api.verifyEightD.mockReturnValue(
      envelope(eightD('a', 'd8', { status: 'closed', verification_outcome: 'effective' })),
    );
    await store.verify('a', { outcome: 'effective', notes: 'ok' });
    expect(api.verifyEightD).toHaveBeenLastCalledWith('a', { outcome: 'effective', notes: 'ok' });
    expect(store.current()?.status).toBe('closed');

    api.verifyEightD.mockReturnValue(
      envelope(eightD('a', 'd4', { verification_outcome: 'not_effective' })),
    );
    await store.verify('a', { outcome: 'not_effective' });
    expect(store.current()?.current_discipline).toBe('d4');
  });

  it('lists the NCRs that can still be linked: the open and the dispositioned ones', async () => {
    api.listNcrs.mockImplementation((filters: { status: string }) =>
      envelope([{ id: filters.status, status: filters.status }]),
    );

    await store.loadLinkableNcrs();

    expect(store.linkableNcrs().map((ncr) => ncr.id)).toEqual(['open', 'dispositioned']);
  });
});
