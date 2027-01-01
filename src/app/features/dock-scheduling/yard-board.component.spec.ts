import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { DockSchedulingApiService, TranslateService } from '@core';
import { of } from 'rxjs';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { board, card, dock, translateSpy, wrap } from './dock-scheduling.testing';
import { YARD_POLL_MS, YardBoardComponent } from './yard-board.component';

describe('YardBoardComponent', () => {
  let fixture: ComponentFixture<YardBoardComponent>;
  const api = {
    getYardBoard: vi.fn(),
    listDocks: vi.fn(),
    callToDock: vi.fn(),
    startOperations: vi.fn(),
    completeOperations: vi.fn(),
    gateExit: vi.fn(),
    markForceMajeure: vi.fn(),
  };

  const root = (): HTMLElement => fixture.nativeElement as HTMLElement;
  const all = (selector: string): HTMLElement[] =>
    Array.from(root().querySelectorAll<HTMLElement>(selector));
  const settle = async (): Promise<void> => {
    await fixture.whenStable();
    fixture.detectChanges();
  };

  beforeEach(async () => {
    vi.resetAllMocks();
    api.getYardBoard.mockReturnValue(
      of(
        wrap(
          board({
            waiting: [card('w1', { severity: 'warning', elapsed_minutes: 65 }), card('w2')],
            late: [
              card('l1', {
                status: 'confirmed',
                is_carrier_out_of_window: true,
                carrier_delay_minutes: 30,
              }),
            ],
          }),
        ),
      ),
    );
    api.listDocks.mockReturnValue(of(wrap([dock('1'), dock('2')])));
    api.startOperations.mockReturnValue(of(wrap(card('a2', { status: 'loading_unloading' }))));
    await TestBed.configureTestingModule({
      imports: [YardBoardComponent],
      providers: [
        provideRouter([]),
        { provide: DockSchedulingApiService, useValue: api },
        { provide: TranslateService, useValue: translateSpy() },
      ],
    }).compileComponents();
    fixture = TestBed.createComponent(YardBoardComponent);
    fixture.detectChanges();
    await settle();
  });

  it('polls the board every fifteen seconds', () => {
    expect(YARD_POLL_MS).toBe(15_000);
    expect(api.getYardBoard).toHaveBeenCalledTimes(1);
  });

  it('shows the four columns with their trucks', () => {
    expect(all('[data-test="col-waiting"] [data-test="yard-card"]')).toHaveLength(2);
    expect(all('[data-test="col-at-dock"] [data-test="yard-card"]')).toHaveLength(1);
    expect(all('[data-test="col-expected"] [data-test="yard-card"]')).toHaveLength(1);
    expect(all('[data-test="col-late"] [data-test="yard-card"]')).toHaveLength(1);
  });

  it('shows the KPIs of the board and the refresh hint', () => {
    expect(root().querySelector('[data-test="kpis"]')).not.toBeNull();
    expect(root().querySelector('[data-test="polling"]')?.textContent).toContain(
      'DOCK_SCHEDULING.UI.auto_refresh',
    );
  });

  it('marks a waiting truck close to the limit and a carrier that was late', () => {
    expect(all('[data-test="col-waiting"] .sev-warning')).toHaveLength(1);
    expect(all('[data-test="col-late"] [data-test="late-badge"]')).toHaveLength(1);
  });

  it('offers the call to dock only to the waiting trucks', () => {
    expect(all('[data-test="col-waiting"] [data-test="call"]')).toHaveLength(2);
    expect(all('[data-test="col-expected"] [data-test="call"]')).toHaveLength(0);
  });

  it('starts the operations of a truck at a dock and reloads the board', async () => {
    (
      root().querySelector('[data-test="col-at-dock"] [data-test="start"]') as HTMLButtonElement
    ).click();
    await settle();

    expect(api.startOperations).toHaveBeenCalledWith('a2');
    expect(api.getYardBoard).toHaveBeenCalledTimes(2);
    expect(root().querySelector('[data-test="feedback"]')?.textContent).toContain(
      'DOCK_SCHEDULING.UI.operations_started',
    );
  });

  it('records a force majeure with its reason and reloads the board', async () => {
    api.markForceMajeure.mockReturnValue(of(wrap(card('w1'))));
    const page = fixture.componentInstance as unknown as {
      reason: { set(value: string): void };
      confirmForceMajeure(): Promise<void>;
    };
    expect(all('[data-test="col-waiting"] [data-test="force-majeure"]')).toHaveLength(2);
    expect(all('[data-test="col-late"] [data-test="force-majeure"]')).toHaveLength(0);

    all('[data-test="col-waiting"] [data-test="force-majeure"]')[0].click();
    await page.confirmForceMajeure();
    expect(api.markForceMajeure).not.toHaveBeenCalled();

    page.reason.set('  Flooded motorway  ');
    await page.confirmForceMajeure();
    await settle();

    expect(api.markForceMajeure).toHaveBeenCalledWith('w1', 'Flooded motorway');
    expect(api.getYardBoard).toHaveBeenCalledTimes(2);
    expect(root().querySelector('[data-test="feedback"]')?.textContent).toContain(
      'DOCK_SCHEDULING.UI.saved',
    );
  });

  it('links to the full-screen yard display', () => {
    expect(root().querySelector('[data-test="open-display"]')?.getAttribute('target')).toBe(
      '_blank',
    );
  });
});
