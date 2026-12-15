import { HttpErrorResponse } from '@angular/common/http';
import { Signal, WritableSignal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { of, throwError } from 'rxjs';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  I18nService,
  UniCareerGraduation,
  UniDiplomaSupplement,
  UniGraduationResult as UniGraduateResult,
  UniMe,
  UniThesis,
  UniversitySisApiService,
} from '@core';
import {
  GraduateDraft,
  graduatePayloadOf,
  newGraduateDraft,
  ThesisDraft,
  thesisActions,
  thesisPayloadOf,
  UniGraduationComponent,
} from './university-graduation.component';
import { UniGraduationStore, UniPersonaStore } from './university.stores';
import { UniFeedback } from './university.util';

interface MockApi {
  getMe: ReturnType<typeof vi.fn>;
  getDashboard: ReturnType<typeof vi.fn>;
  listCareers: ReturnType<typeof vi.fn>;
  getCareerGraduation: ReturnType<typeof vi.fn>;
  listTheses: ReturnType<typeof vi.fn>;
  requestThesis: ReturnType<typeof vi.fn>;
  approveThesis: ReturnType<typeof vi.fn>;
  recordPlagiarism: ReturnType<typeof vi.fn>;
  depositThesis: ReturnType<typeof vi.fn>;
  scheduleGraduation: ReturnType<typeof vi.fn>;
  graduate: ReturnType<typeof vi.fn>;
  getSupplement: ReturnType<typeof vi.fn>;
  getSupplementHtml: ReturnType<typeof vi.fn>;
  getOpenBadge: ReturnType<typeof vi.fn>;
}

interface GraduationInternals {
  store: InstanceType<typeof UniGraduationStore>;
  persona: InstanceType<typeof UniPersonaStore>;
  feedback: WritableSignal<UniFeedback | null>;
  modalFeedback: WritableSignal<UniFeedback | null>;
  theses: Signal<UniThesis[]>;
  thesisOpen: WritableSignal<boolean>;
  thesisDraft: WritableSignal<ThesisDraft>;
  thesisPayload: Signal<ReturnType<typeof thesisPayloadOf>>;
  plagiarismTarget: WritableSignal<UniThesis | null>;
  score: WritableSignal<number | null>;
  depositTarget: WritableSignal<UniThesis | null>;
  file: WritableSignal<File | null>;
  scheduleTarget: WritableSignal<UniThesis | null>;
  sessionDate: WritableSignal<string>;
  graduateTarget: WritableSignal<UniThesis | null>;
  graduateDraft: WritableSignal<GraduateDraft>;
  graduatePayload: Signal<ReturnType<typeof graduatePayloadOf>>;
  supplementThesisId: WritableSignal<string | null>;
  color(thesis: UniThesis): string;
  actionsOf(thesis: UniThesis): string[];
  patchThesis(partial: Partial<ThesisDraft>): void;
  patchGraduate(partial: Partial<GraduateDraft>): void;
  act(action: string, thesis: UniThesis): void;
  requestThesis(): Promise<void>;
  recordPlagiarism(): Promise<void>;
  pickFile(event: Event): void;
  deposit(): Promise<void>;
  schedule(): Promise<void>;
  graduate(): Promise<void>;
  openSupplement(thesis: UniThesis): Promise<void>;
  downloadHtml(): Promise<void>;
  downloadBadge(thesis: UniThesis): Promise<void>;
  downloadBadgeOfSupplement(): Promise<void>;
}

const makeMe = (over: Partial<UniMe> = {}): UniMe =>
  ({
    user_id: 'u-1',
    is_registrar: true,
    is_teacher: true,
    careers: [{ id: 'car-1', matricola: 'M001', student_name: 'Ada Lovelace' }],
    ...over,
  }) as unknown as UniMe;

const makeThesis = (id: string, over: Partial<UniThesis> = {}): UniThesis =>
  ({
    id,
    career_id: 'car-1',
    thesis_title: `Thesis ${id}`,
    co_supervisor_name: null,
    status: 'requested',
    plagiarism_similarity_score: null,
    has_pdfa: false,
    graduation_session_date: null,
    final_grade_display: null,
    ...over,
  }) as unknown as UniThesis;

