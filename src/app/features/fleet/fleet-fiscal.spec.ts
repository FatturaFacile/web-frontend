import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { of, throwError } from 'rxjs';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { NzMessageService } from 'ng-zorro-antd/message';
import { provideNzIcons } from 'ng-zorro-antd/icon';
import { icons } from '../../icons-provider';
import { FleetFiscalApiService, FleetPoolBooking, HrApiService, TranslateService } from '@core';
import { FleetComplianceComponent } from './fleet-compliance.component';
import { FleetFringeBenefitComponent } from './fleet-fringe-benefit.component';
import { FleetPoolComponent } from './fleet-pool.component';

const messageSpy = { success: vi.fn(), error: vi.fn(), warning: vi.fn(), info: vi.fn() };
const translateSpy = {
  instant: vi.fn().mockImplementation((key: string) => key),
  translate: vi.fn().mockImplementation((key: string) => key),
};
const hrSpy = { getEmployees: vi.fn() };

function configure(api: Record<string, unknown>): void {
  TestBed.configureTestingModule({
    providers: [
      provideRouter([]),
      { provide: FleetFiscalApiService, useValue: api },
      { provide: HrApiService, useValue: hrSpy },
      { provide: NzMessageService, useValue: messageSpy },
      { provide: TranslateService, useValue: translateSpy },
      provideNzIcons(icons),
    ],
  });
}

const booking = {
  id: 'pb-1',
  vehicle_id: 'veh-1',
  employee_id: 'emp-1',
  start_datetime: '2026-03-05T08:00:00+01:00',
  end_datetime: '2026-03-06T18:00:00+01:00',
  purpose: 'Client visit',
  status: 'booked',
  start_odometer_km: null,
  end_odometer_km: null,
  damage_check_notes: null,
  vehicle: { id: 'veh-1', license_plate: 'AB123CD' },
  employee: { id: 'emp-1', full_name: 'Anna Rossi' },
} as unknown as FleetPoolBooking;

describe('FleetPoolComponent', () => {
  const api = {
    getPoolAvailability: vi.fn(),
    getPoolBookings: vi.fn(),
    bookPoolVehicle: vi.fn(),
    startPoolBooking: vi.fn(),
    completePoolBooking: vi.fn(),
    cancelPoolBooking: vi.fn(),
  };

  beforeEach(() => {
    vi.clearAllMocks();
    api.getPoolAvailability.mockReturnValue(of({ data: [] }));
    api.getPoolBookings.mockReturnValue(of({ data: [booking] }));
    api.bookPoolVehicle.mockReturnValue(of({ data: booking }));
    api.startPoolBooking.mockReturnValue(of({ data: booking }));
    api.completePoolBooking.mockReturnValue(of({ data: booking }));
    api.cancelPoolBooking.mockReturnValue(of({ data: booking }));
    hrSpy.getEmployees.mockReturnValue(of({ data: [{ id: 'emp-1', full_name: 'Anna Rossi' }] }));
    configure(api);
  });

  it('loads availability and bookings and lists the booking on each day it covers', () => {
    const fixture = TestBed.createComponent(FleetPoolComponent);
    fixture.detectChanges();
    const component = fixture.componentInstance;

    expect(api.getPoolAvailability).toHaveBeenCalledTimes(1);
    expect(component.bookings()).toHaveLength(1);
    expect(component.bookingsOn(new Date(2026, 2, 5))).toHaveLength(1);
    expect(component.bookingsOn(new Date(2026, 2, 6))).toHaveLength(1);
    expect(component.bookingsOn(new Date(2026, 2, 7))).toHaveLength(0);
  });

  it('ignores cancelled bookings in the calendar', () => {
    api.getPoolBookings.mockReturnValue(of({ data: [{ ...booking, status: 'cancelled' }] }));
    const fixture = TestBed.createComponent(FleetPoolComponent);
    fixture.detectChanges();

    expect(fixture.componentInstance.bookingsOn(new Date(2026, 2, 5))).toHaveLength(0);
  });

  it('books a vehicle with API datetimes', () => {
    const fixture = TestBed.createComponent(FleetPoolComponent);
    fixture.detectChanges();
    const component = fixture.componentInstance;

    component.openBook('veh-1');
    component.bookForm.patchValue({
      employee_id: 'emp-1',
      start_datetime: '2026-03-05T08:00',
      end_datetime: '2026-03-05T18:00',
      purpose: ' Client visit ',
    });
    component.saveBooking();

    expect(api.bookPoolVehicle).toHaveBeenCalledWith({
      vehicle_id: 'veh-1',
      employee_id: 'emp-1',
      start_datetime: '2026-03-05 08:00:00',
      end_datetime: '2026-03-05 18:00:00',
      purpose: 'Client visit',
    });
    expect(component.bookVisible()).toBe(false);
    expect(messageSpy.success).toHaveBeenCalled();
  });

  it('starts and completes a booking with odometer and damage notes', () => {
    const fixture = TestBed.createComponent(FleetPoolComponent);
    fixture.detectChanges();
    const component = fixture.componentInstance;

    component.openAction(booking, 'start');
    component.actionForm.patchValue({
      start_odometer_km: 1000,
      damage_check_notes: 'Scratch on the bumper',
    });
    component.saveAction();
    expect(api.startPoolBooking).toHaveBeenCalledWith('pb-1', {
      start_odometer_km: 1000,
      damage_check_notes: 'Scratch on the bumper',
    });

    component.openAction(booking, 'complete');
    component.actionForm.patchValue({
      start_odometer_km: 1000,
      end_odometer_km: 1120,
      damage_check_notes: '',
    });
    component.saveAction();
    expect(api.completePoolBooking).toHaveBeenCalledWith('pb-1', {
      end_odometer_km: 1120,
      start_odometer_km: 1000,
      damage_check_notes: null,
    });
    expect(component.actionVisible()).toBe(false);
  });

  it('shows the API error when a booking overlaps', () => {
    api.bookPoolVehicle.mockReturnValue(throwError(() => new Error('overlap')));
    const fixture = TestBed.createComponent(FleetPoolComponent);
    fixture.detectChanges();
    const component = fixture.componentInstance;

    component.openBook('veh-1');
    component.bookForm.patchValue({ employee_id: 'emp-1' });
    component.saveBooking();

    expect(messageSpy.error).toHaveBeenCalledWith('FLEET_FISCAL.ACTION_ERROR');
    expect(component.bookVisible()).toBe(true);
  });

  it('cancels a booking and reloads', () => {
    const fixture = TestBed.createComponent(FleetPoolComponent);
    fixture.detectChanges();
    const calls = api.getPoolBookings.mock.calls.length;

    fixture.componentInstance.cancel(booking);

    expect(api.cancelPoolBooking).toHaveBeenCalledWith('pb-1');
    expect(api.getPoolBookings.mock.calls.length).toBe(calls + 1);
  });
});

