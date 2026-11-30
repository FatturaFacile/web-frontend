import { ComponentFixture, TestBed } from '@angular/core/testing';
import { I18nService, ScChecklist, ScProcedure } from '@core';
import { beforeEach, describe, expect, it } from 'vitest';
import {
  SurgeryChecklistWizardComponent,
  ScSignRequest,
} from './surgery-checklist-wizard.component';
import { checklists, procedure, translateSpy } from './surgery-clinic.testing';

describe('SurgeryChecklistWizardComponent', () => {
  let fixture: ComponentFixture<SurgeryChecklistWizardComponent>;
  const signed: ScSignRequest[] = [];

  const root = () => fixture.nativeElement as HTMLElement;
  const query = <T extends HTMLElement>(selector: string) => root().querySelector<T>(selector);

  async function render(current: ScProcedure, lists: ScChecklist[]): Promise<void> {
    signed.length = 0;
    TestBed.configureTestingModule({
      imports: [SurgeryChecklistWizardComponent],
      providers: [{ provide: I18nService, useValue: translateSpy() }],
    });
    fixture = TestBed.createComponent(SurgeryChecklistWizardComponent);
    fixture.componentRef.setInput('procedure', current);
    fixture.componentRef.setInput('checklists', lists);
    fixture.componentInstance.signed.subscribe((request) => signed.push(request));
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();
  }

  function tick(key: string): void {
    const box = query<HTMLInputElement>(`[data-test="item-${key}"]`);
    box?.click();
    fixture.detectChanges();
  }

  beforeEach(() => TestBed.resetTestingModule());

  it('opens the Sign-In and blocks the signature while a mandatory item is open', async () => {
    await render(procedure({ status: 'checked_in' }), checklists());

    expect(query('[data-test="phase"]')).not.toBeNull();
    expect(query('[data-test="blocker"]')?.getAttribute('data-reason')).toBe('mandatory');
    expect(query<HTMLButtonElement>('[data-test="sign"]')?.disabled).toBe(true);
  });

  it('enables the signature when every mandatory item is ticked and sends the answers', async () => {
    await render(procedure({ status: 'checked_in' }), checklists());

    tick('identity_confirmed');
    tick('site_marked');

    expect(query('[data-test="blocker"]')).toBeNull();
    const button = query<HTMLButtonElement>('[data-test="sign"]');
    expect(button?.disabled).toBe(false);

    button?.click();

    expect(signed).toHaveLength(1);
    expect(signed[0].phase).toBe('sign_in');
    expect(signed[0].items.filter((item) => item.checked).map((item) => item.key)).toEqual([
      'identity_confirmed',
      'site_marked',
    ]);
  });

  it('opens the Time-Out after the Sign-In and blocks it until the procedure is signed in', async () => {
    await render(procedure({ status: 'checked_in' }), checklists(['sign_in']));

    // The procedure has not moved yet (still checked in): the Time-Out is out of order.
    tick('team_introduced');
    tick('antibiotic_given');

    expect(query('[data-test="blocker"]')?.getAttribute('data-reason')).toBe('status');
    expect(query<HTMLButtonElement>('[data-test="sign"]')?.disabled).toBe(true);
  });

  it('blocks the Sign-Out while the final counts do not reconcile', async () => {
    await render(procedure({ status: 'in_surgery' }), checklists(['sign_in', 'time_out']));

    tick('counts_correct');

    expect(query('[data-test="blocker"]')?.getAttribute('data-reason')).toBe('counts');
    expect(query<HTMLButtonElement>('[data-test="sign"]')?.disabled).toBe(true);
  });

  it('allows the Sign-Out once the counts reconcile', async () => {
    const reconciled = procedure({ status: 'in_surgery' });
    reconciled.counts = {
      ...reconciled.counts,
      reconciled: true,
      gauze_initial: 10,
      gauze_final: 10,
      instruments_initial: 30,
      instruments_final: 30,
    };
    await render(reconciled, checklists(['sign_in', 'time_out']));

    tick('counts_correct');

    expect(query<HTMLButtonElement>('[data-test="sign"]')?.disabled).toBe(false);
  });

  it('shows a signed phase without a sign button', async () => {
    await render(
      procedure({ status: 'completed' }),
      checklists(['sign_in', 'time_out', 'sign_out']),
    );

    expect(query('[data-test="sign"]')).toBeNull();
    expect(query('[data-test="signed"]')).not.toBeNull();
  });
});