const makeSupplement = (id = 'sup-1', over: Partial<UniDiplomaSupplement> = {}): UniDiplomaSupplement =>
  ({
    id,
    primary_language: 'it',
    secondary_language: 'en',
    verifiable_credential_hash: 'sha256:abc123',
    sections: [
      {
        section: '1',
        title: { it: 'Dati dello studente', en: 'Student details' },
        fields: [
          {
            key: 'name',
            label: { it: 'Nome', en: 'Name' },
            value: { it: 'Ada', en: 'Ada' },
          },
          {
            key: 'credits',
            label: { it: 'Crediti', en: 'Credits' },
            value: 180,
          },
        ],
      },
    ],
    ...over,
  }) as unknown as UniDiplomaSupplement;

const makeGraduation = (theses: UniThesis[]): UniCareerGraduation =>
  ({
    career_id: 'car-1',
    theses,
  }) as unknown as UniCareerGraduation;

const apiError = (code: string, detail = 'Refused') =>
  throwError(() => new HttpErrorResponse({ status: 422, error: { code, detail } }));

describe('UniGraduationComponent', () => {
  let api: MockApi;
  let i18n: { translate: ReturnType<typeof vi.fn> };

  beforeEach(() => {
    vi.clearAllMocks();
    document.body
      .querySelectorAll('.cdk-overlay-container')
      .forEach((node) => (node.innerHTML = ''));

    const t1 = makeThesis('t1', { status: 'requested', co_supervisor_name: 'Prof. Euler' });
    const t2 = makeThesis('t2', {
      status: 'supervisor_approved',
      plagiarism_similarity_score: 12,
    });
    const t3 = makeThesis('t3', {
      status: 'graduated',
      plagiarism_similarity_score: 30,
      graduation_session_date: '2027-03-20',
      final_grade_display: '110/110 cum laude',
    });

    api = {
      getMe: vi.fn(() => of(makeMe())),
      getDashboard: vi.fn(() => of({ pending_theses: 1 })),
      listCareers: vi.fn(() => of({ items: [] })),
      getCareerGraduation: vi.fn(() => of(makeGraduation([t1, t2, t3]))),
      listTheses: vi.fn(() => of({ items: [t1] })),
      requestThesis: vi.fn(() => of(makeThesis('t-new'))),
      approveThesis: vi.fn((id: string) => of(makeThesis(id, { status: 'supervisor_approved' }))),
      recordPlagiarism: vi.fn((id: string, score: number) =>
        of(makeThesis(id, { status: 'supervisor_approved', plagiarism_similarity_score: score })),
      ),
      depositThesis: vi.fn((id: string) =>
        of(makeThesis(id, { status: 'deposited', has_pdfa: true })),
      ),
      scheduleGraduation: vi.fn((id: string, date: string) =>
        of(makeThesis(id, { status: 'scheduled', graduation_session_date: date })),
      ),
      graduate: vi.fn((id: string) =>
        of({
          thesis: makeThesis(id, { status: 'graduated', final_grade_display: '110/110' }),
          supplement: makeSupplement(`sup-${id}`),
        } as unknown as UniGraduateResult),
      ),
      getSupplement: vi.fn((id: string) => of(makeSupplement(`sup-${id}`))),
      getSupplementHtml: vi.fn(() => of(new Blob(['<html></html>'], { type: 'text/html' }))),
      getOpenBadge: vi.fn(() => of(new Blob(['{}'], { type: 'application/ld+json' }))),
    };

    i18n = {
      translate: vi.fn((key: string, params?: Record<string, string | number>) =>
        params && Object.keys(params).length > 0 ? `${key}:${JSON.stringify(params)}` : key,
      ),
    };

    vi.spyOn(URL, 'createObjectURL').mockReturnValue('blob:mock');
    vi.spyOn(URL, 'revokeObjectURL').mockImplementation(() => undefined);

    TestBed.configureTestingModule({
      providers: [
        { provide: UniversitySisApiService, useValue: api },
        { provide: I18nService, useValue: i18n },
      ],
    });
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  async function render(): Promise<{
    fixture: ComponentFixture<UniGraduationComponent>;
    comp: GraduationInternals;
  }> {
    const fixture = TestBed.createComponent(UniGraduationComponent);
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();
    return {
      fixture,
      comp: fixture.componentInstance as unknown as GraduationInternals,
    };
  }

  async function flush(fixture: ComponentFixture<unknown>): Promise<void> {
    await Promise.resolve();
    await new Promise((resolve) => setTimeout(resolve, 0));
    await fixture.whenStable();
    fixture.detectChanges();
  }

  describe('pure helpers', () => {
    it('builds thesis payload when title is non-empty and trims co-supervisor', () => {
      expect(thesisPayloadOf({ thesis_title: '   ', co_supervisor_name: '' })).toBeNull();
      expect(thesisPayloadOf({ thesis_title: ' Quantum ', co_supervisor_name: '   ' })).toEqual({
        thesis_title: 'Quantum',
        co_supervisor_name: null,
      });
      expect(
        thesisPayloadOf({ thesis_title: 'Quantum', co_supervisor_name: ' Dr. Noether ' }),
      ).toEqual({
        thesis_title: 'Quantum',
        co_supervisor_name: 'Dr. Noether',
      });
    });

    it('builds graduate payload and rejects missing date or negative bonus', () => {
      expect(graduatePayloadOf(newGraduateDraft())).toBeNull();
      const valid = newGraduateDraft('2027-06-15');
      expect(graduatePayloadOf({ ...valid, commission_bonus_points: -0.5 })).toBeNull();
      expect(
        graduatePayloadOf({
          ...valid,
          commission_bonus_points: 2,
          commission_laude: true,
          primary_language: 'de',
          virtual_stamp_duty_auth: ' AUTH-42 ',
          thesis_grade: 4,
        }),
      ).toEqual({
        graduation_date: '2027-06-15',
        commission_bonus_points: 2,
        commission_laude: true,
        primary_language: 'de',
        virtual_stamp_duty_auth: 'AUTH-42',
        thesis_grade: 4,
      });
    });

    it('computes available actions per thesis stage', () => {
      expect(
        thesisActions({ status: 'requested', plagiarism_similarity_score: null, has_pdfa: false }),
      ).toEqual(['approve']);
      expect(
        thesisActions({
          status: 'supervisor_approved',
          plagiarism_similarity_score: null,
          has_pdfa: false,
        }),
      ).toEqual(['plagiarism']);
      expect(
        thesisActions({
          status: 'supervisor_approved',
          plagiarism_similarity_score: 25,
          has_pdfa: false,
        }),
      ).toEqual(['plagiarism', 'deposit']);
      expect(
        thesisActions({
          status: 'supervisor_approved',
          plagiarism_similarity_score: 26,
          has_pdfa: false,
        }),
      ).toEqual(['plagiarism']);
      expect(
        thesisActions({ status: 'deposited', plagiarism_similarity_score: 10, has_pdfa: true }),
      ).toEqual(['plagiarism', 'schedule']);
      expect(
        thesisActions({ status: 'scheduled', plagiarism_similarity_score: 10, has_pdfa: true }),
      ).toEqual(['graduate']);
      expect(
        thesisActions({ status: 'graduated', plagiarism_similarity_score: 10, has_pdfa: true }),
      ).toEqual([]);
    });
  });

  describe('initialization and computed views', () => {
    it('loads persona and career graduation on startup and renders theses table', async () => {
      const { fixture } = await render();
      const root = fixture.nativeElement as HTMLElement;

      expect(api.getMe).toHaveBeenCalled();
      expect(api.getCareerGraduation).toHaveBeenCalledWith('car-1');
      expect(api.listTheses).not.toHaveBeenCalled();

      expect(root.querySelector('[data-test="request-thesis"]')).not.toBeNull();
      expect(root.querySelector('[data-test="thesis-t1"]')?.textContent).toContain('Prof. Euler');
      expect(root.querySelector('[data-test="plagiarism-badge"]')?.textContent).toContain('12%');
      expect(root.querySelector('[data-test="supplement-t3"]')).not.toBeNull();
      expect(root.querySelector('[data-test="badge-t3"]')).not.toBeNull();
    });

    it('loads registrar queue when careerId is null and user is registrar', async () => {
      api.getMe.mockReturnValue(of(makeMe({ careers: [], is_registrar: true })));
      const { fixture, comp } = await render();

      expect(api.listTheses).toHaveBeenCalledWith({ per_page: 100 });
      expect(comp.theses()).toHaveLength(1);
      expect(
        (fixture.nativeElement as HTMLElement).querySelector('[data-test="request-thesis"]'),
      ).toBeNull();
    });

    it('does not load queue when careerId is null and user is not registrar', async () => {
      api.getMe.mockReturnValue(of(makeMe({ careers: [], is_registrar: false, is_teacher: true })));
      const { comp } = await render();

      expect(api.listTheses).not.toHaveBeenCalled();
      expect(comp.theses()).toEqual([]);
    });

    it('returns empty theses array when graduation is null for a selected career', async () => {
      api.getCareerGraduation.mockReturnValue(apiError('not_found'));
      const { comp } = await render();

      expect(comp.theses()).toEqual([]);
    });

    it('filters actions for non-staff users and maps plagiarism colors', async () => {
      api.getMe.mockReturnValue(of(makeMe({ is_registrar: false, is_teacher: false })));
      const { comp } = await render();

      expect(comp.actionsOf(makeThesis('a', { status: 'requested' }))).toEqual([]);
      expect(
        comp.actionsOf(
          makeThesis('b', { status: 'supervisor_approved', plagiarism_similarity_score: 10 }),
        ),
      ).toEqual(['plagiarism', 'deposit']);
      expect(
        comp.actionsOf(
          makeThesis('c', { status: 'deposited', plagiarism_similarity_score: 10 }),
        ),
      ).toEqual(['plagiarism']);

      expect(comp.color(makeThesis('d', { plagiarism_similarity_score: null }))).toBe('default');
      expect(comp.color(makeThesis('e', { plagiarism_similarity_score: 10 }))).toBe('green');
      expect(comp.color(makeThesis('f', { plagiarism_similarity_score: 40 }))).toBe('red');
    });
  });

  describe('thesis request flow', () => {
    it('opens modal via UI button, patches draft, requests thesis, and resets on success', async () => {
      const { fixture, comp } = await render();
      const root = fixture.nativeElement as HTMLElement;

      await comp.requestThesis();
      expect(api.requestThesis).not.toHaveBeenCalled();

      (root.querySelector('[data-test="request-thesis"]') as HTMLButtonElement).click();
      await flush(fixture);
      expect(comp.thesisOpen()).toBe(true);

      comp.patchThesis({ thesis_title: ' Algebraic Topology ', co_supervisor_name: 'Gauss' });
      expect(comp.thesisPayload()).toEqual({
        thesis_title: 'Algebraic Topology',
        co_supervisor_name: 'Gauss',
      });

      await comp.requestThesis();
      await flush(fixture);

      expect(api.requestThesis).toHaveBeenCalledWith('car-1', {
        thesis_title: 'Algebraic Topology',
        co_supervisor_name: 'Gauss',
      });
      expect(comp.thesisOpen()).toBe(false);
      expect(comp.thesisDraft()).toEqual({ thesis_title: '', co_supervisor_name: '' });
      expect(comp.feedback()).toEqual({
        type: 'success',
        key: 'UNI.MSG.thesis_requested',
        params: {},
        text: null,
      });
    });

    it('keeps modal open and sets error feedback when request fails or careerId is null', async () => {
      const { comp } = await render();

      comp.thesisOpen.set(true);
      comp.patchThesis({ thesis_title: 'Test' });
      api.requestThesis.mockReturnValueOnce(apiError('thesis_exists'));

      await comp.requestThesis();
      expect(comp.thesisOpen()).toBe(true);
      expect(comp.feedback()?.type).toBe('error');
      expect(comp.feedback()?.key).toBe('UNI.ERR.thesis_exists');

      comp.persona.selectCareer(null);
      await comp.requestThesis();
      expect(api.requestThesis).toHaveBeenCalledTimes(1);
    });
  });

  describe('thesis workflow actions', () => {
    it('approves a requested thesis and handles approval failure', async () => {
      const { fixture, comp } = await render();
      const thesis = makeThesis('t1', { status: 'requested' });

      comp.act('approve', thesis);
      await flush(fixture);
      expect(api.approveThesis).toHaveBeenCalledWith('t1');
      expect(comp.feedback()?.key).toBe('UNI.MSG.thesis_approved');

      api.approveThesis.mockReturnValueOnce(apiError('cannot_approve'));
      comp.act('approve', thesis);
      await flush(fixture);
      expect(comp.feedback()?.type).toBe('error');
      expect(comp.feedback()?.key).toBe('UNI.ERR.cannot_approve');
    });

    it('records plagiarism score and handles null guards', async () => {
      const { comp } = await render();
      const thesis = makeThesis('t2', {
        status: 'supervisor_approved',
        plagiarism_similarity_score: 12,
      });

      await comp.recordPlagiarism();
      expect(api.recordPlagiarism).not.toHaveBeenCalled();

      comp.act('plagiarism', thesis);
      expect(comp.plagiarismTarget()).toEqual(thesis);
      expect(comp.score()).toBe(12);

      comp.score.set(18.5);
      await comp.recordPlagiarism();

      expect(api.recordPlagiarism).toHaveBeenCalledWith('t2', 18.5);
      expect(comp.plagiarismTarget()).toBeNull();
      expect(comp.feedback()?.key).toBe('UNI.MSG.plagiarism_recorded');
    });

    it('picks a valid PDF file, rejects invalid/empty files, and deposits thesis', async () => {
      const { comp } = await render();
      const thesis = makeThesis('t2', { status: 'supervisor_approved' });

      await comp.deposit();
      expect(api.depositThesis).not.toHaveBeenCalled();

      comp.act('deposit', thesis);
      expect(comp.depositTarget()).toEqual(thesis);
      expect(comp.file()).toBeNull();

      const txtFile = new File(['hello'], 'notes.txt', { type: 'text/plain' });
      comp.pickFile({
        target: { files: { item: () => txtFile } } as unknown as HTMLInputElement,
      } as unknown as Event);
      expect(comp.file()).toBeNull();

      comp.pickFile({
        target: { files: null } as unknown as HTMLInputElement,
      } as unknown as Event);
      expect(comp.file()).toBeNull();

      const pdfFile = new File(['%PDF-1.7'], 'thesis.pdf', { type: 'application/pdf' });
      comp.pickFile({
        target: { files: { item: () => pdfFile } } as unknown as HTMLInputElement,
      } as unknown as Event);
      expect(comp.file()).toBe(pdfFile);

      await comp.deposit();
      expect(api.depositThesis).toHaveBeenCalledWith('t2', pdfFile);
      expect(comp.depositTarget()).toBeNull();
      expect(comp.feedback()?.key).toBe('UNI.MSG.thesis_deposited');
    });

    it('schedules graduation session and handles empty date guard', async () => {
      const { comp } = await render();
      const thesis = makeThesis('t2', { status: 'deposited' });

      await comp.schedule();
      expect(api.scheduleGraduation).not.toHaveBeenCalled();

      comp.act('schedule', thesis);
      expect(comp.scheduleTarget()).toEqual(thesis);
      expect(comp.sessionDate()).toBe('');

      await comp.schedule();
      expect(api.scheduleGraduation).not.toHaveBeenCalled();

      comp.sessionDate.set('2027-07-10');
      await comp.schedule();
      expect(api.scheduleGraduation).toHaveBeenCalledWith('t2', '2027-07-10');
      expect(comp.scheduleTarget()).toBeNull();
      expect(comp.feedback()?.key).toBe('UNI.MSG.graduation_scheduled');
    });

    it('graduates a thesis, handles modal error feedback, and opens supplement on success', async () => {
      const { fixture, comp } = await render();
      const thesis = makeThesis('t4', {
        status: 'scheduled',
        graduation_session_date: '2027-03-20',
      });

      await comp.graduate();
      expect(api.graduate).not.toHaveBeenCalled();

      comp.act('graduate', thesis);
      expect(comp.graduateTarget()).toEqual(thesis);
      expect(comp.graduateDraft().graduation_date).toBe('2027-03-20');

      comp.patchGraduate({
        commission_bonus_points: 3,
        commission_laude: true,
        primary_language: 'fr',
      });

      api.graduate.mockReturnValueOnce(apiError('credits_missing'));
      await comp.graduate();
      expect(comp.modalFeedback()?.type).toBe('error');
      expect(comp.modalFeedback()?.key).toBe('UNI.ERR.credits_missing');
      expect(comp.graduateTarget()).toEqual(thesis);

      await comp.graduate();
      await flush(fixture);

      expect(api.graduate).toHaveBeenLastCalledWith('t4', {
        graduation_date: '2027-03-20',
        commission_bonus_points: 3,
        commission_laude: true,
        primary_language: 'fr',
        virtual_stamp_duty_auth: null,
        thesis_grade: null,
      });
      expect(comp.modalFeedback()).toBeNull();
      expect(comp.graduateTarget()).toBeNull();
      expect(comp.supplementThesisId()).toBe('t4');
      expect(comp.feedback()?.key).toBe('UNI.MSG.degree_issued');
      expect(comp.store.supplement()?.id).toBe('sup-t4');
    });

    it('ignores graduate call when payload is invalid', async () => {
      const { comp } = await render();
      const thesis = makeThesis('t4', { status: 'scheduled', graduation_session_date: null });

      comp.act('graduate', thesis);
      expect(comp.graduatePayload()).toBeNull();
      await comp.graduate();
      expect(api.graduate).not.toHaveBeenCalled();
    });
  });

  describe('diploma supplement and open badge', () => {
    it('opens supplement modal, renders bilingual sections, and downloads HTML and badge', async () => {
      const { fixture, comp } = await render();
      const thesis = makeThesis('t3', { status: 'graduated' });

      await comp.downloadHtml();
      await comp.downloadBadgeOfSupplement();
      expect(api.getSupplementHtml).not.toHaveBeenCalled();
      expect(api.getOpenBadge).not.toHaveBeenCalled();

      await comp.openSupplement(thesis);
      await flush(fixture);

      expect(api.getSupplement).toHaveBeenCalledWith('t3');
      expect(comp.supplementThesisId()).toBe('t3');
      expect(
        document.body.querySelector('[data-test="supplement-preview"]')?.textContent,
      ).toContain('sha256:abc123');
      expect(
        document.body.querySelector('[data-test="supplement-preview"]')?.textContent,
      ).toContain('Dati dello studente');
      expect(
        document.body.querySelector('[data-test="supplement-preview"]')?.textContent,
      ).toContain('Student details');

      await comp.downloadHtml();
      expect(api.getSupplementHtml).toHaveBeenCalledWith('t3');
      expect(comp.feedback()?.key).toBe('UNI.UI.graduation.supplementDownloaded');

      await comp.downloadBadgeOfSupplement();
      expect(api.getOpenBadge).toHaveBeenCalledWith('t3');
      expect(comp.feedback()?.key).toBe('UNI.UI.graduation.badgeDownloaded');

      await comp.downloadBadge(thesis);
      expect(api.getOpenBadge).toHaveBeenCalledWith('t3');
      expect(comp.feedback()?.key).toBe('UNI.UI.graduation.badgeDownloaded');
    });

    it('sets feedback when loading supplement fails and renders monolingual supplement', async () => {
      const { fixture, comp } = await render();
      const thesis = makeThesis('t3', { status: 'graduated' });

      api.getSupplement.mockReturnValueOnce(apiError('supplement_unavailable'));
      await comp.openSupplement(thesis);
      expect(comp.feedback()?.type).toBe('error');
      expect(comp.feedback()?.key).toBe('UNI.ERR.supplement_unavailable');

      api.getSupplement.mockReturnValueOnce(
        of(makeSupplement('sup-mono', { primary_language: 'it', secondary_language: 'it' })),
      );
      await comp.openSupplement(thesis);
      await flush(fixture);

      expect(
        document.body.querySelector('[data-test="supplement-preview"]')?.textContent,
      ).toContain('Dati dello studente');
      comp.store.closeSupplement();
      await flush(fixture);
      expect(document.body.querySelector('[data-test="supplement-preview"]')).toBeNull();
    });

    it('dismisses feedback when close event is emitted', async () => {
      const { fixture, comp } = await render();
      comp.feedback.set({
        type: 'success',
        key: 'UNI.MSG.thesis_approved',
        params: {},
        text: null,
      });
      await flush(fixture);

      const alertClose = (fixture.nativeElement as HTMLElement).querySelector(
        '[data-test="feedback"] .ant-alert-close-icon',
      ) as HTMLElement | null;
      if (alertClose !== null) {
        alertClose.click();
        await flush(fixture);
        expect(comp.feedback()).toBeNull();
      }
    });
  });
});
