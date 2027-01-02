import { provideHttpClient } from '@angular/common/http';
import { provideHttpClientTesting } from '@angular/common/http/testing';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import {
  InventoryApiService,
  InventoryValuationApiService,
  PermissionsService,
  WmsEnterpriseApiService,
} from '@core';
import { of } from 'rxjs';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { LoadUnitsComponent } from './load-units.component';

const envelope = <T>(data: T) => of({ success: true, message: '', data });

const settle = async (fixture: ComponentFixture<unknown>): Promise<void> => {
  for (let round = 0; round < 2; round++) {
    await new Promise<void>((resolve) => setTimeout(resolve, 0));
    fixture.detectChanges();
  }
};

const metrics = {
  gross_weight_kg: 10,
  net_weight_kg: 8,
  volume_m3: 1,
  quantity: '5.0000',
  units: 2,
};

const unit = {
  id: 'u1',
  lpn: 'LPN-1',
  sscc: '123456789012345678',
  status: 'open',
  container_type: 'pallet',
  warehouse_id: 'wh1',
  bin_id: 'bin1',
  bin: { code: 'A-01' },
  parent_load_unit_id: null,
  is_hazmat: true,
  metrics,
};

const other = { ...unit, id: 'u2', lpn: 'LPN-2', sscc: null };

const tree = {
  ...unit,
  items: [
    {
      stock_item_id: 'i1',
      lot_id: 'lot1',
      sku: 'SKU-1',
      name: 'Bolt',
      lot_number: 'L-9',
      quantity: '5.0000',
    },
  ],
  children: [{ ...other, items: [], children: [] }],
};

