import { HttpErrorResponse, provideHttpClient } from '@angular/common/http';
import { provideHttpClientTesting } from '@angular/common/http/testing';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import {
  AdminApiService,
  InventoryApiService,
  PermissionsService,
  WavePickingApiService,
  WmsLogisticsApiService,
} from '@core';
import { of, throwError } from 'rxjs';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { PackingWorkbenchComponent } from './packing-workbench.component';
import { PickExecutionComponent } from './pick-execution.component';
import { WaveDetailComponent } from './wave-detail.component';

const envelope = <T>(data: T) => of({ success: true, message: '', data });

const refused = () =>
  throwError(() => new HttpErrorResponse({ status: 422, error: { message: 'Refused' } }));

const settle = async (fixture: ComponentFixture<unknown>): Promise<void> => {
  for (let round = 0; round < 2; round++) {
    await new Promise<void>((resolve) => setTimeout(resolve, 0));
    fixture.detectChanges();
  }
};

const line = {
  id: 'l1',
  route_sequence: 1,
  status: 'pending',
  source_location_id: 'bin1',
  bin: { code: 'A-01' },
  location: { aisle: 'A', bay: '1', level: '2', zone_code: 'Z1' },
  item: { sku: 'SKU-1', name: 'Bolt' },
  quantity_requested: '4.0000',
  quantity_picked: '1.0000',
  allocations: [],
  sales_order_id: 'so1',
  target_slot: null,
  target_cart_slot_id: null,
  step_distance_meters: '3',
};

const slotted = {
  ...line,
  id: 'l2',
  route_sequence: 2,
  status: 'picked',
  target_slot: { slot_code: 'C1-2' },
  target_cart_slot_id: 'slot2',
};

const task = {
  id: 't1',
  handoff_sequence: 1,
  status: 'pending',
  lines: [line, slotted],
  total_lines: 2,
  estimated_walk_distance_meters: '20',
  assigned_user_id: 'u1',
};

const wave = {
  id: 'w1',
  wave_number: 'WV-1',
  status: 'released',
  strategy: 'cluster',
  assigned_user_id: 'u1',
  cart_id: 'cart1',
  cart: { code: 'C1' },
  tasks: [task, { ...task, id: 't2', handoff_sequence: 2, status: 'completed', lines: [] }],
  orders: [
    {
      id: 'o1',
      sequence_no: 1,
      order_number: 'SO-1',
      customer: 'Rossi',
      tote_barcode: 'T-1',
      cart_slot_code: 'C1-1',
      status: 'picking',
    },
  ],
  locations: [
    {
      bin_id: 'bin1',
      bin_code: 'A-01',
      zone_code: 'Z1',
      aisle: 'A',
      bay: '1',
      level: '2',
      x: 10,
      y: 5,
    },
  ],
};

const openParcel = {
  id: 'p2',
  parcel_number: 2,
  status: 'open',
  items: [{ sales_order_line_id: 'ol1', quantity: '1.0000' }],
  packaging_type_code: 'BOX',
  sscc_code: null,
  actual_weight_kg: null,
  theoretical_weight_kg: '0.7',
  weight_source: null,
};

const closedParcel = {
  ...openParcel,
  id: 'p1',
  parcel_number: 1,
  status: 'closed',
  sscc_code: 'SS-1',
  actual_weight_kg: '1.25',
  weight_source: 'manual',
};

const session = {
  id: 's1',
  status: 'open',
  picking_wave_id: 'w1',
  order: { order_number: 'SO-1', customer: 'Rossi', address_lines: ['Via Roma 1'] },
  wave_order: { cart_slot_code: 'C1-1' },
  lines: [
    {
      sales_order_line_id: 'ol1',
      sku: 'SKU-1',
      description: 'Bolt',
      ordered: '4',
      picked: '4',
      packed: '2',
      remaining: '2',
      unit_weight_kg: '0.5',
    },
  ],
  packaging_types: [{ code: 'BOX', name: 'Box', tare_kg: 0.2 }],
  parcels: [closedParcel, openParcel],
};

