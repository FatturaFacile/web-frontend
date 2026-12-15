import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { Observable } from 'rxjs';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { environment } from '@env';
import { PassengerTransportApiService } from './passenger-transport-api.service';

interface PtrCase {
  name: string;
  call: (s: PassengerTransportApiService) => Observable<unknown>;
  method: string;
  path: string;
  params?: Record<string, string>;
  body?: unknown;
  isBlob?: boolean;
}

const CASES: PtrCase[] = [
  { name: 'getLookups', call: (s) => s.getLookups(), method: 'GET', path: '/lookups' },
  { name: 'searchDrivers', call: (s) => s.searchDrivers('rossi'), method: 'GET', path: '/lookups/drivers', params: { q: 'rossi' } },
  { name: 'searchContacts', call: (s) => s.searchContacts('hotel'), method: 'GET', path: '/lookups/contacts', params: { q: 'hotel' } },
  { name: 'getTimeline', call: (s) => s.getTimeline('2026-06-01', '2026-06-07'), method: 'GET', path: '/dispatch/timeline', params: { from: '2026-06-01', to: '2026-06-07' } },
  { name: 'listBookings', call: (s) => s.listBookings({ status: 'confirmed' } as never), method: 'GET', path: '/bookings', params: { status: 'confirmed' } },
  { name: 'listBookingsDefault', call: (s) => s.listBookings(), method: 'GET', path: '/bookings' },
  { name: 'getBooking', call: (s) => s.getBooking('b1'), method: 'GET', path: '/bookings/b1' },
  { name: 'createBooking', call: (s) => s.createBooking({ pickup_location: 'MXP' } as never), method: 'POST', path: '/bookings', body: { pickup_location: 'MXP' } },
  { name: 'updateBooking', call: (s) => s.updateBooking('b1', { notes: 'vip' } as never), method: 'PUT', path: '/bookings/b1', body: { notes: 'vip' } },
  { name: 'deleteBooking', call: (s) => s.deleteBooking('b1'), method: 'DELETE', path: '/bookings/b1' },
  { name: 'quoteBooking', call: (s) => s.quoteBooking({ pickup_location: 'LIN' } as never), method: 'POST', path: '/bookings/quote', body: { pickup_location: 'LIN' } },
  { name: 'transitionBooking', call: (s) => s.transitionBooking('b1', 'confirm' as never), method: 'POST', path: '/bookings/b1/transition', body: { action: 'confirm' } },
  { name: 'assignBooking', call: (s) => s.assignBooking('b1', { vehicle_id: 'v1' } as never), method: 'POST', path: '/bookings/b1/assign', body: { vehicle_id: 'v1' } },
  { name: 'trackFlight', call: (s) => s.trackFlight('b1'), method: 'POST', path: '/bookings/b1/track-flight', body: {} },
  { name: 'subcontractBooking', call: (s) => s.subcontractBooking('b1', 'assign' as never, 'car1', '120.00'), method: 'POST', path: '/bookings/b1/subcontract', body: { action: 'assign', carrier_id: 'car1', amount: '120.00' } },
  { name: 'invoiceBooking', call: (s) => s.invoiceBooking('b1'), method: 'POST', path: '/bookings/b1/invoice', body: {} },
  { name: 'getWelcomeSign', call: (s) => s.getWelcomeSign('b1'), method: 'GET', path: '/bookings/b1/welcome-sign' },
  { name: 'downloadWelcomeSignPdf', call: (s) => s.downloadWelcomeSignPdf('b1'), method: 'GET', path: '/bookings/b1/welcome-sign/pdf', isBlob: true },
  { name: 'listSheets', call: (s) => s.listSheets('b1'), method: 'GET', path: '/bookings/b1/service-sheets' },
  { name: 'openSheetDefault', call: (s) => s.openSheet('b1'), method: 'POST', path: '/bookings/b1/service-sheets', body: {} },
  { name: 'openSheetWithPayload', call: (s) => s.openSheet('b1', { notes: 'start' } as never), method: 'POST', path: '/bookings/b1/service-sheets', body: { notes: 'start' } },
  { name: 'generateSheet', call: (s) => s.generateSheet('b1', { language: 'it' } as never), method: 'POST', path: '/bookings/b1/service-sheets/generate', body: { language: 'it' } },
  { name: 'updateSheet', call: (s) => s.updateSheet('sh1', { notes: 'end' } as never), method: 'PUT', path: '/service-sheets/sh1', body: { notes: 'end' } },
  { name: 'closeSheet', call: (s) => s.closeSheet('sh1'), method: 'POST', path: '/service-sheets/sh1/close', body: {} },
  { name: 'transmitSheet', call: (s) => s.transmitSheet('sh1'), method: 'POST', path: '/service-sheets/sh1/transmit', body: {} },
  { name: 'downloadSheetPdf', call: (s) => s.downloadSheetPdf('sh1'), method: 'GET', path: '/service-sheets/sh1/pdf', isBlob: true },
  { name: 'downloadInterbusPdf', call: (s) => s.downloadInterbusPdf('sh1'), method: 'GET', path: '/service-sheets/sh1/interbus-pdf', isBlob: true },
  { name: 'listVehicles', call: (s) => s.listVehicles('sprinter'), method: 'GET', path: '/vehicles', params: { q: 'sprinter', per_page: '100' } },
  { name: 'listVehiclesDefault', call: (s) => s.listVehicles(), method: 'GET', path: '/vehicles', params: { per_page: '100' } },
  { name: 'createVehicle', call: (s) => s.createVehicle({ plate: 'AB123CD' } as never), method: 'POST', path: '/vehicles', body: { plate: 'AB123CD' } },
  { name: 'updateVehicle', call: (s) => s.updateVehicle('v1', { plate: 'EF456GH' } as never), method: 'PUT', path: '/vehicles/v1', body: { plate: 'EF456GH' } },
  { name: 'deleteVehicle', call: (s) => s.deleteVehicle('v1'), method: 'DELETE', path: '/vehicles/v1' },
  { name: 'listDrivers', call: (s) => s.listDrivers(), method: 'GET', path: '/drivers', params: { per_page: '100' } },
  { name: 'createDriver', call: (s) => s.createDriver({ employee_id: 'e1' } as never), method: 'POST', path: '/drivers', body: { employee_id: 'e1' } },
  { name: 'updateDriver', call: (s) => s.updateDriver('d1', { employee_id: 'e1' } as never), method: 'PUT', path: '/drivers/d1', body: { employee_id: 'e1' } },
  { name: 'listDddArchives', call: (s) => s.listDddArchives('e1'), method: 'GET', path: '/tachograph/archives', params: { driver_employee_id: 'e1', per_page: '50' } },
  { name: 'listDddArchivesDefault', call: (s) => s.listDddArchives(), method: 'GET', path: '/tachograph/archives', params: { per_page: '50' } },
  { name: 'downloadDdd', call: (s) => s.downloadDdd('ar1'), method: 'GET', path: '/tachograph/archives/ar1/download', isBlob: true },
  { name: 'listInfringements', call: (s) => s.listInfringements('e1'), method: 'GET', path: '/tachograph/infringements', params: { driver_employee_id: 'e1', per_page: '100' } },
  { name: 'listInfringementsDefault', call: (s) => s.listInfringements(), method: 'GET', path: '/tachograph/infringements', params: { per_page: '100' } },
  { name: 'listHotelContracts', call: (s) => s.listHotelContracts(), method: 'GET', path: '/hotel-contracts', params: { per_page: '100' } },
  { name: 'createHotelContract', call: (s) => s.createHotelContract({ name: 'Grand Hotel' } as never), method: 'POST', path: '/hotel-contracts', body: { name: 'Grand Hotel' } },
  { name: 'updateHotelContract', call: (s) => s.updateHotelContract('hc1', { name: 'Grand Hotel 2' }), method: 'PUT', path: '/hotel-contracts/hc1', body: { name: 'Grand Hotel 2' } },
  { name: 'deleteHotelContract', call: (s) => s.deleteHotelContract('hc1'), method: 'DELETE', path: '/hotel-contracts/hc1' },
  { name: 'conciergeBooking', call: (s) => s.conciergeBooking('hc1', { guest_name: 'John' } as never), method: 'POST', path: '/hotel-contracts/hc1/bookings', body: { guest_name: 'John' } },
  { name: 'listSchoolContracts', call: (s) => s.listSchoolContracts(), method: 'GET', path: '/school-contracts', params: { per_page: '100' } },
  { name: 'createSchoolContract', call: (s) => s.createSchoolContract({ name: 'School A' } as never), method: 'POST', path: '/school-contracts', body: { name: 'School A' } },
  { name: 'updateSchoolContract', call: (s) => s.updateSchoolContract('sc1', { name: 'School B' }), method: 'PUT', path: '/school-contracts/sc1', body: { name: 'School B' } },
  { name: 'deleteSchoolContract', call: (s) => s.deleteSchoolContract('sc1'), method: 'DELETE', path: '/school-contracts/sc1' },
  { name: 'previewMonth', call: (s) => s.previewMonth('2026-06', 'c1'), method: 'GET', path: '/billing/monthly-preview', params: { period: '2026-06', contact_id: 'c1' } },
  { name: 'previewMonthNoContact', call: (s) => s.previewMonth('2026-06'), method: 'GET', path: '/billing/monthly-preview', params: { period: '2026-06' } },
  { name: 'invoiceMonth', call: (s) => s.invoiceMonth('2026-06', ['c1']), method: 'POST', path: '/billing/monthly-invoices', body: { period: '2026-06', contact_ids: ['c1'] } },
  { name: 'getLedger', call: (s) => s.getLedger('2026-06', 'car1'), method: 'GET', path: '/subcontract/ledger', params: { period: '2026-06', carrier_id: 'car1' } },
  { name: 'getLedgerDefault', call: (s) => s.getLedger(), method: 'GET', path: '/subcontract/ledger' },
];

