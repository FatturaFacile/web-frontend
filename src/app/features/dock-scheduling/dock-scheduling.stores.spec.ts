import { HttpErrorResponse } from '@angular/common/http';
import { TestBed } from '@angular/core/testing';
import { DockSchedulingApiService } from '@core';
import { of, throwError } from 'rxjs';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import {
  DockConfigStore,
  DockDwellStore,
  DockLookupsStore,
  DockSchedulerStore,
  YardBoardStore,
  YardDisplayStore,
} from './dock-scheduling.stores';
import {
  appointment,
  board,
  card,
  certificate,
  dock,
  dwellRecord,
  lookups,
  pageMeta,
  wrap,
} from './dock-scheduling.testing';

const availability = {
  date: '2026-06-10',
  duration_minutes: 45,
  docks: [
    {
      dock: { id: '1', code: 'D-1', name: 'Dock 1', dock_type: 'hydraulic_ramp' as const },
      open_windows: [
        { start: '2026-06-10T07:00:00+02:00', end: '2026-06-10T12:00:00+02:00' },
        { start: '2026-06-10T13:00:00+02:00', end: '2026-06-10T18:00:00+02:00' },
      ],
      slots: [{ start: '2026-06-10T07:00:00+02:00', end: '2026-06-10T07:45:00+02:00' }],
      bookings: [],
    },
  ],
};

