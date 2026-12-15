import { OverlayContainer } from '@angular/cdk/overlay';
import { HttpErrorResponse } from '@angular/common/http';
import { TestBed } from '@angular/core/testing';
import { provideNzIcons } from 'ng-zorro-antd/icon';
import { NzMessageService } from 'ng-zorro-antd/message';
import { of, throwError } from 'rxjs';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { DairyCheeseApiService, DairyVatBatch, TranslateService } from '@core';
import { icons } from '../../icons-provider';
import { lookups, rack, tank, translateSpy, vatBatch, wrap } from './dairy-cheese.testing';
import { DairyLookupsStore } from './lookups.store';
import { VatBatchesStore } from './vat-batches.store';
import { VatWizardComponent } from './vat-wizard.component';

interface TestWizardAccess {
  step: { (): number; set(value: number): void };
  cheeseType: { (): string; set(value: string): void };
  productionDate: { (): string; set(value: string): void };
  vatNumber: { (): string; set(value: string): void };
  draws: { (): { tankId: string; liters: number | null }[]; set(value: { tankId: string; liters: number | null }[]): void };
  starterCulture: { (): string; set(value: string): void };
  starterAmount: { (): number | null; set(value: number | null): void };
  rennetType: { (): string; set(value: string): void };
  rennetMl: { (): number | null; set(value: number | null): void };
  curdYield: { (): number | null; set(value: number | null): void };
  phRows: () => { at: string; ph: number | null; temperature: number | null }[];
  plaquePrefix: { (): string; set(value: string): void };
  plaqueFrom: { (): number | null; set(value: number | null): void };
  plaqueTo: { (): number | null; set(value: number | null): void };
  initialWeight: { (): number | null; set(value: number | null): void };
  rackId: { (): string | null; set(value: string | null): void };
  freshYield: { (): number | null; set(value: number | null): void };
  totalLiters: () => number;
  totalKg: () => number;
  canCreate: () => boolean;
  wheelCount: () => number;
  firstSerial: () => string;
  lastSerial: () => string;
  yieldPercent: () => number;
  canComplete: () => boolean;
  cheeseKey: (type: string) => string;
  rackLabel: (item: { room: string; rack: string; shelf: string }) => string;
  available: (tankId: string) => number;
  kgOf: (liters: number | null) => number;
  exceeds: (row: { tankId: string; liters: number | null }) => boolean;
  setDraw: (index: number, change: { tankId?: string; liters?: number | null }) => void;
  addDraw: () => void;
  removeDraw: (index: number) => void;
  setPh: (index: number, change: { at?: string; ph?: number | null; temperature?: number | null }) => void;
  addPh: () => void;
  removePh: (index: number) => void;
  create: () => Promise<void>;
  process: () => Promise<void>;
  complete: () => Promise<void>;
}

