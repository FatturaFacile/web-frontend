import { ComponentFixture, TestBed } from '@angular/core/testing';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { TimeBankBalance, TimeBankLedgerLine } from './employee-360.models';
import { provideKeyTranslations } from './employee-360.testing';
import { TimeBankAdjustment, TimeBankPanelComponent } from './time-bank-panel.component';

interface Internals {
  adjustForm: { patchValue(value: Record<string, unknown>): void; invalid: boolean; controls: Record<string, { errors: Record<string, unknown> | null }> };
  convertForm: { patchValue(value: Record<string, unknown>): void; invalid: boolean };
  adjustOpen: { (): boolean; set(value: boolean): void };
  convertOpen: () => boolean;
  submitAdjust(): void;
  submitConvert(): void;
}

const balance: TimeBankBalance = {
  employee_id: 'u1',
  balance_minutes: 135,
  ledger_minutes: 135,
  expired_minutes: 20,
  expiring: [{ minutes: 30, expires_on: '2026-12-06' }],
  cap_minutes: null,
  expiry_months: 1,
};

const ledger: TimeBankLedgerLine[] = [
  { id: 'l1', employee_id: 'u1', entry_type: 'overtime_credit', minutes: 45, hours: 0.75, effective_date: '2026-11-06', expires_on: '2026-12-06', source_key: 'overtime:2026-11:OT25', capped_minutes: 15, reason: null, actor_id: 'a1', actor_name: 'Admin', created_at: '2026-11-06T10:00:00+00:00' },
  { id: 'l2', employee_id: 'u1', entry_type: 'time_off_debit', minutes: -60, hours: -1, effective_date: '2026-11-10', expires_on: null, source_key: null, capped_minutes: 0, reason: 'Afternoon off', actor_id: 'a1', actor_name: 'Admin', created_at: '2026-11-10T10:00:00+00:00' },
  { id: 'l3', employee_id: 'u1', entry_type: 'expiry', minutes: -20, hours: -0.33, effective_date: '2026-11-30', expires_on: null, source_key: null, capped_minutes: 0, reason: null, actor_id: null, actor_name: 'system', created_at: '2026-11-30T00:00:00+00:00' },
];

afterEach(() => {
  document.body.querySelectorAll('.cdk-overlay-container').forEach((node) => (node.innerHTML = ''));
});

async function render(inputs: Record<string, unknown>): Promise<{ fixture: ComponentFixture<TimeBankPanelComponent>; internals: Internals }> {
  TestBed.resetTestingModule();
  TestBed.configureTestingModule({ providers: [...provideKeyTranslations()] });

  const fixture = TestBed.createComponent(TimeBankPanelComponent);

  for (const [name, value] of Object.entries(inputs)) {
    fixture.componentRef.setInput(name, value);
  }

  fixture.detectChanges();
  await fixture.whenStable();
  fixture.detectChanges();

  return { fixture, internals: fixture.componentInstance as unknown as Internals };
}

const q = (fixture: ComponentFixture<unknown>, id: string): HTMLElement | null => (fixture.nativeElement as HTMLElement).querySelector(`[data-testid="${id}"]`);

