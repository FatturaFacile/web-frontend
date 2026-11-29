import { TestBed } from '@angular/core/testing';
import { provideNzIcons } from 'ng-zorro-antd/icon';
import { NzMessageService } from 'ng-zorro-antd/message';
import { of } from 'rxjs';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { BeekeepingApiService, PermissionsService, TranslateService } from '@core';
import { icons } from '../../icons-provider';
import { ComplianceComponent } from './compliance.component';
import { apiary, mapData, translateSpy, wrap } from './beekeeping.testing';
import { DashboardComponent } from './dashboard.component';
import { TaxComponent } from './tax.component';

const messageSpy = { success: vi.fn(), error: vi.fn() };

function configure(
  api: Record<string, ReturnType<typeof vi.fn>>,
  canWrite: (module: string) => boolean = () => true,
) {
  TestBed.configureTestingModule({
    providers: [
      { provide: BeekeepingApiService, useValue: api },
      { provide: PermissionsService, useValue: { canWrite } },
      { provide: NzMessageService, useValue: messageSpy },
      { provide: TranslateService, useValue: translateSpy() },
      provideNzIcons(icons),
    ],
  });
}

async function render<T>(component: new () => T) {
  const fixture = TestBed.createComponent(component);
  fixture.detectChanges();
  await fixture.whenStable();
  fixture.detectChanges();
  return fixture;
}

describe('DashboardComponent', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    configure({
      getDashboard: vi.fn(() =>
        of(
          wrap({
            apiaries: 3,
            hives: 8,
            nuclei: 2,
            orphaned_hives: 1,
            active_withdrawals: 2,
            batches_in_maturation: 4,
          }),
        ),
      ),
      getMap: vi.fn(() => of(wrap(mapData))),
      listApiaries: vi.fn(() =>
        of(
          wrap([apiary('a-1'), apiary('a-2'), apiary('a-3', { latitude: null, longitude: null })]),
        ),
      ),
    });
  });

  it('shows the counts, the map and an apiary table with the withdrawal and overlap badges', async () => {
    const fixture = await render(DashboardComponent);
    const root = fixture.nativeElement as HTMLElement;
    const text = root.textContent ?? '';

    expect(root.querySelector('app-bee-apiary-map')).not.toBeNull();
    expect(text).toContain('beekeeping.summary.withdrawals');
    expect(root.querySelectorAll('.stat-value')[1].textContent).toContain('8');
    expect(text).toContain('beekeeping.badge.withdrawal');
    expect(text).toContain('beekeeping.badge.overlap');
    expect(
      Array.from(root.querySelectorAll('tbody tr')).filter((row) => row.querySelector('td')),
    ).toHaveLength(3);
  });

  it('opens the apiary of a clicked pin in the drawer', async () => {
    const fixture = await render(DashboardComponent);

    fixture.componentInstance.openById('a-2');

    expect(fixture.componentInstance.drawerOpen()).toBe(true);
    expect(fixture.componentInstance.selected()?.id).toBe('a-2');

    fixture.componentInstance.openNew();
    expect(fixture.componentInstance.selected()).toBeNull();
  });
});

describe('ComplianceComponent', () => {
  let api: Record<string, ReturnType<typeof vi.fn>>;

  beforeEach(() => {
    vi.clearAllMocks();
    api = {
      listApiaries: vi.fn(() => of(wrap([apiary('a-1'), apiary('a-2')]))),
      listCensus: vi.fn(() =>
        of(
          wrap([
            {
              id: 'c-1',
              census_year: 2026,
              country: 'IT',
              status: 'draft',
              window_start: '2026-11-01',
              window_end: '2026-12-31',
              total_hives: 3,
              total_nuclei: 1,
              snapshot: [],
              generated_at: '2026-06-15T09:00:00Z',
              submitted_at: null,
              submission_reference: null,
              in_window: false,
            },
          ]),
        ),
      ),
      listMovements: vi.fn(() =>
        of(
          wrap([
            {
              id: 'm-1',
              document_number: 'MOV-2026-0001',
              kind: 'nomadism',
              origin_apiary_id: 'a-1',
              destination_apiary_id: 'a-2',
              destination_label: null,
              destination_registry_code: null,
              counterpart: null,
              target_flora: 'acacia',
              subject: 'hives',
              quantity: 3,
              vehicle_plate: 'AB123CD',
              departure_date: '2026-04-20',
              arrival_date: null,
              return_date: null,
              status: 'planned',
              notes: null,
            },
          ]),
        ),
      ),
      generateCensus: vi.fn(() => of(wrap({ id: 'c-2' }))),
      createMovement: vi.fn(() => of(wrap({ id: 'm-2' }))),
      changeMovementStatus: vi.fn(() => of(wrap({ id: 'm-1' }))),
    };
    configure(api);
  });

  it('lists the census declarations and the movements with their document number', async () => {
    const fixture = await render(ComplianceComponent);
    const root = fixture.nativeElement as HTMLElement;
    const censusText = root.textContent ?? '';

    expect(censusText).toContain('2026-11-01');
    expect(censusText).toContain('beekeeping.censusStatus.draft');

    // Only the active tab is rendered: open the movements tab (second one).
    root.querySelectorAll<HTMLElement>('.ant-tabs-tab')[1].click();
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();
    const text = root.textContent ?? '';

    expect(text).toContain('MOV-2026-0001');
    expect(text).toContain('beekeeping.movementKind.nomadism');
  });

  it('generates the census of the chosen year and country', async () => {
    const fixture = await render(ComplianceComponent);
    fixture.componentInstance.censusYear.set(2025);
    fixture.componentInstance.censusCountry.set('CH');

    await fixture.componentInstance.generateCensus();

    expect(api['generateCensus']).toHaveBeenCalledWith(2025, 'CH');
    expect(messageSpy.success).toHaveBeenCalledWith('beekeeping.message.censusGenerated');
  });

  it('plans a nomadism movement only with a destination and the target flora', async () => {
    const fixture = await render(ComplianceComponent);
    const component = fixture.componentInstance;

    component.patch({ origin_apiary_id: 'a-1', quantity: 2 });
    expect(component.movementValid()).toBe(false);
    component.patch({ destination_apiary_id: 'a-2', target_flora: 'chestnut' });
    expect(component.movementValid()).toBe(true);

    await component.createMovement();

    expect(api['createMovement']).toHaveBeenCalledWith(
      expect.objectContaining({
        kind: 'nomadism',
        origin_apiary_id: 'a-1',
        destination_apiary_id: 'a-2',
        target_flora: 'chestnut',
        quantity: 2,
      }),
    );
  });

  it('sends a planned movement on its way', async () => {
    const fixture = await render(ComplianceComponent);

    await fixture.componentInstance.setStatus(
      fixture.componentInstance.store.movements()[0],
      'in_transit',
    );

    expect(api['changeMovementStatus']).toHaveBeenCalledWith('m-1', 'in_transit');
  });

  it('records the submission of a draft census with its reference', async () => {
    api['submitCensus'] = vi.fn(() => of(wrap({ id: 'c-1' })));
    const fixture = await render(ComplianceComponent);
    const component = fixture.componentInstance;

    component.askSubmit(component.store.census()[0]);
    component.reference.set(' VETINFO-2026-55 ');
    await component.submit();

    expect(api['submitCensus']).toHaveBeenCalledWith('c-1', 'VETINFO-2026-55');
    expect(component.submitting()).toBeNull();
  });
});

