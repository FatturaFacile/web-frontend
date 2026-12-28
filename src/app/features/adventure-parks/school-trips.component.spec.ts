import { TestBed } from '@angular/core/testing';
import { of } from 'rxjs';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { AdventureParksApiService, ApSchoolBooking, I18nService, PermissionsService } from '@core';
import { translateSpy, wrap } from './adventure-parks.testing';
import { SchoolTripsComponent } from './school-trips.component';

const booking = (id: string, status: string): ApSchoolBooking =>
  ({
    id,
    institute_name: 'IC Verdi',
    ipa_office_code: 'UF1A2B',
    split_payment: false,
    visit_date: '2026-10-15',
    start_time: '09:00',
    end_time: '13:00',
    workshops: [],
    picnic_reserved: false,
    paying_students: 20,
    disabled_students: 0,
    accompanying_teachers: 2,
    free_teachers: 1,
    charged_teachers: 1,
    picnic_seats: 0,
    total_amount: '160.00',
    status,
  }) as unknown as ApSchoolBooking;

interface TripsInternals {
  editing(): ApSchoolBooking | null;
  formOpen(): boolean;
  remove(row: ApSchoolBooking): Promise<void>;
}

describe('SchoolTripsComponent', () => {
  const canWrite = vi.fn();
  let api: Record<string, ReturnType<typeof vi.fn>>;

  beforeEach(() => {
    vi.clearAllMocks();
    canWrite.mockReturnValue(true);
    api = {
      getLookups: vi.fn(() => of(wrap({ workshops: [] }))),
      listSchoolBookings: vi.fn(() =>
        of(
          wrap([booking('b-1', 'DRAFT'), booking('b-2', 'CONFIRMED'), booking('b-3', 'INVOICED')]),
        ),
      ),
      quoteSchoolBooking: vi.fn(() => of(wrap(null))),
      deleteSchoolBooking: vi.fn(() => of(null)),
    };
    TestBed.configureTestingModule({
      providers: [
        { provide: AdventureParksApiService, useValue: api },
        { provide: I18nService, useValue: translateSpy() },
        { provide: PermissionsService, useValue: { canWrite } },
      ],
    });
  });

  async function render() {
    const fixture = TestBed.createComponent(SchoolTripsComponent);
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();
    return fixture;
  }

  it('offers the edit until the invoice and the deletion only on a draft', async () => {
    const fixture = await render();
    const root = fixture.nativeElement as HTMLElement;
    const has = (name: string) => root.querySelector(`[data-test="${name}"]`) !== null;

    expect([has('edit-b-1'), has('edit-b-2'), has('edit-b-3')]).toEqual([true, true, false]);
    expect([has('delete-b-1'), has('delete-b-2'), has('delete-b-3')]).toEqual([true, false, false]);

    (root.querySelector('[data-test="edit-b-2"]') as HTMLButtonElement).click();
    const component = fixture.componentInstance as unknown as TripsInternals;
    expect(component.editing()?.id).toBe('b-2');
    expect(component.formOpen()).toBe(true);
  });

  it('hides both from who may not manage the park', async () => {
    canWrite.mockImplementation((module: string) => module !== 'adventure_parks_manage');
    const root = (await render()).nativeElement as HTMLElement;

    expect(root.querySelector('[data-test="edit-b-1"]')).toBeNull();
    expect(root.querySelector('[data-test="delete-b-1"]')).toBeNull();
    expect(root.querySelector('[data-test="confirm-b-1"]')).not.toBeNull();
  });

  it('deletes a draft and reloads the list', async () => {
    const fixture = await render();

    await (fixture.componentInstance as unknown as TripsInternals).remove(booking('b-1', 'DRAFT'));

    expect(api['deleteSchoolBooking']).toHaveBeenCalledWith('b-1');
    expect(api['listSchoolBookings']).toHaveBeenCalledTimes(2);
  });
});
