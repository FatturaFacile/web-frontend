import { computed, inject } from '@angular/core';
import { patchState, signalStore, withComputed, withMethods, withState } from '@ngrx/signals';
import { firstValueFrom } from 'rxjs';
import {
  UniAssessPayload,
  UniBoardRow,
  UniBooking,
  UniCareer,
  UniCareerCatalog,
  UniCareerDetail,
  UniCareerEvent,
  UniCareerFees,
  UniCareerGraduation,
  UniCareerPayload,
  UniCourse,
  UniCoursePayload,
  UniDashboard,
  UniDiplomaSupplement,
  UniEnrollmentStatus,
  UniExamSession,
  UniExportKind,
  UniExportParams,
  UniFee,
  UniFilters,
  UniGradeEntry,
  UniGradeScale,
  UniGraduatePayload,
  UniMe,
  UniMobility,
  UniMobilityPayload,
  UniPageMeta,
  UniPlanPreview,
  UniPrerequisite,
  UniPrerequisitePayload,
  UniProgram,
  UniProgramPayload,
  UniRecognitionResult,
  UniSessionPayload,
  UniSignPayload,
  UniSimulation,
  UniSimulationExam,
  UniStudyPlan,
  UniThesis,
  UniThesisPayload,
  UniTor,
  UniTranscript,
  UniTransferInItem,
  UniversitySisApiService,
} from '@core';
import { downloadBlob } from '@shared';
import {
  attempt,
  exportBlobs,
  isStaff,
  ownCareerId,
  personasOf,
  UNI_OK,
  UniOutcome,
  UniPersona,
} from './university.util';

export const DEFAULT_PAGE_SIZE = 25;

/** Replaces the item with the same id, or puts the new one first. */
export function upsert<T extends { id: string }>(items: readonly T[], item: T): T[] {
  return items.some((current) => current.id === item.id)
    ? items.map((current) => (current.id === item.id ? item : current))
    : [item, ...items];
}

/** Downloads a blob an API call returned. */
async function downloadFrom(source: Promise<Blob>, filename: string): Promise<UniOutcome> {
  return attempt(async () => downloadBlob(await source, filename));
}

// --- Persona and career selection ---

export interface UniPersonaState {
  me: UniMe | null;
  loaded: boolean;
  careerId: string | null;
  dashboard: UniDashboard | null;
}

/** Who the signed in user is for the module (registrar, teacher, student) and the career the pages work on. */
export const UniPersonaStore = signalStore(
  { providedIn: 'root' },
  withState<UniPersonaState>({ me: null, loaded: false, careerId: null, dashboard: null }),
  withComputed((store) => ({
    personas: computed<UniPersona[]>(() => personasOf(store.me())),
    staff: computed(() => isStaff(store.me())),
    registrar: computed(() => store.me()?.is_registrar ?? false),
  })),
  withMethods((store, api = inject(UniversitySisApiService)) => ({
    load: async (force = false): Promise<void> => {
      if (store.loaded() && !force) {
        return;
      }
      try {
        const me = await firstValueFrom(api.getMe());
        patchState(store, { me, loaded: true, careerId: store.careerId() ?? ownCareerId(me) });
        if (isStaff(me)) {
          try {
            patchState(store, { dashboard: await firstValueFrom(api.getDashboard()) });
          } catch {
            patchState(store, { dashboard: null });
          }
        }
      } catch {
        patchState(store, { me: null, loaded: false });
      }
    },
    selectCareer: (careerId: string | null): void => patchState(store, { careerId }),
  })),
);

// --- Programs, courses and prerequisites ---

export interface UniProgramsState {
  items: UniProgram[];
  meta: UniPageMeta | null;
  filters: UniFilters;
  loading: boolean;
  error: UniOutcome | null;
  selected: UniProgram | null;
  courses: UniCourse[];
  prerequisites: UniPrerequisite[];
}

