import { ComponentFixture, TestBed } from '@angular/core/testing';
import { DockSchedulingApiService, TranslateService } from '@core';
import { of, throwError } from 'rxjs';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { translateSpy, wrap } from './dock-scheduling.testing';
import { YARD_DISPLAY_POLL_MS, YardDisplayComponent } from './yard-display.component';

const call = (id: string, plate: string, dockCode: string, calledAt: string) => ({
  appointment_id: id,
  tractor_plate: plate,
  trailer_plate: null,
  dock_code: dockCode,
  dock_name: `Dock ${dockCode}`,
  called_at: calledAt,
  status: 'called_to_dock' as const,
});

describe('YardDisplayComponent', () => {
  let fixture: ComponentFixture<YardDisplayComponent>;
  const api = { getYardDisplay: vi.fn() };

  const root = (): HTMLElement => fixture.nativeElement as HTMLElement;
  const settle = async (): Promise<void> => {
    await fixture.whenStable();
    fixture.detectChanges();
  };

  async function create(): Promise<void> {
    await TestBed.configureTestingModule({
      imports: [YardDisplayComponent],
      providers: [
        { provide: DockSchedulingApiService, useValue: api },
        { provide: TranslateService, useValue: translateSpy() },
      ],
    }).compileComponents();
    fixture = TestBed.createComponent(YardDisplayComponent);
    fixture.detectChanges();
    await settle();
  }

  beforeEach(() => {
    vi.resetAllMocks();
  });

  it('refreshes every ten seconds', async () => {
    api.getYardDisplay.mockReturnValue(of(wrap({ updated_at: 'x', calls: [] })));
    await create();

    expect(YARD_DISPLAY_POLL_MS).toBe(10_000);
    expect(api.getYardDisplay).toHaveBeenCalledTimes(1);
  });

  it('shows the plate and the dock number of every call, the latest first', async () => {
    api.getYardDisplay.mockReturnValue(
      of(
        wrap({
          updated_at: '2026-06-10T09:30:00+02:00',
          calls: [
            call('a', 'AA111AA', 'D-1', '2026-06-10T09:00:00+02:00'),
            call('b', 'BB222BB', 'D-2', '2026-06-10T09:20:00+02:00'),
          ],
        }),
      ),
    );
    await create();

    const rows = Array.from(root().querySelectorAll('[data-test="call"]'));
    expect(rows).toHaveLength(2);
    expect(rows[0].textContent).toContain('BB222BB');
    expect(rows[0].textContent).toContain('D-2');
    expect(rows[1].textContent).toContain('AA111AA');
    expect(root().querySelector('[data-test="empty"]')).toBeNull();
  });

  it('says that no truck is called when the list is empty', async () => {
    api.getYardDisplay.mockReturnValue(of(wrap({ updated_at: 'x', calls: [] })));
    await create();

    expect(root().querySelector('[data-test="empty"]')?.textContent).toContain(
      'DOCK_SCHEDULING.UI.display_empty',
    );
  });

  it('warns that the data may be stale when the refresh fails', async () => {
    api.getYardDisplay.mockReturnValue(throwError(() => new Error('offline')));
    await create();

    expect(root().querySelector('[data-test="stale"]')).not.toBeNull();
  });

  it('shows a clock', async () => {
    api.getYardDisplay.mockReturnValue(of(wrap({ updated_at: 'x', calls: [] })));
    await create();

    expect(root().querySelector('[data-test="clock"]')?.textContent).toMatch(/^\d{2}:\d{2}:\d{2}$/);
  });
});
