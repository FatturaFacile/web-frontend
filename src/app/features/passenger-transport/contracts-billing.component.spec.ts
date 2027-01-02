import { HttpErrorResponse, provideHttpClient } from '@angular/common/http';
import { provideHttpClientTesting } from '@angular/common/http/testing';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { PassengerTransportApiService, PermissionsService } from '@core';
import { NzMessageService } from 'ng-zorro-antd/message';
import { of, throwError } from 'rxjs';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { ContractsBillingComponent } from './contracts-billing.component';

const envelope = <T>(data: T) => of({ success: true, message: '', data, meta: {} });

const refused = () =>
  throwError(
    () =>
      new HttpErrorResponse({ status: 422, error: { code: 'refused', detail: 'Refused by test' } }),
  );

const settle = async (fixture: ComponentFixture<unknown>): Promise<void> => {
  for (let round = 0; round < 2; round++) {
    await new Promise<void>((resolve) => setTimeout(resolve, 0));
    fixture.detectChanges();
  }
};

const hotelContract = {
  id: 'h1',
  contact_id: 'c1',
  contact_name: 'Grand Hotel',
  code: 'GH',
  name: 'Concierge',
  commission_rate: '12.50',
  currency: 'EUR',
  valid_from: '2026-01-01',
  valid_to: null,
  is_active: true,
  rate_card: [
    {
      route_code: 'MXP',
      origin_label: 'Airport',
      destination_label: 'Hotel',
      vehicle_category: 'sedan_ncc',
      price: '90.00',
      border_crossing: null,
      total_km: '50',
      it_km: null,
      ch_km: null,
    },
  ],
};

const schoolContract = {
  id: 's1',
  contact_id: 'c2',
  contact_name: 'Town school',
  code: 'SC',
  name: 'School bus',
  monthly_flat_amount: '1000.00',
  currency: 'EUR',
  valid_from: null,
  valid_to: null,
  is_active: false,
  rate_card: [{ route_code: 'A', label: 'Line A', price: '20.00' }],
};

const previewRow = (customer: string) => ({
  customer_id: customer,
  customer_name: customer,
  currency: 'EUR',
  bookings_count: 1,
  booking_ids: [],
  booking_codes: [],
  monthly_flat_amount: null,
  total_net: '10.00',
  total_tax: '0.00',
  total_gross: '10.00',
  concierge_commission: '0.00',
});