export const UniProgramsStore = signalStore(
  withState<UniProgramsState>({
    items: [],
    meta: null,
    filters: { per_page: DEFAULT_PAGE_SIZE, page: 1 },
    loading: false,
    error: null,
    selected: null,
    courses: [],
    prerequisites: [],
  }),
  withMethods((store, api = inject(UniversitySisApiService)) => {
    const reloadCatalog = async (): Promise<void> => {
      const id = store.selected()?.id;
      if (id === undefined) {
        return;
      }
      const catalog = await firstValueFrom(api.getProgramCatalog(id));
      patchState(store, {
        selected: catalog.program,
        courses: catalog.courses,
        prerequisites: catalog.prerequisites,
      });
    };
    const load = async (filters?: UniFilters): Promise<void> => {
      const next = { ...store.filters(), ...(filters ?? {}) };
      patchState(store, { loading: true, filters: next, error: null });
      try {
        const page = await firstValueFrom(api.listPrograms(next));
        patchState(store, { items: page.items, meta: page.meta, loading: false });
      } catch (error) {
        patchState(store, { loading: false, error: await attempt(() => Promise.reject(error)) });
      }
    };
    return {
      load,
      select: async (program: UniProgram | null): Promise<UniOutcome> => {
        patchState(store, { selected: program, courses: [], prerequisites: [] });
        return program === null ? UNI_OK : attempt(reloadCatalog);
      },
      saveProgram: (id: string | null, payload: UniProgramPayload): Promise<UniOutcome> =>
        attempt(async () => {
          const saved = await firstValueFrom(
            id === null ? api.createProgram(payload) : api.updateProgram(id, payload),
          );
          patchState(store, { items: upsert(store.items(), saved) });
          if (store.selected()?.id === saved.id) {
            patchState(store, { selected: saved });
          }
        }),
      deleteProgram: (id: string): Promise<UniOutcome> =>
        attempt(async () => {
          await firstValueFrom(api.deleteProgram(id));
          patchState(store, {
            items: store.items().filter((item) => item.id !== id),
            selected: store.selected()?.id === id ? null : store.selected(),
          });
        }),
      saveCourse: (id: string | null, payload: UniCoursePayload): Promise<UniOutcome> =>
        attempt(async () => {
          await firstValueFrom(
            id === null ? api.createCourse(payload) : api.updateCourse(id, payload),
          );
          await reloadCatalog();
        }),
      deleteCourse: (id: string): Promise<UniOutcome> =>
        attempt(async () => {
          await firstValueFrom(api.deleteCourse(id));
          await reloadCatalog();
        }),
      savePrerequisite: (payload: UniPrerequisitePayload): Promise<UniOutcome> =>
        attempt(async () => {
          await firstValueFrom(api.savePrerequisite(payload));
          await reloadCatalog();
        }),
      deletePrerequisite: (id: string): Promise<UniOutcome> =>
        attempt(async () => {
          await firstValueFrom(api.deletePrerequisite(id));
          await reloadCatalog();
        }),
    };
  }),
);

// --- Careers (admission, life cycle) ---

export interface UniCareersState {
  items: UniCareer[];
  meta: UniPageMeta | null;
  filters: UniFilters;
  loading: boolean;
  error: UniOutcome | null;
  detail: UniCareerDetail | null;
  events: UniCareerEvent[];
  programs: UniProgram[];
  courses: UniCourse[];
}