describe('PassengerTransportApiService', () => {
  let service: PassengerTransportApiService;
  let httpMock: HttpTestingController;
  const base = `${environment.apiBaseUrl}/passenger-transport`;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [PassengerTransportApiService, provideHttpClient(), provideHttpClientTesting()],
    });
    service = TestBed.inject(PassengerTransportApiService);
    httpMock = TestBed.inject(HttpTestingController);
  });

  afterEach(() => httpMock.verify());

  it.each(CASES)('$name sends $method $path', (c) => {
    c.call(service).subscribe();
    const req = httpMock.expectOne((r) => r.url === `${base}${c.path}`);
    expect(req.request.method).toBe(c.method);
    for (const [key, value] of Object.entries(c.params ?? {})) {
      expect(req.request.params.get(key)).toBe(value);
    }
    if (c.body !== undefined) {
      expect(req.request.body).toEqual(c.body);
    }
    if (c.isBlob) {
      expect(req.request.responseType).toBe('blob');
      req.flush(new Blob(['bin']));
    } else {
      req.flush({ success: true, message: 'ok', data: {} });
    }
  });

  it('uploads welcome logo and tachograph DDD archive as FormData', () => {
    const logo = new File(['png'], 'logo.png', { type: 'image/png' });
    service.uploadWelcomeLogo('b1', logo, 'Welcome VIP').subscribe();
    const logoReq = httpMock.expectOne(`${base}/bookings/b1/welcome-logo`);
    expect(logoReq.request.method).toBe('POST');
    const logoBody = logoReq.request.body as FormData;
    expect(logoBody.get('logo')).toBeInstanceOf(File);
    expect(logoBody.get('vip_welcome_sign_text')).toBe('Welcome VIP');
    logoReq.flush({ success: true, message: 'ok', data: {} });

    service.uploadWelcomeLogo('b1', logo).subscribe();
    const logoBare = httpMock.expectOne(`${base}/bookings/b1/welcome-logo`);
    expect((logoBare.request.body as FormData).has('vip_welcome_sign_text')).toBe(false);
    logoBare.flush({ success: true, message: 'ok', data: {} });

    const ddd = new File(['bin'], 'driver.ddd');
    service.uploadDdd(ddd, 'e1', 'v1').subscribe();
    const dddReq = httpMock.expectOne(`${base}/tachograph/archives`);
    const dddBody = dddReq.request.body as FormData;
    expect(dddBody.get('file')).toBeInstanceOf(File);
    expect(dddBody.get('driver_employee_id')).toBe('e1');
    expect(dddBody.get('vehicle_id')).toBe('v1');
    dddReq.flush({ success: true, message: 'ok', data: {} });

    service.uploadDdd(ddd).subscribe();
    const dddBare = httpMock.expectOne(`${base}/tachograph/archives`);
    expect((dddBare.request.body as FormData).has('driver_employee_id')).toBe(false);
    expect((dddBare.request.body as FormData).has('vehicle_id')).toBe(false);
    dddBare.flush({ success: true, message: 'ok', data: {} });
  });
});
