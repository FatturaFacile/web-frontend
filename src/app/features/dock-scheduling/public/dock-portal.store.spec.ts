import { HttpErrorResponse } from '@angular/common/http';
import { TestBed } from '@angular/core/testing';
import { DockSchedulingPublicApiService } from '@core';
import { of, throwError } from 'rxjs';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { accessPass, portalBooking, wrap } from '../dock-scheduling.testing';
import { DockPortalStore, failureKey, failureOf, groupSlots } from './dock-portal.store';

const details = {
  tractor_plate: 'AB123CD',
  driver_name: 'Luca',
  driver_phone: '333',
  driver_language: 'it' as const,
};

describe('portal helpers', () => {
  it('maps the HTTP status of a refusal to a failure with its own text', () => {
    expect(failureOf(new HttpErrorResponse({ status: 404 }))).toBe('not_found');
    expect(failureOf(new HttpErrorResponse({ status: 410 }))).toBe('expired');
    expect(failureOf(new HttpErrorResponse({ status: 409 }))).toBe('slot_unavailable');
    expect(failureOf(new HttpErrorResponse({ status: 500 }))).toBe('generic');
    expect(failureOf(new Error('offline'))).toBe('generic');
    expect(failureKey('expired')).toBe('DOCK_SCHEDULING.PORTAL.ERR.expired');
  });

  it('groups the slots by dock in the order of the API', () => {
    const groups = groupSlots(portalBooking().slots);

    expect(groups.map((group) => [group.dockCode, group.slots.length])).toEqual([
      ['D-1', 2],
      ['D-2', 1],
    ]);
  });
});

describe('DockPortalStore', () => {
  const api = { getBooking: vi.fn(), getPass: vi.fn(), confirmBooking: vi.fn() };

  beforeEach(() => {
    vi.resetAllMocks();
    TestBed.configureTestingModule({
      providers: [{ provide: DockSchedulingPublicApiService, useValue: api }, DockPortalStore],
    });
  });

  it('opens the link and lists the free slots grouped by dock', async () => {
    api.getBooking.mockReturnValue(of(wrap(portalBooking())));
    const store = TestBed.inject(DockPortalStore);

    await store.open('tok', 'it', '2026-06-10');

    expect(api.getBooking).toHaveBeenCalledWith('tok', 'it', '2026-06-10');
    expect(store.hasSlots()).toBe(true);
    expect(store.groups()).toHaveLength(2);
    expect(store.failure()).toBeNull();
    expect(store.pass()).toBeNull();
  });

  it('shows the pass at once when the carrier already confirmed', async () => {
    api.getBooking.mockReturnValue(of(wrap(portalBooking({ confirmed: true }))));
    api.getPass.mockReturnValue(of(wrap(accessPass())));
    const store = TestBed.inject(DockPortalStore);

    await store.open('tok', 'it');

    expect(api.getPass).toHaveBeenCalledWith('tok');
    expect(store.confirmed()).toBe(true);
    expect(store.pass()?.qr_access_code).toBe('QR-ABC');
  });

  it.each([
    [404, 'not_found'],
    [410, 'expired'],
  ])('flags a link answered with %s as %s', async (status, failure) => {
    api.getBooking.mockReturnValue(throwError(() => new HttpErrorResponse({ status })));
    const store = TestBed.inject(DockPortalStore);

    await store.open('tok', 'it');

    expect(store.failure()).toBe(failure);
    expect(store.usable()).toBe(false);
    expect(store.booking()).toBeNull();
  });

  it('reloads the slots of another day and drops the chosen slot', async () => {
    api.getBooking.mockReturnValue(of(wrap(portalBooking())));
    const store = TestBed.inject(DockPortalStore);
    await store.open('tok', 'it');
    store.select(portalBooking().slots[0]);

    await store.setDate('2026-06-11', 'it');

    expect(api.getBooking).toHaveBeenLastCalledWith('tok', 'it', '2026-06-11');
    expect(store.selected()).toBeNull();
  });

  it('books the chosen slot and keeps the pass', async () => {
    api.getBooking.mockReturnValue(of(wrap(portalBooking())));
    api.confirmBooking.mockReturnValue(of(wrap(accessPass())));
    const store = TestBed.inject(DockPortalStore);
    await store.open('tok', 'it');
    const slot = portalBooking().slots[1];
    store.select(slot);

    expect(await store.confirm(details, 'it')).toBe(true);

    expect(api.confirmBooking).toHaveBeenCalledWith('tok', {
      ...details,
      slot_start: slot.start,
      dock_id: slot.dock_id,
    });
    expect(store.confirmed()).toBe(true);
    expect(store.submitting()).toBe(false);
  });

  it('reloads the free slots and asks for another one when the slot was taken meanwhile', async () => {
    api.getBooking.mockReturnValue(of(wrap(portalBooking())));
    api.confirmBooking.mockReturnValue(throwError(() => new HttpErrorResponse({ status: 409 })));
    const store = TestBed.inject(DockPortalStore);
    await store.open('tok', 'it');
    store.select(portalBooking().slots[0]);

    expect(await store.confirm(details, 'it')).toBe(false);

    expect(store.failure()).toBe('slot_unavailable');
    expect(store.usable()).toBe(true);
    expect(store.selected()).toBeNull();
    expect(api.getBooking).toHaveBeenCalledTimes(2);
  });

  it('confirms the slot already proposed by the warehouse when none is chosen', async () => {
    const proposed = portalBooking();
    proposed.appointment.scheduled_start_at = '2026-06-10T10:00:00+02:00';
    proposed.appointment.loading_dock_id = '2';
    api.getBooking.mockReturnValue(of(wrap(proposed)));
    api.confirmBooking.mockReturnValue(of(wrap(accessPass())));
    const store = TestBed.inject(DockPortalStore);
    await store.open('tok', 'it');

    await store.confirm(details, 'it');

    expect(api.confirmBooking).toHaveBeenCalledWith('tok', {
      ...details,
      slot_start: '2026-06-10T10:00:00+02:00',
      dock_id: '2',
    });
  });
});