export const UniCareersStore = signalStore(
  withState<UniCareersState>({
    items: [],
    meta: null,
    filters: { per_page: DEFAULT_PAGE_SIZE, page: 1 },
    loading: false,
    error: null,
    detail: null,
    events: [],
    programs: [],
    courses: [],
  }),
  withMethods((store, api = inject(UniversitySisApiService)) => {
    const load = async (filters?: UniFilters): Promise<void> => {
      const next = { ...store.filters(), ...(filters ?? {}) };
      patchState(store, { loading: true, filters: next, error: null });
      try {
        const page = await firstValueFrom(api.listCareers(next));
        patchState(store, { items: page.items, meta: page.meta, loading: false });
      } catch (error) {
        patchState(store, { loading: false, error: await attempt(() => Promise.reject(error)) });
      }
    };
    const loadDetail = async (id: string): Promise<void> => {
      const [detail, events] = await Promise.all([
        firstValueFrom(api.getCareer(id)),
        firstValueFrom(api.getEvents(id)),
      ]);
      const catalog = await firstValueFrom(api.getProgramCatalog(detail.program.id)).catch(
        () => null,
      );
      patchState(store, { detail, events, courses: catalog?.courses ?? [] });
    };
    const apply = (career: UniCareer): void => {
      patchState(store, { items: upsert(store.items(), career) });
      if (store.detail()?.career.id === career.id) {
        patchState(store, { detail: { ...store.detail()!, career } });
      }
    };
    const act = (id: string, work: () => Promise<UniCareer>): Promise<UniOutcome> =>
      attempt(async () => {
        apply(await work());
        if (store.detail()?.career.id === id) {
          patchState(store, { events: await firstValueFrom(api.getEvents(id)) });
        }
      });
    return {
      load,
      loadDetail: (id: string): Promise<UniOutcome> => attempt(() => loadDetail(id)),
      loadPrograms: async (): Promise<void> => {
        try {
          patchState(store, {
            programs: (await firstValueFrom(api.listPrograms({ per_page: 200 }))).items,
          });
        } catch {
          patchState(store, { programs: [] });
        }
      },
      preEnroll: (payload: UniCareerPayload): Promise<UniOutcome> =>
        attempt(async () => apply(await firstValueFrom(api.createCareer(payload)))),
      update: (id: string, payload: Partial<UniCareerPayload>): Promise<UniOutcome> =>
        act(id, () => firstValueFrom(api.updateCareer(id, payload))),
      rank: (payload: {
        degree_program_id: string;
        cohort_year: number;
        seats: number;
      }): Promise<UniOutcome> =>
        attempt(async () => {
          await firstValueFrom(api.rankAdmissions(payload));
          await load({
            degree_program_id: payload.degree_program_id,
            cohort_year: payload.cohort_year,
            order: 'admission',
            page: 1,
          });
        }),
      matriculate: (id: string): Promise<UniOutcome> =>
        act(id, () => firstValueFrom(api.matriculate(id))),
      changeStatus: (
        id: string,
        status: UniEnrollmentStatus,
        notes: string | null,
      ): Promise<UniOutcome> => act(id, () => firstValueFrom(api.changeStatus(id, status, notes))),
      renew: (id: string, academicYear: string): Promise<UniOutcome> =>
        act(id, () => firstValueFrom(api.renew(id, academicYear))),
      switchProgram: (
        id: string,
        programId: string,
        recognitions: { from_course_id: string; to_course_id: string }[],
      ): Promise<UniOutcome> =>
        act(id, () => firstValueFrom(api.switchProgram(id, programId, recognitions))),
      transferIn: (
        id: string,
        institution: string,
        items: UniTransferInItem[],
        notes: string | null,
      ): Promise<UniOutcome> =>
        act(id, () => firstValueFrom(api.transferIn(id, institution, items, notes))),
      transferOut: (id: string, institution: string, notes: string | null): Promise<UniOutcome> =>
        act(id, () => firstValueFrom(api.transferOut(id, institution, notes))),
    };
  }),
);

// --- Tuition ---

export interface UniTuitionState {
  items: UniFee[];
  meta: UniPageMeta | null;
  filters: UniFilters;
  loading: boolean;
  error: UniOutcome | null;
  careerFees: UniCareerFees | null;
}

export const UniTuitionStore = signalStore(
  withState<UniTuitionState>({
    items: [],
    meta: null,
    filters: { per_page: 50, page: 1 },
    loading: false,
    error: null,
    careerFees: null,
  }),
  withComputed((store) => ({
    blocked: computed(() => (store.careerFees()?.overdue_installments ?? 0) > 0),
  })),
  withMethods((store, api = inject(UniversitySisApiService)) => {
    const load = async (filters?: UniFilters): Promise<void> => {
      const next = { ...store.filters(), ...(filters ?? {}) };
      patchState(store, { loading: true, filters: next, error: null });
      try {
        const page = await firstValueFrom(api.listFees(next));
        patchState(store, { items: page.items, meta: page.meta, loading: false });
      } catch (error) {
        patchState(store, { loading: false, error: await attempt(() => Promise.reject(error)) });
      }
    };
    const loadCareer = async (careerId: string): Promise<void> => {
      patchState(store, { careerFees: await firstValueFrom(api.getCareerFees(careerId)) });
    };
    return {
      load,
      loadCareer: (careerId: string): Promise<UniOutcome> => attempt(() => loadCareer(careerId)),
      assess: (careerId: string, payload: UniAssessPayload): Promise<UniOutcome> =>
        attempt(async () => {
          await firstValueFrom(api.assess(careerId, payload));
          await loadCareer(careerId);
        }),
      markPaid: (fee: UniFee): Promise<UniOutcome> =>
        attempt(async () => {
          const paid = await firstValueFrom(api.markPaid(fee.id));
          patchState(store, { items: upsert(store.items(), paid) });
          if (store.careerFees() !== null) {
            await loadCareer(fee.student_career_id);
          }
        }),
      sweepOverdue: (): Promise<UniOutcome> =>
        attempt(async () => {
          await firstValueFrom(api.sweepOverdue());
          await load();
        }),
      /** Runs an institutional export and offers every file to the browser. */
      runExport: (kind: UniExportKind, params: UniExportParams): Promise<UniOutcome> =>
        attempt(async () => {
          const result = await firstValueFrom(api.runExport(kind, params));
          for (const file of exportBlobs(result)) {
            downloadBlob(file.blob, file.filename);
          }
        }),
    };
  }),
);

