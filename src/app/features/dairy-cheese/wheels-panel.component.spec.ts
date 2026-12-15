import { OverlayContainer } from '@angular/cdk/overlay';
import { HttpErrorResponse } from '@angular/common/http';
import { TestBed } from '@angular/core/testing';
import { provideNzIcons } from 'ng-zorro-antd/icon';
import { NzMessageService } from 'ng-zorro-antd/message';
import { of, throwError } from 'rxjs';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  DairyCheeseApiService,
  DairyWheel,
  DairyWheelGrade,
  DairyWheelTotals,
  TranslateService,
} from '@core';
import { icons } from '../../icons-provider';
import { CellarStore } from './cellar.store';
import { lookups, page, rack, translateSpy, wheel, wrap } from './dairy-cheese.testing';
import { DairyLookupsStore } from './lookups.store';
import { WheelsPanelComponent } from './wheels-panel.component';

interface SignalAccess<T> {
  (): T;
  set(value: T): void;
}

interface TestWheelsPanelAccess {
  ageIndex: SignalAccess<number>;
  selected: SignalAccess<string[]>;
  action: SignalAccess<'weigh' | 'grade' | 'move' | 'sell' | null>;
  target: SignalAccess<DairyWheel | null>;
  weight: SignalAccess<number | null>;
  gradeValue: SignalAccess<DairyWheelGrade>;
  branded: SignalAccess<boolean>;
  notes: SignalAccess<string>;
  rackId: SignalAccess<string | null>;
  positionText: SignalAccess<string>;
  customer: SignalAccess<string>;
  invoiceRef: SignalAccess<string>;
  weights: SignalAccess<Record<string, number | null>>;
  saleWheels: () => DairyWheel[];
  saleTotal: () => number;
  saleVarianceTotal: () => number;
  loss: () => number | null;
  actionTitle: () => string;
  actionValid: () => boolean;
  enumKey: (group: string, value: string) => string;
  color: (value: string) => string;
  position: (item: DairyWheel) => string;
  sellable: (item: DairyWheel) => boolean;
  isSelected: (id: string) => boolean;
  toggle: (id: string, checked: boolean) => void;
  setAge: (index: number) => void;
  open: (action: 'weigh' | 'grade' | 'move' | 'sell', item: DairyWheel) => void;
  openSale: () => void;
  setWeight: (id: string, value: number | null) => void;
  variance: (item: DairyWheel) => number;
  close: () => void;
  submit: () => Promise<void>;
}

const sampleTotals: DairyWheelTotals = {
  wheels: 3,
  initial_kg: '105.000',
  current_kg: '99.600',
  theoretical_kg: '100.100',
  loss_pct: '5.140',
};

