import { signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import {
  AuthStore,
  DmsApiService,
  GovDashboard,
  GovernanceApiService,
  GovMember,
  GovObligation,
  I18nService,
  TranslateService,
} from '@core';
import { NzMessageService } from 'ng-zorro-antd/message';
import { provideNzIcons } from 'ng-zorro-antd/icon';
import { of, throwError } from 'rxjs';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { icons } from '../../icons-provider';
import { GovernanceAccess } from './governance-access.service';
import { govDefaultFrameworks, GovernanceObligationsComponent } from './obligations.component';

const OBLIGATION: GovObligation = {
  id: 'ob-1',
  framework: 'gdpr',
  jurisdiction: 'EU',
  title: 'DPIA Review',
  description: 'Annual review',
  legal_reference: 'Art. 35 GDPR',
  recurrence: 'annual',
  due_date: '2026-06-01',
  reminder_days: 30,
  status: 'pending',
  owner_id: 'm-1',
  owner: { id: 'm-1', name: 'Alice' },
  evidence_document_id: 'doc-1',
  last_completed_at: null,
  is_overdue: false,
  is_due_soon: true,
} as unknown as GovObligation;

const DASHBOARD: GovDashboard = {
  obligations: { open: 3, overdue: 1, due_next_30_days: 2 },
} as unknown as GovDashboard;

const MEMBERS: GovMember[] = [{ id: 'm-1', name: 'Alice' } as unknown as GovMember];

describe('GovernanceObligationsComponent', () => {
  let fixture: ComponentFixture<GovernanceObligationsComponent>;
  let component: GovernanceObligationsComponent;
  let apiMock: {
    getMembers: ReturnType<typeof vi.fn>;
    getDashboard: ReturnType<typeof vi.fn>;
    getObligations: ReturnType<typeof vi.fn>;
    createObligation: ReturnType<typeof vi.fn>;
    updateObligation: ReturnType<typeof vi.fn>;
    completeObligation: ReturnType<typeof vi.fn>;
    seedObligationTemplates: ReturnType<typeof vi.fn>;
    transitionObligation: ReturnType<typeof vi.fn>;
  };
  let dmsMock: { getDocuments: ReturnType<typeof vi.fn> };
  let messageMock: { success: ReturnType<typeof vi.fn>; error: ReturnType<typeof vi.fn> };
  let jurisdictionSig: ReturnType<typeof signal<string | null>>;

  beforeEach(() => {
    jurisdictionSig = signal<string | null>('CH');
    apiMock = {
      getMembers: vi.fn().mockReturnValue(of({ data: MEMBERS })),
      getDashboard: vi.fn().mockReturnValue(of({ data: DASHBOARD })),
      getObligations: vi.fn().mockReturnValue(of({ data: [OBLIGATION] })),
      createObligation: vi.fn().mockReturnValue(of({ data: OBLIGATION })),
      updateObligation: vi.fn().mockReturnValue(of({ data: OBLIGATION })),
      completeObligation: vi.fn().mockReturnValue(of({ data: OBLIGATION })),
      seedObligationTemplates: vi.fn().mockReturnValue(of({ data: { created: 4, skipped: 1 } })),
      transitionObligation: vi.fn().mockReturnValue(of({ data: OBLIGATION })),
    };
    dmsMock = {
      getDocuments: vi.fn().mockReturnValue(of({ data: [{ id: 'doc-1', title: 'Evidence.pdf' }] })),
    };
    messageMock = { success: vi.fn(), error: vi.fn() };

    TestBed.configureTestingModule({
      imports: [GovernanceObligationsComponent],
      providers: [
        provideNzIcons(icons),
        { provide: GovernanceApiService, useValue: apiMock },
        { provide: DmsApiService, useValue: dmsMock },
        { provide: GovernanceAccess, useValue: { canManage: signal(true), canWrite: signal(true) } },
        { provide: AuthStore, useValue: { activeJurisdiction: jurisdictionSig } },
        { provide: NzMessageService, useValue: messageMock },
        { provide: TranslateService, useValue: { instant: (k: string) => k, translate: (k: string) => k, currentLanguage: signal('en') } },
        { provide: I18nService, useValue: { currentLanguage: signal('en'), translate: (k: string) => k, instant: (k: string) => k } },
      ],
    });

    fixture = TestBed.createComponent(GovernanceObligationsComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
  });

  it('computes default frameworks by jurisdiction', () => {
    expect(govDefaultFrameworks('CH')).toEqual(['fadp', 'iso_27001']);
    expect(govDefaultFrameworks('IT')).toEqual(['d_lgs_231', 'gdpr', 'nis2', 'iso_27001']);
    expect(govDefaultFrameworks(null)).toEqual(['d_lgs_231', 'gdpr', 'nis2', 'iso_27001']);
  });

  it('loads obligations, dashboard, members, and documents on init and handles load error', () => {
    expect(apiMock.getObligations).toHaveBeenCalledTimes(1);
    expect(apiMock.getDashboard).toHaveBeenCalledTimes(1);
    expect(apiMock.getMembers).toHaveBeenCalledTimes(1);
    expect(dmsMock.getDocuments).toHaveBeenCalledTimes(1);

    // Test filter signals & closed obligation rendering
    const p = component as unknown as {
      search: { set: (v: string) => void };
      frameworkFilter: { set: (v: string | null) => void };
      statusFilter: { set: (v: string | null) => void };
      overdueOnly: { set: (v: boolean) => void };
      obligations: { set: (v: GovObligation[]) => void };
      errorTip: (f: unknown, path: string) => string;
      form: { get: (k: string) => { setErrors: (e: Record<string, unknown>) => void } | null };
    };
    p.search.set('DPIA');
    p.frameworkFilter.set('gdpr');
    p.statusFilter.set('completed');
    p.overdueOnly.set(true);
    apiMock.getObligations.mockReturnValueOnce(
      of({
        data: [
          {
            ...OBLIGATION,
            status: 'completed',
            legal_reference: null,
            owner: null,
            last_completed_at: '2026-05-01',
            is_overdue: true,
            is_due_soon: false,
          },
        ],
      }),
    );
    component.load();
    fixture.detectChanges();
    expect(component.isOpen({ ...OBLIGATION, status: 'completed' })).toBe(false);

    p.form.get('title')?.setErrors({ serverError: 'Server error' });
    expect(p.errorTip(p.form, 'title')).toBe('Server error');

    apiMock.getObligations.mockReturnValueOnce(throwError(() => new Error('Fail')));
    component.load();
    expect(apiMock.getObligations).toHaveBeenCalledTimes(3);
  });

  it('creates and edits obligations and handles validation and server errors', () => {
    component.openCreate();
    component.save(); // invalid (missing title & due_date)
    expect(apiMock.createObligation).not.toHaveBeenCalled();

    const p = component as unknown as {
      form: { patchValue: (v: Record<string, unknown>) => void };
      errorTip: (f: unknown, path: string) => string;
    };
    expect(p.errorTip(p.form, 'title')).toBe('COMMON.VALIDATION.REQUIRED');

    p.form.patchValue({ title: 'New Ob', due_date: '2026-12-31' });
    component.save();
    expect(apiMock.createObligation).toHaveBeenCalledTimes(1);
    expect(messageMock.success).toHaveBeenCalledWith('GOVERNANCE.COMMON.SAVED');

    component.openEdit(OBLIGATION);
    component.save();
    expect(apiMock.updateObligation).toHaveBeenCalledWith('ob-1', expect.objectContaining({ title: 'DPIA Review' }));

    apiMock.updateObligation.mockReturnValueOnce(
      throwError(() => ({ status: 422, error: { message: 'Invalid data', errors: { title: ['Duplicate'] } } })),
    );
    component.save();
    expect(messageMock.error).toHaveBeenCalledWith('Invalid data');
  });

  it('completes an obligation and handles completion error', () => {
    component.saveComplete(); // no selected obligation -> early return
    expect(apiMock.completeObligation).not.toHaveBeenCalled();

    component.openComplete(OBLIGATION);
    component.saveComplete();
    expect(apiMock.completeObligation).toHaveBeenCalledWith('ob-1', expect.any(Object));
    expect(messageMock.success).toHaveBeenCalledWith('GOVERNANCE.COMMON.SAVED');

    apiMock.completeObligation.mockReturnValueOnce(throwError(() => ({ error: { message: 'Complete err' } })));
    component.openComplete(OBLIGATION);
    component.saveComplete();
    expect(messageMock.error).toHaveBeenCalledWith('Complete err');
  });

  it('seeds obligation templates and handles seed validation and error', () => {
    component.openSeed();
    component.saveSeed();
    expect(apiMock.seedObligationTemplates).toHaveBeenCalledWith(
      expect.objectContaining({ frameworks: ['fadp', 'iso_27001'] }),
    );
    expect(messageMock.success).toHaveBeenCalledWith('GOVERNANCE.OBLIGATIONS.SEEDED');

    const p = component as unknown as { seedForm: { patchValue: (v: Record<string, unknown>) => void } };
    component.openSeed();
    p.seedForm.patchValue({ frameworks: [] });
    component.saveSeed();
    expect(apiMock.seedObligationTemplates).toHaveBeenCalledTimes(1);

    p.seedForm.patchValue({ frameworks: ['gdpr'] });
    apiMock.seedObligationTemplates.mockReturnValueOnce(throwError(() => ({ error: { message: 'Seed fail' } })));
    component.saveSeed();
    expect(messageMock.error).toHaveBeenCalledWith('Seed fail');
  });

  it('transitions an obligation status and checks isOpen/nextStatuses', () => {
    expect(component.isOpen(OBLIGATION)).toBe(true);
    expect(component.nextStatuses(OBLIGATION).length).toBeGreaterThan(0);

    component.applyTransition({ status: 'completed', notes: 'Done' }); // no selected -> no-op
    expect(apiMock.transitionObligation).not.toHaveBeenCalled();

    component.openTransition(OBLIGATION);
    component.applyTransition({ status: 'in_progress', notes: 'Started' });
    expect(apiMock.transitionObligation).toHaveBeenCalledWith('ob-1', { status: 'in_progress', notes: 'Started' });

    apiMock.transitionObligation.mockReturnValueOnce(throwError(() => ({ error: { message: 'Transition err' } })));
    component.applyTransition({ status: 'in_progress', notes: '' });
    expect(messageMock.error).toHaveBeenCalledWith('Transition err');
  });
});
