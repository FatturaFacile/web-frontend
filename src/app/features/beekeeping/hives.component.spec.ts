import { TestBed } from '@angular/core/testing';
import { provideNzIcons } from 'ng-zorro-antd/icon';
import { NzMessageService } from 'ng-zorro-antd/message';
import { of } from 'rxjs';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { BeekeepingApiService, PermissionsService, TranslateService } from '@core';
import { icons } from '../../icons-provider';
import { apiary, hive, lookups, translateSpy, wrap } from './beekeeping.testing';
import { HivesComponent } from './hives.component';

const messageSpy = { success: vi.fn(), error: vi.fn() };

describe('HivesComponent', () => {
  let api: Record<string, ReturnType<typeof vi.fn>>;
  let canWrite: boolean;

  beforeEach(() => {
    vi.clearAllMocks();
    canWrite = true;
    api = {
      getLookups: vi.fn(() => of(wrap(lookups))),
      listApiaries: vi.fn(() => of(wrap([apiary('a-1')]))),
      listHives: vi.fn(() =>
        of(
          wrap([
            hive('h-1', {
              apiary: { id: 'a-1', code: 'A-1', name: 'Prato' },
              queen_year: 2025,
              queen_marking_color: 'blue',
            }),
            hive('h-2', {
              apiary: { id: 'a-1', code: 'A-1', name: 'Prato' },
              alerts: ['swarming_risk', 'queenless'],
              status: 'orphaned',
            }),
            hive('h-3', {
              apiary: { id: 'a-1', code: 'A-1', name: 'Prato' },
              withdrawal_lock: { until: '2026-07-10', product: 'amitraz', days_left: 25 },
            }),
          ]),
        ),
      ),
    };
    TestBed.configureTestingModule({
      providers: [
        { provide: BeekeepingApiService, useValue: api },
        { provide: PermissionsService, useValue: { canWrite: () => canWrite } },
        { provide: NzMessageService, useValue: messageSpy },
        { provide: TranslateService, useValue: translateSpy() },
        provideNzIcons(icons),
      ],
    });
  });

  async function render() {
    const fixture = TestBed.createComponent(HivesComponent);
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();
    return fixture;
  }

  const rows = (root: HTMLElement) =>
    Array.from(root.querySelectorAll('tbody tr')).filter((row) => row.querySelector('td'));

  it('lists the hives with the queen colour, the alerts and the withdrawal lock', async () => {
    const root = (await render()).nativeElement as HTMLElement;
    const lines = rows(root).map((row) => row.textContent ?? '');

    expect(api['listHives']).toHaveBeenCalledWith({ apiary_id: null });
    expect(lines).toHaveLength(3);
    expect(lines[0]).toContain('H-1');
    expect(lines[0]).toContain('2025');
    expect(lines[0]).toContain('beekeeping.hiveType.dadant_blatt');
    expect(lines[1]).toContain('beekeeping.alert.swarming_risk');
    expect(lines[1]).toContain('beekeeping.alert.queenless');
    expect(lines[1]).toContain('beekeeping.hiveStatus.orphaned');
    expect(lines[2]).toContain('beekeeping.badge.lockedUntil');
    expect(root.querySelector('.queen-dot')).not.toBeNull();
  });

  it('warns that hives in withdrawal take no supers and no harvest', async () => {
    const root = (await render()).nativeElement as HTMLElement;

    expect(root.textContent).toContain('beekeeping.hive.lockBanner');
  });

  it('filters the list by status', async () => {
    const fixture = await render();

    fixture.componentInstance.status.set('orphaned');
    fixture.detectChanges();

    const lines = rows(fixture.nativeElement as HTMLElement).map((row) => row.textContent ?? '');
    expect(lines).toHaveLength(1);
    expect(lines[0]).toContain('H-2');
  });

  it('reloads the hives of the chosen apiary', async () => {
    const fixture = await render();

    await fixture.componentInstance.store.loadHives('a-1');

    expect(api['listHives']).toHaveBeenLastCalledWith({ apiary_id: 'a-1' });
  });

  it('selects hives to inspect them together', async () => {
    const fixture = await render();
    const component = fixture.componentInstance;

    component.toggle('h-1', true);
    component.toggle('h-2', true);
    component.toggle('h-1', false);

    expect(component.selectedHives().map((entry) => entry.id)).toEqual(['h-2']);
    expect(component.isSelected('h-2')).toBe(true);
    component.closeInspection();
    expect(component.selectedHives()).toEqual([]);
  });

  it('hides the writing actions from a read-only user', async () => {
    canWrite = false;
    const root = (await render()).nativeElement as HTMLElement;
    const labels = Array.from(root.querySelectorAll('button')).map(
      (button) => button.textContent ?? '',
    );

    expect(labels.some((label) => label.includes('beekeeping.hive.new'))).toBe(false);
    expect(labels.some((label) => label.includes('beekeeping.hive.qrSheet'))).toBe(true);
  });

  it('downloads the QR label sheet of the filtered apiary', async () => {
    const createUrl = vi.fn(() => 'blob:x');
    // Patch the static methods in place: replacing the global would drop the URL constructor.
    Object.assign(URL, { createObjectURL: createUrl, revokeObjectURL: vi.fn() });
    api['downloadDocument'] = vi.fn(() => of(new Blob(['pdf'])));
    const fixture = await render();

    await fixture.componentInstance.downloadQr();

    expect(api['downloadDocument']).toHaveBeenCalledWith('hive-qr-sheet', {
      apiary_id: null,
      locale: 'en',
    });
    expect(createUrl).toHaveBeenCalled();
  });
});
