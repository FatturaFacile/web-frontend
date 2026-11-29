import { inject } from '@angular/core';
import { patchState, signalStore, withMethods, withState } from '@ngrx/signals';
import { firstValueFrom } from 'rxjs';
import {
  SkiSchoolApiService,
  SsAttendanceEntry,
  SsAvailabilityPayload,
  SsBoard,
  SsBoardFilters,
  SsBookLessonPayload,
  SsCourse,
  SsCourseFilters,
  SsCoursePayload,
  SsCourseStatus,
  SsEnrollPayload,
  SsInstructor,
  SsInstructorFilters,
  SsInstructorPayload,
  SsLesson,
  SsLevelBoard,
  SsPageMeta,
  SsPayoutStatement,
  SsPayoutSummaryRow,
  SsPublicAvailability,
  SsPublicCatalogue,
  SsPublicConfirmation,
  SsPublicCourse,
  SsPublicEnrollPayload,
  SsPublicLessonPayload,
  SsReference,
  SsReschedulePayload,
  SsRotationQuery,
  SsRotationRow,
  SsSettingsPayload,
  SsStats,
  SsTransferMove,
} from '@core';
import { downloadBlob } from '@shared';
import {
  attempt,
  currentMonth,
  failureOf,
  mondayOf,
  SS_OK,
  SsOutcome,
  toIsoDate,
} from './ski-school.util';

export interface SsLookupState {
  reference: SsReference | null;
  instructors: SsInstructor[];
  loaded: boolean;
}

/** Catalogue codes, levels and the active instructors of the selects, loaded once and refreshed after a change. */
export const SkiLookupStore = signalStore(
  { providedIn: 'root' },
  withState<SsLookupState>({ reference: null, instructors: [], loaded: false }),
  withMethods((store, api = inject(SkiSchoolApiService)) => ({
    load: async (force = false): Promise<void> => {
      if (store.loaded() && !force) {
        return;
      }
      try {
        const [reference, instructors] = await Promise.all([
          firstValueFrom(api.getReference()),
          firstValueFrom(api.listInstructors({ is_active: true, per_page: 100 })),
        ]);
        patchState(store, {
          reference: reference.data,
          instructors: instructors.data,
          loaded: true,
        });
      } catch {
        patchState(store, { reference: null, instructors: [], loaded: false });
      }
    },
    saveSettings: (payload: SsSettingsPayload): Promise<SsOutcome> =>
      attempt(async () => {
        const settings = (await firstValueFrom(api.saveSettings(payload))).data;
        const reference = store.reference();
        patchState(store, {
          reference: reference === null ? reference : { ...reference, settings },
        });
      }),
  })),
);

export interface SsDashboardState {
  stats: SsStats | null;
  loading: boolean;
  error: string | null;
}

export const SkiDashboardStore = signalStore(
  withState<SsDashboardState>({ stats: null, loading: false, error: null }),
  withMethods((store, api = inject(SkiSchoolApiService)) => ({
    load: async (): Promise<void> => {
      patchState(store, { loading: true, error: null });
      try {
        patchState(store, { stats: (await firstValueFrom(api.getStats())).data, loading: false });
      } catch (error) {
        patchState(store, { loading: false, error: failureOf(error).errorKey });
      }
    },
  })),
);

export interface SsInstructorsState {
  items: SsInstructor[];
  meta: SsPageMeta | null;
  detail: SsInstructor | null;
  loading: boolean;
  error: string | null;
}

