import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { environment } from '@env';
import { Observable } from 'rxjs';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { DockSchedulingApiService } from './dock-scheduling-api.service';
import { DockSchedulingPublicApiService } from './dock-scheduling-public-api.service';

describe('DockSchedulingApiService', () => {
  let service: DockSchedulingApiService;
  let httpTesting: HttpTestingController;
  const base = `${environment.apiBaseUrl}/dock-scheduling`;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [DockSchedulingApiService, provideHttpClient(), provideHttpClientTesting()],
    });
    service = TestBed.inject(DockSchedulingApiService);
    httpTesting = TestBed.inject(HttpTestingController);
  });

  afterEach(() => {
    httpTesting.verify();
  });

  const dockPayload = {
    warehouse_id: 'w1',
    code: 'D1',
    name: 'Dock 1',
    dock_type: 'van_bay' as const,
    hourly_capacity_pallets: null,
    max_vehicle_length_m: null,
    required_equipment: [],
    operating_hours: { weekly: {}, buffer_minutes: 10 },
    slot_calculation_rules: {
      base_minutes: 15,
      minutes_per_pallet: 2,
      minutes_per_parcel: 0.5,
      min_slot_minutes: 15,
      max_slot_minutes: 480,
      grid_minutes: 15,
    },
    is_active: true,
  };

  const cases: [string, string, string, () => Observable<unknown>][] = [
    ['getLookups', 'GET', 'lookups', () => service.getLookups()],
    ['listDocks', 'GET', 'docks', () => service.listDocks({ warehouse_id: 'w1' })],
    ['getDock', 'GET', 'docks/d1', () => service.getDock('d1')],
    ['createDock', 'POST', 'docks', () => service.saveDock(dockPayload, null)],
    ['updateDock', 'PUT', 'docks/d1', () => service.saveDock(dockPayload, 'd1')],
    ['deleteDock', 'DELETE', 'docks/d1', () => service.deleteDock('d1')],
    ['getSlotEstimate', 'GET', 'slot-estimate', () => service.getSlotEstimate({ pallet_count: 4 })],
    [
      'getAvailability',
      'GET',
      'availability',
      () => service.getAvailability({ date: '2026-06-10' }),
    ],
    [
      'listAppointments',
      'GET',
      'appointments',
      () => service.listAppointments({ date_from: '2026-06-10' }),
    ],
    ['getAppointment', 'GET', 'appointments/a1', () => service.getAppointment('a1')],
    [
      'createAppointment',
      'POST',
      'appointments',
      () =>
        service.createAppointment({
          reference_type: 'manual',
          pallet_count: 3,
          warehouse_id: 'w1',
        }),
    ],
    [
      'updateAppointment',
      'PUT',
      'appointments/a1',
      () => service.updateAppointment('a1', { pallet_count: 4 }),
    ],
    [
      'rescheduleAppointment',
      'POST',
      'appointments/a1/reschedule',
      () =>
        service.rescheduleAppointment('a1', { scheduled_start_at: '2026-06-10T09:00:00+02:00' }),
    ],
    [
      'cancelAppointment',
      'POST',
      'appointments/a1/cancel',
      () => service.cancelAppointment('a1', 'no truck'),
    ],
    [
      'createBookingLink',
      'POST',
      'appointments/a1/booking-link',
      () => service.createBookingLink('a1'),
    ],
    ['getSettings', 'GET', 'settings', () => service.getSettings()],
    [
      'saveSettings',
      'PUT',
      'settings',
      () => service.saveSettings({ grace_period_minutes: 90, booking_link_ttl_hours: 48 }),
    ],
    [
      'bookPurchaseOrderSlot',
      'POST',
      'purchase-orders/po1/appointment',
      () => service.bookPurchaseOrderSlot('po1', { pallet_count: 8, send_link: true }),
    ],
    ['getYardBoard', 'GET', 'yard/board', () => service.getYardBoard()],
    [
      'callToDock',
      'POST',
      'yard/a1/call-to-dock',
      () => service.callToDock('a1', { dock_id: 'd1', channels: ['sms'] }),
    ],
    ['startOperations', 'POST', 'yard/a1/start-operations', () => service.startOperations('a1')],
    [
      'completeOperations',
      'POST',
      'yard/a1/complete-operations',
      () => service.completeOperations('a1'),
    ],
    ['gateExit', 'POST', 'yard/a1/gate-exit', () => service.gateExit('a1')],
    [
      'markForceMajeure',
      'POST',
      'yard/a1/force-majeure',
      () => service.markForceMajeure('a1', 'Flooded motorway'),
    ],
    ['getYardDisplay', 'GET', 'yard-display', () => service.getYardDisplay()],
    [
      'listDwellRecords',
      'GET',
      'dwell-records',
      () => service.listDwellRecords({ carrier: 'Trans' }),
    ],
    [
      'getDwellKpis',
      'GET',
      'dwell-records/kpis',
      () => service.getDwellKpis({ date_from: '2026-06-01' }),
    ],
    ['getCertificate', 'GET', 'dwell-records/a1/certificate', () => service.getCertificate('a1')],
  ];

  it.each(cases)('%s calls %s %s', (_name, method, path, call) => {
    call().subscribe();

    const request = httpTesting.expectOne((req) => req.url === `${base}/${path}`);
    expect(request.request.method).toBe(method);
    request.flush({ success: true, message: 'ok', data: null });
  });

  it('sends the equipment of the availability search as an array parameter', () => {
    service
      .getAvailability({
        date: '2026-06-10',
        equipment: ['forklift', 'cold_seal'],
        requires_cold_chain: 1,
      })
      .subscribe();

    const request = httpTesting.expectOne((req) => req.url === `${base}/availability`);
    expect(request.request.params.getAll('equipment[]')).toEqual(['forklift', 'cold_seal']);
    expect(request.request.params.get('requires_cold_chain')).toBe('1');
    expect(request.request.params.get('date')).toBe('2026-06-10');
    request.flush({ success: true, message: 'ok', data: null });
  });

  it('skips the empty filters and sends the active flag of the docks as 0 or 1', () => {
    service.listDocks({ is_active: false }).subscribe();

    const request = httpTesting.expectOne((req) => req.url === `${base}/docks`);
    expect(request.request.params.get('is_active')).toBe('0');
    expect(request.request.params.has('warehouse_id')).toBe(false);
    request.flush({ success: true, message: 'ok', data: [] });
  });

  it('sends the reason of a cancellation in the body', () => {
    service.cancelAppointment('a1', 'driver sick').subscribe();

    const request = httpTesting.expectOne(`${base}/appointments/a1/cancel`);
    expect(request.request.body).toEqual({ reason: 'driver sick' });
    request.flush({ success: true, message: 'ok', data: null });
  });
});

