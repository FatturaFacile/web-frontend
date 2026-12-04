import { signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { I18nService } from '@core/i18n';
import { PrApprovalLog, PrApprovalStep } from '@domain/procurement/purchase-requisition.models';
import { en_US, provideNzI18n } from 'ng-zorro-antd/i18n';
import { provideNzIcons } from 'ng-zorro-antd/icon';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { icons } from '../../../icons-provider';
import { PrApprovalTrackerComponent } from './pr-approval-tracker.component';

function step(overrides: Partial<PrApprovalStep>): PrApprovalStep {
  return {
    id: 'step-1',
    tier_level: 1,
    tier_name: 'Department Manager',
    role_name: 'department_manager',
    approver_id: 'user-1',
    approver_name: 'Anna Keller',
    status: 'pending',
    threshold_amount: null,
    decided_at: null,
    comment: null,
    ...overrides,
  };
}

function log(overrides: Partial<PrApprovalLog>): PrApprovalLog {
  return {
    id: 'log-1',
    action: 'submitted',
    actor_id: 'user-1',
    actor_name: 'Marco Bianchi',
    channel: 'web',
    comment: null,
    created_at: '2026-11-01T09:30:00Z',
    ...overrides,
  };
}

describe('PrApprovalTrackerComponent', () => {
  let fixture: ComponentFixture<PrApprovalTrackerComponent>;
  let component: PrApprovalTrackerComponent;

  beforeEach(() => {
    TestBed.configureTestingModule({
      imports: [PrApprovalTrackerComponent],
      providers: [
        provideNzIcons(icons),
        provideNzI18n(en_US),
        {
          provide: I18nService,
          useValue: {
            currentLanguage: signal<'en'>('en'),
            translate: vi.fn((key: string, params?: Record<string, unknown>) =>
              params ? `${key}:${JSON.stringify(params)}` : key,
            ),
            instant: vi.fn((key: string) => key),
          },
        },
      ],
    });

    fixture = TestBed.createComponent(PrApprovalTrackerComponent);
    component = fixture.componentInstance;
  });

  it('points the stepper at the step currently in progress', () => {
    fixture.componentRef.setInput('steps', [
      step({ id: 's1', tier_level: 1, status: 'approved' }),
      step({ id: 's2', tier_level: 2, status: 'in_progress' }),
      step({ id: 's3', tier_level: 3, status: 'pending' }),
    ]);
    fixture.componentRef.setInput('status', 'pending_approval');
    fixture.detectChanges();

    expect(component.currentStepIndex()).toBe(1);
    expect(component.stepperStatus()).toBe('process');
  });

  it('points the stepper at a rejected step and reports an error status', () => {
    fixture.componentRef.setInput('steps', [
      step({ id: 's1', status: 'approved' }),
      step({ id: 's2', tier_level: 2, status: 'rejected' }),
      step({ id: 's3', tier_level: 3, status: 'pending' }),
    ]);
    fixture.componentRef.setInput('status', 'rejected');
    fixture.detectChanges();

    expect(component.currentStepIndex()).toBe(1);
    expect(component.stepperStatus()).toBe('error');
  });

  it('finishes the stepper once the requisition is approved or converted', () => {
    fixture.componentRef.setInput('steps', [step({ status: 'approved' }), step({ id: 's2', status: 'skipped' })]);

    for (const status of ['approved', 'partially_converted', 'converted'] as const) {
      fixture.componentRef.setInput('status', status);
      expect(component.stepperStatus()).toBe('finish');
    }

    // All steps decided and no step in progress: the index stays on the last step.
    expect(component.currentStepIndex()).toBe(1);
  });

  it('keeps the stepper at the start for an empty chain', () => {
    fixture.componentRef.setInput('steps', []);
    fixture.componentRef.setInput('status', 'draft');
    fixture.detectChanges();

    expect(component.currentStepIndex()).toBe(0);
    expect(component.stepperStatus()).toBe('wait');
  });

  it('maps step statuses to stepper statuses', () => {
    expect(component.mapStepStatus('approved')).toBe('finish');
    expect(component.mapStepStatus('skipped')).toBe('finish');
    expect(component.mapStepStatus('in_progress')).toBe('process');
    expect(component.mapStepStatus('rejected')).toBe('error');
    expect(component.mapStepStatus('pending')).toBe('wait');
  });

  it('joins approver and role into the step subtitle and drops missing parts', () => {
    expect(component.stepSubtitle(step({}))).toBe('Anna Keller · department_manager');
    expect(component.stepSubtitle(step({ role_name: null }))).toBe('Anna Keller');
    expect(component.stepSubtitle(step({ role_name: null, approver_name: null }))).toBe('');
  });

  it('describes a pending step with its threshold in the requisition currency', () => {
    fixture.componentRef.setInput('currency', 'CHF');
    const description = component.stepDescription(step({ threshold_amount: 10000, status: 'pending' }));

    expect(description).toContain('PR.APPROVAL.THRESHOLD_LABEL');
    expect(description).toContain('CHF');
    expect(description).toContain('PR.APPROVAL.STEP_PENDING');
  });

  it('describes a decided step with its decision date instead of the status label', () => {
    const description = component.stepDescription(
      step({ status: 'approved', threshold_amount: null, decided_at: '2026-11-02T10:00:00Z' }),
    );

    expect(description).not.toContain('PR.APPROVAL.STEP_');
    expect(description).toMatch(/2026/);
  });

  it('colours audit timeline entries by action', () => {
    expect(component.timelineColor('approved')).toBe('green');
    expect(component.timelineColor('converted')).toBe('green');
    expect(component.timelineColor('rejected')).toBe('red');
    expect(component.timelineColor('budget_blocked')).toBe('red');
    expect(component.timelineColor('submitted')).toBe('blue');
    expect(component.timelineColor('cancelled')).toBe('gray');
  });

  it('renders the audit log actors and the step names', () => {
    fixture.componentRef.setInput('steps', [step({ tier_name: 'Division Director', status: 'in_progress' })]);
    fixture.componentRef.setInput('logs', [log({ actor_name: 'Marco Bianchi', action: 'submitted' })]);
    fixture.componentRef.setInput('status', 'pending_approval');
    fixture.detectChanges();

    const text = (fixture.nativeElement as HTMLElement).textContent ?? '';
    expect(text).toContain('Division Director');
    expect(text).toContain('Marco Bianchi');
  });
});