describe('ContractsBillingComponent', () => {
  const createApi = () => ({
    listHotelContracts: vi.fn(() => envelope([hotelContract])),
    listSchoolContracts: vi.fn(() => envelope([schoolContract])),
    getLedger: vi.fn(() => envelope({ rows: [], partners: [] })),
    listBookings: vi.fn(() => envelope([{ id: 'b1', code: 'BK-1', editable: true }])),
    previewMonth: vi.fn(() => envelope([previewRow('c1'), previewRow('c2')])),
    createHotelContract: vi.fn(() => envelope(hotelContract)),
    updateHotelContract: vi.fn(() => envelope(hotelContract)),
    deleteHotelContract: vi.fn(() => envelope(null)),
    createSchoolContract: vi.fn(() => envelope(schoolContract)),
    updateSchoolContract: vi.fn(() => envelope(schoolContract)),
    deleteSchoolContract: vi.fn(() => envelope(null)),
    conciergeBooking: vi.fn(() => envelope(null)),
    subcontractBooking: vi.fn(() => envelope(null)),
    invoiceMonth: vi.fn(() => envelope([])),
    searchContacts: vi.fn(() => envelope([])),
  });

  const message = { success: vi.fn(), error: vi.fn() };
  let api: ReturnType<typeof createApi>;
  let fixture: ComponentFixture<ContractsBillingComponent>;
  let component: ContractsBillingComponent;

  beforeEach(async () => {
    vi.clearAllMocks();
    api = createApi();
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        provideRouter([]),
        { provide: PassengerTransportApiService, useValue: api },
        { provide: PermissionsService, useValue: { canWrite: () => true, canRead: () => true } },
        { provide: NzMessageService, useValue: message },
      ],
    });
    fixture = TestBed.createComponent(ContractsBillingComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
    await settle(fixture);
  });

  it('selects every customer of the month preview', () => {
    expect(component['selectedCount']()).toBe(2);
    expect(component['allSelected']()).toBe(true);

    component['toggle']('c1', false);
    expect(component['isSelected']('c1')).toBe(false);
    component['toggle']('c1', true);
    component['toggleAll'](false);
    expect(component['selectedCount']()).toBe(0);
    component['toggleAll'](true);
    expect(component['selectedCount']()).toBe(2);
    expect(component['balance']('12.5')).toBe(12.5);
  });

  it('edits a hotel contract with its rate card and saves it', async () => {
    component['openHotel'](hotelContract as never);
    await settle(fixture);

    expect(component['hotelRoutes']()[0]).toEqual(
      expect.objectContaining({ price: 90, border_crossing: 'none', total_km: 50, it_km: null }),
    );
    expect(component['contactOptions']()).toEqual([{ id: 'c1', name: 'Grand Hotel' }]);

    component['addHotelRoute']();
    component['addHotelRoute']();
    component['patchHotelRoute'](1, { route_code: ' LIN ' });
    await component['saveHotel']();

    expect(api.updateHotelContract).toHaveBeenCalledWith(
      'h1',
      expect.objectContaining({ code: 'GH', valid_to: null }),
    );
    expect(component['hotelDrawer']()).toBe(false);
  });

  it('creates a hotel contract only when the form is complete and keeps a refused one', async () => {
    component['openHotel'](null);
    await component['saveHotel']();
    expect(api.createHotelContract).not.toHaveBeenCalled();

    component['hotelForm'].patchValue({ contact_id: 'c1', code: ' NEW ', name: ' New ' });
    component['addHotelRoute']();
    component['removeHotelRoute'](0);
    api.createHotelContract.mockReturnValueOnce(refused());
    await component['saveHotel']();

    expect(component['hotelDrawer']()).toBe(true);
    expect(component['formError']()?.detail).toBe('Refused by test');
  });

  it('creates and edits school contracts', async () => {
    component['openSchool'](null);
    await component['saveSchool']();
    expect(api.createSchoolContract).not.toHaveBeenCalled();
    component['schoolForm'].patchValue({ contact_id: 'c2', code: 'NEW', name: 'New line' });
    component['addSchoolRoute']();
    component['patchSchoolRoute'](0, { route_code: ' B ', label: ' Line B ', price: 5 });
    component['addSchoolRoute']();
    component['removeSchoolRoute'](1);
    await component['saveSchool']();
    expect(api.createSchoolContract).toHaveBeenCalledWith(
      expect.objectContaining({ rate_card: [{ route_code: 'B', label: 'Line B', price: 5 }] }),
    );

    component['openSchool'](schoolContract as never);
    await settle(fixture);
    await component['saveSchool']();
    expect(api.updateSchoolContract).toHaveBeenCalledWith(
      's1',
      expect.objectContaining({ monthly_flat_amount: 1000 }),
    );
    expect(component['schoolDrawer']()).toBe(false);
  });

  it('deletes contracts and reports a refused deletion', async () => {
    await component['removeHotel'](hotelContract as never);
    await component['removeSchool'](schoolContract as never);
    expect(message.success).toHaveBeenCalledTimes(2);

    api.deleteSchoolContract.mockReturnValueOnce(refused());
    await component['removeSchool'](schoolContract as never);
    await settle(fixture);

    expect(component['feedback']()?.detail).toBe('Refused by test');
  });

  it('books a transfer on the rate card of the chosen hotel', async () => {
    await component['bookConcierge']();
    expect(api.conciergeBooking).not.toHaveBeenCalled();

    component['conciergeForm'].controls.contract_id.setValue('h1');
    expect(component['conciergeRoutes']().map((route) => route.route_code)).toEqual(['MXP']);
    component['conciergeForm'].patchValue({
      route_code: 'MXP',
      pickup_datetime: new Date(2026, 4, 10, 9, 30),
      lead_passenger_name: ' Anna ',
      flight_carrier_iata: ' lx ',
    });

    await component['bookConcierge']();
    expect(api.conciergeBooking).toHaveBeenCalledWith(
      'h1',
      expect.objectContaining({
        pickup_datetime: '2026-05-10 09:30:00',
        lead_passenger_name: 'Anna',
        lead_passenger_phone: null,
        flight_carrier_iata: 'LX',
        scheduled_flight_arrival_at: null,
      }),
    );
    expect(component['conciergeForm'].controls.contract_id.value).toBe('h1');

    component['conciergeForm'].patchValue({
      route_code: 'MXP',
      pickup_datetime: new Date(2026, 4, 11, 9, 30),
      lead_passenger_name: 'Bob',
    });
    api.conciergeBooking.mockReturnValueOnce(refused());
    await component['bookConcierge']();
    expect(component['feedback']()).not.toBeNull();
  });

  it('cedes a booking to a partner, or releases it without carrier and amount', async () => {
    await component['exchange']();
    expect(api.subcontractBooking).not.toHaveBeenCalled();

    component['exchangeBooking'].set('b1');
    expect(component['exchangeReady']()).toBe(false);
    component['exchangeCarrier'].set('partner');
    component['exchangeAmount'].set(40);
    expect(component['exchangeReady']()).toBe(true);
    await component['exchange']();
    expect(api.subcontractBooking).toHaveBeenCalledWith('b1', 'cede', 'partner', '40.00');
    expect(component['exchangeBooking']()).toBeNull();

    component['exchangeBooking'].set('b1');
    component['exchangeAction'].set('release');
    api.subcontractBooking.mockReturnValueOnce(refused());
    await component['exchange']();
    expect(api.subcontractBooking).toHaveBeenLastCalledWith('b1', 'release', undefined, undefined);
    expect(component['feedback']()).not.toBeNull();
  });

  it('issues the invoices of the chosen period', async () => {
    await component['onPeriod']('2026-03');
    expect(api.previewMonth).toHaveBeenLastCalledWith('2026-03');

    await component['issue']();
    expect(api.invoiceMonth).toHaveBeenCalledWith('2026-03', ['c1', 'c2']);

    api.invoiceMonth.mockReturnValueOnce(refused());
    await component['issue']();
    expect(component['feedback']()).not.toBeNull();
  });
});