describe('VatWizardComponent', () => {
  let api: Record<string, ReturnType<typeof vi.fn>>;
  let message: { success: ReturnType<typeof vi.fn>; error: ReturnType<typeof vi.fn> };
  let overlayContainer: OverlayContainer;

  beforeEach(() => {
    api = {
      getLookups: vi.fn(() =>
        of(
          wrap({
            ...lookups,
            tanks: [
              tank('1', { current_volume_liters: '2000.000' }),
              tank('2', { current_volume_liters: null as unknown as string }),
            ],
            racks: [rack('r-1', { room: 'Cellar A', rack: 'R2', shelf: 'S3' })],
          }),
        ),
      ),
      listVatBatches: vi.fn(() => of(wrap([]))),
      createVatBatch: vi.fn(() => of(wrap(vatBatch('vb-1', { status: 'open', milk_kg: '1032.000' })))),
      processVatBatch: vi.fn(() =>
        of(
          wrap(
            vatBatch('vb-1', {
              status: 'in_production',
              milk_kg: '1032.000',
              starter_culture: 'SC-1',
            }),
          ),
        ),
      ),
      completeVatBatch: vi.fn(() =>
        of(
          wrap(
            vatBatch('vb-1', {
              status: 'aging',
              milk_kg: '1032.000',
              wheels_count: 10,
            }),
          ),
        ),
      ),
    };
    message = { success: vi.fn(), error: vi.fn() };

    TestBed.configureTestingModule({
      providers: [
        VatBatchesStore,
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

  async function render(open = true, initialBatch: DairyVatBatch | null = null) {
    const lookupsStore = TestBed.inject(DairyLookupsStore);
    await lookupsStore.load(true);
    const store = TestBed.inject(VatBatchesStore);
    store.startWizard(initialBatch);

    const fixture = TestBed.createComponent(VatWizardComponent);
    fixture.componentRef.setInput('open', open);
    fixture.detectChanges();
    await fixture.whenStable();
    await new Promise<void>((resolve) => setTimeout(resolve));
    fixture.detectChanges();
    return {
      fixture,
      store,
      lookupsStore,
      wizard: fixture.componentInstance as unknown as TestWizardAccess,
    };
  }

  function modalText(): string {
    return overlayContainer.getContainerElement().textContent ?? '';
  }

  it('does not initialize or render modal content when closed', async () => {
    const { wizard } = await render(false);

    expect(wizard.step()).toBe(0);
    expect(modalText()).toBe('');
  });

  it('starts at step 0 with reset state when opened with no current batch', async () => {
    const { wizard } = await render(true, null);

    expect(wizard.step()).toBe(0);
    expect(wizard.draws()).toEqual([{ tankId: '', liters: null }]);
    expect(wizard.vatNumber()).toBe('');
    expect(wizard.canCreate()).toBe(false);
    expect(modalText()).toContain('DAIRY.VAT.WIZARD_TITLE');
    expect(modalText()).toContain('DAIRY.VAT.STEP_TANKS');
  });

  it('resumes an open batch at step 1 and populates process fields and pH log', async () => {
    const batch = vatBatch('vb-open', {
      status: 'open',
      starter_culture: 'Culture A',
      starter_amount: '1.500',
      rennet_type: 'Calf',
      rennet_ml: '250.000',
      curd_yield_kg: '115.000',
      ph_log: [{ at: '2026-11-20T08:30:00.000Z', ph: 6.45, temperature_c: 32.5 }],
    });
    const { wizard } = await render(true, batch);

    expect(wizard.step()).toBe(1);
    expect(wizard.starterCulture()).toBe('Culture A');
    expect(wizard.starterAmount()).toBe(1.5);
    expect(wizard.rennetType()).toBe('Calf');
    expect(wizard.rennetMl()).toBe(250);
    expect(wizard.curdYield()).toBe(115);
    expect(wizard.phRows()).toEqual([
      { at: '2026-11-20T08:30', ph: 6.45, temperature: 32.5 },
    ]);
    expect(modalText()).toContain('DAIRY.VAT.BATCH_CREATED');
    expect(modalText()).toContain('Farm 1');
  });

  it('resumes an in_production batch at step 2 with empty defaults for null fields', async () => {
    const batch = vatBatch('vb-prod', {
      status: 'in_production',
      starter_culture: null,
      starter_amount: null,
      rennet_type: null,
      rennet_ml: null,
      curd_yield_kg: null,
      ph_log: [],
    });
    const { wizard } = await render(true, batch);

    expect(wizard.step()).toBe(2);
    expect(wizard.starterCulture()).toBe('');
    expect(wizard.starterAmount()).toBeNull();
    expect(wizard.rennetType()).toBe('');
    expect(wizard.rennetMl()).toBeNull();
    expect(wizard.curdYield()).toBeNull();
    expect(wizard.phRows()).toEqual([]);
  });

  it('re-initializes when open transitions from false to true', async () => {
    const { fixture, wizard } = await render(false, null);
    wizard.vatNumber.set('V-99');

    fixture.componentRef.setInput('open', true);
    fixture.detectChanges();
    await fixture.whenStable();

    expect(wizard.vatNumber()).toBe('');
    expect(wizard.step()).toBe(0);
  });

  it('computes helper values for cheese keys, rack labels, tank availability, kg, and exceeds', async () => {
    const { wizard } = await render(true);

    expect(wizard.cheeseKey('gruyere_aop')).toBe('DAIRY.ENUM.CHEESE_TYPE.GRUYERE_AOP');
    expect(wizard.rackLabel({ room: 'Cellar A', rack: 'R2', shelf: 'S3' })).toBe(
      'Cellar A / R2 / S3',
    );
    expect(wizard.available('1')).toBe(2000);
    expect(wizard.available('2')).toBe(0);
    expect(wizard.available('missing')).toBe(0);
    expect(wizard.kgOf(1000)).toBe(1032);
    expect(wizard.kgOf(null)).toBe(0);

    expect(wizard.exceeds({ tankId: '', liters: 5000 })).toBe(false);
    expect(wizard.exceeds({ tankId: '1', liters: null })).toBe(false);
    expect(wizard.exceeds({ tankId: '1', liters: 1500 })).toBe(false);
    expect(wizard.exceeds({ tankId: '1', liters: 2500 })).toBe(true);
  });

  it('adds, updates, and removes tank draw rows and keeps at least one empty row', async () => {
    const { fixture, wizard } = await render(true);

    wizard.addDraw();
    expect(wizard.draws()).toHaveLength(2);

    wizard.setDraw(0, { tankId: '1', liters: 1000 });
    wizard.setDraw(1, { tankId: '1', liters: 2500 });
    wizard.vatNumber.set('V-12');
    fixture.detectChanges();

    expect(wizard.totalLiters()).toBe(1000);
    expect(wizard.totalKg()).toBe(1032);
    expect(wizard.canCreate()).toBe(true);
    expect(modalText()).toContain('DAIRY.VAT.EXCEEDS_TANK');

    wizard.removeDraw(1);
    expect(wizard.draws()).toHaveLength(1);
    expect(wizard.draws()[0]).toEqual({ tankId: '1', liters: 1000 });

    wizard.removeDraw(0);
    expect(wizard.draws()).toEqual([{ tankId: '', liters: null }]);
    expect(wizard.canCreate()).toBe(false);
  });

  it('creates a batch, reloads lookups, and advances to step 1 on success', async () => {
    const { fixture, wizard } = await render(true);

    wizard.cheeseType.set('emmental_aop');
    wizard.productionDate.set('2026-12-01');
    wizard.vatNumber.set('  V-42  ');
    wizard.setDraw(0, { tankId: '1', liters: 1000 });

    await wizard.create();
    fixture.detectChanges();

    expect(api['createVatBatch']).toHaveBeenCalledWith({
      cheese_type: 'emmental_aop',
      production_date: '2026-12-01',
      vat_number: 'V-42',
      tank_usages: [{ tank_id: '1', liters: 1000 }],
    });
    expect(message.success).toHaveBeenCalledWith('DAIRY.VAT.CREATED');
    expect(api['getLookups']).toHaveBeenCalledTimes(2);
    expect(wizard.step()).toBe(1);
  });

  it('stays on step 0 and shows error alert when create fails', async () => {
    api['createVatBatch'].mockReturnValueOnce(
      throwError(() => new HttpErrorResponse({ status: 422, error: { code: 'insufficient_milk' } })),
    );
    const { fixture, wizard } = await render(true);

    wizard.vatNumber.set('V-42');
    wizard.setDraw(0, { tankId: '1', liters: 1000 });

    await wizard.create();
    fixture.detectChanges();

    expect(wizard.step()).toBe(0);
    expect(api['getLookups']).toHaveBeenCalledTimes(1);
    expect(message.error).toHaveBeenCalled();
    expect(modalText()).toContain('DAIRY.ERROR.INSUFFICIENT_MILK');
  });

  it('adds, updates, and removes pH rows and filters incomplete rows on process()', async () => {
    const batch = vatBatch('vb-1', { status: 'open' });
    const { fixture, wizard } = await render(true, batch);

    wizard.addPh();
    wizard.addPh();
    expect(wizard.phRows()).toHaveLength(2);

    wizard.setPh(0, { at: '2026-11-20T09:00', ph: 6.5, temperature: 33 });
    wizard.setPh(1, { at: '2026-11-20T10:00', ph: null, temperature: 35 });

    wizard.starterCulture.set('   ');
    wizard.starterAmount.set(2.5);
    wizard.rennetType.set(' Microbial ');
    wizard.rennetMl.set(180);
    wizard.curdYield.set(110);

    await wizard.process();
    fixture.detectChanges();

    expect(api['processVatBatch']).toHaveBeenCalledWith('vb-1', {
      starter_culture: null,
      starter_amount: 2.5,
      rennet_type: 'Microbial',
      rennet_ml: 180,
      ph_log: [
        {
          at: new Date('2026-11-20T09:00').toISOString(),
          ph: 6.5,
          temperature_c: 33,
        },
      ],
      curd_yield_kg: 110,
    });
    expect(message.success).toHaveBeenCalledWith('DAIRY.MSG.SAVED');
    expect(wizard.step()).toBe(2);

    wizard.removePh(1);
    expect(wizard.phRows()).toHaveLength(1);
  });

  it('does not call processVatBatch when current batch is null', async () => {
    const { wizard } = await render(true, null);

    await wizard.process();

    expect(api['processVatBatch']).not.toHaveBeenCalled();
  });

  it('stays on step 1 when process fails', async () => {
    api['processVatBatch'].mockReturnValueOnce(
      throwError(() => ({ status: 500, error: { code: 'generic' } })),
    );
    const { fixture, wizard } = await render(true, vatBatch('vb-1', { status: 'open' }));

    await wizard.process();
    fixture.detectChanges();

    expect(wizard.step()).toBe(1);
    expect(message.error).toHaveBeenCalled();
  });

  it('computes plaque serials, wheel count, warning state, and step 2 navigation', async () => {
    const { fixture, wizard } = await render(true, vatBatch('vb-1', { status: 'in_production' }));

    expect(wizard.step()).toBe(2);
    expect(wizard.wheelCount()).toBe(0);
    expect(wizard.firstSerial()).toBe('000000');
    expect(wizard.lastSerial()).toBe('000000');
    expect(modalText()).toContain('DAIRY.VAT.PLAQUE_RANGE_INVALID');

    wizard.plaquePrefix.set('GR');
    wizard.plaqueFrom.set(10);
    wizard.plaqueTo.set(19);
    wizard.initialWeight.set(35);
    wizard.rackId.set('r-1');
    fixture.detectChanges();

    expect(wizard.wheelCount()).toBe(10);
    expect(wizard.firstSerial()).toBe('GR000010');
    expect(wizard.lastSerial()).toBe('GR000019');
    expect(modalText()).toContain('DAIRY.VAT.WHEELS_PREVIEW');
  });

  it('computes yieldPercent and completes the batch at step 3', async () => {
    const { fixture, wizard } = await render(true, vatBatch('vb-1', { status: 'in_production', milk_kg: '1000.000' }));

    wizard.plaquePrefix.set(' GR ');
    wizard.plaqueFrom.set(1);
    wizard.plaqueTo.set(10);
    wizard.initialWeight.set(35);
    wizard.rackId.set('r-1');
    wizard.step.set(3);
    fixture.detectChanges();

    expect(wizard.canComplete()).toBe(false);

    wizard.freshYield.set(105);
    fixture.detectChanges();

    expect(wizard.yieldPercent()).toBe(10.5);
    expect(wizard.canComplete()).toBe(true);

    await wizard.complete();
    fixture.detectChanges();

    expect(api['completeVatBatch']).toHaveBeenCalledWith('vb-1', {
      fresh_yield_24h_kg: 105,
      plaque_prefix: 'GR',
      plaque_from: 1,
      plaque_to: 10,
      wheels_count: 10,
      initial_weight_kg: 35,
      rack_id: 'r-1',
    });
    expect(message.success).toHaveBeenCalledWith('DAIRY.VAT.WHEELS_GENERATED');
    expect(modalText()).toContain('DAIRY.VAT.COMPLETED');
  });

  it('handles complete() early return when current batch is null and fallback values when fields are null', async () => {
    const { wizard } = await render(true, null);

    await wizard.complete();
    expect(api['completeVatBatch']).not.toHaveBeenCalled();

    const { store, wizard: openWizard } = await render(true, vatBatch('vb-2', { status: 'in_production' }));
    store.startWizard(vatBatch('vb-2', { status: 'in_production' }));
    await openWizard.complete();

    expect(api['completeVatBatch']).toHaveBeenCalledWith('vb-2', {
      fresh_yield_24h_kg: 0,
      plaque_prefix: '',
      plaque_from: 0,
      plaque_to: 0,
      wheels_count: 0,
      initial_weight_kg: 0,
      rack_id: null,
    });
  });

  it('emits closed when clicking Close or Back navigates to previous step', async () => {
    const { fixture, wizard } = await render(true, vatBatch('vb-1', { status: 'in_production' }));
    const closedSpy = vi.fn();
    fixture.componentInstance.closed.subscribe(closedSpy);

    const buttons = Array.from(
      overlayContainer.getContainerElement().querySelectorAll('button'),
    );
    const backButton = buttons.find((btn) => btn.textContent?.includes('DAIRY.ACTION.BACK'));
    expect(backButton).toBeDefined();
    backButton?.click();
    fixture.detectChanges();
    expect(wizard.step()).toBe(1);

    const closeButton = buttons.find((btn) => btn.textContent?.includes('DAIRY.ACTION.CLOSE'));
    expect(closeButton).toBeDefined();
    closeButton?.click();
    expect(closedSpy).toHaveBeenCalledTimes(1);
  });
});
