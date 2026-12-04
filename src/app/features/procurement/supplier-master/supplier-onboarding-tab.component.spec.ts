import { signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { AttachmentsApiService } from '@core/api/attachments-api.service';
import { I18nService } from '@core/i18n/i18n.service';
import { SupplierMasterApiService } from '@data-access/procurement/supplier-master-api.service';
import { EsgQuestion, Onboarding } from '@domain/procurement/supplier-master.models';
import { en_US, provideNzI18n } from 'ng-zorro-antd/i18n';
import { provideNzIcons } from 'ng-zorro-antd/icon';
import { NzMessageService } from 'ng-zorro-antd/message';
import { of } from 'rxjs';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { icons } from '../../../icons-provider';
import { SupplierDetailStore } from './supplier-detail.store';
import { SupplierOnboardingTabComponent } from './supplier-onboarding-tab.component';

interface OnboardingInternals {
  editable: () => boolean;
  groups: () => { pillar: string; questions: EsgQuestion[] }[];
  pending: () => number;
  rejectNeedsNotes: () => boolean;
  notes: string;
  setValue: (question: EsgQuestion, value: unknown) => void;
  inRange: (question: EsgQuestion) => boolean;
  submit: () => void;
  decide: (decision: 'approve' | 'reject') => void;
  statusColor: (status: string) => string;
}

function question(overrides: Partial<EsgQuestion>): EsgQuestion {
  return {
    id: 'q-1',
    code: 'E1',
    pillar: 'E',
    question_type: 'boolean',
    weight: 10,
    is_required: true,
    requires_evidence: false,
    options: null,
    numeric_rules: null,
    label_key: 'supplier_master.esg.e1',
    answer: null,
    ...overrides,
  };
}

function onboarding(overrides: Partial<Onboarding>): Onboarding {
  return {
    id: 'onb-1',
    supplier_id: 'sup-1',
    status: 'in_progress',
    questionnaire: { id: 'qn-1', code: 'ESG', version: 1, title_key: 'supplier_master.esg.title' },
    checklist: null,
    pillar_scores: null,
    overall_score: null,
    submitted_at: null,
    decided_at: null,
    decision_notes: null,
    signoff: null,
    questions: [
      question({ id: 'q-1', pillar: 'E' }),
      question({
        id: 'q-2',
        code: 'S1',
        pillar: 'S',
        question_type: 'numeric',
        numeric_rules: { min: 0, max: 100, higher_is_better: true },
      }),
    ],
    ...overrides,
  } as Onboarding;
}

describe('SupplierOnboardingTabComponent', () => {
  let fixture: ComponentFixture<SupplierOnboardingTabComponent>;
  let tab: OnboardingInternals;
  let api: Record<string, ReturnType<typeof vi.fn>>;
  let message: { success: ReturnType<typeof vi.fn>; error: ReturnType<typeof vi.fn> };

  function create(initial: Onboarding): void {
    api['onboarding'].mockReturnValue(of(initial));
    TestBed.inject(SupplierDetailStore).select('sup-1');
    fixture = TestBed.createComponent(SupplierOnboardingTabComponent);
    fixture.detectChanges();
    tab = fixture.componentInstance as unknown as OnboardingInternals;
  }

  beforeEach(() => {
    vi.useFakeTimers();
    api = {
      onboarding: vi.fn(),
      saveAnswers: vi.fn((_id: string, _answers: unknown[]) => of(onboarding({}))),
      submitOnboarding: vi.fn(() => of(onboarding({ status: 'submitted' }))),
      decideOnboarding: vi.fn(() => of(onboarding({ status: 'approved' }))),
      profile: vi.fn().mockReturnValue(of({})),
      eligibility: vi.fn().mockReturnValue(of({})),
    };
    message = { success: vi.fn(), error: vi.fn() };

    TestBed.configureTestingModule({
      imports: [SupplierOnboardingTabComponent],
      providers: [
        provideNzIcons(icons),
        provideNzI18n(en_US),
        SupplierDetailStore,
        { provide: SupplierMasterApiService, useValue: api },
        { provide: AttachmentsApiService, useValue: { upload: vi.fn() } },
        { provide: NzMessageService, useValue: message },
        {
          provide: I18nService,
          useValue: {
            currentLanguage: signal<'en'>('en'),
            translate: vi.fn((key: string) => key),
            instant: vi.fn((key: string) => key),
          },
        },
      ],
    });
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it('loads the onboarding of the supplier and groups the questions by ESG pillar', () => {
    create(onboarding({}));

    expect(api['onboarding']).toHaveBeenCalledWith('sup-1');
    expect(tab.groups().map((group) => group.pillar)).toEqual(['E', 'S']);
  });

  it('allows editing only while the onboarding is a draft or in progress', () => {
    create(onboarding({ status: 'in_progress' }));
    expect(tab.editable()).toBe(true);
  });

  it('is read only once the onboarding has been submitted', () => {
    create(onboarding({ status: 'submitted' }));
    expect(tab.editable()).toBe(false);
  });

  it('autosaves the changed answers once after a pause, not on every keystroke', () => {
    create(onboarding({}));
    const [first, numeric] = onboarding({}).questions;

    tab.setValue(first, true);
    tab.setValue(numeric, 40);
    expect(tab.pending()).toBe(2);
    expect(api['saveAnswers']).not.toHaveBeenCalled();

    vi.advanceTimersByTime(600);

    expect(api['saveAnswers']).toHaveBeenCalledTimes(1);
    const [onboardingId, inputs] = api['saveAnswers'].mock.calls[0] as [string, { question_id: string; value: unknown }[]];
    expect(onboardingId).toBe('onb-1');
    expect(inputs.map((input) => input.question_id).sort()).toEqual(['q-1', 'q-2']);
    expect(tab.pending()).toBe(0);
  });

  it('keeps a numeric answer outside its bounds out of the autosave', () => {
    create(onboarding({}));
    const [, numeric] = onboarding({}).questions;

    tab.setValue(numeric, 250);
    vi.advanceTimersByTime(600);

    expect(tab.inRange(numeric)).toBe(false);
    expect(api['saveAnswers']).not.toHaveBeenCalled();
  });

  it('flushes pending answers, submits the questionnaire and refreshes the eligibility', () => {
    create(onboarding({}));
    tab.setValue(onboarding({}).questions[0], true);

    tab.submit();

    expect(api['saveAnswers']).toHaveBeenCalledTimes(1);
    expect(api['submitOnboarding']).toHaveBeenCalledWith('onb-1');
    expect(message.success).toHaveBeenCalledWith('supplier_master.onboarding.submitted');
    expect(api['eligibility']).toHaveBeenCalledWith('sup-1');
  });

  it('requires notes to reject an onboarding but not to approve it', () => {
    create(onboarding({ status: 'submitted' }));

    tab.decide('reject');
    expect(tab.rejectNeedsNotes()).toBe(true);
    expect(api['decideOnboarding']).not.toHaveBeenCalled();

    tab.decide('approve');
    expect(tab.rejectNeedsNotes()).toBe(false);
    expect(api['decideOnboarding']).toHaveBeenCalledWith('onb-1', 'approve', null);
    expect(message.success).toHaveBeenCalledWith('supplier_master.onboarding.approved');
    expect(api['profile']).toHaveBeenCalledWith('sup-1');
  });

  it('sends the trimmed notes with a rejection', () => {
    create(onboarding({ status: 'submitted' }));
    tab.notes = '  missing ISO 14001  ';

    tab.decide('reject');

    expect(api['decideOnboarding']).toHaveBeenCalledWith('onb-1', 'reject', 'missing ISO 14001');
    expect(message.success).toHaveBeenCalledWith('supplier_master.onboarding.rejected');
  });

  it('colours the onboarding status tag', () => {
    create(onboarding({}));

    expect(tab.statusColor('approved')).toBe('success');
    expect(tab.statusColor('rejected')).toBe('error');
    expect(tab.statusColor('submitted')).toBe('processing');
    expect(tab.statusColor('in_progress')).toBe('warning');
    expect(tab.statusColor('draft')).toBe('default');
  });
});
