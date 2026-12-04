import { HttpErrorResponse } from '@angular/common/http';
import { TestBed } from '@angular/core/testing';
import { DockSchedulingPublicApiService } from '@core';
import { of, throwError } from 'rxjs';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { kioskAppointment, wrap } from '../dock-scheduling.testing';
import { DockKioskStore } from './dock-kiosk.store';

const SIGNATURE = 'data:image/png;base64,AAAA';

describe('DockKioskStore', () => {
  const api = { kioskLookup: vi.fn(), kioskCheckIn: vi.fn() };

  beforeEach(() => {
    vi.resetAllMocks();
    TestBed.configureTestingModule({
      providers: [{ provide: DockSchedulingPublicApiService, useValue: api }, DockKioskStore],
    });
  });

  async function verified() {
    api.kioskLookup.mockReturnValue(of(wrap(kioskAppointment())));
    const store = TestBed.inject(DockKioskStore);
    await store.lookup({ qr_code: 'QR-1' });
    return store;
  }

  it('starts at the scan step', () => {
    const store = TestBed.inject(DockKioskStore);

    expect(store.step()).toBe('scan');
    expect(store.readyToSign()).toBe(false);
    expect(store.canContinue()).toBe(false);
  });

  it('goes to the verification once the appointment is found', async () => {
    const store = await verified();

    expect(api.kioskLookup).toHaveBeenCalledWith({ qr_code: 'QR-1' });
    expect(store.step()).toBe('verify');
    expect(store.appointment()?.booking_reference).toBe('BK-1');
    expect(store.canContinue()).toBe(true);
  });

  it('stays on the scan step with the text of the refusal when the booking is not found', async () => {
    api.kioskLookup.mockReturnValue(
      throwError(
        () =>
          new HttpErrorResponse({
            status: 404,
            error: { code: 'booking_not_found', message: 'No booking' },
          }),
      ),
    );
    const store = TestBed.inject(DockKioskStore);

    expect(await store.lookup({ reference: 'BK-9', plate: 'AB1' })).toBe(false);

    expect(store.step()).toBe('scan');
    expect(store.errorKey()).toBe('DOCK_SCHEDULING.KIOSK.ERR.booking_not_found');
    expect(store.errorDetail()).toBe('No booking');
    store.clearError();
    expect(store.errorKey()).toBeNull();
  });

  it('refuses to go on with a vehicle that is already checked in', async () => {
    api.kioskLookup.mockReturnValue(of(wrap(kioskAppointment({ already_checked_in: true }))));
    const store = TestBed.inject(DockKioskStore);
    await store.lookup({ qr_code: 'QR-1' });

    store.confirmVehicle();

    expect(store.canContinue()).toBe(false);
    expect(store.step()).toBe('verify');
    expect(store.errorKey()).toBe('DOCK_SCHEDULING.KIOSK.ERR.already_checked_in');
  });

  it('moves to the safety step with a vehicle that may check in and back again', async () => {
    const store = await verified();

    store.confirmVehicle();
    expect(store.step()).toBe('safety');

    store.back();
    expect(store.step()).toBe('verify');
    store.back();
    expect(store.step()).toBe('scan');
  });

  it('is ready to send only with the three items and the signature', async () => {
    const store = await verified();
    store.confirmVehicle();

    store.setPpe('hi_vis_vest', true);
    store.setPpe('safety_shoes', true);
    store.setSignature(SIGNATURE);
    expect(store.readyToSign()).toBe(false);

    store.setPpe('helmet', true);
    expect(store.readyToSign()).toBe(true);

    store.setSignature(null);
    expect(store.readyToSign()).toBe(false);
  });

  it('does not call the API without the signature or the equipment', async () => {
    const store = await verified();
    store.confirmVehicle();

    expect(await store.checkIn('it', '1')).toBe(false);
    expect(store.errorKey()).toBe('DOCK_SCHEDULING.KIOSK.ERR.signature_required');

    store.setSignature(SIGNATURE);
    expect(await store.checkIn('it', '1')).toBe(false);
    expect(store.errorKey()).toBe('DOCK_SCHEDULING.KIOSK.ERR.ppe_incomplete');
    expect(api.kioskCheckIn).not.toHaveBeenCalled();
  });

  it('sends the credential, the language, the rules version, the signature and the equipment, then shows the waiting bay', async () => {
    api.kioskCheckIn.mockReturnValue(
      of({
        success: true,
        message: 'Benvenuto',
        data: {
          booking_reference: 'BK-1',
          tractor_plate: 'AB123CD',
          waiting_bay: 'W-3',
          gate_check_in_at: '2026-06-10T08:55:00+02:00',
          status: 'checked_in',
        },
      }),
    );
    const store = await verified();
    store.confirmVehicle();
    store.setPpe('hi_vis_vest', true);
    store.setPpe('safety_shoes', true);
    store.setPpe('helmet', true);
    store.setSignature(SIGNATURE);

    expect(await store.checkIn('de', 'v3')).toBe(true);

    expect(api.kioskCheckIn).toHaveBeenCalledWith({
      qr_code: 'QR-1',
      locale: 'de',
      safety_rules_version: 'v3',
      signature_data: SIGNATURE,
      ppe: { hi_vis_vest: true, safety_shoes: true, helmet: true },
    });
    expect(store.step()).toBe('done');
    expect(store.result()?.waiting_bay).toBe('W-3');
    expect(store.message()).toBe('Benvenuto');
  });

  it('shows the text of the API refusal when the check-in is rejected', async () => {
    api.kioskCheckIn.mockReturnValue(
      throwError(
        () =>
          new HttpErrorResponse({
            status: 422,
            error: { code: 'ppe_incomplete', message: 'Incomplete' },
          }),
      ),
    );
    const store = await verified();
    store.confirmVehicle();
    store.setPpe('hi_vis_vest', true);
    store.setPpe('safety_shoes', true);
    store.setPpe('helmet', true);
    store.setSignature(SIGNATURE);

    expect(await store.checkIn('it', '1')).toBe(false);

    expect(store.step()).toBe('safety');
    expect(store.errorKey()).toBe('DOCK_SCHEDULING.KIOSK.ERR.ppe_incomplete');
    expect(store.busy()).toBe(false);
  });

  it('forgets everything on reset so the next driver starts clean', async () => {
    const store = await verified();
    store.confirmVehicle();
    store.setPpe('helmet', true);
    store.setSignature(SIGNATURE);

    store.reset();

    expect(store.step()).toBe('scan');
    expect(store.appointment()).toBeNull();
    expect(store.credential()).toBeNull();
    expect(store.signature()).toBeNull();
    expect(store.ppe()).toEqual({ hi_vis_vest: false, safety_shoes: false, helmet: false });
  });
});