export const SkiInstructorsStore = signalStore(
  withState<SsInstructorsState>({
    items: [],
    meta: null,
    detail: null,
    loading: false,
    error: null,
  }),
  withMethods((store, api = inject(SkiSchoolApiService)) => ({
    load: async (filters: SsInstructorFilters = {}): Promise<void> => {
      patchState(store, { loading: true, error: null });
      try {
        const page = await firstValueFrom(api.listInstructors({ per_page: 50, ...filters }));
        patchState(store, { items: page.data, meta: page.meta ?? null, loading: false });
      } catch (error) {
        patchState(store, { loading: false, error: failureOf(error).errorKey });
      }
    },
    open: async (id: string): Promise<void> => {
      try {
        patchState(store, { detail: (await firstValueFrom(api.getInstructor(id))).data });
      } catch {
        patchState(store, { detail: null });
      }
    },
    close: (): void => patchState(store, { detail: null }),
    save: (payload: SsInstructorPayload, id: string | null): Promise<SsOutcome> =>
      attempt(() => firstValueFrom(api.saveInstructor(payload, id))),
    remove: (id: string): Promise<SsOutcome> =>
      attempt(() => firstValueFrom(api.deleteInstructor(id))),
    addAvailability: (id: string, payload: SsAvailabilityPayload): Promise<SsOutcome> =>
      attempt(() => firstValueFrom(api.addAvailability(id, payload))),
    removeAvailability: (id: string): Promise<SsOutcome> =>
      attempt(() => firstValueFrom(api.removeAvailability(id))),
  })),
);

export interface SsPlanningState {
  board: SsBoard | null;
  date: string;
  slotMinutes: number;
  rotation: SsRotationRow[];
  rotationLoading: boolean;
  lesson: SsLesson | null;
  loading: boolean;
  error: string | null;
}

export const SkiPlanningStore = signalStore(
  withState<SsPlanningState>({
    board: null,
    date: toIsoDate(new Date()),
    slotMinutes: 30,
    rotation: [],
    rotationLoading: false,
    lesson: null,
    loading: false,
    error: null,
  }),
  withMethods((store, api = inject(SkiSchoolApiService)) => ({
    /** Loads the grid of a day; the filters of the secretariat are applied on the loaded day by `filterBoardInstructors`. */
    load: async (
      date: string = store.date(),
      slotMinutes: number = store.slotMinutes(),
    ): Promise<void> => {
      patchState(store, { loading: true, error: null, date, slotMinutes });
      const filters: SsBoardFilters = { date, slot_minutes: slotMinutes };
      try {
        patchState(store, {
          board: (await firstValueFrom(api.getBoard(filters))).data,
          loading: false,
        });
      } catch (error) {
        patchState(store, { loading: false, error: failureOf(error).errorKey });
      }
    },
    loadRotation: async (query: SsRotationQuery): Promise<void> => {
      patchState(store, { rotationLoading: true, rotation: [] });
      try {
        patchState(store, {
          rotation: (await firstValueFrom(api.getRotation(query))).data,
          rotationLoading: false,
        });
      } catch {
        patchState(store, { rotationLoading: false });
      }
    },
    openLesson: async (id: string): Promise<void> => {
      try {
        patchState(store, { lesson: (await firstValueFrom(api.getLesson(id))).data });
      } catch {
        patchState(store, { lesson: null });
      }
    },
    closeLesson: (): void => patchState(store, { lesson: null, rotation: [] }),
    book: (payload: SsBookLessonPayload): Promise<SsOutcome> =>
      attempt(() => firstValueFrom(api.bookLesson(payload))),
    /** Null as the instructor lets the fair rotation pick. */
    assign: (id: string, instructorId: string | null): Promise<SsOutcome> =>
      attempt(() => firstValueFrom(api.assignLesson(id, instructorId))),
    reschedule: (id: string, payload: SsReschedulePayload): Promise<SsOutcome> =>
      attempt(() => firstValueFrom(api.rescheduleLesson(id, payload))),
    cancel: (id: string, noShow = false): Promise<SsOutcome> =>
      attempt(() => firstValueFrom(api.cancelLesson(id, noShow))),
    complete: (id: string): Promise<SsOutcome> =>
      attempt(() => firstValueFrom(api.completeLesson(id))),
  })),
);

export interface SsCoursesState {
  items: SsCourse[];
  meta: SsPageMeta | null;
  board: SsLevelBoard | null;
  weekStart: string;
  detail: SsCourse | null;
  loading: boolean;
  error: string | null;
}