describe('wave picking operation pages', () => {
  const createApi = () => ({
    getLookups: vi.fn(() => envelope({ carriers: [], categories: [] })),
    listCarts: vi.fn(() => envelope([{ id: 'cart1', code: 'C1', status: 'in_use' }])),
    listStations: vi.fn(() =>
      envelope([{ id: 'st1', code: 'PK1', is_active: true, scale_mode: 'network_tcp' }]),
    ),
    listRules: vi.fn(() => envelope([])),
    getWave: vi.fn(() => envelope(wave)),
    assignWave: vi.fn(() => envelope(wave)),
    downloadPickList: vi.fn(() => of(new Blob(['pdf']))),
    startTask: vi.fn(() => envelope(task)),
    getTask: vi.fn(() => envelope(task)),
    scanLine: vi.fn(() => envelope({ valid: true, next_step: 'item' })),
    confirmLine: vi.fn(() => envelope(line)),
    skipLine: vi.fn(() => envelope(line)),
    shortLine: vi.fn(() => of({ reconciliation: { released: '1' } })),
    scanPacking: vi.fn(() => envelope(session)),
    getSession: vi.fn(() => envelope(session)),
    updateParcel: vi.fn(() => envelope(openParcel)),
    closeOrder: vi.fn(() =>
      envelope({
        session,
        delivery_note: { number: 'DN-1' },
        packing_list: { parcel_count: 2, total_weight_kg: '2' },
        next_order: { order_number: 'SO-2' },
      }),
    ),
    ventilate: vi.fn(() => envelope(null)),
    readScale: vi.fn(() => envelope({ weight_kg: 2 })),
    downloadLabel: vi.fn(() => of(new Blob(['zpl']))),
    downloadPackingList: vi.fn(() => of(new Blob(['pdf']))),
  });

  let api: ReturnType<typeof createApi>;

  beforeEach(() => {
    api = createApi();
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        provideRouter([]),
        { provide: WavePickingApiService, useValue: api },
        { provide: WmsLogisticsApiService, useValue: {} },
        { provide: InventoryApiService, useValue: { getWarehouses: () => envelope([]) } },
        {
          provide: AdminApiService,
          useValue: { listUsers: () => envelope([{ id: 'u1', name: 'Ann', is_active: true }]) },
        },
        { provide: PermissionsService, useValue: { canWrite: () => true, canRead: () => true } },
      ],
    });
  });

  afterEach(() => vi.restoreAllMocks());

  describe('wave detail', () => {
    const render = async (): Promise<ComponentFixture<WaveDetailComponent>> => {
      const fixture = TestBed.createComponent(WaveDetailComponent);
      fixture.componentRef.setInput('id', 'w1');
      fixture.detectChanges();
      await settle(fixture);
      return fixture;
    };

    it('shows the route, progress and assignment of the wave', async () => {
      const component = (await render()).componentInstance;

      expect(component['selectedTask']()?.id).toBe('t1');
      expect(component['units']()).toBe('2 / 8');
      expect(component['percent']()).toBe(25);
      expect(component['assignment']()).toBe('C1 · Ann');
      expect(component['cartOptions']().map((cart) => cart.id)).toEqual(['cart1']);
      expect(component['canCancel']()).toBe(true);
      expect(component['canExecute'](task as never)).toBe(true);
      expect(component['canExecute'](wave.tasks[1] as never)).toBe(false);
      expect(component['taskLabel'](task as never)).toBe('1 · Z1');
      expect(component['destination'](slotted as never)).toBe('C1-2');
      expect(component['destination'](line as never)).toBe('so1');
      expect(component['destination']({ ...line, allocations: [{}, {}] } as never)).toBe('2×');
      expect(component['address'](line as never)).toBe('A-1-2');
      expect(component['statusColor']()).toBe('blue');
      expect(component['statusIcon']()).toBe('fa-solid fa-paper-plane');
    });

    it('assigns an operator or cart and prints the pick list', async () => {
      const component = (await render()).componentInstance;
      const click = vi
        .spyOn(HTMLAnchorElement.prototype, 'click')
        .mockImplementation(() => undefined);

      component['assignUser']('w1', null);
      component['assignCart']('w1', null);
      expect(api.assignWave).not.toHaveBeenCalled();
      component['assignUser']('w1', 'u1');
      component['assignCart']('w1', 'cart1');
      expect(api.assignWave).toHaveBeenCalledTimes(2);

      await component['print']();
      expect(click).toHaveBeenCalledTimes(1);
    });
  });

  describe('guided picking', () => {
    const render = async (): Promise<ComponentFixture<PickExecutionComponent>> => {
      const fixture = TestBed.createComponent(PickExecutionComponent);
      fixture.componentRef.setInput('taskId', 't1');
      fixture.detectChanges();
      await settle(fixture);
      return fixture;
    };

    it('walks the scans of a stop, then confirms it', async () => {
      const fixture = await render();
      const component = fixture.componentInstance;

      expect(component['steps']()).toEqual(['location', 'item']);
      expect(component['done']()).toBe(1);
      expect(component['percent']()).toBe(50);
      expect(component['address']()).toBe('A-1-2');
      expect(component['ready']()).toBe(false);

      component['code'] = 'A-01';
      await component['submit']();
      await settle(fixture);
      expect(component['code']).toBe('');
      expect(api.scanLine).toHaveBeenCalledWith('l1', 'location', 'A-01');

      await component['confirm']();
      await component['skip']();
      await settle(fixture);
      expect(api.confirmLine).toHaveBeenCalledWith('l1');
      expect(api.skipLine).toHaveBeenCalledWith('l1');
    });

    it('reports a wrong scan even where no audio is available', async () => {
      const component = (await render()).componentInstance;
      api.scanLine.mockReturnValueOnce(envelope({ valid: false, reason: 'wrong_bin' }) as never);

      component['code'] = 'X';
      await component['submit']();

      expect(component['store'].feedback()?.key).toBe('WMSPICK.UI.exec.scan.wrong_bin');
    });

    it('closes the short pick dialog once the shortage is recorded', async () => {
      const component = (await render()).componentInstance;

      component['openShort']();
      expect(component['shortOpen']()).toBe(true);
      api.shortLine.mockReturnValueOnce(refused());
      await component['confirmShort']({ quantity: '1', reason: 'damaged' as never });
      expect(component['shortOpen']()).toBe(true);

      await component['confirmShort']({ quantity: '1', reason: 'damaged' as never });
      expect(component['shortOpen']()).toBe(false);
      component['openShort']();
      component['closeShort']();
      expect(component['shortOpen']()).toBe(false);
    });
  });

  describe('packing workbench', () => {
    const render = async (): Promise<ComponentFixture<PackingWorkbenchComponent>> => {
      const fixture = TestBed.createComponent(PackingWorkbenchComponent);
      fixture.componentRef.setInput('scan', 'SO-1');
      fixture.detectChanges();
      await settle(fixture);
      await settle(fixture);
      return fixture;
    };

    it('opens the linked order and edits the content of the open parcel', async () => {
      const fixture = await render();
      const component = fixture.componentInstance;

      expect(api.scanPacking).toHaveBeenCalledWith('st1', 'SO-1');
      expect(component['content']()).toEqual({ ol1: 1 });
      expect(component['remaining']()).toBe(2);
      expect(component['theoretical']()).toBe('0.700');
      expect(component['maxFor']('ol1', '4')).toBe(3);
      expect(component['recorded'](closedParcel as never)).toBe('1.250');
      expect(component['trim']('4.0000')).toBe('4');

      component['setQuantity']('ol1', -2);
      expect(component['hasDraftContent']()).toBe(false);
      component['setQuantity']('ol1', 2);
      await component['saveContent']('p2');
      expect(api.updateParcel).toHaveBeenCalledWith('p2', {
        packaging_type_code: 'BOX',
        items: [{ sales_order_line_id: 'ol1', quantity: 2 }],
      });
    });

    it('scans the next code and ventilates a piece', async () => {
      const component = (await render()).componentInstance;

      component['code'] = 'SO-2';
      await component['submitScan']();
      expect(api.scanPacking).toHaveBeenLastCalledWith('st1', 'SO-2');
      component['scanNext']('SO-3');
      expect(api.scanPacking).toHaveBeenLastCalledWith('st1', 'SO-3');
      component['ventilateCode'] = 'SKU-1';
      await component['ventilate']();
      expect(api.ventilate).toHaveBeenCalledWith('w1', 'SKU-1');
    });

    it('closes the order and hands out the packing list and labels', async () => {
      const fixture = await render();
      const component = fixture.componentInstance;
      const open = vi.spyOn(window, 'open').mockReturnValue(null);
      const click = vi
        .spyOn(HTMLAnchorElement.prototype, 'click')
        .mockImplementation(() => undefined);
      await settle(fixture);

      api.updateParcel.mockReturnValueOnce(refused());
      await component['closeOrder']();
      expect(api.closeOrder).not.toHaveBeenCalled();

      await component['closeOrder']();
      expect(api.closeOrder).toHaveBeenCalledWith('s1', 'ZPL');
      expect(open).toHaveBeenCalledTimes(1);
      expect(click).toHaveBeenCalledTimes(2);

      await component['downloadLabel'](closedParcel as never, 'pdf');
      await component['downloadPackingList']('s1');
      expect(click).toHaveBeenCalledTimes(3);
      expect(open).toHaveBeenCalledTimes(2);

      component['selectStation'](null);
      expect(component['store'].session()).toBeNull();
    });
  });
});
