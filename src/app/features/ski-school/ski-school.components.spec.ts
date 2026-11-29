import { TestBed } from '@angular/core/testing';
import { ActivatedRoute, convertToParamMap, provideRouter } from '@angular/router';
import { provideNzIcons } from 'ng-zorro-antd/icon';
import { of } from 'rxjs';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { CrmApiService, SkiSchoolApiService, TranslateService } from '@core';
import { icons } from '../../icons-provider';
import { SkiSchoolCoursesComponent } from './ski-school-courses.component';
import { SkiSchoolDashboardComponent } from './ski-school-dashboard.component';
import { SkiSchoolInstructorsComponent } from './ski-school-instructors.component';
import { SkiSchoolPayoutsComponent } from './ski-school-payouts.component';
import { SkiSchoolPlanningComponent } from './ski-school-planning.component';
import { SkiSchoolPublicBookingComponent } from './ski-school-public-booking.component';
import {
  board,
  boardInstructor,
  boardLesson,
  course,
  enrollment,
  instructor,
  pageMeta,
  reference,
  rotationRow,
  stats,
  summaryRow,
  translateSpy,
  wrap,
} from './ski-school.testing';

describe('ski school screens', () => {
  let api: Record<string, ReturnType<typeof vi.fn>>;

  beforeEach(() => {
    const blue = course('c-1', {
      capacity: 2,
      enrollments: [
        enrollment('e-1', { class_id: 'c-1' }),
        enrollment('e-2', { class_id: 'c-1', bib_number: 2 }),
      ],
    });
    const red = course('c-2', {
      capacity: 1,
      enrollments: [enrollment('e-3', { class_id: 'c-2' })],
    });
    api = {
      getStats: vi.fn(() => of(wrap(stats()))),
      getReference: vi.fn(() => of(wrap(reference()))),
      listInstructors: vi.fn(() =>
        of(wrap([instructor('i-1'), instructor('i-2', { is_active: false })], pageMeta)),
      ),
      getBoard: vi.fn(() =>
        of(
          wrap(
            board(
              [
                boardInstructor('i-1', { languages: ['IT'], lessons: [boardLesson('l-1')] }),
                boardInstructor('i-2', { name: 'Marie Dupont', languages: ['FR', 'EN'] }),
              ],
              { unassigned: [boardLesson('l-9', { instructor_id: null, status: 'REQUESTED' })] },
            ),
          ),
        ),
      ),
      getRotation: vi.fn(() =>
        of(
          wrap([
            rotationRow('i-1', { rank: 1, hours_in_period: 2, is_requested: true }),
            rotationRow('i-2', {
              rank: null,
              eligible: false,
              hours_in_period: 8,
              reasons: ['language_mismatch'],
            }),
          ]),
        ),
      ),
      getLesson: vi.fn(() =>
        of(
          wrap({
            id: 'l-9',
            reference: 'SKL-9',
            instructor_id: null,
            instructor_name: null,
            requested_instructor_id: 'i-1',
            is_nominated: false,
            assignment_method: 'PENDING',
            discipline: 'alpine_ski',
            language_code: 'IT',
            level_id: null,
            lesson_date: '2028-02-01',
            start_time: '09:00',
            end_time: '09:55',
            slot_minutes: 55,
            slot_count: 1,
            duration_minutes: 55,
            participants: 1,
            customer_contact_id: null,
            customer_name: 'Hans',
            customer_email: null,
            customer_phone: null,
            meeting_point: null,
            price_net: '82.50',
            vat_regime: 'IT_EXEMPT_ART10_N20',
            vat_legal_reference: 'Art. 10 n. 20 DPR 633/72',
            status: 'REQUESTED',
            source: 'BACK_OFFICE',
            invoice_id: null,
            addons_invoice_id: null,
            completed_at: null,
            notes: null,
            package_items: [],
          }),
        ),
      ),
      assignLesson: vi.fn(() => of(wrap({}))),
      listCourses: vi.fn(() => of(wrap([blue, red], pageMeta))),
      getLevelBoard: vi.fn(() =>
        of(wrap({ week_start: '2028-02-05', groups: [blue, red], levels: [] })),
      ),
      transferStudents: vi.fn(() => of(wrap([]))),
      getPayoutSummary: vi.fn(() =>
        of(
          wrap({
            month: '2028-02',
            instructors: [
              summaryRow('i-1'),
              summaryRow('i-2', { gross_total: 100, retention_total: 10, net_payable: 90 }),
            ],
          }),
        ),
      ),
      listStatements: vi.fn(() => of(wrap([]))),
      getPublicCatalogue: vi.fn(() =>
        of(
          wrap({
            disciplines: ['alpine_ski', 'snowboard'],
            languages: ['IT', 'EN'],
            slot_minutes: [30, 55],
            max_slots_per_lesson: 8,
            levels: [],
            addons: [{ item_type: 'SKIPASS', unit_price_net: 55, vat_rate: 10 }],
            lesson_hourly_price: 90,
            currency: 'EUR',
            vat_regime: 'IT_EXEMPT_ART10_N20',
            vat_legal_reference: 'Art. 10 n. 20 DPR 633/72',
            meeting_point: null,
          }),
        ),
      ),
    };
    TestBed.configureTestingModule({
      providers: [
        provideRouter([]),
        { provide: SkiSchoolApiService, useValue: api },
        {
          provide: CrmApiService,
          useValue: { getContacts: vi.fn(() => of({ data: [], meta: pageMeta })) },
        },
        {
          provide: ActivatedRoute,
          useValue: {
            paramMap: of(convertToParamMap({ slug: 'school-abc' })),
            snapshot: { paramMap: convertToParamMap({ slug: 'school-abc' }) },
          },
        },
        { provide: TranslateService, useValue: translateSpy() },
        provideNzIcons(icons),
      ],
    });
  });

  async function render<T>(component: new () => T) {
    const fixture = TestBed.createComponent(component);
    fixture.detectChanges();
    await fixture.whenStable();
    // The stores settle through promises the zoneless scheduler does not track: let them run.
    await new Promise<void>((resolve) => setTimeout(resolve));
    fixture.detectChanges();
    return fixture;
  }

  const text = (root: HTMLElement) => root.textContent ?? '';

  it('shows the KPI cards and the unassigned banner of the dashboard', async () => {
    const root = (await render(SkiSchoolDashboardComponent)).nativeElement as HTMLElement;

    expect(root.querySelector('[data-test="kpi-today"]')?.textContent).toContain('5');
    expect(root.querySelector('[data-test="unassigned-banner"]')).not.toBeNull();
    expect(root.querySelector('[data-test="license-banner"]')).not.toBeNull();
    expect(root.querySelector('[data-test="public-link"]')?.textContent).toContain(
      '/ski-school/book/school-abc',
    );
  });

  it('lists the roster with languages and the retention rule', async () => {
    const root = (await render(SkiSchoolInstructorsComponent)).nativeElement as HTMLElement;

    expect(root.querySelectorAll('[data-test="instructor-row"]')).toHaveLength(2);
    expect(text(root)).toContain('skiSchool.retentionMode.PERCENT');
    expect(text(root)).toContain('IT');
  });

  it('draws one row per instructor and filters instantly by language badge', async () => {
    const fixture = await render(SkiSchoolPlanningComponent);
    const root = fixture.nativeElement as HTMLElement;

    expect(root.querySelectorAll('[data-test="board-row"]')).toHaveLength(2);
    expect(root.querySelectorAll('[data-test="board-lesson"]')).toHaveLength(1);
    expect(root.querySelector('[data-test="unassigned-strip"]')).not.toBeNull();
    expect(root.querySelectorAll('[data-test="language-badge"]').length).toBeGreaterThanOrEqual(4);

    const component = fixture.componentInstance as unknown as {
      setFilter(change: { language?: string }): void;
    };
    component.setFilter({ language: 'FR' });
    fixture.detectChanges();

    expect(root.querySelectorAll('[data-test="board-row"]')).toHaveLength(1);
    expect(text(root)).toContain('Marie Dupont');
  });

  it('shows the rotation ranking with the reasons of the instructors that cannot take the slot', async () => {
    const fixture = await render(SkiSchoolPlanningComponent);
    const component = fixture.componentInstance as unknown as {
      openLesson(lesson: { id: string }): Promise<void>;
      openAssign(id: string): Promise<void>;
    };

    await component.openLesson({ id: 'l-9' });
    await component.openAssign('l-9');
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();

    const root = fixture.nativeElement as HTMLElement;
    const rows = document.body.querySelectorAll('[data-test="rank-row"]');
    expect(rows.length).toBeGreaterThanOrEqual(2);
    expect(document.body.textContent).toContain('skiSchool.reason.language_mismatch');
    expect(document.body.textContent).toContain('skiSchool.label.requested');
    expect(api['getRotation']).toHaveBeenCalled();
    expect(root).toBeTruthy();
  });

  it('draws the level board and blocks the transfer when a group would overflow', async () => {
    const fixture = await render(SkiSchoolCoursesComponent);
    const root = fixture.nativeElement as HTMLElement;
    const component = fixture.componentInstance as unknown as {
      select(id: string, target: string | null): void;
    };

    expect(root.querySelectorAll('[data-test="level-group"]')).toHaveLength(2);
    expect(root.querySelector('[data-test="capacity-warning"]')).toBeNull();

    component.select('e-1', 'c-2');
    fixture.detectChanges();

    expect(root.querySelector('[data-test="capacity-warning"]')).not.toBeNull();
    expect((root.querySelector('[data-test="transfer"]') as HTMLButtonElement).disabled).toBe(true);

    // Swapping the two students keeps both groups within their capacity.
    component.select('e-3', 'c-1');
    fixture.detectChanges();

    expect(root.querySelector('[data-test="capacity-warning"]')).toBeNull();
    expect((root.querySelector('[data-test="transfer"]') as HTMLButtonElement).disabled).toBe(
      false,
    );
  });

  it('totals the month of payouts', async () => {
    const root = (await render(SkiSchoolPayoutsComponent)).nativeElement as HTMLElement;

    expect(root.querySelectorAll('[data-test="payout-row"]')).toHaveLength(2);
    expect(root.querySelector('[data-test="total-gross"]')?.textContent).toContain('500.00');
    expect(root.querySelector('[data-test="total-net"]')?.textContent).toContain('450.00');
  });

  it('opens the public stepper on the first step with the discipline and language choice', async () => {
    const root = (await render(SkiSchoolPublicBookingComponent)).nativeElement as HTMLElement;

    expect(api['getPublicCatalogue']).toHaveBeenCalledWith('school-abc');
    expect(root.querySelector('[data-test="mode"]')).not.toBeNull();
    expect((root.querySelector('[data-test="next"]') as HTMLButtonElement).disabled).toBe(true);
  });
});
