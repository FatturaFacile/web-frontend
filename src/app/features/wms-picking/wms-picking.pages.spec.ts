import { HttpErrorResponse, provideHttpClient } from '@angular/common/http';
import { provideHttpClientTesting } from '@angular/common/http/testing';
import { Type } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter, Router } from '@angular/router';
import {
  AdminApiService,
  CrmApiService,
  InventoryApiService,
  PermissionsService,
  WavePickingApiService,
} from '@core';
import { of, throwError } from 'rxjs';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { PickingSettingsComponent } from './picking-settings.component';
import { WaveConsoleComponent } from './wave-console.component';

const envelope = <T>(data: T) => of({ success: true, message: '', data });

const refused = () =>
  throwError(() => new HttpErrorResponse({ status: 422, error: { message: 'Refused' } }));

const settle = async (fixture: ComponentFixture<unknown>): Promise<void> => {
  for (let round = 0; round < 2; round++) {
    await new Promise<void>((resolve) => setTimeout(resolve, 0));
    fixture.detectChanges();
  }
};

const wave = {
  id: 'w1',
  wave_number: 'WV-1',
  warehouse: { code: 'MAG' },
  status: 'released',
  strategy: 'wave',
  total_orders: 2,
  total_lines: 5,
  units_picked: '1.0000',
  total_units: '4.0000',
  estimated_walk_distance_meters: '120.0',
  distance_saved_percent: 12.5,
  assigned_user_id: 'u1',
};

const rule = {
  id: 'r1',
  warehouse_id: 'wh1',
  name: 'Morning',
  code: 'AM',
  is_active: true,
  priority: 10,
  carrier_ids: [],
  cutoff_time: null,
  delivery_priority: 'all',
  shipping_zone: null,
  country_codes: ['IT'],
  postal_code_prefixes: [],
  single_line_only: false,
  max_orders_per_wave: null,
  max_lines_per_wave: null,
  max_total_weight_kg: '12.500',
  default_picking_strategy: 'cluster',
  auto_release: false,
  notes: null,
};

const cart = {
  id: 'cart1',
  warehouse_id: 'wh1',
  code: 'C<1>',
  barcode: 'BC-1',
  slot_count: 2,
  status: 'available',
  notes: null,
};

const station = {
  id: 'st1',
  warehouse_id: 'wh1',
  code: 'PK1',
  name: 'Packing one',
  scale_mode: 'manual',
  scale_endpoint: null,
  label_printer_name: null,
  doc_printer_name: null,
  is_active: true,
};