describe('FleetFringeBenefitComponent', () => {
  const api = {
    getFringeBenefits: vi.fn(),
    calculateFringeBenefits: vi.fn(),
    registerSwissVat: vi.fn(),
  };
  const chRow = {
    id: 'fr-1',
    jurisdiction: 'CH',
    regime: 'ch_privatanteil',
    payroll_status: 'ready',
  };

  beforeEach(() => {
    vi.clearAllMocks();
    api.getFringeBenefits.mockReturnValue(
      of({ data: [chRow], meta: { period: '2026-03', totals: {} } }),
    );
    api.calculateFringeBenefits.mockReturnValue(
      of({
        data: {
          skipped: [{ assignment_id: 'as-1', license_plate: 'AB123CD', message: 'No ACI tariff' }],
        },
      }),
    );
    api.registerSwissVat.mockReturnValue(of({ data: { status: 'created', amount_chf: '12.34' } }));
    configure(api);
  });

  it('loads the selected month and detects Swiss rows', () => {
    const fixture = TestBed.createComponent(FleetFringeBenefitComponent);
    fixture.detectChanges();
    const component = fixture.componentInstance;

    expect(api.getFringeBenefits).toHaveBeenLastCalledWith(component.period());
    expect(component.hasSwiss()).toBe(true);

    component.onMonth(new Date(2026, 0, 15));
    expect(component.period()).toBe('2026-01');
    expect(api.getFringeBenefits).toHaveBeenLastCalledWith('2026-01');
  });

  it('calculates with the payroll sync flag and shows the skipped assignments', () => {
    const fixture = TestBed.createComponent(FleetFringeBenefitComponent);
    fixture.detectChanges();
    const component = fixture.componentInstance;

    component.calculate(true);

    expect(api.calculateFringeBenefits).toHaveBeenCalledWith(component.period(), true);
    expect(component.skipped()).toHaveLength(1);
    expect(messageSpy.success).toHaveBeenCalledWith('FLEET_FISCAL.CALCULATED_SYNCED');
  });

  it('registers the Swiss VAT adjustment for the year of the period', () => {
    const fixture = TestBed.createComponent(FleetFringeBenefitComponent);
    fixture.detectChanges();
    const component = fixture.componentInstance;
    component.onMonth(new Date(2025, 5, 1));

    component.registerVat();

    expect(api.registerSwissVat).toHaveBeenCalledWith(2025);
    expect(translateSpy.instant).toHaveBeenCalledWith('FLEET_FISCAL.VAT_CREATED', {
      year: 2025,
      amount: '12.34',
    });
    expect(component.vatMessage()).toBe('FLEET_FISCAL.VAT_CREATED');
  });
});

describe('FleetComplianceComponent', () => {
  const api = {
    getUpcoming: vi.fn(),
    getComplianceDeadlines: vi.fn(),
    completeDeadline: vi.fn(),
    renewDeadline: vi.fn(),
  };

  beforeEach(() => {
    vi.clearAllMocks();
    api.getUpcoming.mockReturnValue(
      of({
        data: {
          summary: { days_60: 0, days_30: 0, days_7: 0, overdue: 0, lease_cap_warnings: 0 },
          deadlines: [],
          lease_caps: [],
        },
      }),
    );
    api.getComplianceDeadlines.mockReturnValue(of({ data: [] }));
    api.completeDeadline.mockReturnValue(of({ data: {} }));
    api.renewDeadline.mockReturnValue(of({ data: {} }));
    configure(api);
  });

  it('renders without deadlines and loads the upcoming summary', () => {
    const fixture = TestBed.createComponent(FleetComplianceComponent);
    fixture.detectChanges();

    expect(fixture.componentInstance).toBeTruthy();
    expect(api.getUpcoming).toHaveBeenCalled();
  });
});
