import { HttpErrorResponse } from '@angular/common/http';
import { TestBed } from '@angular/core/testing';
import { of, throwError } from 'rxjs';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { QmcApiService, QmcEightD, QmcWorkOrder } from '@core';
import { QmcEightDStore, QmcWorkOrdersStore } from './qmc.stores';

const workOrder = (patch: Partial<QmcWorkOrder> = {}): QmcWorkOrder =>
  ({
    id: 'wo-1',
    work_order_number: 'WO-1',
    kind: 'breakdown',
    status: 'scheduled',
    priority: 'high',
    tasks: [],
    parts: [],
    ...patch,
  }) as unknown as QmcWorkOrder;

const report = (patch: Partial<QmcEightD> = {}): QmcEightD =>
  ({
    id: 'd-1',
    number: '8D-1',
    title: 'Leak',
    current_discipline: 1,
    status: 'open',
    actions: [],
    ...patch,
  }) as unknown as QmcEightD;

const meta = { current_page: 1, per_page: 25, total: 1, last_page: 1 };

describe('QmcWorkOrdersStore', () => {
  const api = {
    listWorkOrders: vi.fn(),
    getWorkOrderBoard: vi.fn(),
    getWorkOrder: vi.fn(),
    startWorkOrder: vi.fn(),
    toggleWorkOrderTask: vi.fn(),
    completeWorkOrder: vi.fn(),
  };

  beforeEach(() => {
    vi.clearAllMocks();
    api.listWorkOrders.mockReturnValue(of({ items: [workOrder()], meta }));
    api.getWorkOrderBoard.mockReturnValue(of({ scheduled: [workOrder()], in_progress: [] }));
    TestBed.configureTestingModule({
      providers: [QmcWorkOrdersStore, { provide: QmcApiService, useValue: api }],
    });
  });

  it('loads the table page with the filters', async () => {
    const store = TestBed.inject(QmcWorkOrdersStore);

    await store.applyFilters({ priority: 'high' });

    expect(api.listWorkOrders).toHaveBeenCalledWith(
      expect.objectContaining({ priority: 'high', page: 1, per_page: 25 }),
    );
    expect(store.items()).toHaveLength(1);
    expect(store.meta()?.total).toBe(1);
    expect(store.loading()).toBe(false);
  });

  it('goes back to page one on a filter and keeps the page when the page itself changes', async () => {
    const store = TestBed.inject(QmcWorkOrdersStore);

    await store.applyFilters({ page: 3 });
    expect(store.filters().page).toBe(3);

    await store.applyFilters({ status: 'scheduled' });
    expect(store.filters().page).toBe(1);
  });

  it('reads the board grouped by status without the paging', async () => {
    const store = TestBed.inject(QmcWorkOrdersStore);

    await store.setView('board');

    const sent = api.getWorkOrderBoard.mock.calls[0][0] as Record<string, unknown>;
    expect(sent['page']).toBeNull();
    expect(sent['per_page']).toBeNull();
    expect(Object.keys(store.board())).toEqual(['scheduled', 'in_progress']);
  });

  it('keeps the refusal of a failed read', async () => {
    api.listWorkOrders.mockReturnValue(
      throwError(
        () => new HttpErrorResponse({ status: 500, error: { message: 'Down for maintenance' } }),
      ),
    );
    const store = TestBed.inject(QmcWorkOrdersStore);

    await store.load();

    expect(store.error()).toBe('Down for maintenance');
    expect(store.loading()).toBe(false);
  });

  it('replaces the open work order with the answer of a write and reads the lists again', async () => {
    api.startWorkOrder.mockReturnValue(
      of({ data: workOrder({ status: 'in_progress' }), message: 'Started' }),
    );
    const store = TestBed.inject(QmcWorkOrdersStore);
    store.select(workOrder());

    const outcome = await store.start('wo-1', true);

    expect(api.startWorkOrder).toHaveBeenCalledWith('wo-1', true);
    expect(outcome.ok).toBe(true);
    expect(outcome.message).toBe('Started');
    expect(store.selected()?.status).toBe('in_progress');
    expect(api.listWorkOrders).toHaveBeenCalled();
    expect(store.saving()).toBe(false);
  });

  it('returns the refusal of the API on a failed write and leaves the work order as it was', async () => {
    api.completeWorkOrder.mockReturnValue(
      throwError(
        () =>
          new HttpErrorResponse({
            status: 422,
            error: { errors: { tasks: ['Required tasks are pending'] } },
          }),
      ),
    );
    const store = TestBed.inject(QmcWorkOrdersStore);
    store.select(workOrder({ status: 'in_progress' }));

    const outcome = await store.complete('wo-1', {});

    expect(outcome.ok).toBe(false);
    expect(outcome.error).toBe('Required tasks are pending');
    expect(store.selected()?.status).toBe('in_progress');
    expect(store.saving()).toBe(false);
  });
});