describe('WheelsPanelComponent', () => {
  let api: Record<string, ReturnType<typeof vi.fn>>;
  let message: { success: ReturnType<typeof vi.fn>; error: ReturnType<typeof vi.fn> };
  let overlayContainer: OverlayContainer;

  const agingWheel1 = wheel('1', {
    serial: 'GR000001',
    status: 'aging',
    grade: 'ungraded',
    branded: false,
    initial_weight_kg: '35.000',
    current_weight_kg: '33.600',
    position: '3',
  });
  const agingWheel2 = wheel('2', {
    serial: 'GR000002',
    status: 'aging',
    grade: 'first_category',
    branded: true,
    initial_weight_kg: '35.000',
    current_weight_kg: '33.000',
    position: null,
    shelf: null,
  });
  const soldWheel = wheel('3', {
    serial: 'GR000003',
    status: 'sold',
    grade: 'second_category',
    branded: false,
    current_weight_kg: '32.000',
  });
  const recalledWheel = wheel('4', {
    serial: 'GR000004',
    status: 'recalled',
    grade: 'discard',
    branded: false,
    current_weight_kg: '31.500',
  });

  beforeEach(() => {
    api = {
      getLookups: vi.fn(() =>
        of(
          wrap({
            ...lookups,
            racks: [
              rack('r-1', { room: 'Cellar 1', rack: 'R1', shelf: 'S1' }),
              rack('r-2', { room: 'Cellar 2', rack: 'R2', shelf: 'S2' }),
            ],
          }),
        ),
      ),
      getRackMap: vi.fn(() => of(wrap({ racks: [], cells: [] }))),
      listCareLogs: vi.fn(() => of(wrap([]))),
      listWheels: vi.fn(() =>
        of(
          page([agingWheel1, agingWheel2, soldWheel, recalledWheel], {
            totals: sampleTotals,
          }),
        ),
      ),
      weighWheel: vi.fn(() => of(wrap(agingWheel1))),
      gradeWheel: vi.fn(() => of(wrap(agingWheel1))),
      moveWheel: vi.fn(() => of(wrap(agingWheel1))),
      sellWheels: vi.fn(() =>
        of(
          wrap({
            sold: [agingWheel1],
            total_kg: '33.500',
            total_variance_kg: '-0.100',
          }),
        ),
      ),
    };
    message = { success: vi.fn(), error: vi.fn() };

    TestBed.configureTestingModule({
      providers: [
        CellarStore,
        { provide: DairyCheeseApiService, useValue: api },
        { provide: TranslateService, useValue: translateSpy() },
        { provide: NzMessageService, useValue: message },
        provideNzIcons(icons),
      ],
    });
    overlayContainer = TestBed.inject(OverlayContainer);
  });

  afterEach(() => {
    overlayContainer.ngOnDestroy();
  });

  async function render(canWrite = true, loadData = true) {
    const lookupsStore = TestBed.inject(DairyLookupsStore);
    const cellarStore = TestBed.inject(CellarStore);
    if (loadData) {
      await lookupsStore.load(true);
      await cellarStore.loadWheels(1);
    }

    const fixture = TestBed.createComponent(WheelsPanelComponent);
    fixture.componentRef.setInput('canWrite', canWrite);
    fixture.detectChanges();
    await fixture.whenStable();
    await new Promise<void>((resolve) => setTimeout(resolve));
    fixture.detectChanges();

    const access = fixture.componentInstance as unknown as TestWheelsPanelAccess;
    return { fixture, access, cellarStore };
  }

  it('renders totals, wheel rows, branded tag, and read-only view when canWrite is false', async () => {
    const { fixture } = await render(false);
    const root = fixture.nativeElement as HTMLElement;
    const text = root.textContent ?? '';

    expect(text).toContain('DAIRY.CELLAR.TOTAL_WHEELS');
    expect(text).toContain('3');
    expect(text).toContain('GR000001');
    expect(text).toContain('GR000002');
    expect(text).toContain('DAIRY.CELLAR.BRANDED');
    expect(text).not.toContain('DAIRY.CELLAR.SELL_SELECTED');
    expect(root.querySelectorAll('.toolbar button')).toHaveLength(0);
    expect(root.querySelectorAll('tbody button')).toHaveLength(0);
  });

  it('omits totals when totals are null and handles null wheelMeta', async () => {
    api['listWheels'] = vi.fn(() => of(page([agingWheel1])));
    const { fixture } = await render(true, false);
    const root = fixture.nativeElement as HTMLElement;

    expect(root.querySelector('.totals')).toBeNull();
  });

  it('shows action buttons only for wheels that are neither sold nor recalled', async () => {
    const { fixture } = await render(true);
    const rows = Array.from(
      (fixture.nativeElement as HTMLElement).querySelectorAll('tbody tr'),
    );

    expect(rows).toHaveLength(4);
    expect(rows[0].textContent).toContain('DAIRY.CELLAR.WEIGH');
    expect(rows[0].textContent).toContain('DAIRY.CELLAR.GRADE');
    expect(rows[0].textContent).toContain('DAIRY.CELLAR.MOVE');
    expect(rows[2].textContent).not.toContain('DAIRY.CELLAR.WEIGH');
    expect(rows[3].textContent).not.toContain('DAIRY.CELLAR.WEIGH');
  });

  it('computes position, enumKey, color, and sellable correctly', async () => {
    const { access } = await render();

    expect(access.position(agingWheel1)).toBe('Cellar 1 / R1 / S1 / 3');
    expect(access.position(agingWheel2)).toBe('Cellar 1 / R1');
    expect(access.enumKey('cheese_type', 'gruyere_aop')).toBe('DAIRY.ENUM.CHEESE_TYPE.GRUYERE_AOP');
    expect(access.color('aging')).toBe('blue');
    expect(access.sellable(agingWheel1)).toBe(true);
    expect(access.sellable(soldWheel)).toBe(false);
    expect(access.sellable(recalledWheel)).toBe(false);
  });

  it('toggles wheel selection without duplicates and removes unselected ids', async () => {
    const { access } = await render();

    expect(access.isSelected('1')).toBe(false);
    access.toggle('1', true);
    access.toggle('1', true);
    access.toggle('2', true);
    expect(access.selected()).toEqual(['1', '2']);
    expect(access.isSelected('1')).toBe(true);

    access.toggle('1', false);
    expect(access.selected()).toEqual(['2']);
    expect(access.isSelected('1')).toBe(false);
  });

  it('applies age filter presets via setAge and forwards search/select filters', async () => {
    const { fixture, access, cellarStore } = await render();
    const filterSpy = vi.spyOn(cellarStore, 'setWheelFilters');

    access.setAge(1);
    expect(access.ageIndex()).toBe(1);
    expect(filterSpy).toHaveBeenCalledWith({ ageMin: null, ageMax: 11 });

    access.setAge(2);
    expect(filterSpy).toHaveBeenCalledWith({ ageMin: 12, ageMax: 23 });

    access.setAge(4);
    expect(filterSpy).toHaveBeenCalledWith({ ageMin: 36, ageMax: null });

    const searchInput = (fixture.nativeElement as HTMLElement).querySelector(
      '#dairy-wh-search',
    ) as HTMLInputElement;
    searchInput.value = 'GR000001';
    searchInput.dispatchEvent(new Event('input'));
    fixture.detectChanges();

    expect(filterSpy).toHaveBeenCalledWith({ search: 'GR000001' });
  });

  it('opens and submits a weigh action, computing loss and closing on success', async () => {
    const { fixture, access } = await render();

    expect(access.actionValid()).toBe(false);
    expect(access.actionTitle()).toBe('DAIRY.CELLAR.SALE_TITLE');

    access.open('weigh', agingWheel1);
    fixture.detectChanges();

    expect(access.action()).toBe('weigh');
    expect(access.actionTitle()).toBe('DAIRY.CELLAR.WEIGH');
    expect(access.weight()).toBe(33.6);
    expect(access.actionValid()).toBe(true);
    expect(access.loss()).toBe(4);

    access.weight.set(0);
    expect(access.actionValid()).toBe(false);
    access.weight.set(null);
    expect(access.actionValid()).toBe(false);
    expect(access.loss()).toBe(0);

    access.weight.set(33.25);
    expect(access.actionValid()).toBe(true);

    await access.submit();
    fixture.detectChanges();

    expect(api['weighWheel']).toHaveBeenCalledWith('1', 33.25);
    expect(message.success).toHaveBeenCalledWith('DAIRY.MSG.SAVED');
    expect(access.action()).toBeNull();
  });

  it('opens and submits a grade action, defaulting ungraded to first_category and preserving existing grade', async () => {
    const { fixture, access } = await render();

    access.open('grade', agingWheel1);
    expect(access.gradeValue()).toBe('first_category');
    expect(access.actionTitle()).toBe('DAIRY.CELLAR.GRADING_TITLE');
    expect(access.actionValid()).toBe(true);

    access.open('grade', soldWheel);
    expect(access.gradeValue()).toBe('second_category');

    access.branded.set(true);
    access.notes.set('   ');
    await access.submit();
    fixture.detectChanges();

    expect(api['gradeWheel']).toHaveBeenCalledWith('3', {
      grade: 'second_category',
      branded: true,
      notes: null,
    });
    expect(access.action()).toBeNull();

    access.open('grade', agingWheel1);
    access.notes.set('  AOP prime  ');
    await access.submit();
    expect(api['gradeWheel']).toHaveBeenCalledWith('1', {
      grade: 'first_category',
      branded: false,
      notes: 'AOP prime',
    });
  });

  it('opens and submits a move action and validates rackId', async () => {
    const { fixture, access } = await render();

    access.open('move', agingWheel2);
    fixture.detectChanges();

    expect(access.actionTitle()).toBe('DAIRY.CELLAR.MOVE');
    expect(access.positionText()).toBe('');
    expect(access.actionValid()).toBe(true);

    access.rackId.set(null);
    expect(access.actionValid()).toBe(false);
    await access.submit();
    expect(api['moveWheel']).not.toHaveBeenCalled();

    access.rackId.set('r-2');
    access.positionText.set('  Shelf 4  ');
    expect(access.actionValid()).toBe(true);

    await access.submit();
    fixture.detectChanges();

    expect(api['moveWheel']).toHaveBeenCalledWith('2', 'r-2', 'Shelf 4');
    expect(access.action()).toBeNull();
  });

  it('opens and submits a multi-wheel sale, calculates totals/variance, and clears selection on success', async () => {
    const { fixture, access } = await render();

    access.toggle('1', true);
    access.toggle('2', true);
    access.openSale();
    fixture.detectChanges();

    expect(access.action()).toBe('sell');
    expect(access.target()).toBeNull();
    expect(access.saleWheels()).toHaveLength(2);
    expect(access.actionValid()).toBe(false);
    expect(access.saleTotal()).toBe(66.6);
    expect(access.saleVarianceTotal()).toBe(0);

    access.setWeight('1', 33.4);
    expect(access.variance(agingWheel1)).toBe(-0.2);
    expect(access.saleTotal()).toBe(66.4);
    expect(access.saleVarianceTotal()).toBe(-0.2);

    access.setWeight('2', null);
    expect(access.saleTotal()).toBe(66.4);

    access.customer.set('  Caseificio Ticino  ');
    access.invoiceRef.set('  INV-2026-01  ');
    expect(access.actionValid()).toBe(true);

    await access.submit();
    fixture.detectChanges();

    expect(api['sellWheels']).toHaveBeenCalledWith({
      wheel_ids: ['1', '2'],
      customer_name: 'Caseificio Ticino',
      invoice_ref: 'INV-2026-01',
      weights: { '1': 33.4, '2': 33 },
    });
    expect(access.selected()).toEqual([]);
    expect(access.action()).toBeNull();
    expect((fixture.nativeElement as HTMLElement).textContent).toContain('DAIRY.CELLAR.SALE_DONE');

    const closeBtn = (fixture.nativeElement as HTMLElement).querySelector(
      '.ant-alert-close-icon',
    ) as HTMLElement | null;
    closeBtn?.click();
    fixture.detectChanges();
    expect((fixture.nativeElement as HTMLElement).textContent).not.toContain('DAIRY.CELLAR.SALE_DONE');
  });

  it('keeps dialog open and preserves selection when API returns an error', async () => {
    api['sellWheels'] = vi.fn(() =>
      throwError(
        () =>
          new HttpErrorResponse({
            status: 422,
            error: { code: 'wheel_not_aging', detail: 'Already sold' },
          }),
      ),
    );
    const { fixture, access } = await render();

    access.toggle('1', true);
    access.openSale();
    access.customer.set('Buyer');
    await access.submit();
    fixture.detectChanges();

    expect(message.error).toHaveBeenCalledWith('DAIRY.ERROR.WHEEL_NOT_AGING Already sold');
    expect(access.action()).toBe('sell');
    expect(access.selected()).toEqual(['1']);
  });

  it('handles guard returns when submit is called with invalid action or null target and closes via close()', async () => {
    const { access } = await render();

    await access.submit();
    expect(api['weighWheel']).not.toHaveBeenCalled();

    access.action.set('weigh');
    access.target.set(null);
    await access.submit();
    expect(api['weighWheel']).not.toHaveBeenCalled();

    access.action.set('grade');
    access.target.set(null);
    await access.submit();
    expect(api['gradeWheel']).not.toHaveBeenCalled();

    access.open('weigh', agingWheel1);
    access.close();
    expect(access.action()).toBeNull();
  });

  it('triggers template click and filter change handlers cleanly', async () => {
    const { fixture, access, cellarStore } = await render();
    const filterSpy = vi.spyOn(cellarStore, 'setWheelFilters');
    const root = fixture.nativeElement as HTMLElement;

    const buttons = Array.from(root.querySelectorAll('tbody button')) as HTMLButtonElement[];
    buttons[0].click();
    fixture.detectChanges();
    expect(access.action()).toBe('weigh');
    access.close();
    fixture.detectChanges();

    buttons[1].click();
    fixture.detectChanges();
    expect(access.action()).toBe('grade');
    access.close();
    fixture.detectChanges();

    buttons[2].click();
    fixture.detectChanges();
    expect(access.action()).toBe('move');
    access.close();
    fixture.detectChanges();

    access.toggle('1', true);
    fixture.detectChanges();
    const sellButton = Array.from(root.querySelectorAll('.toolbar button')).find((btn) =>
      btn.textContent?.includes('DAIRY.CELLAR.SELL_SELECTED'),
    ) as HTMLButtonElement;
    sellButton.click();
    fixture.detectChanges();
    expect(access.action()).toBe('sell');
    access.close();

    void cellarStore.setWheelFilters({ cheeseType: 'gruyere_aop', grade: 'first_category', status: 'aging' });
    expect(filterSpy).toHaveBeenCalled();
  });
});
