import { TestBed } from '@angular/core/testing';
import { provideNzIcons } from 'ng-zorro-antd/icon';
import { NzMessageService } from 'ng-zorro-antd/message';
import { of } from 'rxjs';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { BeekeepingApiService, PermissionsService, TranslateService } from '@core';
import { icons } from '../../icons-provider';
import { apiary, hive, lookups, translateSpy, wrap } from './beekeeping.testing';
import { VarroaComponent } from './varroa.component';

const messageSpy = { success: vi.fn(), error: vi.fn() };

const treatment = (id: string, overrides: object = {}) => ({
  id,
  apiary_id: 'a-1',
  whole_apiary: true,
  treatment_date: '2026-06-10',
  treatment_end_date: null,
  product: 'amitraz',
  active_substance: 'amitraz',
  commercial_name: null,
  drug_batch: 'LOT-77',
  prescription_ref: 'RX-1',
  veterinarian: 'Dott. Bianchi',
  dosage: null,
  application_method: null,
  withdrawal_days: 30,
  withdrawal_end_date: '2026-07-10',
  withdrawal_active: true,
  notes: null,
  apiary: { id: 'a-1', code: 'A-1', name: 'Prato' },
  ...overrides,
});

describe('VarroaComponent', () => {
  let api: Record<string, ReturnType<typeof vi.fn>>;

  beforeEach(() => {
    vi.clearAllMocks();
    api = {
      getLookups: vi.fn(() => of(wrap(lookups))),
      listApiaries: vi.fn(() => of(wrap([apiary('a-1')]))),
      listHives: vi.fn(() => of(wrap([hive('h-1'), hive('h-2')]))),
      listTreatments: vi.fn(() =>
        of(
          wrap([
            treatment('t-1'),
            treatment('t-2', {
              withdrawal_active: false,
              treatment_date: '2025-06-10',
              withdrawal_end_date: '2025-07-10',
            }),
          ]),
        ),
      ),
      getApiaryLocks: vi.fn(() =>
        of(
          wrap([
            {
              hive_id: 'h-1',
              hive_code: 'H-1',
              until: '2026-07-10',
              product: 'amitraz',
              days_left: 25,
            },
          ]),
        ),
      ),
      createTreatment: vi.fn(() => of(wrap(treatment('t-3')))),
      listVarroaCounts: vi.fn(() => of(wrap([]))),
      createVarroaCount: vi.fn(() => of(wrap({ id: 'c-1' }))),
    };
    TestBed.configureTestingModule({
      providers: [
        { provide: BeekeepingApiService, useValue: api },
        { provide: PermissionsService, useValue: { canWrite: () => true } },
        { provide: NzMessageService, useValue: messageSpy },
        { provide: TranslateService, useValue: translateSpy() },
        provideNzIcons(icons),
      ],
    });
  });

  async function render() {
    const fixture = TestBed.createComponent(VarroaComponent);
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();
    return fixture;
  }

  it('lists the register with the withdrawal end and the active lock badge', async () => {
    const root = (await render()).nativeElement as HTMLElement;
    const rows = Array.from(root.querySelectorAll('tbody tr')).filter((row) =>
      row.querySelector('td'),
    );

    expect(rows.length).toBeGreaterThanOrEqual(2);
    expect(rows[0].textContent).toContain('2026-07-10');
    expect(rows[0].textContent).toContain('beekeeping.badge.withdrawalActive');
    expect(rows[0].textContent).toContain('LOT-77');
    expect(rows[1].textContent).not.toContain('beekeeping.badge.withdrawalActive');
  });

  it('shows the hives locked in the chosen apiary with the days left', async () => {
    const fixture = await render();

    fixture.componentInstance.selectApiary('a-1');
    await fixture.whenStable();
    fixture.detectChanges();

    expect(api['getApiaryLocks']).toHaveBeenCalledWith('a-1');
    expect(api['listHives']).toHaveBeenLastCalledWith({ apiary_id: 'a-1' });
    expect((fixture.nativeElement as HTMLElement).textContent).toContain('H-1');
    expect((fixture.nativeElement as HTMLElement).textContent).toContain(
      'beekeeping.varroa.locksTitle',
    );
  });

  it('previews the end of the withdrawal from the treatment date and the days of the product', async () => {
    const fixture = await render();
    const component = fixture.componentInstance;

    component.patch({ treatment_date: '2026-06-10' });
    component.pickProduct('amitraz');
    expect(component.endPreview()).toBe('2026-07-10');

    component.pickProduct('oxalic_acid_sublimated');
    expect(component.endPreview()).toBe('2026-06-10');

    component.patch({ withdrawal_days: 14 });
    expect(component.endPreview()).toBe('2026-06-24');
  });

  it('needs the treated hives of a partial treatment', async () => {
    const fixture = await render();
    const component = fixture.componentInstance;

    component.patch({ apiary_id: 'a-1', whole_apiary: false });
    expect(component.valid()).toBe(false);
    component.patch({ hive_ids: ['h-1'] });
    expect(component.valid()).toBe(true);
  });

  it('registers a treatment, thanks the user and clears the form but keeps the apiary', async () => {
    const fixture = await render();
    const component = fixture.componentInstance;
    component.patch({ apiary_id: 'a-1', drug_batch: 'LOT-77' });

    await component.register();

    expect(api['createTreatment']).toHaveBeenCalledWith(
      expect.objectContaining({
        apiary_id: 'a-1',
        whole_apiary: true,
        drug_batch: 'LOT-77',
        product: 'oxalic_acid_sublimated',
      }),
    );
    expect(messageSpy.success).toHaveBeenCalledWith('beekeeping.message.treatmentRegistered');
    expect(component.form().drug_batch).toBe('');
    expect(component.form().apiary_id).toBe('a-1');
  });

  it('records a mite drop count of a hive', async () => {
    const fixture = await render();
    const component = fixture.componentInstance;

    component.pickCountHive('h-1');
    component.mites.set(7.5);
    await component.addCount();

    expect(api['listVarroaCounts']).toHaveBeenCalledWith('h-1');
    expect(api['createVarroaCount']).toHaveBeenCalledWith(
      expect.objectContaining({ hive_id: 'h-1', mites_per_day: 7.5, count_type: 'natural' }),
    );
    expect(component.mites()).toBeNull();
  });
});