export const SkiCoursesStore = signalStore(
  withState<SsCoursesState>({
    items: [],
    meta: null,
    board: null,
    weekStart: mondayOf(toIsoDate(new Date())),
    detail: null,
    loading: false,
    error: null,
  }),
  withMethods((store, api = inject(SkiSchoolApiService)) => ({
    load: async (filters: SsCourseFilters = {}): Promise<void> => {
      patchState(store, { loading: true, error: null });
      try {
        const page = await firstValueFrom(api.listCourses({ per_page: 50, ...filters }));
        patchState(store, { items: page.data, meta: page.meta ?? null, loading: false });
      } catch (error) {
        patchState(store, { loading: false, error: failureOf(error).errorKey });
      }
    },
    loadBoard: async (
      weekStart: string = store.weekStart(),
      discipline: string | null = null,
      language: string | null = null,
    ): Promise<void> => {
      patchState(store, { loading: true, error: null, weekStart });
      try {
        patchState(store, {
          board: (await firstValueFrom(api.getLevelBoard(weekStart, discipline, language))).data,
          loading: false,
        });
      } catch (error) {
        patchState(store, { loading: false, error: failureOf(error).errorKey });
      }
    },
    open: async (id: string): Promise<void> => {
      try {
        patchState(store, { detail: (await firstValueFrom(api.getCourse(id))).data });
      } catch {
        patchState(store, { detail: null });
      }
    },
    close: (): void => patchState(store, { detail: null }),
    save: (payload: SsCoursePayload, id: string | null): Promise<SsOutcome> =>
      attempt(() => firstValueFrom(api.saveCourse(payload, id))),
    setStatus: (id: string, status: SsCourseStatus): Promise<SsOutcome> =>
      attempt(() => firstValueFrom(api.setCourseStatus(id, status))),
    enroll: (courseId: string, payload: SsEnrollPayload): Promise<SsOutcome> =>
      attempt(() => firstValueFrom(api.enroll(courseId, payload))),
    withdraw: (enrollmentId: string): Promise<SsOutcome> =>
      attempt(() => firstValueFrom(api.withdraw(enrollmentId))),
    transfer: (moves: SsTransferMove[], reason: string | null): Promise<SsOutcome> =>
      attempt(() => firstValueFrom(api.transferStudents(moves, reason))),
    recordAttendance: (
      courseId: string,
      date: string,
      entries: SsAttendanceEntry[],
    ): Promise<SsOutcome> =>
      attempt(() => firstValueFrom(api.recordAttendance(courseId, date, entries))),
    printBibs: (course: SsCourse): Promise<SsOutcome> =>
      attempt(async () => {
        downloadBlob(await firstValueFrom(api.downloadBibs(course.id)), `bibs-${course.code}.pdf`);
      }),
  })),
);

export interface SsPayoutsState {
  month: string;
  summary: SsPayoutSummaryRow[];
  statements: SsPayoutStatement[];
  detail: SsPayoutStatement | null;
  skipped: string[];
  loading: boolean;
  error: string | null;
}

export const SkiPayoutsStore = signalStore(
  withState<SsPayoutsState>({
    month: currentMonth(),
    summary: [],
    statements: [],
    detail: null,
    skipped: [],
    loading: false,
    error: null,
  }),
  withMethods((store, api = inject(SkiSchoolApiService)) => {
    const load = async (month: string = store.month()): Promise<void> => {
      patchState(store, { loading: true, error: null, month });
      try {
        const [summary, statements] = await Promise.all([
          firstValueFrom(api.getPayoutSummary(month)),
          firstValueFrom(api.listStatements(month)),
        ]);
        patchState(store, {
          summary: summary.data.instructors,
          statements: statements.data,
          loading: false,
        });
      } catch (error) {
        patchState(store, { loading: false, error: failureOf(error).errorKey });
      }
    };

    return {
      load,
      open: async (id: string): Promise<void> => {
        try {
          patchState(store, { detail: (await firstValueFrom(api.getStatement(id))).data });
        } catch {
          patchState(store, { detail: null });
        }
      },
      close: (): void => patchState(store, { detail: null }),
      generate: async (instructorId: string | null = null): Promise<SsOutcome> => {
        try {
          const result = (await firstValueFrom(api.generateStatements(store.month(), instructorId)))
            .data;
          patchState(store, { skipped: result.skipped });
          await load();
          return SS_OK;
        } catch (error) {
          return failureOf(error);
        }
      },
      issue: async (id: string): Promise<SsOutcome> => {
        const outcome = await attempt(() => firstValueFrom(api.issueStatement(id)));
        await load();
        return outcome;
      },
      pay: async (id: string): Promise<SsOutcome> => {
        const outcome = await attempt(() => firstValueFrom(api.payStatement(id)));
        await load();
        return outcome;
      },
      discard: async (id: string): Promise<SsOutcome> => {
        const outcome = await attempt(() => firstValueFrom(api.discardStatement(id)));
        patchState(store, { detail: null });
        await load();
        return outcome;
      },
      pdf: (statement: SsPayoutStatement): Promise<SsOutcome> =>
        attempt(async () => {
          downloadBlob(
            await firstValueFrom(api.downloadStatementPdf(statement.id)),
            `${statement.reference}.pdf`,
          );
        }),
    };
  }),
);