describe('TaxComponent', () => {
  let api: Record<string, ReturnType<typeof vi.fn>>;
  let canConfigure: boolean;

  beforeEach(() => {
    vi.clearAllMocks();
    canConfigure = true;
    api = {
      getTaxProfile: vi.fn((country: string) =>
        of(
          wrap({
            country,
            regime: country === 'CH' ? 'standard' : 'special_agricultural',
            compensation_overrides: {},
            annual_turnover: '0.00',
            compensation_defaults: { honey: 8.8, beeswax: 8.8 },
          }),
        ),
      ),
      saveTaxProfile: vi.fn(() =>
        of(
          wrap({
            country: 'IT',
            regime: 'ordinary',
            compensation_overrides: {},
            annual_turnover: '0.00',
            compensation_defaults: {},
          }),
        ),
      ),
      quoteTax: vi.fn(() =>
        of(
          wrap({
            country: 'IT',
            regime: 'special_agricultural',
            kind: 'honey',
            channel: 'direct',
            rate: 8.8,
            net: 1000,
            vat: 88,
            gross: 1088,
            input_vat_deductible: false,
            notes: ['it_special_agricultural'],
          }),
        ),
      ),
    };
    configure(api, () => canConfigure);
  });

  it('loads the Italian profile with the compensation percentage of each product', async () => {
    const fixture = await render(TaxComponent);

    expect(api['getTaxProfile']).toHaveBeenCalledWith('IT');
    expect(fixture.componentInstance.compensationKinds()).toEqual(['honey', 'beeswax']);
    expect(fixture.componentInstance.overrideOf('honey')).toBe(8.8);
  });

  it('switches to the Swiss profile with its single regime and the CHF currency', async () => {
    const fixture = await render(TaxComponent);

    fixture.componentInstance.selectCountry('CH');
    await fixture.whenStable();

    expect(api['getTaxProfile']).toHaveBeenLastCalledWith('CH');
    expect(fixture.componentInstance.regimes()).toEqual(['standard']);
    expect(fixture.componentInstance.currency()).toBe('CHF');
  });

  it('quotes the VAT of a sale and shows the notes', async () => {
    const fixture = await render(TaxComponent);
    fixture.componentInstance.net.set(1000);

    await fixture.componentInstance.quote();
    fixture.detectChanges();

    expect(api['quoteTax']).toHaveBeenCalledWith({
      country: 'IT',
      product_kind: 'honey',
      sale_channel: 'direct',
      net_amount: 1000,
    });
    expect((fixture.nativeElement as HTMLElement).textContent).toContain(
      'beekeeping.taxNote.it_special_agricultural',
    );
    expect((fixture.nativeElement as HTMLElement).textContent).toContain(
      'beekeeping.tax.inputNotDeductible',
    );
  });

  it('keeps only the overrides the user changed', async () => {
    const fixture = await render(TaxComponent);

    fixture.componentInstance.setOverride('beeswax', 7.3);
    await fixture.componentInstance.save();

    expect(api['saveTaxProfile']).toHaveBeenCalledWith(
      expect.objectContaining({ country: 'IT', compensation_overrides: { beeswax: 7.3 } }),
    );
    expect(messageSpy.success).toHaveBeenCalledWith('beekeeping.message.saved');
  });

  it('hides the save button from a user without the tax ability', async () => {
    canConfigure = false;
    const root = (await render(TaxComponent)).nativeElement as HTMLElement;
    const labels = Array.from(root.querySelectorAll('button')).map(
      (button) => button.textContent ?? '',
    );

    expect(labels.some((label) => label.includes('beekeeping.action.save'))).toBe(false);
    expect(labels.some((label) => label.includes('beekeeping.tax.quote'))).toBe(true);
  });
});