// --- Study plans ---

export interface UniPlansState {
  catalog: UniCareerCatalog | null;
  plans: UniStudyPlan[];
  selected: string[];
  preview: UniPlanPreview | null;
  editing: UniStudyPlan | null;
  queue: UniStudyPlan[];
  queueMeta: UniPageMeta | null;
  loading: boolean;
  previewing: boolean;
}

export const UniPlansStore = signalStore(
  withState<UniPlansState>({
    catalog: null,
    plans: [],
    selected: [],
    preview: null,
    editing: null,
    queue: [],
    queueMeta: null,
    loading: false,
    previewing: false,
  }),
  withComputed((store) => ({
    selectedSet: computed(() => new Set(store.selected())),
    locks: computed(() => store.preview()?.locks ?? {}),
    passed: computed(
      () => new Set(store.catalog()?.passed_course_ids ?? store.preview()?.passed_course_ids ?? []),
    ),
  })),
  withMethods((store, api = inject(UniversitySisApiService)) => {
    let previewToken = 0;
    const runPreview = async (careerId: string): Promise<void> => {
      const token = ++previewToken;
      patchState(store, { previewing: true });
      try {
        const preview = await firstValueFrom(api.previewPlan(careerId, store.selected()));
        if (token === previewToken) {
          patchState(store, { preview, previewing: false });
        }
      } catch {
        if (token === previewToken) {
          patchState(store, { previewing: false });
        }
      }
    };
    const loadPlans = async (careerId: string): Promise<void> => {
      patchState(store, { plans: await firstValueFrom(api.getCareerPlans(careerId)) });
    };
    return {
      loadCareer: async (careerId: string): Promise<UniOutcome> => {
        patchState(store, { loading: true, selected: [], editing: null, preview: null });
        const outcome = await attempt(async () => {
          const [catalog, plans] = await Promise.all([
            firstValueFrom(api.getCareerCatalog(careerId)),
            firstValueFrom(api.getCareerPlans(careerId)),
          ]);
          patchState(store, { catalog, plans });
        });
        patchState(store, { loading: false });
        if (outcome.ok) {
          await runPreview(careerId);
        }
        return outcome;
      },
      setSelection: (courseIds: string[]): void => patchState(store, { selected: courseIds }),
      requestPreview: runPreview,
      edit: (plan: UniStudyPlan | null): void =>
        patchState(store, { editing: plan, selected: plan?.selected_course_ids ?? [] }),
      saveDraft: (
        careerId: string,
        academicYear: string,
        curriculum: string | null,
      ): Promise<UniOutcome> =>
        attempt(async () => {
          const editing = store.editing();
          const plan =
            editing === null
              ? await firstValueFrom(
                  api.createPlan(careerId, {
                    academic_year: academicYear,
                    curriculum,
                    course_ids: store.selected(),
                  }),
                )
              : await firstValueFrom(
                  api.updatePlan(editing.id, { curriculum, course_ids: store.selected() }),
                );
          patchState(store, { editing: plan });
          await loadPlans(careerId);
        }),
      submit: (careerId: string, planId: string): Promise<UniOutcome> =>
        attempt(async () => {
          patchState(store, { editing: await firstValueFrom(api.submitPlan(planId)) });
          await loadPlans(careerId);
        }),
      loadQueue: async (filters: UniFilters = { status: 'submitted' }): Promise<void> => {
        try {
          const page = await firstValueFrom(
            api.listPlans({ per_page: DEFAULT_PAGE_SIZE, ...filters }),
          );
          patchState(store, { queue: page.items, queueMeta: page.meta });
        } catch {
          patchState(store, { queue: [], queueMeta: null });
        }
      },
      approve: (planId: string): Promise<UniOutcome> =>
        attempt(async () => {
          const plan = await firstValueFrom(api.approvePlan(planId));
          patchState(store, { queue: store.queue().filter((item) => item.id !== plan.id) });
        }),
      reject: (planId: string, reason: string): Promise<UniOutcome> =>
        attempt(async () => {
          const plan = await firstValueFrom(api.rejectPlan(planId, reason));
          patchState(store, { queue: store.queue().filter((item) => item.id !== plan.id) });
        }),
    };
  }),
);

