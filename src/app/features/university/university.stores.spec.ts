import { HttpErrorResponse } from '@angular/common/http';
import { TestBed } from '@angular/core/testing';
import { of, Subject, throwError } from 'rxjs';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  UniBooking,
  UniCareer,
  UniCareerDetail,
  UniCareerFees,
  UniCareerGraduation,
  UniCourse,
  UniDiplomaSupplement,
  UniExamSession,
  UniFee,
  UniMe,
  UniMobility,
  UniPlanPreview,
  UniPrerequisite,
  UniProgram,
  UniStudyPlan,
  UniThesis,
  UniversitySisApiService,
} from '@core';
import {
  UniBookletStore,
  UniCareersStore,
  UniExamsStore,
  UniGraduationStore,
  UniMobilityStore,
  UniPersonaStore,
  UniPlansStore,
  UniProgramsStore,
  UniTuitionStore,
  upsert,
} from './university.stores';

const apiError = (code: string, detail = 'Refused') =>
  throwError(() => new HttpErrorResponse({ status: 422, error: { code, detail } }));

const makeProgram = (id: string, over: Partial<UniProgram> = {}): UniProgram =>
  ({
    id,
    code: `PRG-${id}`,
    name: `Program ${id}`,
    degree_scale: { min: 66, max: 110, laude_threshold: 110 },
    ...over,
  }) as unknown as UniProgram;

const makeCourse = (id: string): UniCourse =>
  ({ id, code: `CRS-${id}`, name: `Course ${id}`, credits: 6 }) as unknown as UniCourse;

const makePrereq = (id: string): UniPrerequisite =>
  ({ id, course_id: 'c1', required_course_id: 'c2' }) as unknown as UniPrerequisite;

const makeCareer = (id: string, over: Partial<UniCareer> = {}): UniCareer =>
  ({ id, student_id: 'st-1', degree_program_id: 'p1', status: 'active', ...over }) as unknown as UniCareer;

const makeCareerDetail = (id: string, programId = 'p1'): UniCareerDetail =>
  ({
    career: makeCareer(id, { degree_program_id: programId }),
    program: makeProgram(programId),
  }) as unknown as UniCareerDetail;

const makeFee = (id: string, careerId = 'car-1'): UniFee =>
  ({ id, student_career_id: careerId, amount: 500, status: 'pending' }) as unknown as UniFee;

const makeSession = (id: string): UniExamSession =>
  ({ id, course_id: 'c1', status: 'open' }) as unknown as UniExamSession;

const makeMobility = (id: string): UniMobility =>
  ({ id, student_career_id: 'car-1', status: 'draft' }) as unknown as UniMobility;

const makeThesis = (id: string): UniThesis =>
  ({ id, student_career_id: 'car-1', title: `Thesis ${id}`, status: 'requested' }) as unknown as UniThesis;

