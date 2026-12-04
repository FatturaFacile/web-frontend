import { ComponentFixture, TestBed } from '@angular/core/testing';
import { signal } from '@angular/core';
import { provideNzDateFnsAdapter } from 'ng-zorro-antd/core/time';
import { DockSchedulingApiService, TranslateService } from '@core';
import { of } from 'rxjs';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { DockAppointmentDrawerComponent } from './dock-appointment-drawer.component';
import { appointment, dock, wrap } from './dock-scheduling.testing';
import { DockSchedulerStore } from './dock-scheduling.stores';

const availability = {
  date: '2026-06-10',
  duration_minutes: 45,
  docks: [
    {
      dock: { id: '1', code: 'D-1', name: 'Dock 1', dock_type: 'hydraulic_ramp' as const },
      open_windows: [],
      slots: [
        { start: '2026-06-10T08:00:00+02:00', end: '2026-06-10T08:45:00+02:00' },
        { start: '2026-06-10T09:00:00+02:00', end: '2026-06-10T09:45:00+02:00' },
      ],
      bookings: [],
    },
  ],
};

/** Translation stand-in that writes the parameters after the key, so the specs can read the numbers of the screen. */
const translating = {
  instant: (key: string) => key,
  translate: (key: string, params?: Record<string, string | number>) =>
    params ? `${key} ${JSON.stringify(params)}` : key,
  currentLanguage: signal('en'),
  setLanguage: vi.fn(() => Promise.resolve({})),
};

const wait = (ms: number): Promise<void> => new Promise((resolve) => setTimeout(resolve, ms));

describe('DockAppointmentDrawerComponent', () => {
  let fixture: ComponentFixture<DockAppointmentDrawerComponent>;
  const api = {
    getSlotEstimate: vi.fn(),
    getAvailability: vi.fn(),
    createAppointment: vi.fn(),
    rescheduleAppointment: vi.fn(),
  };

  const body = (selector: string): HTMLElement | null =>
    document.body.querySelector<HTMLElement>(selector);
  const settle = async (): Promise<void> => {
    await fixture.whenStable();
    fixture.detectChanges();
  };

  async function create(inputs: Record<string, unknown> = {}): Promise<void> {
    fixture = TestBed.createComponent(DockAppointmentDrawerComponent);
    fixture.componentRef.setInput('docks', [dock('1')]);
    fixture.componentRef.setInput('warehouses', [{ id: 'w1', name: 'Milano' }]);
    fixture.componentRef.setInput('initialDate', '2026-06-10');
    for (const [name, value] of Object.entries(inputs)) {
      fixture.componentRef.setInput(name, value);
    }
    fixture.componentRef.setInput('open', true);
    fixture.detectChanges();
    await settle();
  }

  beforeEach(async () => {
    vi.resetAllMocks();
    api.getSlotEstimate.mockReturnValue(
      of(
        wrap({
          duration_minutes: 45,
          base_minutes: 15,
          pallet_minutes: 30,
          parcel_minutes: 0,
          rounded_to_grid: true,
          grid_minutes: 15,
        }),
      ),
    );
    api.getAvailability.mockReturnValue(of(wrap(availability)));
    api.createAppointment.mockReturnValue(
      of(
        wrap(
          appointment('a9', {
            booking_link: { token: 'tok', path: '/public/dock-booking/tok', expires_at: null },
          }),
        ),
      ),
    );
    api.rescheduleAppointment.mockReturnValue(of(wrap(appointment('a1'))));
    await TestBed.configureTestingModule({
      imports: [DockAppointmentDrawerComponent],
      providers: [
        provideNzDateFnsAdapter(),
        { provide: DockSchedulingApiService, useValue: api },
        { provide: TranslateService, useValue: translating },
        DockSchedulerStore,
      ],
    }).compileComponents();
  });

  it('shows the formula of the dock rules at once and the estimate of the API after the debounce', async () => {
    await create();

    // 15 min + 2 min x 1 pallet, rounded up to the 15 minute grid: 30 min, before the API answers.
    expect(body('[data-test="estimate-minutes"]')?.textContent).toContain('"minutes":30');
    expect(body('[data-test="estimate-formula"]')?.textContent).toContain('"base":15');
    expect(body('[data-test="estimate-formula"]')?.textContent).toContain('"perPallet":2');

    await wait(400);
    await settle();

    expect(api.getSlotEstimate).toHaveBeenCalledWith({ pallet_count: 1, parcel_count: 0 });
    expect(body('[data-test="estimate-minutes"]')?.textContent).toContain('"minutes":45');
  });

  it('asks the free slots of the date with the requirements of the cargo and lists them', async () => {
    await create();
    await wait(400);
    await settle();

    expect(api.getAvailability).toHaveBeenCalledWith(
      expect.objectContaining({
        date: '2026-06-10',
        warehouse_id: 'w1',
        pallet_count: 1,
        requires_cold_chain: 0,
        equipment: [],
      }),
    );
    expect(document.body.querySelectorAll('[data-test="slot"]')).toHaveLength(2);
  });

  it('creates a confirmed appointment in the picked slot and hands over the link of the carrier', async () => {
    await create();
    await wait(400);
    await settle();
    (document.body.querySelectorAll('[data-test="slot"]')[1] as HTMLButtonElement).click();
    await settle();

    expect(body('[data-test="picked-slot"]')).not.toBeNull();

    (body('[data-test="save"]') as HTMLButtonElement).click();
    await settle();

    expect(api.createAppointment).toHaveBeenCalledWith(
      expect.objectContaining({
        loading_dock_id: '1',
        scheduled_start_at: '2026-06-10T09:00:00+02:00',
        warehouse_id: 'w1',
        pallet_count: 1,
        send_link: true,
      }),
    );
    expect(body('[data-test="created"]')).not.toBeNull();
    expect((body('[data-test="link-url"]') as HTMLInputElement).value).toContain(
      '/public/dock-booking/tok',
    );
  });

  it('creates a pending appointment when no slot is picked, for the carrier to book', async () => {
    await create();
    await wait(400);
    await settle();

    (body('[data-test="save"]') as HTMLButtonElement).click();
    await settle();

    expect(api.createAppointment).toHaveBeenCalledWith(
      expect.objectContaining({
        scheduled_start_at: null,
        loading_dock_id: null,
        warehouse_id: 'w1',
      }),
    );
  });

  it('moves an appointment: only the slot is asked and the save needs a picked one', async () => {
    await create({ appointment: appointment('a1') });
    await wait(400);
    await settle();

    expect(body('[data-test="reference-type"]')).toBeNull();
    expect(api.getAvailability).toHaveBeenCalledWith(
      expect.objectContaining({ exclude_appointment_id: 'a1' }),
    );
    expect((body('[data-test="save"]') as HTMLButtonElement).disabled).toBe(true);

    (document.body.querySelectorAll('[data-test="slot"]')[0] as HTMLButtonElement).click();
    await settle();
    (body('[data-test="save"]') as HTMLButtonElement).click();
    await settle();

    expect(api.rescheduleAppointment).toHaveBeenCalledWith('a1', {
      loading_dock_id: '1',
      scheduled_start_at: '2026-06-10T08:00:00+02:00',
    });
  });
});
