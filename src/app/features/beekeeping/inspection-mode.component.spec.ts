import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideNzIcons } from 'ng-zorro-antd/icon';
import { NzMessageService } from 'ng-zorro-antd/message';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { TranslateService } from '@core';
import { icons } from '../../icons-provider';
import { BeekeepingStore } from './beekeeping.store';
import { hive, translateSpy } from './beekeeping.testing';
import { BE_OK } from './beekeeping.util';
import { InspectionModeComponent } from './inspection-mode.component';

const messageSpy = { success: vi.fn(), error: vi.fn() };

describe('InspectionModeComponent', () => {
  let store: {
    saving: ReturnType<typeof signal<boolean>>;
    inspect: ReturnType<typeof vi.fn>;
    inspectMany: ReturnType<typeof vi.fn>;
  };

  beforeEach(() => {
    vi.clearAllMocks();
    store = {
      saving: signal(false),
      inspect: vi.fn(() => Promise.resolve({ ...BE_OK, value: { id: 'i-1' } })),
      inspectMany: vi.fn(() => Promise.resolve({ ...BE_OK, value: [] })),
    };
    TestBed.configureTestingModule({
      providers: [
        { provide: BeekeepingStore, useValue: store },
        { provide: NzMessageService, useValue: messageSpy },
        { provide: TranslateService, useValue: translateSpy() },
        provideNzIcons(icons),
      ],
    });
  });

  async function render(
    hives = [hive('h-1', { brood_frames: 6, store_frames: 4, supers_count: 1, strength_score: 4 })],
  ) {
    const fixture = TestBed.createComponent(InspectionModeComponent);
    fixture.componentRef.setInput('hives', hives);
    fixture.componentRef.setInput('visible', true);
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();
    return fixture;
  }

  it('starts from the figures of the hive and shows its code', async () => {
    const fixture = await render();

    expect(fixture.componentInstance.form()).toMatchObject({
      brood_frames: 6,
      store_frames: 4,
      strength_score: 4,
      queen_seen: false,
    });
    expect(document.body.textContent).toContain('H-1');
  });

  it('flips the toggles of the queen, eggs, larvae and capped brood', async () => {
    const fixture = await render();
    const component = fixture.componentInstance;

    component.flip('queen_seen');
    component.flip('eggs_present');

    expect(component.form().queen_seen).toBe(true);
    expect(component.form().eggs_present).toBe(true);
    component.flip('queen_seen');
    expect(component.form().queen_seen).toBe(false);
  });

  it('steps the frames, the supers and the swarm cells inside their ranges', async () => {
    const fixture = await render();
    const component = fixture.componentInstance;

    component.step('brood_frames', 2);
    component.step('swarm_cells_found', -1);
    component.step('supers_added', 20);
    component.strength(5);
    component.strength(-10);

    expect(component.form().brood_frames).toBe(8);
    expect(component.form().swarm_cells_found).toBe(0);
    expect(component.form().supers_added).toBe(12);
    expect(component.form().strength_score).toBe(1);
  });

  it('previews the swarming and queenless alerts the observations would raise', async () => {
    const fixture = await render();
    const component = fixture.componentInstance;

    component.patch({ queen_seen: true });
    component.step('swarm_cells_found', 3);
    component.step('swarm_cells_destroyed', 1);
    expect(component.preview()).toEqual(['swarming_risk']);

    component.patch({ queen_seen: false, eggs_present: false, larvae_present: false });
    expect(component.preview()).toContain('queenless');
  });

  it('warns about the hives in withdrawal before the supers are added', async () => {
    const locked = hive('h-2', {
      withdrawal_lock: { until: '2026-07-10', product: 'amitraz', days_left: 25 },
    });
    const fixture = await render([hive('h-1'), locked]);

    expect(fixture.componentInstance.lockedCodes()).toBe('H-2');
    expect(document.body.textContent).toContain('beekeeping.inspection.lockedNote');
  });

  it('records the inspection of one hive and closes', async () => {
    const fixture = await render();
    const closed = vi.fn();
    fixture.componentInstance.closed.subscribe(closed);
    fixture.componentInstance.flip('queen_seen');

    await fixture.componentInstance.save();

    expect(store.inspect).toHaveBeenCalledWith(
      'h-1',
      expect.objectContaining({ queen_seen: true, brood_frames: 6 }),
    );
    expect(messageSpy.success).toHaveBeenCalledWith('beekeeping.message.inspectionSaved');
    expect(closed).toHaveBeenCalled();
  });

  it('records the same observations on every selected hive of an apiary', async () => {
    const fixture = await render([hive('h-1'), hive('h-2')]);

    await fixture.componentInstance.save();

    expect(store.inspectMany).toHaveBeenCalledWith(
      'a-1',
      ['h-1', 'h-2'],
      expect.objectContaining({ strength_score: 3 }),
    );
    expect(store.inspect).not.toHaveBeenCalled();
  });

  it('keeps the form open and shows the refusal with the end of the withdrawal', async () => {
    store.inspect.mockResolvedValue({
      ok: false,
      errorKey: 'beekeeping.error.supers_blocked_by_withdrawal',
      detail: null,
      errors: {},
      context: { hive: 'H-1', until: '2026-07-10', product: 'amitraz' },
      value: null,
    });
    const fixture = await render();
    const closed = vi.fn();
    fixture.componentInstance.closed.subscribe(closed);

    await fixture.componentInstance.save();
    fixture.detectChanges();

    expect(closed).not.toHaveBeenCalled();
    expect(fixture.componentInstance.error()?.errorKey).toBe(
      'beekeeping.error.supers_blocked_by_withdrawal',
    );
    expect(document.body.textContent).toContain('beekeeping.error.supers_blocked_by_withdrawal');
  });

  it('refuses to save more destroyed swarm cells than found', async () => {
    const fixture = await render();
    fixture.componentInstance.patch({ swarm_cells_found: 1, swarm_cells_destroyed: 2 });

    await fixture.componentInstance.save();

    expect(fixture.componentInstance.valid()).toBe(false);
    expect(store.inspect).not.toHaveBeenCalled();
  });
});