// --- Exams: teacher console ---

export interface UniExamsState {
  items: UniExamSession[];
  meta: UniPageMeta | null;
  filters: UniFilters;
  loading: boolean;
  error: UniOutcome | null;
  courses: UniCourse[];
  bookings: UniBooking[];
  active: UniExamSession | null;
  sealValid: boolean | null;
}

export const UniExamsStore = signalStore(
  withState<UniExamsState>({
    items: [],
    meta: null,
    filters: { per_page: DEFAULT_PAGE_SIZE, page: 1 },
    loading: false,
    error: null,
    courses: [],
    bookings: [],
    active: null,
    sealValid: null,
  }),
  withMethods((store, api = inject(UniversitySisApiService)) => {
    const load = async (filters?: UniFilters): Promise<void> => {
      const next = { ...store.filters(), ...(filters ?? {}) };
      patchState(store, { loading: true, filters: next, error: null });
      try {
        const page = await firstValueFrom(api.listSessions(next));
        patchState(store, { items: page.items, meta: page.meta, loading: false });
      } catch (error) {
        patchState(store, { loading: false, error: await attempt(() => Promise.reject(error)) });
      }
    };
    const refreshSession = (session: UniExamSession): void => {
      patchState(store, { items: upsert(store.items(), session) });
      if (store.active()?.id === session.id) {
        patchState(store, { active: session });
      }
    };
    const loadBookings = async (id: string): Promise<void> => {
      patchState(store, { bookings: await firstValueFrom(api.getSessionBookings(id)) });
    };
    return {
      load,
      loadCourses: async (): Promise<void> => {
        try {
          patchState(store, {
            courses: (await firstValueFrom(api.listCourses({ per_page: 200 }))).items,
          });
        } catch {
          patchState(store, { courses: [] });
        }
      },
      open: async (session: UniExamSession | null): Promise<UniOutcome> => {
        patchState(store, { active: session, bookings: [], sealValid: null });
        return session === null ? UNI_OK : attempt(() => loadBookings(session.id));
      },
      saveSession: (id: string | null, payload: UniSessionPayload): Promise<UniOutcome> =>
        attempt(async () =>
          refreshSession(
            await firstValueFrom(
              id === null ? api.createSession(payload) : api.updateSession(id, payload),
            ),
          ),
        ),
      deleteSession: (id: string): Promise<UniOutcome> =>
        attempt(async () => {
          await firstValueFrom(api.deleteSession(id));
          patchState(store, {
            items: store.items().filter((item) => item.id !== id),
            active: store.active()?.id === id ? null : store.active(),
          });
        }),
      closeBooking: (id: string): Promise<UniOutcome> =>
        attempt(async () => refreshSession(await firstValueFrom(api.closeBooking(id)))),
      enterGrades: (id: string, grades: UniGradeEntry[]): Promise<UniOutcome> =>
        attempt(async () => {
          await firstValueFrom(api.enterGrades(id, grades));
          await loadBookings(id);
        }),
      publish: (id: string): Promise<UniOutcome> =>
        attempt(async () => {
          refreshSession(await firstValueFrom(api.publishGrades(id)));
          await loadBookings(id);
        }),
      silentConsent: (id: string): Promise<UniOutcome> =>
        attempt(async () => {
          await firstValueFrom(api.applySilentConsent(id));
          await loadBookings(id);
        }),
      sign: (id: string, payload: UniSignPayload): Promise<UniOutcome> =>
        attempt(async () => {
          refreshSession(await firstValueFrom(api.closeMinutes(id, payload)));
          await loadBookings(id);
        }),
      verifySeal: (id: string): Promise<UniOutcome> =>
        attempt(async () =>
          patchState(store, { sealValid: (await firstValueFrom(api.verifySeal(id))).valid }),
        ),
    };
  }),
);