describe('DockSchedulingPublicApiService', () => {
  let service: DockSchedulingPublicApiService;
  let httpTesting: HttpTestingController;
  const api = environment.apiBaseUrl;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [DockSchedulingPublicApiService, provideHttpClient(), provideHttpClientTesting()],
    });
    service = TestBed.inject(DockSchedulingPublicApiService);
    httpTesting = TestBed.inject(HttpTestingController);
  });

  afterEach(() => {
    httpTesting.verify();
  });

  it('asks the dictionary of a scope in a language', () => {
    service.getDictionary('pl', 'kiosk').subscribe();

    const request = httpTesting.expectOne(
      (req) => req.url === `${api}/public/dock-scheduling/dictionary`,
    );
    expect(request.request.method).toBe('GET');
    expect(request.request.params.get('locale')).toBe('pl');
    expect(request.request.params.get('scope')).toBe('kiosk');
    request.flush({
      success: true,
      message: 'ok',
      data: { locale: 'pl', scope: 'kiosk', version: '1', texts: {} },
    });
  });

  it('reads the booking behind a token for a date and escapes the token', () => {
    service.getBooking('a/b', 'it', '2026-06-10').subscribe();

    const request = httpTesting.expectOne((req) => req.url === `${api}/public/dock-booking/a%2Fb`);
    expect(request.request.params.get('date')).toBe('2026-06-10');
    expect(request.request.params.get('locale')).toBe('it');
    request.flush({ success: true, message: 'ok', data: null });
  });

  it('confirms a booking and reads the pass', () => {
    service
      .confirmBooking('tok', {
        slot_start: '2026-06-10T09:00:00+02:00',
        tractor_plate: 'AB123CD',
        driver_name: 'Luca',
        driver_phone: '333',
        driver_language: 'it',
      })
      .subscribe();
    httpTesting
      .expectOne(`${api}/public/dock-booking/tok/confirm`)
      .flush({ success: true, message: 'ok', data: null });

    service.getPass('tok').subscribe();
    const pass = httpTesting.expectOne(`${api}/public/dock-booking/tok/pass`);
    expect(pass.request.method).toBe('GET');
    pass.flush({ success: true, message: 'ok', data: null });
  });

  it('looks up and checks in at the kiosk', () => {
    service.kioskLookup({ qr_code: 'QR' }).subscribe();
    const lookup = httpTesting.expectOne(`${api}/public/dock-kiosk/lookup`);
    expect(lookup.request.body).toEqual({ qr_code: 'QR' });
    lookup.flush({ success: true, message: 'ok', data: null });

    service
      .kioskCheckIn({
        qr_code: 'QR',
        locale: 'de',
        safety_rules_version: '1',
        signature_data: 'data:image/png;base64,AA',
        ppe: { hi_vis_vest: true, safety_shoes: true, helmet: true },
      })
      .subscribe();
    const checkIn = httpTesting.expectOne(`${api}/public/dock-kiosk/check-in`);
    expect(checkIn.request.method).toBe('POST');
    checkIn.flush({ success: true, message: 'ok', data: null });
  });
});