describe('university.stores', () => {
  let api: Record<string, ReturnType<typeof vi.fn>>;

  beforeEach(() => {
    api = {
      getMe: vi.fn(() =>
        of({
          is_registrar: true,
          is_teacher: false,
          careers: [],
        } as unknown as UniMe),
      ),
      getDashboard: vi.fn(() => of({ active_careers: 10 })),
      listPrograms: vi.fn(() =>
        of({ items: [makeProgram('p1')], meta: { total: 1, page: 1, per_page: 25, last_page: 1 } }),
      ),
      getProgramCatalog: vi.fn((id: string) =>
        of({ program: makeProgram(id), courses: [makeCourse('c1')], prerequisites: [makePrereq('pr1')] }),
      ),
      createProgram: vi.fn(() => of(makeProgram('p2'))),
      updateProgram: vi.fn((id: string) => of(makeProgram(id, { name: 'Updated' }))),
      deleteProgram: vi.fn(() => of(null)),
      createCourse: vi.fn(() => of(makeCourse('c2'))),
      updateCourse: vi.fn((id: string) => of(makeCourse(id))),
      deleteCourse: vi.fn(() => of(null)),
      savePrerequisite: vi.fn(() => of(makePrereq('pr2'))),
      deletePrerequisite: vi.fn(() => of(null)),
      listCareers: vi.fn(() =>
        of({ items: [makeCareer('car-1')], meta: { total: 1, page: 1, per_page: 25, last_page: 1 } }),
      ),
      getCareer: vi.fn((id: string) => of(makeCareerDetail(id))),
      getEvents: vi.fn(() => of([{ id: 'ev-1' }])),
      createCareer: vi.fn(() => of(makeCareer('car-2'))),
      updateCareer: vi.fn((id: string) => of(makeCareer(id))),
      rankAdmissions: vi.fn(() => of({ ranked: 1 })),
      matriculate: vi.fn((id: string) => of(makeCareer(id, { status: 'active' } as Partial<UniCareer>))),
      changeStatus: vi.fn((id: string, status: string) => of(makeCareer(id, { status } as Partial<UniCareer>))),
      renew: vi.fn((id: string) => of(makeCareer(id))),
      switchProgram: vi.fn((id: string) => of(makeCareer(id))),
      transferIn: vi.fn((id: string) => of(makeCareer(id))),
      transferOut: vi.fn((id: string) => of(makeCareer(id))),
      listFees: vi.fn(() =>
        of({ items: [makeFee('f1')], meta: { total: 1, page: 1, per_page: 50, last_page: 1 } }),
      ),
      getCareerFees: vi.fn(() => of({ overdue_installments: 1, items: [makeFee('f1')] } as unknown as UniCareerFees)),
      assess: vi.fn(() => of({ assessed: true })),
      markPaid: vi.fn((id: string) => of(makeFee(id))),
      sweepOverdue: vi.fn(() => of({ swept: 2 })),
      runExport: vi.fn(() => of({ files: [{ filename: 'export.csv', content: 'a,b', mime: 'text/csv' }] })),
      getCareerCatalog: vi.fn(() =>
        of({ courses: [makeCourse('c1')], passed_course_ids: ['c0'] }),
      ),
      getCareerPlans: vi.fn(() => of([{ id: 'pl-1', selected_course_ids: ['c1'] } as unknown as UniStudyPlan])),
      previewPlan: vi.fn(() =>
        of({ locks: { c2: { locked: true } }, passed_course_ids: ['c0'] } as unknown as UniPlanPreview),
      ),
      createPlan: vi.fn(() => of({ id: 'pl-2', selected_course_ids: ['c1'] })),
      updatePlan: vi.fn((id: string) => of({ id, selected_course_ids: ['c1'] })),
      submitPlan: vi.fn((id: string) => of({ id, status: 'submitted' })),
      listPlans: vi.fn(() =>
        of({ items: [{ id: 'pl-1' }], meta: { total: 1, page: 1, per_page: 25, last_page: 1 } }),
      ),
      approvePlan: vi.fn((id: string) => of({ id, status: 'approved' })),
      rejectPlan: vi.fn((id: string) => of({ id, status: 'rejected' })),
      listSessions: vi.fn(() =>
        of({ items: [makeSession('s1')], meta: { total: 1, page: 1, per_page: 25, last_page: 1 } }),
      ),
      listCourses: vi.fn(() => of({ items: [makeCourse('c1')] })),
      getSessionBookings: vi.fn(() => of([{ id: 'b1' } as unknown as UniBooking])),
      createSession: vi.fn(() => of(makeSession('s2'))),
      updateSession: vi.fn((id: string) => of(makeSession(id))),
      deleteSession: vi.fn(() => of(null)),
      closeBooking: vi.fn((id: string) => of(makeSession(id))),
      enterGrades: vi.fn(() => of({ ok: true })),
      publishGrades: vi.fn((id: string) => of(makeSession(id))),
      applySilentConsent: vi.fn(() => of({ ok: true })),
      closeMinutes: vi.fn((id: string) => of(makeSession(id))),
      verifySeal: vi.fn(() => of({ valid: true })),
      getExamBoard: vi.fn(() => of([{ id: 'row-1' }])),
      getCareerBookings: vi.fn(() => of([{ id: 'b1' }])),
      getTranscript: vi.fn(() => of({ exams: [] })),
      book: vi.fn(() => of({ id: 'b2' })),
      cancelBooking: vi.fn(() => of(null)),
      decide: vi.fn(() => of({ id: 'b1' })),
      completeSurvey: vi.fn(() => of({ ok: true })),
      simulate: vi.fn(() => of({ projected_grade: 108 })),
      listMobility: vi.fn(() => of({ items: [makeMobility('m1')] })),
      getCareerMobility: vi.fn(() => of([makeMobility('m2')])),
      proposeMobility: vi.fn(() => of(makeMobility('m3'))),
      submitMobility: vi.fn((id: string) => of(makeMobility(id))),
      approveMobility: vi.fn((id: string) => of(makeMobility(id))),
      rejectMobility: vi.fn((id: string) => of(makeMobility(id))),
      ingestTor: vi.fn((id: string) => of(makeMobility(id))),
      recognizeMobility: vi.fn((id: string) => of({ agreement: makeMobility(id), recognized_credits: 12 })),
      getCareerGraduation: vi.fn(() => of({ theses: [makeThesis('t1')] } as unknown as UniCareerGraduation)),
      listTheses: vi.fn(() => of({ items: [makeThesis('t1')] })),
      requestThesis: vi.fn(() => of(makeThesis('t2'))),
      approveThesis: vi.fn((id: string) => of(makeThesis(id))),
      recordPlagiarism: vi.fn((id: string) => of(makeThesis(id))),
      depositThesis: vi.fn((id: string) => of(makeThesis(id))),
      scheduleGraduation: vi.fn((id: string) => of(makeThesis(id))),
      graduate: vi.fn((id: string) =>
        of({ thesis: makeThesis(id), supplement: { id: 'sup-1' } as unknown as UniDiplomaSupplement }),
      ),
      getSupplement: vi.fn((id: string) => of({ id } as unknown as UniDiplomaSupplement)),
      getSupplementHtml: vi.fn(() => of(new Blob(['<html></html>']))),
      getOpenBadge: vi.fn(() => of(new Blob(['{}']))),
    };

    TestBed.configureTestingModule({
      providers: [
        UniPersonaStore,
        UniProgramsStore,
        UniCareersStore,
        UniTuitionStore,
        UniPlansStore,
        UniExamsStore,
        UniBookletStore,
        UniMobilityStore,
        UniGraduationStore,
        { provide: UniversitySisApiService, useValue: api },
      ],
    });
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('upsert replaces existing item or prepends new item', () => {
    expect(upsert([{ id: '1', v: 1 }, { id: '2', v: 2 }], { id: '1', v: 9 })).toEqual([
      { id: '1', v: 9 },
      { id: '2', v: 2 },
    ]);
    expect(upsert([{ id: '1', v: 1 }], { id: '3', v: 3 }).map((x) => x.id)).toEqual(['3', '1']);
  });

  describe('UniPersonaStore', () => {
    it('loads persona and dashboard for staff, skips duplicate load unless forced', async () => {
      const store = TestBed.inject(UniPersonaStore);
      await store.load();
      expect(store.loaded()).toBe(true);
      expect(store.staff()).toBe(true);
      expect(store.registrar()).toBe(true);
      expect(store.personas()).toEqual(['registrar']);
      expect(store.dashboard()).toEqual({ active_careers: 10 });

      await store.load();
      expect(api['getMe']).toHaveBeenCalledTimes(1);

      await store.load(true);
      expect(api['getMe']).toHaveBeenCalledTimes(2);
    });

    it('handles dashboard failure for staff and non-staff student career selection', async () => {
      api['getDashboard'].mockReturnValueOnce(apiError('down'));
      const store = TestBed.inject(UniPersonaStore);
      await store.load();
      expect(store.dashboard()).toBeNull();

      api['getMe'].mockReturnValueOnce(
        of({
          is_registrar: false,
          is_teacher: false,
          careers: [{ id: 'car-9' }],
        }),
      );
      await store.load(true);
      expect(store.staff()).toBe(false);
      expect(store.careerId()).toBe('car-9');

      store.selectCareer('car-10');
      expect(store.careerId()).toBe('car-10');
    });

    it('resets state when getMe fails', async () => {
      api['getMe'].mockReturnValueOnce(apiError('unauth'));
      const store = TestBed.inject(UniPersonaStore);
      await store.load();
      expect(store.me()).toBeNull();
      expect(store.loaded()).toBe(false);
      expect(store.registrar()).toBe(false);
    });
  });

  describe('UniProgramsStore', () => {
    it('loads programs, selects program, and handles load error', async () => {
      const store = TestBed.inject(UniProgramsStore);
      await store.load({ page: 2 });
      expect(store.items()).toHaveLength(1);
      expect(store.loading()).toBe(false);

      const selOk = await store.select(makeProgram('p1'));
      expect(selOk.ok).toBe(true);
      expect(store.courses()).toHaveLength(1);
      expect(store.prerequisites()).toHaveLength(1);

      const selNull = await store.select(null);
      expect(selNull.ok).toBe(true);
      expect(store.selected()).toBeNull();

      api['listPrograms'].mockReturnValueOnce(apiError('fail'));
      await store.load();
      expect(store.error()?.code).toBe('fail');
    });

    it('saves/deletes programs, courses, and prerequisites', async () => {
      const store = TestBed.inject(UniProgramsStore);
      await store.load();
      await store.select(makeProgram('p1'));

      expect((await store.saveProgram(null, {} as never)).ok).toBe(true);
      expect((await store.saveProgram('p1', {} as never)).ok).toBe(true);
      expect(store.selected()?.name).toBe('Updated');
      expect((await store.deleteProgram('p2')).ok).toBe(true);

      expect((await store.saveCourse(null, {} as never)).ok).toBe(true);
      expect((await store.saveCourse('c1', {} as never)).ok).toBe(true);
      expect((await store.deleteCourse('c1')).ok).toBe(true);
      expect((await store.savePrerequisite({} as never)).ok).toBe(true);
      expect((await store.deletePrerequisite('pr1')).ok).toBe(true);

      expect((await store.deleteProgram('p1')).ok).toBe(true);
      expect(store.selected()).toBeNull();

      // Reload catalog when selected is null is a no-op
      expect((await store.deleteCourse('c2')).ok).toBe(true);
    });
  });

  describe('UniCareersStore', () => {
    it('loads careers, details, programs, and handles errors', async () => {
      const store = TestBed.inject(UniCareersStore);
      await store.load();
      expect(store.items()).toHaveLength(1);

      api['listCareers'].mockReturnValueOnce(apiError('err'));
      await store.load();
      expect(store.error()?.code).toBe('err');

      expect((await store.loadDetail('car-1')).ok).toBe(true);
      expect(store.detail()?.career.id).toBe('car-1');
      expect(store.courses()).toHaveLength(1);

      // Catalog failure in loadDetail falls back to empty courses
      api['getProgramCatalog'].mockReturnValueOnce(apiError('no_cat'));
      expect((await store.loadDetail('car-1')).ok).toBe(true);
      expect(store.courses()).toEqual([]);

      await store.loadPrograms();
      expect(store.programs()).toHaveLength(1);
      api['listPrograms'].mockReturnValueOnce(apiError('no_prg'));
      await store.loadPrograms();
      expect(store.programs()).toEqual([]);
    });

    it('executes career lifecycle actions and refreshes detail events', async () => {
      const store = TestBed.inject(UniCareersStore);
      await store.load();
      await store.loadDetail('car-1');

      expect((await store.preEnroll({} as never)).ok).toBe(true);
      expect((await store.update('car-1', {})).ok).toBe(true);
      expect((await store.rank({ degree_program_id: 'p1', cohort_year: 2026, seats: 50 })).ok).toBe(true);
      expect((await store.matriculate('car-1')).ok).toBe(true);
      expect((await store.changeStatus('car-1', 'suspended', 'reason')).ok).toBe(true);
      expect((await store.renew('car-1', '2026/2027')).ok).toBe(true);
      expect((await store.switchProgram('car-1', 'p2', [])).ok).toBe(true);
      expect((await store.transferIn('car-1', 'ETH', [], null)).ok).toBe(true);
      expect((await store.transferOut('car-1', 'EPFL', 'note')).ok).toBe(true);
    });
  });

  describe('UniTuitionStore', () => {
    it('loads fees, career fees, assesses, marks paid, sweeps, and exports', async () => {
      const urlMock = vi.fn(() => 'blob:x');
      vi.stubGlobal('URL', { createObjectURL: urlMock, revokeObjectURL: vi.fn() });

      const store = TestBed.inject(UniTuitionStore);
      await store.load();
      expect(store.items()).toHaveLength(1);
      expect((await store.markPaid(makeFee('f1'))).ok).toBe(true);

      api['listFees'].mockReturnValueOnce(apiError('fee_err'));
      await store.load();
      expect(store.error()?.code).toBe('fee_err');

      expect((await store.loadCareer('car-1')).ok).toBe(true);
      expect(store.blocked()).toBe(true);
      expect((await store.assess('car-1', {} as never)).ok).toBe(true);
      expect((await store.markPaid(makeFee('f1'))).ok).toBe(true);
      expect((await store.sweepOverdue()).ok).toBe(true);
      expect((await store.runExport('ans_mur', {} as never)).ok).toBe(true);
      expect(urlMock).toHaveBeenCalled();
    });
  });

  describe('UniPlansStore', () => {
    it('loads career plans, handles preview race/error, edits, saves, submits, and reviews queue', async () => {
      const store = TestBed.inject(UniPlansStore);
      const outcome = await store.loadCareer('car-1');
      expect(outcome.ok).toBe(true);
      expect(store.passed().has('c0')).toBe(true);
      expect(store.locks()).toEqual({ c2: { locked: true } });

      store.setSelection(['c1', 'c2']);
      expect(store.selectedSet().has('c2')).toBe(true);

      // Stale preview response ignored
      const slow = new Subject<UniPlanPreview>();
      api['previewPlan'].mockReturnValueOnce(slow).mockReturnValueOnce(of({ locks: { latest: true }, passed_course_ids: [] }));
      const first = store.requestPreview('car-1');
      await store.requestPreview('car-1');
      slow.next({ locks: { stale: true }, passed_course_ids: [] } as unknown as UniPlanPreview);
      slow.complete();
      await first;
      expect(store.locks()).toEqual({ latest: true });

      // Stale preview error ignored
      const slowErr = new Subject<UniPlanPreview>();
      api['previewPlan'].mockReturnValueOnce(slowErr).mockReturnValueOnce(of({ locks: { ok: true }, passed_course_ids: [] }));
      const firstErr = store.requestPreview('car-1');
      await store.requestPreview('car-1');
      slowErr.error(new Error('stale'));
      await firstErr;
      expect(store.previewing()).toBe(false);

      // Preview error branch
      api['previewPlan'].mockReturnValueOnce(apiError('prev_err'));
      await store.requestPreview('car-1');
      expect(store.previewing()).toBe(false);

      // Create vs update draft
      expect((await store.saveDraft('car-1', '2026/2027', null)).ok).toBe(true);
      store.edit(null);
      expect(store.selected()).toEqual([]);
      store.edit({ id: 'pl-1', selected_course_ids: ['c3'] } as unknown as UniStudyPlan);
      expect(store.selected()).toEqual(['c3']);
      expect((await store.saveDraft('car-1', '2026/2027', 'curr')).ok).toBe(true);
      expect((await store.submit('car-1', 'pl-1')).ok).toBe(true);

      // Queue
      await store.loadQueue();
      expect(store.queue()).toHaveLength(1);
      expect((await store.approve('pl-1')).ok).toBe(true);
      expect(store.queue()).toHaveLength(0);

      await store.loadQueue();
      expect((await store.reject('pl-1', 'bad')).ok).toBe(true);
      expect(store.queue()).toHaveLength(0);

      api['listPlans'].mockReturnValueOnce(apiError('q_err'));
      await store.loadQueue();
      expect(store.queue()).toEqual([]);

      // loadCareer failure skips preview
      api['getCareerCatalog'].mockReturnValueOnce(apiError('cat_err'));
      expect((await store.loadCareer('car-1')).ok).toBe(false);
    });
  });

  describe('UniExamsStore', () => {
    it('loads sessions, courses, opens session, manages grades/minutes/seal', async () => {
      const store = TestBed.inject(UniExamsStore);
      await store.load();
      expect(store.items()).toHaveLength(1);

      api['listSessions'].mockReturnValueOnce(apiError('sess_err'));
      await store.load();
      expect(store.error()?.code).toBe('sess_err');

      await store.loadCourses();
      expect(store.courses()).toHaveLength(1);
      api['listCourses'].mockReturnValueOnce(apiError('crs_err'));
      await store.loadCourses();
      expect(store.courses()).toEqual([]);

      expect((await store.open(makeSession('s1'))).ok).toBe(true);
      expect(store.bookings()).toHaveLength(1);
      expect((await store.open(null)).ok).toBe(true);
      expect(store.active()).toBeNull();

      await store.open(makeSession('s1'));
      expect((await store.saveSession(null, {} as never)).ok).toBe(true);
      expect((await store.saveSession('s1', {} as never)).ok).toBe(true);
      expect((await store.closeBooking('s1')).ok).toBe(true);
      expect((await store.enterGrades('s1', [])).ok).toBe(true);
      expect((await store.publish('s1')).ok).toBe(true);
      expect((await store.silentConsent('s1')).ok).toBe(true);
      expect((await store.sign('s1', {} as never)).ok).toBe(true);
      expect((await store.verifySeal('s1')).ok).toBe(true);
      expect(store.sealValid()).toBe(true);
      expect((await store.deleteSession('s2')).ok).toBe(true);
      expect(store.active()?.id).toBe('s1');
      expect((await store.deleteSession('s1')).ok).toBe(true);
      expect(store.active()).toBeNull();
    });
  });

  describe('UniBookletStore', () => {
    it('loads booklet, books, cancels, decides, surveys, and simulates with race guard', async () => {
      const store = TestBed.inject(UniBookletStore);
      expect((await store.load('car-1')).ok).toBe(true);
      expect(store.board()).toHaveLength(1);
      expect(store.scale()).not.toBeNull();

      expect((await store.book('car-1', 's1')).ok).toBe(true);
      expect((await store.cancel('car-1', 'b1')).ok).toBe(true);
      expect((await store.decide('car-1', 'b1', 'accepted')).ok).toBe(true);
      expect(
        (await store.completeSurvey('car-1', { course_module_id: 'm1', academic_year: '2026', answers: {} })).ok,
      ).toBe(true);

      const slow = new Subject<{ projected_grade: number }>();
      api['simulate'].mockReturnValueOnce(slow).mockReturnValueOnce(of({ projected_grade: 110 }));
      const first = store.simulate('car-1', []);
      const second = await store.simulate('car-1', []);
      slow.next({ projected_grade: 90 });
      slow.complete();
      await first;

      expect(second.ok).toBe(true);
      expect(store.simulation()).toEqual({ projected_grade: 110 });
      expect(store.simulating()).toBe(false);
    });
  });

  describe('UniMobilityStore', () => {
    it('loads all or career mobility, proposes, submits, approves, rejects, ingests, recognizes', async () => {
      const store = TestBed.inject(UniMobilityStore);
      expect((await store.load(null)).ok).toBe(true);
      expect(store.items()[0].id).toBe('m1');

      expect((await store.load('car-1')).ok).toBe(true);
      expect(store.items()[0].id).toBe('m2');
      expect(store.courses()).toHaveLength(1);

      expect((await store.propose('car-1', {} as never)).ok).toBe(true);
      expect((await store.submit('m2')).ok).toBe(true);
      expect((await store.approve('m2')).ok).toBe(true);
      expect((await store.reject('m2', 'reason')).ok).toBe(true);
      expect((await store.ingestTor('m2', {} as never)).ok).toBe(true);
      expect((await store.recognize('m2')).ok).toBe(true);
      expect(store.recognition()).not.toBeNull();
    });
  });

  describe('UniGraduationStore', () => {
    it('loads graduation and queue, manages thesis workflow, and downloads supplements', async () => {
      const urlMock = vi.fn(() => 'blob:x');
      vi.stubGlobal('URL', { createObjectURL: urlMock, revokeObjectURL: vi.fn() });

      const store = TestBed.inject(UniGraduationStore);
      expect((await store.load(null)).ok).toBe(true);
      expect((await store.load('car-1')).ok).toBe(true);
      expect(store.graduation()?.theses).toHaveLength(1);

      await store.loadQueue();
      expect(store.queue()).toHaveLength(1);

      expect((await store.request('car-1', {} as never)).ok).toBe(true);
      expect((await store.approve('car-1', 't1')).ok).toBe(true);
      expect((await store.approve(null, 't1')).ok).toBe(true);
      expect((await store.plagiarism('car-1', 't1', 5)).ok).toBe(true);
      expect((await store.deposit('car-1', 't1', new File(['x'], 't.pdf'))).ok).toBe(true);
      expect((await store.schedule('car-1', 't1', '2026-07-01')).ok).toBe(true);
      expect((await store.graduate('car-1', 't1', {} as never)).ok).toBe(true);
      expect((await store.graduate(null, 't1', {} as never)).ok).toBe(true);
      expect(store.supplement()?.id).toBe('sup-1');

      store.closeSupplement();
      expect(store.supplement()).toBeNull();
      expect((await store.loadSupplement('t1')).ok).toBe(true);
      expect(store.supplement()?.id).toBe('t1');

      expect((await store.downloadSupplementHtml('t1')).ok).toBe(true);
      expect((await store.downloadOpenBadge('t1')).ok).toBe(true);
      expect(urlMock).toHaveBeenCalledTimes(2);

      api['listTheses'].mockReturnValueOnce(apiError('q_err'));
      await store.loadQueue();
      expect(store.queue()).toEqual([]);
    });
  });
});