// --- Booklet: booking board, booklet, simulator ---

export interface UniBookletState {
  board: UniBoardRow[];
  bookings: UniBooking[];
  transcript: UniTranscript | null;
  fees: UniCareerFees | null;
  scale: UniGradeScale | null;
  simulation: UniSimulation | null;
  simulating: boolean;
  loading: boolean;
}

export const UniBookletStore = signalStore(
  withState<UniBookletState>({
    board: [],
    bookings: [],
    transcript: null,
    fees: null,
    scale: null,
    simulation: null,
    simulating: false,
    loading: false,
  }),
  withMethods((store, api = inject(UniversitySisApiService)) => {
    let simulationToken = 0;
    const load = async (careerId: string): Promise<UniOutcome> => {
      patchState(store, { loading: true });
      const outcome = await attempt(async () => {
        const [board, bookings, transcript, fees, detail] = await Promise.all([
          firstValueFrom(api.getExamBoard(careerId)),
          firstValueFrom(api.getCareerBookings(careerId)),
          firstValueFrom(api.getTranscript(careerId)),
          firstValueFrom(api.getCareerFees(careerId)),
          firstValueFrom(api.getCareer(careerId)),
        ]);
        patchState(store, {
          board,
          bookings,
          transcript,
          fees,
          scale: detail.program.degree_scale,
        });
      });
      patchState(store, { loading: false });
      return outcome;
    };
    return {
      load,
      book: (careerId: string, sessionId: string): Promise<UniOutcome> =>
        attempt(async () => {
          await firstValueFrom(api.book(sessionId, careerId));
          await load(careerId);
        }),
      cancel: (careerId: string, bookingId: string): Promise<UniOutcome> =>
        attempt(async () => {
          await firstValueFrom(api.cancelBooking(bookingId));
          await load(careerId);
        }),
      decide: (
        careerId: string,
        bookingId: string,
        decision: 'accepted' | 'rejected',
      ): Promise<UniOutcome> =>
        attempt(async () => {
          await firstValueFrom(api.decide(bookingId, decision));
          await load(careerId);
        }),
      completeSurvey: (
        careerId: string,
        payload: {
          course_module_id: string;
          academic_year: string;
          answers: Record<string, string | number>;
        },
      ): Promise<UniOutcome> =>
        attempt(async () => {
          await firstValueFrom(api.completeSurvey(careerId, payload));
          await load(careerId);
        }),
      simulate: async (careerId: string, exams: UniSimulationExam[]): Promise<UniOutcome> => {
        const token = ++simulationToken;
        patchState(store, { simulating: true });
        const outcome = await attempt(async () => {
          const simulation = await firstValueFrom(api.simulate(careerId, exams));
          if (token === simulationToken) {
            patchState(store, { simulation });
          }
        });
        if (token === simulationToken) {
          patchState(store, { simulating: false });
        }
        return outcome;
      },
    };
  }),
);

// --- Mobility ---

export interface UniMobilityState {
  items: UniMobility[];
  loading: boolean;
  courses: UniCourse[];
  recognition: UniRecognitionResult | null;
}

export const UniMobilityStore = signalStore(
  withState<UniMobilityState>({ items: [], loading: false, courses: [], recognition: null }),
  withMethods((store, api = inject(UniversitySisApiService)) => {
    const refresh = (item: UniMobility): void =>
      patchState(store, { items: upsert(store.items(), item) });
    return {
      load: async (careerId: string | null): Promise<UniOutcome> => {
        patchState(store, { loading: true, recognition: null });
        const outcome = await attempt(async () => {
          const items =
            careerId === null
              ? (await firstValueFrom(api.listMobility({ per_page: 100 }))).items
              : await firstValueFrom(api.getCareerMobility(careerId));
          patchState(store, { items });
          if (careerId !== null) {
            const catalog = await firstValueFrom(api.getCareerCatalog(careerId));
            patchState(store, { courses: catalog.courses });
          }
        });
        patchState(store, { loading: false });
        return outcome;
      },
      propose: (careerId: string, payload: UniMobilityPayload): Promise<UniOutcome> =>
        attempt(async () => refresh(await firstValueFrom(api.proposeMobility(careerId, payload)))),
      submit: (id: string): Promise<UniOutcome> =>
        attempt(async () => refresh(await firstValueFrom(api.submitMobility(id)))),
      approve: (id: string): Promise<UniOutcome> =>
        attempt(async () => refresh(await firstValueFrom(api.approveMobility(id)))),
      reject: (id: string, reason: string): Promise<UniOutcome> =>
        attempt(async () => refresh(await firstValueFrom(api.rejectMobility(id, reason)))),
      ingestTor: (id: string, tor: UniTor): Promise<UniOutcome> =>
        attempt(async () => refresh(await firstValueFrom(api.ingestTor(id, tor)))),
      recognize: (id: string): Promise<UniOutcome> =>
        attempt(async () => {
          const recognition = await firstValueFrom(api.recognizeMobility(id));
          refresh(recognition.agreement);
          patchState(store, { recognition });
        }),
    };
  }),
);

