import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideNzIcons } from 'ng-zorro-antd/icon';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { ComplianceIssue, ShiftSwapRequest, TranslateService } from '@core';
import { icons } from '../../icons-provider';
import { SwapDecisionEvent, SwapApprovalDrawerComponent } from './swap-approval-drawer.component';

const swap: ShiftSwapRequest = {
  id: 's-1',
  requester_employee_id: 'e-1abcdef0-0000',
  target_peer_employee_id: null,
  is_broadcast: true,
  shift_assignment_id: 'a-1',
  target_shift_assignment_id: null,
  status: 'pending_manager_approval',
  peer_responded_at: null,
  reviewed_by_user_id: null,
  reviewed_at: null,
  rejection_reason: null,
  created_at: null,
  compliance_impact: {
    can_approve: true,
    requester_takes_counter_shift: null,
    peer_takes_offered_shift: {
      assignment_id: 'a-1',
      current_employee_id: 'e-1',
      new_employee_id: 'e-2',
      current: { compliance_warnings: [], estimated_labor_cost: '100.00' },
      after: { compliance_warnings: [], estimated_labor_cost: '110.00' },
      has_blocking: false,
    },
  },
};

describe('SwapApprovalDrawerComponent (inbox states)', () => {
  const translateSpy = {
    instant: vi.fn((key: string, params?: Record<string, unknown>) =>
      params && Object.keys(params).length > 0 ? `${key}:${JSON.stringify(params)}` : key,
    ),
    translate: vi.fn((key: string) => key),
    currentLanguage: signal('en'),
  };

  beforeEach(() => {
    vi.clearAllMocks();
    TestBed.configureTestingModule({
      providers: [{ provide: TranslateService, useValue: translateSpy }, provideNzIcons(icons)],
    });
  });

  async function render(inputs: Record<string, unknown>) {
    const fixture = TestBed.createComponent(SwapApprovalDrawerComponent);
    for (const [name, value] of Object.entries(inputs)) {
      fixture.componentRef.setInput(name, value);
    }
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();
    return fixture;
  }

  it('shows the empty state when no swap waits for approval', async () => {
    const fixture = await render({
      open: true,
      swaps: [{ ...swap, status: 'approved' }],
    });

    expect(fixture.componentInstance.pending()).toEqual([]);
    expect(document.body.querySelector('nz-empty')).not.toBeNull();
    expect(document.body.textContent).toContain('SHIFT_PLANNING.NO_SWAPS');
    expect(document.body.querySelector('article')).toBeNull();
  });

  it('renders a broadcast request with translation keys and the approval enabled', async () => {
    await render({ open: true, swaps: [swap], employeeNames: { 'e-2': 'Bruno Bianchi' } });
    const text = document.body.textContent as string;

    expect(text).toContain('SHIFT_PLANNING.SWAP_INBOX');
    expect(text).toContain('SHIFT_PLANNING.SWAP_ANY');
    expect(text).toContain('SHIFT_PLANNING.APPROVE');
    expect(text).toContain('SHIFT_PLANNING.REJECT');
    expect(text).toContain('SHIFT_PLANNING.COST_BEFORE');
    expect(text).toContain('SHIFT_PLANNING.NO_ISSUES');
    expect(text).not.toContain('SHIFT_PLANNING.CANNOT_APPROVE');
    expect(
      (document.body.querySelector('button[nz-button][nztype="primary"]') as HTMLButtonElement).disabled,
    ).toBe(false);
  });

  it('falls back to a short id for an unknown employee and to nothing without an id', async () => {
    const component = (await render({ swaps: [swap], employeeNames: { 'e-2': 'Bruno Bianchi' } }))
      .componentInstance;

    expect(component.name('e-2')).toBe('Bruno Bianchi');
    expect(component.name('e-1abcdef0-0000')).toBe('e-1abcde');
    expect(component.name(null)).toBe('');
    expect(component.name(undefined)).toBe('');
  });

  it('keeps the rejection disabled until a reason is typed and emits the trimmed reason', async () => {
    const fixture = await render({ open: true, swaps: [swap] });
    const decided = vi.fn<(event: SwapDecisionEvent) => void>();
    fixture.componentInstance.decided.subscribe(decided);

    const rejectButton = (): HTMLButtonElement =>
      document.body.querySelector('button[nz-button][nzdanger]') as HTMLButtonElement;

    expect(rejectButton().disabled).toBe(true);

    fixture.componentInstance.reject(swap);
    expect(decided).not.toHaveBeenCalled();

    fixture.componentInstance.setReason('s-1', '   ');
    fixture.componentInstance.reject(swap);
    expect(decided).not.toHaveBeenCalled();

    fixture.componentInstance.setReason('s-1', ' Not enough rest ');
    fixture.detectChanges();
    expect(rejectButton().disabled).toBe(false);

    rejectButton().click();
    expect(decided).toHaveBeenCalledWith({
      swap,
      decision: { decision: 'reject', rejection_reason: 'Not enough rest' },
    });
  });

  it('turns the params of an issue into plain values before translating it', async () => {
    const component = (await render({ swaps: [] })).componentInstance;
    const issue: ComplianceIssue = {
      severity: 'warning',
      rule_code: 'REST.MIN_REST',
      translation_key: 'SHIFT_PLANNING.RULE_REST_MIN_REST',
      params: { hours: 9, flagged: true, other: null, label: 'night' },
    };

    expect(component.describe(issue)).toBe(
      'SHIFT_PLANNING.RULE_REST_MIN_REST:{"hours":9,"flagged":"true","other":"","label":"night"}',
    );
  });

  it('hands the approval to the parent', async () => {
    const component = (await render({ swaps: [swap] })).componentInstance;
    const decided = vi.fn<(event: SwapDecisionEvent) => void>();
    component.decided.subscribe(decided);

    component.approve(swap);

    expect(decided).toHaveBeenCalledWith({ swap, decision: { decision: 'approve' } });
  });
});