describe('TimeBankPanelComponent', () => {
  it('shows the balance, the expired credit, the cap and the credits about to expire', async () => {
    const { fixture } = await render({ balance, ledger });

    expect(q(fixture, 'balance')?.textContent).toContain('HCM_MD.TIME_BANK_BALANCE');
    expect(q(fixture, 'balance')?.textContent).toContain('HCM360.DURATION_HM|sign=+,hours=2,minutes=15');
    expect(q(fixture, 'balance')?.textContent).toContain('HCM360.TB_EXPIRED');
    expect(q(fixture, 'balance')?.textContent).toContain('HCM360.TB_NO_CAP');
    expect(q(fixture, 'expiring')?.textContent).toContain('HCM360.TB_EXPIRING');
  });

  it('lists the ledger lines with their type, sign, cap and actor', async () => {
    const { fixture } = await render({ balance, ledger });
    const rows = [...(fixture.nativeElement as HTMLElement).querySelectorAll('[data-testid="ledger-row"]')];

    expect(rows).toHaveLength(3);
    expect(rows[0].textContent).toContain('HCM_MD.TIME_BANK_OVERTIME_CREDIT');
    expect(rows[0].textContent).toContain('HCM360.TB_CAPPED|minutes=15');
    expect(rows[1].textContent).toContain('HCM_MD.TIME_BANK_TIME_OFF');
    expect(rows[1].textContent).toContain('Afternoon off');
    expect(rows[2].textContent).toContain('HCM_MD.TIME_BANK_EXPIRY');
    expect(rows[2].textContent).toContain('system');
  });

  it('pages a long ledger on the client', async () => {
    const many = Array.from({ length: 25 }, (_, index) => ({ ...ledger[0], id: `x${index}` }));
    const { fixture } = await render({ balance, ledger: many });

    expect((fixture.nativeElement as HTMLElement).querySelectorAll('[data-testid="ledger-row"]')).toHaveLength(10);
    expect((fixture.nativeElement as HTMLElement).querySelector('nz-pagination')).not.toBeNull();
  });

  it('is read only unless the user may write', async () => {
    const reader = await render({ balance, ledger, canWrite: false });

    expect(q(reader.fixture, 'read-only')?.textContent).toContain('HCM360.TB_READ_ONLY');
    expect(q(reader.fixture, 'open-adjust')).toBeNull();

    const writer = await render({ balance, ledger, canWrite: true });

    expect(q(writer.fixture, 'open-adjust')).not.toBeNull();
    expect(q(writer.fixture, 'open-convert')).not.toBeNull();
    expect(q(writer.fixture, 'read-only')).toBeNull();
  });

  it('opens the adjustment form and only emits a signed non-zero whole number with a reason', async () => {
    const { fixture, internals } = await render({ balance, ledger, canWrite: true });
    const adjusted = vi.fn<(event: TimeBankAdjustment) => void>();

    fixture.componentInstance.adjust.subscribe(adjusted);
    (q(fixture, 'open-adjust') as HTMLButtonElement).click();
    fixture.detectChanges();
    expect(internals.adjustOpen()).toBe(true);

    internals.submitAdjust();
    expect(adjusted).not.toHaveBeenCalled();

    for (const minutes of [0, 1.5]) {
      internals.adjustForm.patchValue({ minutes, reason: 'Correction' });
      expect(internals.adjustForm.invalid).toBe(true);
    }

    internals.adjustForm.patchValue({ minutes: -30, reason: 'ab' });
    expect(internals.adjustForm.controls['reason'].errors).toHaveProperty('minlength');

    internals.adjustForm.patchValue({ minutes: -30, reason: ' Correction ', date: '2026-11-30' });
    internals.submitAdjust();

    expect(adjusted).toHaveBeenCalledWith({ minutes: -30, date: '2026-11-30', reason: 'Correction' });
  });

  it('converts the overtime of a valid month only', async () => {
    const { fixture, internals } = await render({ balance, ledger, canWrite: true });
    const converted = vi.fn();

    fixture.componentInstance.convert.subscribe(converted);
    internals.submitConvert();
    expect(converted).not.toHaveBeenCalled();

    internals.convertForm.patchValue({ month: '2026-13' });
    expect(internals.convertForm.invalid).toBe(true);

    internals.convertForm.patchValue({ month: '2026-11' });
    internals.submitConvert();
    expect(converted).toHaveBeenCalledWith('2026-11');
  });

  it('closes both forms and clears them when the parent says the call went through', async () => {
    const { fixture, internals } = await render({ balance, ledger, canWrite: true });

    internals.adjustOpen.set(true);
    internals.adjustForm.patchValue({ minutes: 10, reason: 'Because' });
    fixture.componentInstance.close();

    expect(internals.adjustOpen()).toBe(false);
    expect(internals.convertOpen()).toBe(false);
    expect(internals.adjustForm.invalid).toBe(true);
  });

  it('renders without a balance (nothing booked yet)', async () => {
    const { fixture } = await render({ balance: null, ledger: [] });

    expect(q(fixture, 'balance')).toBeNull();
    expect((fixture.nativeElement as HTMLElement).textContent).toContain('hrmCommon.empty');
  });
});
