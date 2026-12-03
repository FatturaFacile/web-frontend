import { HttpErrorResponse } from '@angular/common/http';
import { TestBed } from '@angular/core/testing';
import { of, throwError } from 'rxjs';
import { describe, expect, it, vi } from 'vitest';
import { IotAndonApiService, IotBoard } from '@core';
import { IotStore } from './iot-andon.store';

const board = (awaiting = 0): IotBoard => ({
  generated_at: '2026-12-03T10:00:00Z',
  summary: {
    RUNNING_PRODUCTION: 1,
    SETUP: 0,
    IDLE_STARVED: 0,
    UNPLANNED_BREAKDOWN: 0,
    PLANNED_MAINTENANCE: 0,
    OFFLINE: 0,
    total: 1,
    awaiting_reason: awaiting,
  },
  machines: [],
});

function setup(api: Partial<Record<keyof IotAndonApiService, unknown>>) {
  TestBed.configureTestingModule({
    providers: [IotStore, { provide: IotAndonApiService, useValue: api }],
  });
  return TestBed.inject(IotStore);
}

describe('IotStore', () => {
  it('loads the board silently on refresh', async () => {
    const getBoard = vi.fn(() => of({ success: true, message: '', data: board() }));
    const store = setup({ getBoard });

    await store.loadBoard();
    await store.loadBoard(true);

    expect(getBoard).toHaveBeenCalledTimes(2);
    expect(store.board()?.summary.total).toBe(1);
    expect(store.boardLoading()).toBe(false);
  });

  it('loads the dictionary and lookups once', async () => {
    const getDictionary = vi.fn(() => of({ success: true, message: '', data: { compliance_profile: 'IT' } }));
    const getLookups = vi.fn(() => of({ success: true, message: '', data: { work_centers: [] } }));
    const store = setup({ getDictionary, getLookups });

    await store.loadReferences();
    await store.loadReferences();

    expect(getDictionary).toHaveBeenCalledTimes(1);
    expect(store.dictionary()?.compliance_profile).toBe('IT');
  });

  it('assigns a stop reason and refreshes the board', async () => {
    const assignStopReason = vi.fn(() => of({ success: true, message: '', data: {} }));
    const getBoard = vi.fn(() => of({ success: true, message: '', data: board() }));
    const store = setup({ assignStopReason, getBoard });

    const outcome = await store.assignReason('stop-1', 'TOOL_CHANGE');

    expect(outcome.ok).toBe(true);
    expect(assignStopReason).toHaveBeenCalledWith('stop-1', 'TOOL_CHANGE', null);
    expect(getBoard).toHaveBeenCalledTimes(1);
  });

  it('keeps the dispatch acknowledgment for the drawer', async () => {
    const dispatch = { id: 'd1', dispatch_status: 'ACKNOWLEDGED', protocol_used: 'OPC_UA' };
    const dispatchRecipe = vi.fn(() => of({ success: true, message: '', data: dispatch }));
    const getBoard = vi.fn(() => of({ success: true, message: '', data: board() }));
    const store = setup({ dispatchRecipe, getBoard });

    const outcome = await store.dispatchRecipe('g1', {
      work_order_id: 'w1',
      part_program_code: 'P100',
      target_quantity: 10,
      recipe_parameters: { feed: '200' },
    });

    expect(outcome.ok).toBe(true);
    expect(store.lastDispatch()?.dispatch_status).toBe('ACKNOWLEDGED');
    store.clearDispatch();
    expect(store.lastDispatch()).toBeNull();
  });

  it('reports a failed write with the translated error key', async () => {
    const assignStopReason = vi.fn(() =>
      throwError(() => new HttpErrorResponse({ status: 404, error: { code: 'stop_event_not_found' } })),
    );
    const store = setup({ assignStopReason });

    const outcome = await store.assignReason('missing', 'OTHER');

    expect(outcome.ok).toBe(false);
    expect(outcome.errorKey).toBe('iot.error.stop_event_not_found');
    expect(store.error()).toBe('iot.error.stop_event_not_found');
    expect(store.saving()).toBe(false);
  });

  it('pages and filters the gateways', async () => {
    const listGateways = vi.fn(() =>
      of({ success: true, message: '', data: [{ id: 'g1' }], meta: { current_page: 1, per_page: 20, total: 1, last_page: 1 } }),
    );
    const store = setup({ listGateways });

    await store.setGatewayFilters({ search: 'press' });

    expect(listGateways).toHaveBeenCalledWith({ search: 'press', page: 1, per_page: 20 });
    expect(store.gatewayTotal()).toBe(1);
    expect(store.gateways()).toHaveLength(1);
  });
});