describe('wave picking pages', () => {
  const createApi = () => ({
    getLookups: vi.fn(() => envelope({ carriers: [], categories: [] })),
    listCarts: vi.fn(() => envelope([cart])),
    listStations: vi.fn(() => envelope([station])),
    listRules: vi.fn(() => envelope([rule])),
    listWaves: vi.fn(() => envelope([wave])),
    listTasks: vi.fn(() => envelope([{ id: 't1', status: 'pending' }])),
    previewWave: vi.fn(() =>
      envelope({
        strategy: 'cluster',
        totals: {
          orders: 1,
          lines: 1,
          units: '2',
          estimated_walk_distance_meters: '10',
          baseline_walk_distance_meters: '20',
          distance_saved_percent: 50,
        },
        orders: [
          { sales_order_id: 'so1', order_number: 'SO-1', customer: 'Rossi', lines: 1, units: '2', shortages: [] },
        ],
        skipped: [{ sales_order_id: 'so2', order_number: 'SO-2', reason: 'no_stock' }],
      }),
    ),
    generateWave: vi.fn(() => envelope(wave)),
    releaseWave: vi.fn(() => envelope(wave)),
    assignWave: vi.fn(() => envelope(wave)),
    downloadPickList: vi.fn(() => of(new Blob(['pdf']))),
    saveRule: vi.fn(() => envelope(rule)),
    saveCart: vi.fn(() => envelope(cart)),
    saveStation: vi.fn(() => envelope(station)),
  });

  let api: ReturnType<typeof createApi>;
  let navigate: ReturnType<typeof vi.spyOn>;

  const render = async <T>(component: Type<T>): Promise<ComponentFixture<T>> => {
    const fixture = TestBed.createComponent(component);
    fixture.detectChanges();
    await settle(fixture);
    return fixture;
  };

  beforeEach(() => {
    api = createApi();
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        provideRouter([]),
        { provide: WavePickingApiService, useValue: api },
        {
          provide: InventoryApiService,
          useValue: { getWarehouses: () => envelope([{ id: 'wh1', code: 'MAG', name: 'Main' }]) },
        },
        {
          provide: AdminApiService,
          useValue: { listUsers: () => envelope([{ id: 'u1', name: 'Ann', is_active: true }]) },
        },
        { provide: CrmApiService, useValue: { getContacts: () => envelope([]) } },
        { provide: PermissionsService, useValue: { canWrite: () => true, canRead: () => true } },
      ],
    });
    navigate = vi.spyOn(TestBed.inject(Router), 'navigate').mockResolvedValue(true);
  });

  afterEach(() => vi.restoreAllMocks());

  describe('wave console', () => {
    it('chooses the only warehouse and lists the waves', async () => {
      const fixture = await render(WaveConsoleComponent);
      const component = fixture.componentInstance;

      expect(component['planner']().warehouseId).toBe('wh1');
      expect(component['ready']()).toBe(true);
      expect(fixture.nativeElement.textContent).toContain('WV-1');
      expect(component['percent'](wave as never)).toBe(25);
      expect(component['meters']('1500')).toBe('1.50 km');
      expect(component['trim']('4.0000')).toBe('4');
      expect(component['operatorName']('u1')).toBe('Ann');
      expect(component['operatorName'](null)).toBe('-');
    });

    it('takes the warehouse and strategy of a rule, then previews and generates', async () => {
      const fixture = await render(WaveConsoleComponent);
      const component = fixture.componentInstance;

      component['pickRule']('r1');
      expect(component['planner']().strategy).toBe('cluster');
      component['pickRule'](null);
      expect(component['planner']().ruleId).toBeNull();

      await component['preview']();
      await settle(fixture);
      expect(component['store'].preview()).not.toBeNull();

      await component['generate']();
      expect(navigate).toHaveBeenCalledWith(['/wms/picking/waves', 'w1']);

      navigate.mockClear();
      api.generateWave.mockReturnValueOnce(refused());
      await component['generate']();
      expect(navigate).not.toHaveBeenCalled();
    });

    it('filters and pages the waves', async () => {
      const component = (await render(WaveConsoleComponent)).componentInstance;

      component['search'].set(' WV ');
      component['filterStatus']('draft');
      component['filterStrategy']('wave');
      expect(api.listWaves).toHaveBeenLastCalledWith(
        expect.objectContaining({
          page: 1,
          wave_status: 'draft',
          strategy: 'wave',
          search: 'WV',
        }),
      );

      await component['page'](3);
      expect(api.listWaves).toHaveBeenLastCalledWith(expect.objectContaining({ page: 3 }));
    });

    it('offers each action only in the statuses that allow it', async () => {
      const component = (await render(WaveConsoleComponent)).componentInstance;
      const of_ = (status: string) => ({ ...wave, status }) as never;

      expect(component['canExecute'](of_('in_progress'))).toBe(true);
      expect(component['canExecute'](of_('draft'))).toBe(false);
      expect(component['canPack'](of_('packing'))).toBe(true);
      expect(component['canPack'](of_('released'))).toBe(false);
      expect(component['canCancel'](of_('draft'))).toBe(true);
      expect(component['canCancel'](of_('completed'))).toBe(false);
      expect(component['statusColor']('completed')).toBe('success');
      expect(component['statusIcon']('cancelled')).toBe('fa-solid fa-ban');
    });

    it('assigns, prints and opens the execution and the packing of a wave', async () => {
      const component = (await render(WaveConsoleComponent)).componentInstance;
      vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => undefined);

      component['assign'](wave as never, null);
      expect(api.assignWave).not.toHaveBeenCalled();
      component['assign'](wave as never, 'u1');
      expect(api.assignWave).toHaveBeenCalledWith('w1', { user_id: 'u1' });

      await component['printPickList'](wave as never);
      expect(HTMLAnchorElement.prototype.click).toHaveBeenCalledTimes(1);

      await component['openExecution'](wave as never);
      expect(navigate).toHaveBeenCalledWith(['/wms/picking/execute', 't1']);
      await component['openPacking'](wave as never);
      expect(navigate).toHaveBeenLastCalledWith(['/wms/packing/workbench'], {
        queryParams: { scan: 'WV-1' },
      });
    });
  });

  describe('picking settings', () => {
    it('lists rules, carts and stations', async () => {
      const fixture = await render(PickingSettingsComponent);

      expect(fixture.nativeElement.textContent).toContain('Morning');
    });

    it('creates a rule in the first warehouse and edits one without changing it', async () => {
      const fixture = await render(PickingSettingsComponent);
      const component = fixture.componentInstance;

      component['editRule'](null);
      expect(component['rule']()?.warehouse_id).toBe('wh1');
      component['patchRule']({ name: 'Evening', code: 'PM' });
      await settle(fixture);
      await component['saveRule']();
      expect(api.saveRule).toHaveBeenLastCalledWith(
        expect.objectContaining({ warehouse_id: 'wh1', name: 'Evening' }),
        undefined,
      );
      expect(component['rule']()).toBeNull();

      component['editRule'](rule as never);
      expect(component['rule']()?.max_total_weight_kg).toBe(12.5);
      await settle(fixture);
      await component['saveRule']();
      expect(api.saveRule).toHaveBeenLastCalledWith(
        expect.not.objectContaining({ warehouse_id: 'wh1' }),
        'r1',
      );
    });

    it('saves carts and stations and keeps the form of a refused one', async () => {
      const fixture = await render(PickingSettingsComponent);
      const component = fixture.componentInstance;

      component['editCart'](null);
      component['patchCart']({ code: 'C2' });
      await settle(fixture);
      await component['saveCart']();
      expect(component['cart']()).toBeNull();
      component['editCart'](cart as never);
      api.saveCart.mockReturnValueOnce(refused());
      await component['saveCart']();
      expect(component['cart']()).not.toBeNull();

      component['editStation'](null);
      component['patchStation']({ code: 'PK2' });
      await settle(fixture);
      await component['saveStation']();
      expect(component['station']()).toBeNull();
      component['editStation'](station as never);
      await component['saveStation']();
      expect(api.saveStation).toHaveBeenLastCalledWith(
        expect.objectContaining({ code: 'PK1' }),
        'st1',
      );
    });

    it('prints the compartment codes of every cart with the markup escaped', async () => {
      const component = (await render(PickingSettingsComponent)).componentInstance;
      const popup = { document: { body: { innerHTML: '' } }, print: vi.fn() };
      const open = vi.spyOn(window, 'open').mockReturnValueOnce(null);

      component['printSlots']();
      expect(popup.print).not.toHaveBeenCalled();

      open.mockReturnValueOnce(popup as never);
      component['printSlots']();
      expect(popup.document.body.innerHTML).toContain('C&#60;1&#62;-2');
      expect(popup.print).toHaveBeenCalledTimes(1);
    });
  });
});
