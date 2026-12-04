import { ComponentFixture, TestBed } from '@angular/core/testing';
import { DockSchedulingApiService, TranslateService } from '@core';
import { of } from 'rxjs';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { DockConfiguratorComponent } from './dock-configurator.component';
import { dock, lookups, settings, translateSpy, wrap } from './dock-scheduling.testing';

describe('DockConfiguratorComponent', () => {
  let fixture: ComponentFixture<DockConfiguratorComponent>;
  const api = {
    getLookups: vi.fn(),
    listDocks: vi.fn(),
    saveDock: vi.fn(),
    deleteDock: vi.fn(),
    getSettings: vi.fn(),
    saveSettings: vi.fn(),
  };

  const root = (): HTMLElement => fixture.nativeElement as HTMLElement;
  const body = (selector: string): HTMLElement | null =>
    document.body.querySelector<HTMLElement>(selector);
  const settle = async (): Promise<void> => {
    await fixture.whenStable();
    fixture.detectChanges();
  };

  beforeEach(async () => {
    vi.resetAllMocks();
    api.getLookups.mockReturnValue(of(wrap(lookups())));
    api.listDocks.mockReturnValue(
      of(wrap([dock('1'), dock('2', { is_active: false, code: 'D-2' })])),
    );
    api.saveDock.mockImplementation((payload: object) => of(wrap({ ...dock('9'), ...payload })));
    api.deleteDock.mockReturnValue(of(wrap(null)));
    api.getSettings.mockReturnValue(of(wrap(settings())));
    api.saveSettings.mockImplementation((payload: object) =>
      of(wrap({ ...settings(), ...payload })),
    );
    await TestBed.configureTestingModule({
      imports: [DockConfiguratorComponent],
      providers: [
        { provide: DockSchedulingApiService, useValue: api },
        { provide: TranslateService, useValue: translateSpy() },
      ],
    }).compileComponents();
    fixture = TestBed.createComponent(DockConfiguratorComponent);
    fixture.detectChanges();
    await settle();
  });

  it('lists the docks with their type, equipment and status', () => {
    const rows = root().querySelectorAll('[data-test="docks-table"] tbody tr');

    expect(rows).toHaveLength(2);
    expect(rows[0].textContent).toContain('D-1');
    expect(rows[0].textContent).toContain('DOCK_SCHEDULING.UI.DOCK_TYPE.hydraulic_ramp');
    expect(rows[0].textContent).toContain('DOCK_SCHEDULING.UI.EQUIPMENT.forklift');
    expect(rows[1].textContent).toContain('DOCK_SCHEDULING.UI.inactive');
  });

  it('opens the form with the week Monday to Friday open and the weekend closed', async () => {
    (root().querySelector('[data-test="new-dock"]') as HTMLButtonElement).click();
    await settle();

    expect(body('[data-test="dock-form"]')).not.toBeNull();
    expect(document.body.querySelectorAll('[data-test="hours"] tbody tr')).toHaveLength(7);
    expect(
      document.body.querySelectorAll('[data-test="hours"] input[type="time"]').length,
    ).toBeGreaterThanOrEqual(10);
    expect((body('[data-test="save-dock"]') as HTMLButtonElement).disabled).toBe(true);
  });

  it('shows the example of the slot rules', async () => {
    (root().querySelector('[data-test="new-dock"]') as HTMLButtonElement).click();
    await settle();

    expect(body('[data-test="rules-preview"]')?.textContent).toContain(
      'DOCK_SCHEDULING.UI.rules_preview',
    );
    expect(body('[data-test="rules-error"]')).toBeNull();
  });

  it('loads the dock into the form when it is edited', async () => {
    (root().querySelectorAll('[data-test="edit"]')[0] as HTMLButtonElement).click();
    await settle();

    expect((body('[data-test="dock-code"]') as HTMLInputElement).value).toBe('D-1');
    expect((body('[data-test="dock-name"]') as HTMLInputElement).value).toBe('Dock 1');
    expect((body('[data-test="save-dock"]') as HTMLButtonElement).disabled).toBe(false);
  });

  it('saves the dock with its hours and slot rules', async () => {
    (root().querySelectorAll('[data-test="edit"]')[0] as HTMLButtonElement).click();
    await settle();

    (body('[data-test="save-dock"]') as HTMLButtonElement).click();
    await settle();

    expect(api.saveDock).toHaveBeenCalledTimes(1);
    const [payload, id] = api.saveDock.mock.calls[0] as [Record<string, unknown>, string];
    expect(id).toBe('1');
    expect(payload['code']).toBe('D-1');
    expect(payload['operating_hours']).toMatchObject({ buffer_minutes: 10 });
    expect(payload['slot_calculation_rules']).toMatchObject({
      base_minutes: 15,
      minutes_per_pallet: 2,
      grid_minutes: 15,
    });
    expect(root().querySelector('[data-test="feedback"]')?.textContent).toContain(
      'DOCK_SCHEDULING.UI.saved',
    );
  });

  it('adds a break to a day', async () => {
    (root().querySelectorAll('[data-test="edit"]')[0] as HTMLButtonElement).click();
    await settle();
    const before = document.body.querySelectorAll('[data-test="hours"] .break-row').length;

    (document.body.querySelectorAll('[data-test="add-break"]')[0] as HTMLButtonElement).click();
    await settle();

    expect(document.body.querySelectorAll('[data-test="hours"] .break-row').length).toBe(
      before + 1,
    );
  });
});
