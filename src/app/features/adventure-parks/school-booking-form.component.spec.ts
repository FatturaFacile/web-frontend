import { TestBed } from '@angular/core/testing';
import { of, throwError } from 'rxjs';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { AdventureParksApiService, ApSchoolBooking, ApWorkshop, I18nService } from '@core';
import { refusal, translateSpy, wrap } from './adventure-parks.testing';
import { SchoolBookingFormComponent } from './school-booking-form.component';
import { SchoolStore } from './school.store';

interface FormInternals {
  form: {
    valid: boolean;
    patchValue(value: object): void;
    controls: { cig_code: { valid: boolean } };
  };
  submit(): Promise<void>;
}

const workshops: ApWorkshop[] = [
  {
    id: 'w-1',
    code: 'BREAD_GRAIN',
    duration_minutes: 120,
    max_participants: 30,
    price_per_student: '8.00',
    is_active: true,
  },
  {
    id: 'w-2',
    code: 'BEES',
    duration_minutes: 90,
    max_participants: 25,
    price_per_student: '7.00',
    is_active: false,
  },
];

const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

describe('SchoolBookingFormComponent', () => {
  let api: Record<string, ReturnType<typeof vi.fn>>;

  beforeEach(() => {
    vi.clearAllMocks();
    document.body
      .querySelectorAll('.cdk-overlay-container')
      .forEach((node) => (node.innerHTML = ''));
    api = {
      quoteSchoolBooking: vi.fn(() =>
        of(
          wrap({ free_teachers: 2, charged_teachers: 1, picnic_seats: 33, total_amount: '240.00' }),
        ),
      ),
      createSchoolBooking: vi.fn(() => of(wrap({ id: 'b-1' }))),
      updateSchoolBooking: vi.fn(() => of(wrap({ id: 'b-1' }))),
      listSchoolBookings: vi.fn(() => of(wrap([]))),
    };
    TestBed.configureTestingModule({
      providers: [
        SchoolStore,
        { provide: AdventureParksApiService, useValue: api },
        { provide: I18nService, useValue: translateSpy() },
      ],
    });
  });

  async function render() {
    const fixture = TestBed.createComponent(SchoolBookingFormComponent);
    fixture.componentRef.setInput('visible', true);
    fixture.componentRef.setInput('workshops', workshops);
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();
    return fixture;
  }

  const internals = (fixture: Awaited<ReturnType<typeof render>>) =>
    fixture.componentInstance as unknown as FormInternals;
  const overlay = (name: string) => document.body.querySelector(`[data-test="${name}"]`);

  const validBooking = {
    institute_name: 'Istituto Comprensivo Verdi',
    ipa_office_code: 'UF1A2B',
    cig_code: 'Z1234567890',
    visit_date: '2026-10-15',
    start_time: '09:00',
    end_time: '13:00',
    workshop_ids: ['w-1'],
    paying_students: 25,
    disabled_students: 1,
    accompanying_teachers: 3,
    picnic_reserved: true,
  };

  it('asks the calculator as soon as it opens and shows teachers, picnic seats and total', async () => {
    const fixture = await render();
    await wait(20);
    fixture.detectChanges();

    expect(api['quoteSchoolBooking']).toHaveBeenCalledWith({
      paying_students: 1,
      disabled_students: 0,
      accompanying_teachers: 0,
      workshop_ids: [],
    });
    expect(overlay('quote-free')?.textContent).toContain('2');
    expect(overlay('quote-charged')?.textContent).toContain('1');
    expect(overlay('quote-picnic')?.textContent).toContain('33');
    expect(overlay('quote-total')?.textContent).toContain('240');
  });

  it('recalculates live, once, after the head count or the workshops change', async () => {
    const fixture = await render();
    await wait(20);
    api['quoteSchoolBooking'].mockClear();

    internals(fixture).form.patchValue({
      paying_students: 25,
      disabled_students: 1,
      accompanying_teachers: 3,
      workshop_ids: ['w-1'],
    });
    await wait(400);

    expect(api['quoteSchoolBooking']).toHaveBeenCalledTimes(1);
    expect(api['quoteSchoolBooking']).toHaveBeenCalledWith({
      paying_students: 25,
      disabled_students: 1,
      accompanying_teachers: 3,
      workshop_ids: ['w-1'],
    });
  });

  it('offers only the active workshops', async () => {
    const fixture = await render();
    const offered = (
      fixture.componentInstance as unknown as { activeWorkshops(): ApWorkshop[] }
    ).activeWorkshops();

    expect(offered.map((workshop) => workshop.code)).toEqual(['BREAD_GRAIN']);
    expect(overlay('workshops')).not.toBeNull();
  });

  it('requires the CIG on a split payment and drops the requirement without it', async () => {
    const fixture = await render();
    const form = internals(fixture).form;
    form.patchValue({ ...validBooking, cig_code: '', split_payment: true });
    expect(form.valid).toBe(false);

    form.patchValue({ cig_code: 'Z1234567890' });
    expect(form.valid).toBe(true);

    form.patchValue({ cig_code: '', split_payment: false });
    expect(form.valid).toBe(true);
  });

  it('creates the booking with the PA data and the picked workshops', async () => {
    const fixture = await render();
    internals(fixture).form.patchValue({
      ...validBooking,
      ipa_office_code: 'uf1a2b',
      split_payment: true,
    });
    const created = vi.fn();
    fixture.componentInstance.created.subscribe(created);
    const closed = vi.fn();
    fixture.componentInstance.closed.subscribe(closed);

    await internals(fixture).submit();

    expect(api['createSchoolBooking']).toHaveBeenCalledWith({
      institute_name: 'Istituto Comprensivo Verdi',
      mechanographic_code: null,
      ipa_office_code: 'UF1A2B',
      cig_code: 'Z1234567890',
      cup_code: null,
      split_payment: true,
      visit_date: '2026-10-15',
      start_time: '09:00',
      end_time: '13:00',
      workshop_ids: ['w-1'],
      picnic_reserved: true,
      paying_students: 25,
      disabled_students: 1,
      accompanying_teachers: 3,
    });
    expect(created).toHaveBeenCalled();
    expect(closed).toHaveBeenCalled();
  });

  it('edits a booking with all of its data, including a workshop that is no longer offered', async () => {
    const booking = {
      id: 'b-1',
      ...validBooking,
      mechanographic_code: null,
      cup_code: null,
      split_payment: true,
      start_time: '09:00:00',
      end_time: '13:00:00',
      workshops: [{ workshop_id: 'w-2', code: 'BEES' }],
      status: 'DRAFT',
    } as unknown as ApSchoolBooking;
    const fixture = TestBed.createComponent(SchoolBookingFormComponent);
    fixture.componentRef.setInput('workshops', workshops);
    fixture.componentRef.setInput('booking', booking);
    fixture.componentRef.setInput('visible', true);
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();
    const offered = (
      fixture.componentInstance as unknown as { activeWorkshops(): ApWorkshop[] }
    ).activeWorkshops();
    expect(offered.map((workshop) => workshop.id)).toEqual(['w-1', 'w-2']);

    await internals(fixture).submit();

    expect(api['createSchoolBooking']).not.toHaveBeenCalled();
    expect(api['updateSchoolBooking']).toHaveBeenCalledWith(
      'b-1',
      expect.objectContaining({
        institute_name: 'Istituto Comprensivo Verdi',
        start_time: '09:00',
        end_time: '13:00',
        workshop_ids: ['w-2'],
        paying_students: 25,
      }),
    );
  });

  it('keeps the dialog open and shows the picnic refusal in the language of the user', async () => {
    api['createSchoolBooking'].mockReturnValue(
      throwError(() => refusal('picnic_capacity_exceeded')),
    );
    const fixture = await render();
    internals(fixture).form.patchValue(validBooking);
    const closed = vi.fn();
    fixture.componentInstance.closed.subscribe(closed);

    await internals(fixture).submit();
    fixture.detectChanges();

    expect(closed).not.toHaveBeenCalled();
    expect(overlay('booking-error')?.textContent).toContain(
      'adventureParks.error.picnic_capacity_exceeded',
    );
  });
});
