import { ComponentFixture, TestBed } from '@angular/core/testing';
import { TranslateService } from '@core';
import { beforeEach, describe, expect, it } from 'vitest';
import { card, translateSpy } from './dock-scheduling.testing';
import { YardCardComponent, YardCardKind } from './yard-card.component';

describe('YardCardComponent', () => {
  let fixture: ComponentFixture<YardCardComponent>;

  const el = (selector: string): HTMLElement | null =>
    (fixture.nativeElement as HTMLElement).querySelector(selector);

  async function render(
    overrides: Parameters<typeof card>[1] = {},
    kind: YardCardKind = 'waiting',
  ): Promise<void> {
    fixture.componentRef.setInput('card', card('a1', overrides));
    fixture.componentRef.setInput('kind', kind);
    fixture.detectChanges();
    await fixture.whenStable();
  }

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [YardCardComponent],
      providers: [{ provide: TranslateService, useValue: translateSpy() }],
    }).compileComponents();
    fixture = TestBed.createComponent(YardCardComponent);
  });

  it('shows the plate, the carrier and the waiting bay', async () => {
    await render();

    expect(el('.plate')?.textContent).toContain('AB123CD');
    expect(el('.meta')?.textContent).toContain('Trans Alp');
    expect(fixture.nativeElement.textContent).toContain('W-3');
  });

  it.each([
    ['ok', 'sev-ok'],
    ['warning', 'sev-warning'],
    ['critical', 'sev-critical'],
  ] as const)('colours a %s truck with %s', async (severity, className) => {
    await render({ severity });

    expect(el('[data-test="yard-card"]')?.classList.contains(className)).toBe(true);
  });

  it('shows the grace progress of a waiting and an at-dock truck but not of an expected one', async () => {
    await render({ elapsed_minutes: 45 }, 'waiting');
    expect(el('[data-test="grace-progress"]')).not.toBeNull();
    expect(el('[data-test="grace-text"]')?.textContent).toContain(
      'DOCK_SCHEDULING.UI.grace_remaining',
    );

    await render({ elapsed_minutes: 45 }, 'dock');
    expect(el('[data-test="grace-progress"]')).not.toBeNull();

    await render({ status: 'confirmed' }, 'expected');
    expect(el('[data-test="grace-progress"]')).toBeNull();
  });

  it('says that the free time was exceeded once the remaining grace is negative', async () => {
    await render({ elapsed_minutes: 100, remaining_grace_minutes: -10, severity: 'critical' });

    expect(el('[data-test="grace-text"]')?.textContent).toContain(
      'DOCK_SCHEDULING.UI.grace_exceeded',
    );
  });

  it('flags a carrier that arrived out of its window with the grace excluded badge', async () => {
    await render({ is_carrier_out_of_window: true, carrier_delay_minutes: 25 });

    expect(el('[data-test="late-badge"]')?.textContent).toContain(
      'DOCK_SCHEDULING.UI.carrier_late_excluded',
    );
  });

  it('shows no badge for a carrier on time', async () => {
    await render();

    expect(el('[data-test="late-badge"]')).toBeNull();
  });

  it('offers the call to dock to a waiting truck only', async () => {
    await render({}, 'waiting');
    expect(el('[data-test="call"]')).not.toBeNull();

    await render({ status: 'confirmed' }, 'expected');
    expect(el('[data-test="call"]')).toBeNull();
  });

  it.each([
    ['called_to_dock', 'start'],
    ['loading_unloading', 'finish'],
    ['completed', 'exit'],
  ] as const)('offers the %s step with the %s button', async (status, button) => {
    await render({ status }, 'dock');

    const buttons = (fixture.nativeElement as HTMLElement).querySelectorAll('.card-actions button');
    // A truck in the yard can also be claimed as force majeure, next to the single step of its status.
    expect(Array.from(buttons, (item) => item.getAttribute('data-test'))).toEqual([
      button,
      'force-majeure',
    ]);
  });

  it('offers the force majeure claim only while the grace time counts', async () => {
    const claims: string[] = [];
    fixture.componentInstance.forceMajeure.subscribe((value) => claims.push(value.appointment_id));

    await render({ status: 'confirmed' }, 'expected');
    expect(el('[data-test="force-majeure"]')).toBeNull();

    await render({}, 'waiting');
    (el('[data-test="force-majeure"]') as HTMLButtonElement).click();

    expect(claims).toEqual(['a1']);
  });

  it('emits the card when a button is pressed', async () => {
    const calls: string[] = [];
    fixture.componentInstance.call.subscribe((value) => calls.push(value.appointment_id));
    fixture.componentInstance.start.subscribe((value) =>
      calls.push(`start:${value.appointment_id}`),
    );
    await render({}, 'waiting');

    (el('[data-test="call"]') as HTMLButtonElement).click();
    await render({ status: 'called_to_dock' }, 'dock');
    (el('[data-test="start"]') as HTMLButtonElement).click();

    expect(calls).toEqual(['a1', 'start:a1']);
  });

  it('disables the buttons while the card is busy', async () => {
    fixture.componentRef.setInput('busy', true);
    await render({}, 'waiting');

    expect((el('[data-test="call"]') as HTMLButtonElement).disabled).toBe(true);
  });
});