// --- Graduation ---

export interface UniGraduationState {
  graduation: UniCareerGraduation | null;
  queue: UniThesis[];
  loading: boolean;
  supplement: UniDiplomaSupplement | null;
}

export const UniGraduationStore = signalStore(
  withState<UniGraduationState>({ graduation: null, queue: [], loading: false, supplement: null }),
  withMethods((store, api = inject(UniversitySisApiService)) => {
    const load = async (careerId: string | null): Promise<UniOutcome> => {
      patchState(store, { loading: true });
      const outcome = await attempt(async () => {
        if (careerId !== null) {
          patchState(store, {
            graduation: await firstValueFrom(api.getCareerGraduation(careerId)),
          });
        }
      });
      patchState(store, { loading: false });
      return outcome;
    };
    const loadQueue = async (): Promise<void> => {
      try {
        patchState(store, {
          queue: (await firstValueFrom(api.listTheses({ per_page: 100 }))).items,
        });
      } catch {
        patchState(store, { queue: [] });
      }
    };
    const refresh = (careerId: string | null, thesis: UniThesis): void => {
      patchState(store, { queue: upsert(store.queue(), thesis) });
      const current = store.graduation();
      if (careerId !== null && current !== null) {
        patchState(store, { graduation: { ...current, theses: upsert(current.theses, thesis) } });
      }
    };
    return {
      load,
      loadQueue,
      request: (careerId: string, payload: UniThesisPayload): Promise<UniOutcome> =>
        attempt(async () => {
          await firstValueFrom(api.requestThesis(careerId, payload));
          await load(careerId);
        }),
      approve: (careerId: string | null, id: string): Promise<UniOutcome> =>
        attempt(async () => refresh(careerId, await firstValueFrom(api.approveThesis(id)))),
      plagiarism: (careerId: string | null, id: string, score: number): Promise<UniOutcome> =>
        attempt(async () =>
          refresh(careerId, await firstValueFrom(api.recordPlagiarism(id, score))),
        ),
      deposit: (careerId: string | null, id: string, file: File): Promise<UniOutcome> =>
        attempt(async () => refresh(careerId, await firstValueFrom(api.depositThesis(id, file)))),
      schedule: (careerId: string | null, id: string, date: string): Promise<UniOutcome> =>
        attempt(async () =>
          refresh(careerId, await firstValueFrom(api.scheduleGraduation(id, date))),
        ),
      graduate: (
        careerId: string | null,
        id: string,
        payload: UniGraduatePayload,
      ): Promise<UniOutcome> =>
        attempt(async () => {
          const result = await firstValueFrom(api.graduate(id, payload));
          refresh(careerId, result.thesis);
          patchState(store, { supplement: result.supplement });
          if (careerId !== null) {
            await load(careerId);
          }
        }),
      loadSupplement: (id: string): Promise<UniOutcome> =>
        attempt(async () =>
          patchState(store, { supplement: await firstValueFrom(api.getSupplement(id)) }),
        ),
      closeSupplement: (): void => patchState(store, { supplement: null }),
      downloadSupplementHtml: (id: string): Promise<UniOutcome> =>
        downloadFrom(firstValueFrom(api.getSupplementHtml(id)), `diploma-supplement-${id}.html`),
      downloadOpenBadge: (id: string): Promise<UniOutcome> =>
        downloadFrom(firstValueFrom(api.getOpenBadge(id)), `open-badge-${id}.jsonld`),
    };
  }),
);