describe('QmcEightDStore', () => {
  const api = {
    listEightD: vi.fn(),
    getEightD: vi.fn(),
    createEightD: vi.fn(),
    saveEightDDiscipline: vi.fn(),
    advanceEightD: vi.fn(),
    addEightDAction: vi.fn(),
    closeEightD: vi.fn(),
  };

  beforeEach(() => {
    vi.clearAllMocks();
    api.listEightD.mockReturnValue(of({ items: [report()], meta }));
    api.getEightD.mockReturnValue(of(report({ current_discipline: 2 })));
    TestBed.configureTestingModule({
      providers: [QmcEightDStore, { provide: QmcApiService, useValue: api }],
    });
  });

  it('loads the list and opens a report', async () => {
    const store = TestBed.inject(QmcEightDStore);

    await store.loadList();
    const outcome = await store.open('d-1');

    expect(store.items()).toHaveLength(1);
    expect(outcome.ok).toBe(true);
    expect(store.report()?.current_discipline).toBe(2);
    expect(store.reportLoading()).toBe(false);
  });

  it('keeps the loaded actions when the answer of a discipline save carries none', async () => {
    const action = { id: 'a-1', title: 'Fix' };
    api.getEightD.mockReturnValue(of(report({ actions: [action] as never })));
    api.saveEightDDiscipline.mockReturnValue(
      of({ data: { ...report(), actions: undefined, d5_notes: 'Notes' }, message: 'Saved' }),
    );
    const store = TestBed.inject(QmcEightDStore);
    await store.open('d-1');

    const outcome = await store.saveDiscipline('d-1', 5, { notes: 'Notes' });

    expect(api.saveEightDDiscipline).toHaveBeenCalledWith('d-1', 5, { notes: 'Notes' });
    expect(outcome.message).toBe('Saved');
    expect(store.report()?.d5_notes).toBe('Notes');
    expect(store.report()?.actions).toEqual([action]);
  });

  it('reads the report again after advancing and after an action is added', async () => {
    api.advanceEightD.mockReturnValue(
      of({ data: report({ current_discipline: 2 }), message: 'Advanced' }),
    );
    api.addEightDAction.mockReturnValue(of({ data: { id: 'a-2' }, message: 'Saved' }));
    const store = TestBed.inject(QmcEightDStore);

    await store.advance('d-1');
    await store.addAction('d-1', { discipline: 5, type: 'corrective', title: 'Fix' });

    expect(api.getEightD).toHaveBeenCalledTimes(2);
    expect(store.saving()).toBe(false);
  });

  it('answers the backend message when a discipline is refused', async () => {
    api.advanceEightD.mockReturnValue(
      throwError(
        () =>
          new HttpErrorResponse({
            status: 422,
            error: { errors: { discipline: ['D2 is incomplete'] } },
          }),
      ),
    );
    const store = TestBed.inject(QmcEightDStore);

    const outcome = await store.advance('d-1');

    expect(outcome.ok).toBe(false);
    expect(outcome.error).toBe('D2 is incomplete');
  });

  it('reloads the list after a report is opened from an NCR', async () => {
    api.createEightD.mockReturnValue(of({ data: report({ id: 'd-2' }), message: 'Opened' }));
    const store = TestBed.inject(QmcEightDStore);

    await store.create({ title: 'New', origin: 'audit' });

    expect(api.listEightD).toHaveBeenCalled();
    expect(store.report()?.id).toBe('d-2');
  });
});