export type SsPublicMode = 'lesson' | 'course';

export interface SsPublicState {
  slug: string;
  catalogue: SsPublicCatalogue | null;
  availability: SsPublicAvailability | null;
  courses: SsPublicCourse[];
  confirmation: SsPublicConfirmation | null;
  loading: boolean;
  /** Translation key of the last refusal (a not found portal included). */
  error: string | null;
  notFound: boolean;
}

/** State of the public booking stepper: no sign-in, every call goes to the public endpoints of the school. */
export const SkiPublicBookingStore = signalStore(
  withState<SsPublicState>({
    slug: '',
    catalogue: null,
    availability: null,
    courses: [],
    confirmation: null,
    loading: false,
    error: null,
    notFound: false,
  }),
  withMethods((store, api = inject(SkiSchoolApiService)) => ({
    init: async (slug: string): Promise<void> => {
      patchState(store, { slug, loading: true, error: null, notFound: false });
      try {
        patchState(store, {
          catalogue: (await firstValueFrom(api.getPublicCatalogue(slug))).data,
          loading: false,
        });
      } catch {
        patchState(store, { loading: false, notFound: true });
      }
    },
    loadAvailability: async (
      date: string,
      discipline: string,
      language: string,
      slotMinutes: number,
      slotCount: number,
    ): Promise<void> => {
      patchState(store, { loading: true, error: null, availability: null });
      try {
        const availability = (
          await firstValueFrom(
            api.getPublicAvailability(store.slug(), {
              date,
              discipline,
              language,
              slot_minutes: slotMinutes,
              slot_count: slotCount,
            }),
          )
        ).data;
        patchState(store, { availability, loading: false });
      } catch (error) {
        patchState(store, { loading: false, error: failureOf(error).errorKey });
      }
    },
    loadCourses: async (
      discipline: string,
      language: string,
      levelId: string | null,
    ): Promise<void> => {
      patchState(store, { loading: true, error: null, courses: [] });
      try {
        const courses = (
          await firstValueFrom(
            api.getPublicCourses(store.slug(), {
              discipline,
              language,
              level_id: levelId ?? undefined,
            }),
          )
        ).data;
        patchState(store, { courses, loading: false });
      } catch (error) {
        patchState(store, { loading: false, error: failureOf(error).errorKey });
      }
    },
    bookLesson: async (payload: SsPublicLessonPayload): Promise<SsOutcome> => {
      try {
        patchState(store, {
          confirmation: (await firstValueFrom(api.bookPublicLesson(store.slug(), payload))).data,
        });
        return SS_OK;
      } catch (error) {
        return failureOf(error);
      }
    },
    enroll: async (courseId: string, payload: SsPublicEnrollPayload): Promise<SsOutcome> => {
      try {
        patchState(store, {
          confirmation: (await firstValueFrom(api.enrollPublic(store.slug(), courseId, payload)))
            .data,
        });
        return SS_OK;
      } catch (error) {
        return failureOf(error);
      }
    },
    reset: (): void =>
      patchState(store, { confirmation: null, availability: null, courses: [], error: null }),
  })),
);