describe('LoadUnitsComponent', () => {
  const createApi = () => {
    const answer = () => envelope(unit);
    return {
      listCarriers: vi.fn(() => envelope([])),
      getMap: vi.fn(() =>
        envelope({
          zones: [
            {
              aisles: [
                {
                  racks: [
                    {
                      levels: [
                        { bins: [{ id: 'bin2', code: 'B-01', barcode: 'B', bin_type: 'rack' }] },
                      ],
                    },
                  ],
                },
              ],
            },
          ],
        }),
      ),
      listLoadUnits: vi.fn(() =>
        of({
          success: true,
          message: '',
          data: [unit, other],
          meta: { current_page: 1, per_page: 25, total: 2, last_page: 1 },
        }),
      ),
      getLoadUnitTree: vi.fn(() => envelope(tree)),
      createLoadUnit: vi.fn(answer),
      packLoadUnit: vi.fn(answer),
      unpackLoadUnit: vi.fn(answer),
      splitLoadUnit: vi.fn(answer),
      nestLoadUnit: vi.fn(answer),
      mergeLoadUnit: vi.fn(answer),
      moveLoadUnit: vi.fn(answer),
      sealLoadUnit: vi.fn(answer),
      damageLoadUnit: vi.fn(answer),
      listQuants: vi.fn(() =>
        envelope([
          { lot_id: 'lot1', lot: { lot_number: 'L-9' }, quantity: '3.5000' },
          { lot_id: null, quantity: '1' },
        ]),
      ),
      getLabelPreview: vi.fn(() =>
        envelope({
          payload: {
            sscc: '123456789012345678',
            lpn: 'LPN-1',
            bin: 'A-01',
            gross_weight_kg: 10,
            items: ['5 x Bolt'],
          },
          zpl: '^XA^XZ',
        }),
      ),
      downloadLabel: vi.fn(() => of(new Blob(['label']))),
    };
  };

  let api: ReturnType<typeof createApi>;
  let fixture: ComponentFixture<LoadUnitsComponent>;
  let component: LoadUnitsComponent;

  beforeEach(async () => {
    api = createApi();
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        provideRouter([]),
        { provide: WmsEnterpriseApiService, useValue: api },
        {
          provide: InventoryApiService,
          useValue: { getWarehouses: () => envelope([{ id: 'wh1', code: 'MAG', name: 'Main' }]) },
        },
        {
          provide: InventoryValuationApiService,
          useValue: { searchItems: () => of([{ id: 'i1', sku: 'SKU-1', name: 'Bolt' }]) },
        },
        { provide: PermissionsService, useValue: { canWrite: () => true, canRead: () => true } },
      ],
    });
    fixture = TestBed.createComponent(LoadUnitsComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
    await settle(fixture);
  });

  afterEach(() => vi.restoreAllMocks());

  const selectFirst = async (): Promise<void> => {
    await component['select'](unit as never);
    await settle(fixture);
  };

  it('lists the units and opens the contents of the chosen one', async () => {
    expect(fixture.nativeElement.textContent).toContain('LPN-2');

    await selectFirst();

    expect(component['rows']().map((row) => row.depth)).toEqual([0, 1]);
    expect(component['targets']().map((target) => target.id)).toEqual(['u2']);
    expect(component['can']().pack).toBe(true);
    expect(fixture.nativeElement.textContent).toContain('SKU-1');
    expect(component['color']('open')).toBe('blue');
    expect(component['icon']('open')).toBeTruthy();
    expect(component['trim']('2.5000')).toBe('2.5');
  });

  it('opens the only unit a scan finds and pages the list', async () => {
    api.listLoadUnits.mockReturnValueOnce(
      of({
        success: true,
        message: '',
        data: [unit],
        meta: { current_page: 1, per_page: 25, total: 1, last_page: 1 },
      }),
    );
    component['term'].set('(00) 123456789012345678');

    await component['search']();

    expect(api.listLoadUnits).toHaveBeenLastCalledWith(
      expect.objectContaining({ search: '123456789012345678' }),
    );
    expect(api.getLoadUnitTree).toHaveBeenCalledWith('u1');

    component['goTo'](2);
    expect(api.listLoadUnits).toHaveBeenLastCalledWith(expect.objectContaining({ page: 2 }));
    component['setWarehouse']('wh1');
    expect(api.listLoadUnits).toHaveBeenLastCalledWith(
      expect.objectContaining({ warehouse_id: 'wh1' }),
    );
  });

  it('creates a unit in the filtered warehouse', async () => {
    component['openCreate']();
    await component['submitCreate']();
    expect(api.createLoadUnit).not.toHaveBeenCalled();

    component['setWarehouse']('wh1');
    component['openCreate']();
    component['loadBins']('wh1');
    await settle(fixture);
    component['create'].lpn = ' NEW ';
    await component['submitCreate']();

    expect(api.createLoadUnit).toHaveBeenCalledWith(
      expect.objectContaining({ warehouse_id: 'wh1', lpn: 'NEW', notes: null }),
    );
    expect(component['createOpen']()).toBe(false);
  });

  it('packs, unpacks and splits with the lots of the bin of the unit', async () => {
    await selectFirst();

    for (const mode of ['pack', 'unpack', 'split'] as const) {
      await component['openAction'](mode);
      expect(component['itemOptions']().length).toBe(1);
      expect(component['actionReady']()).toBe(false);
      component['action'].stock_item_id = 'i1';
      component['action'].quantity = 2;
      await component['onItem']('i1');
      expect(component['lotOptions']()).toEqual([{ id: 'lot1', label: 'L-9 (3.5)' }]);
      expect(component['actionReady']()).toBe(true);
      await settle(fixture);
      await component['submitAction']();
      expect(component['mode']()).toBeNull();
    }

    await component['onItem'](null);
    expect(component['lotOptions']()).toEqual([]);
    expect(api.packLoadUnit).toHaveBeenCalledWith('u1', {
      stock_item_id: 'i1',
      lot_id: null,
      quantity: 2,
    });
    expect(api.unpackLoadUnit).toHaveBeenCalledTimes(1);
    expect(api.splitLoadUnit).toHaveBeenCalledTimes(1);
  });

  it('nests, merges, moves, seals and damages the selected unit', async () => {
    await selectFirst();

    for (const mode of ['nest', 'merge', 'move', 'seal', 'damage'] as const) {
      await component['openAction'](mode);
      component['action'].target_id = 'u2';
      component['action'].bin_id = 'bin2';
      component['action'].text = ' note ';
      expect(component['actionReady']()).toBe(true);
      await settle(fixture);
      await component['submitAction']();
    }

    expect(api.nestLoadUnit).toHaveBeenCalledWith('u1', 'u2');
    expect(api.mergeLoadUnit).toHaveBeenCalledWith('u1', 'u2');
    expect(api.moveLoadUnit).toHaveBeenCalledWith('u1', 'bin2', undefined);
    expect(api.sealLoadUnit).toHaveBeenCalledWith('u1', 'note');
    expect(api.damageLoadUnit).toHaveBeenCalledWith('u1', 'note');
  });

  it('previews and downloads the label', async () => {
    const click = vi
      .spyOn(HTMLAnchorElement.prototype, 'click')
      .mockImplementation(() => undefined);

    await component['previewLabel'](unit as never);
    await settle(fixture);
    await component['download'](unit as never, 'zpl');
    await component['download'](other as never, 'pdf');

    expect(component['label']()?.zpl).toBe('^XA^XZ');
    expect(click).toHaveBeenCalledTimes(2);
  });
});