describe('dock scheduling stores', () => {
  const api = {
    getLookups: vi.fn(),
    listDocks: vi.fn(),
    saveDock: vi.fn(),
    deleteDock: vi.fn(),
    getSlotEstimate: vi.fn(),
    getAvailability: vi.fn(),
    listAppointments: vi.fn(),
    createAppointment: vi.fn(),
    rescheduleAppointment: vi.fn(),
    cancelAppointment: vi.fn(),
    createBookingLink: vi.fn(),
    getYardBoard: vi.fn(),
    callToDock: vi.fn(),
    startOperations: vi.fn(),
    completeOperations: vi.fn(),
    gateExit: vi.fn(),
    getYardDisplay: vi.fn(),
    listDwellRecords: vi.fn(),
    getDwellKpis: vi.fn(),
    getCertificate: vi.fn(),
  };

  beforeEach(() => {
    vi.resetAllMocks();
    TestBed.configureTestingModule({
      providers: [
        { provide: DockSchedulingApiService, useValue: api },
        DockLookupsStore,
        DockSchedulerStore,
        DockConfigStore,
        YardBoardStore,
        YardDisplayStore,
        DockDwellStore,
      ],
    });
  });

  describe('DockLookupsStore', () => {
    it('exposes the grace period, the thresholds and the warehouses', async () => {
      api.getLookups.mockReturnValue(of(wrap(lookups())));
      const store = TestBed.inject(DockLookupsStore);

      await store.load();

      expect(store.gracePeriod()).toBe(90);
      expect(store.thresholds()).toEqual({ warning: 60, critical: 85 });
      expect(store.warehouses()).toEqual([{ id: 'w1', name: 'Milano' }]);
    });

    it('keeps the default thresholds and records the refusal when loading fails', async () => {
      api.getLookups.mockReturnValue(
        throwError(() => new HttpErrorResponse({ status: 500, error: { message: 'Down' } })),
      );
      const store = TestBed.inject(DockLookupsStore);

      await store.load();

      expect(store.error()?.detail).toBe('Down');
      expect(store.thresholds()).toEqual({ warning: 60, critical: 85 });
    });
  });

  describe('DockSchedulerStore', () => {
    beforeEach(() => {
      api.listDocks.mockReturnValue(of(wrap([dock('1'), dock('2', { is_active: false })])));
      api.listAppointments.mockReturnValue(
        of(
          wrap(
            [
              appointment('a1'),
              appointment('a2', { status: 'cancelled' }),
              appointment('a3', {
                status: 'pending_carrier',
                scheduled_start_at: null,
                scheduled_end_at: null,
                loading_dock_id: null,
                dock: null,
              }),
            ],
            pageMeta,
          ),
        ),
      );
      api.getAvailability.mockReturnValue(of(wrap(availability)));
    });

    it('loads docks, appointments and the opening windows of the day', async () => {
      const store = TestBed.inject(DockSchedulerStore);
      await store.setDate('2026-06-10');

      expect(api.listAppointments).toHaveBeenCalledWith({
        date_from: '2026-06-10',
        date_to: '2026-06-10',
        per_page: 500,
      });
      expect(api.getAvailability).toHaveBeenCalledWith({
        date: '2026-06-10',
        warehouse_id: undefined,
      });
      expect(store.visibleDocks().map((entry) => entry.id)).toEqual(['1']);
      expect(store.range()).toEqual({ startMinute: 7 * 60, endMinute: 18 * 60 });
    });

    it('puts the bookings of each dock in its row and leaves out the cancelled ones', async () => {
      const store = TestBed.inject(DockSchedulerStore);
      await store.setDate('2026-06-10');

      expect(store.rows()).toHaveLength(1);
      expect(store.rows()[0].blocks.map((block) => block.appointment.id)).toEqual(['a1']);
      expect(store.rows()[0].blocks[0].geometry.left).toBeGreaterThan(0);
      expect(store.activeAppointments()).toHaveLength(2);
    });

    it('lists the appointments that wait for the carrier to pick a slot', async () => {
      const store = TestBed.inject(DockSchedulerStore);
      await store.setDate('2026-06-10');

      expect(store.unscheduled().map((entry) => entry.id)).toEqual(['a3']);
    });

    it('asks the whole week in the week view and shifts the date by 7 days', async () => {
      const store = TestBed.inject(DockSchedulerStore);
      await store.setDate('2026-06-10');
      await store.setView('week');

      expect(api.listAppointments).toHaveBeenLastCalledWith({
        date_from: '2026-06-08',
        date_to: '2026-06-14',
        per_page: 500,
      });
      expect(store.weekDays()).toHaveLength(7);
      expect(
        store.weekRows()[0].cells.find((cell) => cell.date === '2026-06-10')?.appointments,
      ).toHaveLength(1);

      await store.shift(1);
      expect(store.date()).toBe('2026-06-17');
    });

    it('filters the docks by warehouse', async () => {
      const store = TestBed.inject(DockSchedulerStore);
      await store.setWarehouse('w9');

      expect(api.listDocks).toHaveBeenCalledWith({ warehouse_id: 'w9', is_active: true });
      expect(store.visibleDocks()).toEqual([]);
    });

    it('adds a created appointment and returns the link of the carrier', async () => {
      const created = appointment('a9', {
        booking_link: { token: 't', path: '/public/dock-booking/t', expires_at: null },
      });
      api.createAppointment.mockReturnValue(of(wrap(created)));
      const store = TestBed.inject(DockSchedulerStore);

      const outcome = await store.create({
        reference_type: 'manual',
        pallet_count: 3,
        warehouse_id: 'w1',
      });

      expect(outcome.ok).toBe(true);
      expect(outcome.value?.booking_link?.path).toBe('/public/dock-booking/t');
      expect(store.appointments().map((entry) => entry.id)).toContain('a9');
    });

    it('reports the localised refusal when the slot was taken', async () => {
      api.rescheduleAppointment.mockReturnValue(
        throwError(
          () =>
            new HttpErrorResponse({
              status: 409,
              error: { code: 'slot_unavailable', message: 'Slot taken' },
            }),
        ),
      );
      const store = TestBed.inject(DockSchedulerStore);

      const outcome = await store.reschedule('a1', {
        scheduled_start_at: '2026-06-10T09:00:00+02:00',
      });

      expect(outcome.ok).toBe(false);
      expect(outcome.problem).toEqual({
        code: 'slot_unavailable',
        detail: 'Slot taken',
        fields: [],
      });
    });

    it('replaces a rescheduled and a cancelled appointment in place', async () => {
      api.rescheduleAppointment.mockReturnValue(
        of(
          wrap(
            appointment('a1', {
              scheduled_start_at: '2026-06-10T11:00:00+02:00',
              scheduled_end_at: '2026-06-10T12:00:00+02:00',
            }),
          ),
        ),
      );
      api.cancelAppointment.mockReturnValue(of(wrap(appointment('a1', { status: 'cancelled' }))));
      const store = TestBed.inject(DockSchedulerStore);
      await store.setDate('2026-06-10');

      await store.reschedule('a1', {
        loading_dock_id: '1',
        scheduled_start_at: '2026-06-10T11:00:00+02:00',
      });
      expect(store.appointments().find((entry) => entry.id === 'a1')?.scheduled_start_at).toBe(
        '2026-06-10T11:00:00+02:00',
      );

      await store.cancel('a1', 'no truck');
      expect(api.cancelAppointment).toHaveBeenCalledWith('a1', 'no truck');
      expect(store.activeAppointments().map((entry) => entry.id)).not.toContain('a1');
    });

    it('estimates the slot and looks up the availability without touching the grid', async () => {
      api.getSlotEstimate.mockReturnValue(
        of(
          wrap({
            duration_minutes: 45,
            base_minutes: 15,
            pallet_minutes: 20,
            parcel_minutes: 0,
            rounded_to_grid: true,
            grid_minutes: 15,
          }),
        ),
      );
      const store = TestBed.inject(DockSchedulerStore);

      const estimate = await store.estimate({ pallet_count: 10, loading_dock_id: undefined });
      expect(estimate.value?.duration_minutes).toBe(45);
      expect(api.getSlotEstimate).toHaveBeenCalledWith({ pallet_count: 10 });
    });
  });

  describe('DockConfigStore', () => {
    it('loads, saves and removes docks', async () => {
      api.listDocks.mockReturnValue(of(wrap([dock('1'), dock('2', { is_active: false })])));
      api.saveDock.mockReturnValue(of(wrap(dock('3'))));
      api.deleteDock.mockReturnValue(of(wrap(null)));
      const store = TestBed.inject(DockConfigStore);

      await store.load();
      expect(store.activeCount()).toBe(1);

      const saved = await store.save({ ...dock('3') }, null);
      expect(saved.ok).toBe(true);
      expect(store.docks().map((entry) => entry.id)).toContain('3');

      await store.remove('1');
      expect(store.docks().map((entry) => entry.id)).not.toContain('1');
    });

    it('returns the validation refusal of a dock', async () => {
      api.saveDock.mockReturnValue(
        throwError(
          () =>
            new HttpErrorResponse({
              status: 422,
              error: { message: 'Invalid', errors: { code: ['Code taken'] } },
            }),
        ),
      );
      const store = TestBed.inject(DockConfigStore);

      const outcome = await store.save(dock('1'), null);

      expect(outcome.problem?.fields).toEqual(['code']);
    });
  });

  describe('YardBoardStore', () => {
    it('splits the board into the four columns and counts the critical trucks', async () => {
      api.getYardBoard.mockReturnValue(
        of(wrap(board({ waiting: [card('w1', { severity: 'critical' }), card('w2')] }))),
      );
      const store = TestBed.inject(YardBoardStore);

      await store.load();

      expect(store.waiting()).toHaveLength(2);
      expect(store.atDock()).toHaveLength(1);
      expect(store.expected()).toHaveLength(1);
      expect(store.late()).toHaveLength(0);
      expect(store.criticalCount()).toBe(1);
      expect(store.gracePeriod()).toBe(90);
    });

    it('reloads the board after a gatehouse action and frees the busy flag', async () => {
      api.getYardBoard.mockReturnValue(of(wrap(board())));
      api.startOperations.mockReturnValue(of(wrap(card('a2', { status: 'loading_unloading' }))));
      const store = TestBed.inject(YardBoardStore);
      await store.load();

      const outcome = await store.startOperations('a2');

      expect(outcome.ok).toBe(true);
      expect(api.getYardBoard).toHaveBeenCalledTimes(2);
      expect(store.busyId()).toBeNull();
    });

    it('sends the dock and the channels of the call', async () => {
      api.getYardBoard.mockReturnValue(of(wrap(board())));
      api.callToDock.mockReturnValue(of(wrap(card('a1', { status: 'called_to_dock' }))));
      const store = TestBed.inject(YardBoardStore);

      await store.callToDock('a1', { dock_id: '1', channels: ['sms', 'display'] });

      expect(api.callToDock).toHaveBeenCalledWith('a1', {
        dock_id: '1',
        channels: ['sms', 'display'],
      });
    });

    it('keeps the board and reports the refusal of an action', async () => {
      api.getYardBoard.mockReturnValue(of(wrap(board())));
      api.gateExit.mockReturnValue(
        throwError(
          () =>
            new HttpErrorResponse({ status: 422, error: { message: 'Operations not completed' } }),
        ),
      );
      const store = TestBed.inject(YardBoardStore);
      await store.load();

      const outcome = await store.gateExit('a2');

      expect(outcome.ok).toBe(false);
      expect(outcome.problem?.detail).toBe('Operations not completed');
      expect(store.board()).not.toBeNull();
      expect(store.busyId()).toBeNull();
    });

    it('does not show the spinner again on a silent refresh', async () => {
      api.getYardBoard.mockReturnValue(of(wrap(board())));
      const store = TestBed.inject(YardBoardStore);

      await store.load(true);

      expect(store.loading()).toBe(false);
    });
  });

  describe('YardDisplayStore', () => {
    it('lists the most recent call first', async () => {
      api.getYardDisplay.mockReturnValue(
        of(
          wrap({
            updated_at: '2026-06-10T09:30:00+02:00',
            calls: [
              {
                appointment_id: 'a',
                tractor_plate: 'AA111AA',
                trailer_plate: null,
                dock_code: 'D-1',
                dock_name: 'Dock 1',
                called_at: '2026-06-10T09:00:00+02:00',
                status: 'called_to_dock' as const,
              },
              {
                appointment_id: 'b',
                tractor_plate: 'BB222BB',
                trailer_plate: null,
                dock_code: 'D-2',
                dock_name: 'Dock 2',
                called_at: '2026-06-10T09:20:00+02:00',
                status: 'called_to_dock' as const,
              },
            ],
          }),
        ),
      );
      const store = TestBed.inject(YardDisplayStore);

      await store.load();

      expect(store.calls().map((call) => call.appointment_id)).toEqual(['b', 'a']);
      expect(store.failed()).toBe(false);
    });

    it('flags a failed refresh and keeps the last calls', async () => {
      api.getYardDisplay.mockReturnValueOnce(of(wrap({ updated_at: 'x', calls: [] })));
      api.getYardDisplay.mockReturnValueOnce(
        throwError(() => new HttpErrorResponse({ status: 0 })),
      );
      const store = TestBed.inject(YardDisplayStore);

      await store.load();
      await store.load();

      expect(store.failed()).toBe(true);
      expect(store.display()).not.toBeNull();
    });
  });

  describe('DockDwellStore', () => {
    it('loads the records and the KPIs of the period and counts the broken chains', async () => {
      api.listDwellRecords.mockReturnValue(
        of(wrap([dwellRecord('a'), dwellRecord('b', { chain_valid: false })], pageMeta)),
      );
      api.getDwellKpis.mockReturnValue(
        of(
          wrap({
            total_records: 2,
            on_time_carrier_rate: 50,
            average_dwell_minutes: 70,
            breaches_over_grace: 1,
            demurrage_claims_rejected_late_arrival: 1,
            facility_delay_count: 0,
          }),
        ),
      );
      const store = TestBed.inject(DockDwellStore);

      await store.load({ date_from: '2026-06-01', date_to: '2026-06-30', carrier: 'Trans' });

      expect(api.listDwellRecords).toHaveBeenCalledWith({
        per_page: 25,
        date_from: '2026-06-01',
        date_to: '2026-06-30',
        carrier: 'Trans',
      });
      expect(api.getDwellKpis).toHaveBeenCalledWith({
        date_from: '2026-06-01',
        date_to: '2026-06-30',
      });
      expect(store.kpis()?.breaches_over_grace).toBe(1);
      expect(store.brokenChains()).toBe(1);
      expect(store.meta()?.total).toBe(2);
    });

    it('opens and closes the certificate of a visit', async () => {
      api.getCertificate.mockReturnValue(of(wrap(certificate())));
      const store = TestBed.inject(DockDwellStore);

      const outcome = await store.openCertificate('a');
      expect(outcome.ok).toBe(true);
      expect(store.certificate()?.certificate_number).toBe('DWL-2026-0001');

      store.closeCertificate();
      expect(store.certificate()).toBeNull();
    });

    it('reports a certificate that cannot be issued', async () => {
      api.getCertificate.mockReturnValue(
        throwError(() => new HttpErrorResponse({ status: 404, error: { message: 'Not found' } })),
      );
      const store = TestBed.inject(DockDwellStore);

      const outcome = await store.openCertificate('zzz');

      expect(outcome.ok).toBe(false);
      expect(outcome.problem?.detail).toBe('Not found');
    });
  });
});
