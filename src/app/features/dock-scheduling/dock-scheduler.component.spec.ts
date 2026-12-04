import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { provideNzDateFnsAdapter } from 'ng-zorro-antd/core/time';
import { DockSchedulingApiService, TranslateService } from '@core';
import { of } from 'rxjs';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { DockSchedulerComponent } from './dock-scheduler.component';
import {
  appointment,
  dock,
  lookups,
  pageMeta,
  translateSpy,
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
      slots: [],
      bookings: [],
    },
  ],
};

describe('DockSchedulerComponent', () => {
  let fixture: ComponentFixture<DockSchedulerComponent>;
  const api = {
    getLookups: vi.fn(),
    listDocks: vi.fn(),
    listAppointments: vi.fn(),
    getAvailability: vi.fn(),
    getSlotEstimate: vi.fn(),
    createBookingLink: vi.fn(),
    cancelAppointment: vi.fn(),
  };

  const root = (): HTMLElement => fixture.nativeElement as HTMLElement;
  const all = (selector: string): HTMLElement[] =>
    Array.from(root().querySelectorAll<HTMLElement>(selector));
  const settle = async (): Promise<void> => {
    await fixture.whenStable();
    fixture.detectChanges();
  };

  beforeEach(async () => {
    vi.resetAllMocks();
    api.getLookups.mockReturnValue(of(wrap(lookups())));
    api.listDocks.mockReturnValue(of(wrap([dock('1')])));
    api.listAppointments.mockReturnValue(
      of(
        wrap(
          [
            appointment('a1'),
            appointment('a2', {
              status: 'checked_in',
              scheduled_start_at: '2026-06-10T14:00:00+02:00',
              scheduled_end_at: '2026-06-10T15:00:00+02:00',
            }),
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
    api.createBookingLink.mockReturnValue(
      of(wrap({ token: 'tok', path: '/public/dock-booking/tok', expires_at: null })),
    );
    api.cancelAppointment.mockReturnValue(of(wrap(appointment('a1', { status: 'cancelled' }))));
    await TestBed.configureTestingModule({
      imports: [DockSchedulerComponent],
      providers: [
        provideRouter([]),
        provideNzDateFnsAdapter(),
        { provide: DockSchedulingApiService, useValue: api },
        { provide: TranslateService, useValue: translateSpy() },
      ],
    }).compileComponents();
    fixture = TestBed.createComponent(DockSchedulerComponent);
    fixture.detectChanges();
    await settle();
  });

  it('loads the lookups, the docks, the appointments and the opening windows', () => {
    expect(api.getLookups).toHaveBeenCalled();
    expect(api.listDocks).toHaveBeenCalled();
    expect(api.listAppointments).toHaveBeenCalledWith(expect.objectContaining({ per_page: 500 }));
    expect(api.getAvailability).toHaveBeenCalled();
  });

  it('draws a row per dock with a block for each booking', () => {
    expect(all('[data-test="dock-row"]')).toHaveLength(1);
    expect(all('[data-test="block"]')).toHaveLength(2);
  });

  it('colours the blocks by status', () => {
    const blocks = all('[data-test="block"]');

    expect(blocks[0].classList.contains('st-confirmed')).toBe(true);
    expect(blocks[1].classList.contains('st-checked_in')).toBe(true);
  });

  it('lists a legend tag for every status', () => {
    expect(all('[data-test="legend"] nz-tag')).toHaveLength(9);
  });

  it('lists the appointments that wait for the carrier below the grid', () => {
    expect(root().querySelector('[data-test="unscheduled"]')?.textContent).toContain('BK-a3');
  });

  it('opens the detail drawer of a booking with the actions for a confirmed one', async () => {
    all('[data-test="block"]')[0].click();
    await settle();

    expect(document.body.querySelector('[data-test="detail"]')).not.toBeNull();
    expect(document.body.querySelector('[data-test="reschedule"]')).not.toBeNull();
    expect(document.body.querySelector('[data-test="copy-booking-link"]')).not.toBeNull();
  });

  it('offers neither reschedule nor cancel for a truck that already checked in', async () => {
    all('[data-test="block"]')[1].click();
    await settle();

    expect(document.body.querySelector('[data-test="reschedule"]')).toBeNull();
    expect(document.body.querySelector('[data-test="cancel-appointment"]')).toBeNull();
    expect(document.body.querySelector('[data-test="copy-booking-link"]')).not.toBeNull();
  });

  it('creates the booking link and copies it to the clipboard', async () => {
    const writeText = vi.fn(() => Promise.resolve());
    Object.defineProperty(navigator, 'clipboard', { value: { writeText }, configurable: true });
    all('[data-test="block"]')[0].click();
    await settle();

    (document.body.querySelector('[data-test="copy-booking-link"]') as HTMLButtonElement).click();
    await settle();

    expect(api.createBookingLink).toHaveBeenCalledWith('a1');
    expect(writeText).toHaveBeenCalledWith(expect.stringContaining('/public/dock-booking/tok'));
    expect(root().querySelector('[data-test="feedback"]')?.textContent).toContain(
      'DOCK_SCHEDULING.UI.link_copied',
    );
  });

  it('switches to the week view and asks the whole week', async () => {
    const week = Array.from(root().querySelectorAll<HTMLElement>('[data-test="view"] label'))[1];
    (week.querySelector('input') as HTMLInputElement).click();
    await settle();

    expect(api.listAppointments).toHaveBeenLastCalledWith(
      expect.objectContaining({
        date_from: expect.stringMatching(/^\d{4}-\d{2}-\d{2}$/),
        per_page: 500,
      }),
    );
    expect(root().querySelector('[data-test="week"]')).not.toBeNull();
  });
});
