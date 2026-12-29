import { ComponentFixture, TestBed } from '@angular/core/testing';
import { of } from 'rxjs';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { NzMessageService } from 'ng-zorro-antd/message';
import { provideRouter } from '@angular/router';
import { provideNzDateFnsAdapter } from 'ng-zorro-antd/core/time';
import { en_US, provideNzI18n } from 'ng-zorro-antd/i18n';
import { provideNzIcons } from 'ng-zorro-antd/icon';
import { icons } from '../../icons-provider';
import {
  AuthStore,
  I18nService,
  InventoryAdjustmentItem,
  InventoryApiService,
  InventoryCountSessionItem,
  LotTraceabilityApiService,
  ProductItem,
  StockLevelItem,
  StockMovementItem,
  StockValuationAtDate,
  TranslateService,
  WarehouseItem,
} from '@core';
import { InventoryComponent } from './inventory.component';

describe('InventoryComponent', () => {
  let fixture: ComponentFixture<InventoryComponent>;
  let component: InventoryComponent;

  const mockProducts: ProductItem[] = [
    {
      id: 'prod-1',
      sku: 'SKU-001',
      name: 'Widget A',
      unit_measure: 'Pz',
      cost_price: '10.0000',
      sale_price: '19.9900',
      tax_rate: '22.00',
      hs_code: '84713000',
    },
  ];

  const mockWarehouses: WarehouseItem[] = [
    {
      id: 'wh-1',
      code: 'WH-MI',
      name: 'Milano Hub',
      type: 'standard',
    },
  ];

  const mockStockLevels: StockLevelItem[] = [
    {
      product_id: 'prod-1',
      sku: 'SKU-001',
      name: 'Widget A',
      quantity: 50,
      on_hand: 50,
      reserved: 10,
      available: 40,
      shortfall: 0,
    },
  ];

  const mockMovements: StockMovementItem[] = [
    {
      id: 'mov-1',
      movement_number: 'MOV-001',
      warehouse_id: 'wh-1',
      movement_type: 'INTERNAL_TRANSFER',
      quantity: 10,
      signed_quantity: 10,
      unit_cost: 15,
      total_valuation: 150,
    },
  ];

  const mockAdjustments: InventoryAdjustmentItem[] = [
    {
      id: 'adj-1',
      warehouse_id: 'wh-1',
      adjustment_number: 'ADJ-001',
      reason: 'cycle_count_variance',
      status: 'pending_approval',
      net_valuation_change: -30,
    },
  ];

  const mockCounts: InventoryCountSessionItem[] = [
    {
      id: 'cnt-1',
      session_number: 'CNT-001',
      warehouse_id: 'wh-1',
      count_type: 'full_physical',
      status: 'scheduled',
      scheduled_date: '2026-11-10',
    },
  ];

  const mockValuation: StockValuationAtDate = {
    as_of: '2026-11-09T23:59:59Z',
    warehouse_id: 'wh-1',
    total_value: '7500.0000',
    warehouses: [{ warehouse_id: 'wh-1', warehouse_code: 'WH-MI', total_value: '7500.0000' }],
    items: [
      {
        stock_item_id: 'prod-1',
        sku: 'SKU-001',
        name: 'Widget A',
        warehouse_id: 'wh-1',
        quantity: '50.0000',
        unit_cost: '150.0000',
        value: '7500.0000',
        valuation_method: 'fifo',
        cost_source: 'fifo_layers',
      },
    ],
  };

  const mockInventoryApi = {
    getProducts: vi.fn().mockReturnValue(
      of({
        success: true,
        data: mockProducts,
        meta: { current_page: 1, total: 1, last_page: 1, per_page: 10 },
      }),
    ),
    createProduct: vi.fn().mockReturnValue(
      of({
        success: true,
        data: mockProducts[0],
      }),
    ),
    updateProduct: vi.fn().mockReturnValue(of({ success: true, data: mockProducts[0] })),
    deleteProduct: vi.fn().mockReturnValue(
      of({
        success: true,
        data: null,
      }),
    ),
    getWarehouses: vi.fn().mockReturnValue(
      of({
        success: true,
        data: mockWarehouses,
      }),
    ),
    getStockLevels: vi.fn().mockReturnValue(
      of({
        success: true,
        data: mockStockLevels,
      }),
    ),
    getMovements: vi.fn().mockReturnValue(
      of({
        success: true,
        data: mockMovements,
        meta: { current_page: 1, total: 1, last_page: 1, per_page: 10 },
      }),
    ),
    transferStock: vi.fn().mockReturnValue(
      of({
        success: true,
        data: mockMovements[0],
      }),
    ),
    getAdjustments: vi.fn().mockReturnValue(
      of({
        success: true,
        data: mockAdjustments,
        meta: { current_page: 1, total: 1, last_page: 1, per_page: 10 },
      }),
    ),
    createAdjustment: vi.fn().mockReturnValue(
      of({
        success: true,
        data: mockAdjustments[0],
      }),
    ),
    approveAdjustment: vi.fn().mockReturnValue(
      of({
        success: true,
        data: { ...mockAdjustments[0], status: 'approved' },
      }),
    ),
    rejectAdjustment: vi.fn().mockReturnValue(
      of({
        success: true,
        data: { ...mockAdjustments[0], status: 'rejected' },
      }),
    ),
    getCounts: vi.fn().mockReturnValue(
      of({
        success: true,
        data: mockCounts,
        meta: { current_page: 1, total: 1, last_page: 1, per_page: 10 },
      }),
    ),
    createCount: vi.fn().mockReturnValue(
      of({
        success: true,
        data: mockCounts[0],
      }),
    ),
    reconcileCount: vi.fn().mockReturnValue(
      of({
        success: true,
        data: { ...mockCounts[0], status: 'reconciled' },
      }),
    ),
    getValuationAtDate: vi.fn().mockReturnValue(of(mockValuation)),
    captureValuationSnapshot: vi.fn().mockReturnValue(
      of({
        success: true,
        data: { id: 'snap-1' },
      }),
    ),
    getWarehouseBins: vi.fn().mockReturnValue(
      of({
        data: [
          { id: 'bin-a', code: 'A-01', is_locked: false },
          { id: 'bin-b', code: 'B-01', is_locked: false },
        ],
      }),
    ),
  };

  const mockTranslate = {
    instant: vi.fn((k: string) => k),
    translate: vi.fn((k: string) => k),
    currentLanguage: () => 'it',
  };

  const mockMessage = {
    success: vi.fn(),
    error: vi.fn(),
    info: vi.fn(),
  };

  const mockAuthStore = {
    activeTenantId: vi.fn().mockReturnValue('tenant-1'),
    activeJurisdiction: vi.fn().mockReturnValue('IT'),
    activeCurrency: vi.fn().mockReturnValue('EUR'),
    activeRoles: vi.fn().mockReturnValue(['owner']),
  };

  beforeEach(async () => {
    vi.clearAllMocks();

    await TestBed.configureTestingModule({
      imports: [InventoryComponent],
      providers: [
        provideRouter([]),
        provideNzIcons(icons),
        provideNzI18n(en_US),
        provideNzDateFnsAdapter(),
        { provide: InventoryApiService, useValue: mockInventoryApi },
        { provide: LotTraceabilityApiService, useValue: { listLots: () => of({ data: [], meta: {} }) } },
        { provide: AuthStore, useValue: mockAuthStore },
        { provide: TranslateService, useValue: mockTranslate },
        { provide: I18nService, useValue: mockTranslate },
        { provide: NzMessageService, useValue: mockMessage },
      ],
    }).compileComponents();

    fixture = TestBed.createComponent(InventoryComponent);
    component = fixture.componentInstance;
  });

  /** The server-driven grids load after a short debounce: wait for it. */
  const settle = (ms = 30): Promise<void> => new Promise((resolve) => setTimeout(resolve, ms));

  it('loads products, warehouses, and stock levels on initialization', async () => {
    fixture.detectChanges();
    await settle();
    expect(component).toBeTruthy();
    expect(mockInventoryApi.getWarehouses).toHaveBeenCalled();
    expect(mockInventoryApi.getProducts).toHaveBeenCalled();
    expect(mockInventoryApi.getStockLevels).toHaveBeenCalled();
    expect(component.stockLevels()).toEqual(mockStockLevels);
    expect(component.totalOnHand()).toBe(50);
    expect(component.totalAvailable()).toBe(40);
    expect(component.totalReserved()).toBe(10);
    expect(component.totalShortfall()).toBe(0);
  });

  it('filters stock levels by warehouse', () => {
    fixture.detectChanges();
    component.onWarehouseFilterChange('wh-1');
    expect(component.selectedWarehouseFilter()).toBe('wh-1');
    expect(mockInventoryApi.getStockLevels).toHaveBeenCalledWith('wh-1');
  });

  it('loads movements and handles transfer submission', async () => {
    fixture.detectChanges();
    component.onTabChange(1);
    await vi.waitFor(() => expect(component.movements().length).toBe(1));
    expect(component.selectedTabIndex()).toBe(1);
    expect(mockInventoryApi.getMovements).toHaveBeenCalled();
    expect(component.movements().length).toBe(1);

    component.openTransferModal();
    expect(component.transferModalVisible()).toBe(true);

    expect(mockInventoryApi.getWarehouseBins).toHaveBeenCalledWith('wh-1');
    expect(component.bins().length).toBe(2);

    component.transferForm.patchValue({ stock_item_id: 'prod-1', warehouse_id: 'wh-1', quantity: 5 });

    // both bins are required: without them nothing is sent
    component.submitTransfer();
    expect(mockInventoryApi.transferStock).not.toHaveBeenCalled();

    component.transferForm.patchValue({ source_bin_id: 'bin-a', destination_bin_id: 'bin-b' });
    component.submitTransfer();
    expect(mockInventoryApi.transferStock).toHaveBeenCalledWith({
      stock_item_id: 'prod-1',
      warehouse_id: 'wh-1',
      quantity: 5,
      movement_type: 'INTERNAL_TRANSFER',
      source_bin_id: 'bin-a',
      destination_bin_id: 'bin-b',
      notes: undefined,
    });
    expect(component.transferModalVisible()).toBe(false);
  });

  it('derives the movement direction from signed_quantity or from the bins', () => {
    const base = { id: 'm', movement_type: 'X', quantity: 4, unit_cost: 1 };
    expect(component.movementSign({ ...base, signed_quantity: -4 })).toBe('out');
    expect(component.movementSign({ ...base, signed_quantity: 4 })).toBe('in');
    expect(component.movementSign({ ...base, source_bin_id: 'a' })).toBe('out');
    expect(component.movementSign({ ...base, destination_bin_id: 'b' })).toBe('in');
    expect(component.movementSign({ ...base, source_bin_id: 'a', destination_bin_id: 'b' })).toBe('move');
  });

  it('loads adjustments, approves and creates new adjustment', async () => {
    fixture.detectChanges();
    component.onTabChange(2);
    await vi.waitFor(() => expect(component.adjustments().length).toBe(1));
    expect(mockInventoryApi.getAdjustments).toHaveBeenCalled();
    expect(component.adjustments().length).toBe(1);

    component.approveAdjustment('adj-1');
    expect(mockInventoryApi.approveAdjustment).toHaveBeenCalledWith('adj-1');

    component.openAdjustmentModal();
    expect(component.adjustmentModalVisible()).toBe(true);

    component.adjustmentForm.patchValue({
      warehouse_id: 'wh-1',
      reason: 'scrap',
      warehouse_bin_id: 'bin-a',
      stock_item_id: 'prod-1',
      quantity_delta: -3,
      unit_cost: 15,
    });

    component.submitAdjustment();
    expect(mockInventoryApi.createAdjustment).toHaveBeenCalledWith({
      warehouse_id: 'wh-1',
      reason: 'scrap',
      notes: undefined,
      lines: [
        {
          stock_item_id: 'prod-1',
          warehouse_bin_id: 'bin-a',
          quantity_delta: -3,
          unit_cost: 15,
        },
      ],
    });
    expect(component.adjustmentModalVisible()).toBe(false);
  });

  it('rejects an adjustment only with a reason and only for owners/admins', () => {
    fixture.detectChanges();
    expect(component.canApproveAdjustments()).toBe(true);

    component.openRejectAdjustment(mockAdjustments[0]);
    component.confirmRejectAdjustment();
    expect(mockInventoryApi.rejectAdjustment).not.toHaveBeenCalled();

    component.rejectionReason.set('Counted twice');
    component.confirmRejectAdjustment();
    expect(mockInventoryApi.rejectAdjustment).toHaveBeenCalledWith('adj-1', 'Counted twice');
    expect(component.rejectingAdjustment()).toBeNull();
  });

  it('loads count sessions, reconciles and schedules new count', async () => {
    fixture.detectChanges();
    component.onTabChange(3);
    await vi.waitFor(() => expect(component.counts().length).toBe(1));
    expect(mockInventoryApi.getCounts).toHaveBeenCalled();
    expect(component.counts().length).toBe(1);

    component.reconcileCount('cnt-1');
    expect(mockInventoryApi.reconcileCount).toHaveBeenCalledWith('cnt-1');

    component.openCountModal();
    expect(component.countModalVisible()).toBe(true);

    component.countForm.patchValue({
      warehouse_id: 'wh-1',
      count_type: 'cycle_count_abc',
      scheduled_date: '2026-11-20',
    });

    component.submitCount();
    expect(mockInventoryApi.createCount).toHaveBeenCalledWith({
      warehouse_id: 'wh-1',
      count_type: 'cycle_count_abc',
      scheduled_date: '2026-11-20',
      notes: undefined,
    });
    expect(component.countModalVisible()).toBe(false);
  });

  it('loads valuation and captures snapshot', () => {
    fixture.detectChanges();
    component.onTabChange(4);
    expect(mockInventoryApi.getValuationAtDate).toHaveBeenCalledWith(component.valuationDate(), undefined, undefined);
    expect(component.valuation()).toEqual(mockValuation);

    component.onValuationDateChange(new Date(2026, 10, 1));
    expect(mockInventoryApi.getValuationAtDate).toHaveBeenLastCalledWith('2026-11-01', undefined, undefined);

    component.captureSnapshot('prod-1', 'wh-1');
    expect(mockInventoryApi.captureValuationSnapshot).toHaveBeenCalledWith('prod-1', 'wh-1');
  });

  it('filters products on search in catalog tab', async () => {
    fixture.detectChanges();
    await settle();
    component.onTabChange(5);
    const event = { target: { value: 'Widget' } } as unknown as Event;
    component.onSearch(event);
    await vi.waitFor(() => expect(mockInventoryApi.getProducts).toHaveBeenCalledWith({ page: 1, per_page: 10, search: 'Widget' }), { timeout: 3000 });

    expect(component.searchTerm()).toBe('Widget');
    expect(component.productsGrid.pageIndex()).toBe(1);
    expect(mockInventoryApi.getProducts).toHaveBeenCalledWith({
      page: 1,
      per_page: 10,
      search: 'Widget',
    });
  });

  it('submits create product successfully', () => {
    fixture.detectChanges();
    component.openCreateModal();
    component.productForm.patchValue({
      sku: 'SKU-002',
      name: 'Widget B',
      unit_measure: 'Pz',
      cost_price: 12,
      sale_price: 25.5,
      tax_rate: 22,
    });

    component.submitCreateProduct();

    expect(mockInventoryApi.createProduct).toHaveBeenCalledWith({
      sku: 'SKU-002',
      name: 'Widget B',
      unit_measure: 'Pz',
      cost_price: 12,
      sale_price: 25.5,
      tax_rate: 22,
      hs_code: null,
      customs_taric_code_id: null,
      taric_code: null,
      country_of_origin: null,
      origin_type: null,
      made_in_label: null,
      preferential_agreement_id: null,
      eur1_required: false,
      origin_rule_notes: null,
      swiss_hs_code: null,
      supplementary_unit: null,
      customs_duty_rate: null,
      net_weight_kg: null,
      gross_weight_kg: null,
      packages_count: null,
      preferential_origin_eligible: false,
    });
    expect(mockMessage.success).toHaveBeenCalledWith('inventory.messages.created');
    expect(component.createModalVisible()).toBe(false);
  });

  it('sends the customs and origin fields of the product', () => {
    fixture.detectChanges();
    component.openCreateModal();
    component.productForm.patchValue({
      sku: 'SKU-003',
      name: 'Watch',
      cost_price: 100,
      sale_price: 300,
      customs: {
        taric_code: '9101.1100',
        customs_taric_code_id: 'tc-1',
        country_of_origin: 'ch',
        origin_type: 'preferential',
        made_in_label: '',
        preferential_agreement_id: 'fta-1',
        eur1_required: true,
        origin_rule_notes: ' ',
      },
    });

    component.submitCreateProduct();

    expect(mockInventoryApi.createProduct).toHaveBeenCalledWith(
      expect.objectContaining({
        taric_code: '91011100',
        customs_taric_code_id: 'tc-1',
        country_of_origin: 'CH',
        origin_type: 'preferential',
        made_in_label: 'Swiss Made',
        preferential_agreement_id: 'fta-1',
        eur1_required: true,
        origin_rule_notes: null,
      }),
    );
  });

  it('sends the cross-border customs fields of the product and validates the Swiss code', () => {
    fixture.detectChanges();
    component.openCreateModal();
    component.productForm.patchValue({
      sku: 'SKU-004',
      name: 'Cheese',
      customs: {
        swiss_hs_code: '04069000',
        supplementary_unit: ' kg ',
        customs_duty_rate: 12.5,
        net_weight_kg: 1.2,
        gross_weight_kg: 1.5,
        packages_count: 3,
        preferential_origin_eligible: true,
      },
    });

    component.submitCreateProduct();

    expect(mockInventoryApi.createProduct).toHaveBeenCalledWith(
      expect.objectContaining({
        swiss_hs_code: '04069000',
        supplementary_unit: 'kg',
        customs_duty_rate: 12.5,
        net_weight_kg: 1.2,
        gross_weight_kg: 1.5,
        packages_count: 3,
        preferential_origin_eligible: true,
      }),
    );

    mockInventoryApi.createProduct.mockClear();
    component.openCreateModal();
    component.productForm.patchValue({ sku: 'S', name: 'N', customs: { swiss_hs_code: '1234' } });
    expect(component.productForm.controls.customs.controls.swiss_hs_code.invalid).toBe(true);
    component.submitCreateProduct();
    expect(mockInventoryApi.createProduct).not.toHaveBeenCalled();
  });

  it('refuses a customs code that is not 6, 8 or 10 digits', () => {
    fixture.detectChanges();
    component.openCreateModal();
    component.productForm.patchValue({ sku: 'S', name: 'N', customs: { taric_code: '12345' } });

    expect(component.productForm.controls.customs.controls.taric_code.hasError('taricCode')).toBe(true);
    component.submitCreateProduct();

    expect(mockInventoryApi.createProduct).not.toHaveBeenCalled();
  });

  it('updates an existing product from the edit modal', () => {
    fixture.detectChanges();
    component.openEditModal({ ...mockProducts[0], country_of_origin: 'IT', taric_code: '847130' });
    expect(component.productForm.controls.customs.controls.taric_code.value).toBe('847130');

    component.submitCreateProduct();

    expect(mockInventoryApi.updateProduct).toHaveBeenCalledWith(
      mockProducts[0].id,
      expect.objectContaining({ taric_code: '847130', country_of_origin: 'IT', made_in_label: 'Made in Italy' }),
    );
  });

  it('deletes product and reloads list', () => {
    fixture.detectChanges();
    component.deleteProduct(mockProducts[0]);

    expect(mockInventoryApi.deleteProduct).toHaveBeenCalledWith('prod-1');
    expect(mockMessage.success).toHaveBeenCalledWith('inventory.messages.deleted');
  });
  describe('validation', () => {
    beforeEach(() => fixture.detectChanges());

    it('does not call the API when the product form is empty', () => {
      component.productForm.reset({ sku: '', name: '' });

      component.submitCreateProduct();

      expect(mockInventoryApi.createProduct).not.toHaveBeenCalled();
      expect(component.errorTip(component.productForm, 'sku')).toBe('COMMON.VALIDATION.REQUIRED');
    });

    it('does not call the API when the transfer, adjustment or count forms are empty', () => {
      component.transferForm.reset({ quantity: 1 });
      component.submitTransfer();
      component.adjustmentForm.reset({ quantity_delta: 1 });
      component.submitAdjustment();
      component.countForm.reset({ scheduled_date: '' });
      component.submitCount();

      expect(mockInventoryApi.transferStock).not.toHaveBeenCalled();
      expect(mockInventoryApi.createAdjustment).not.toHaveBeenCalled();
      expect(mockInventoryApi.createCount).not.toHaveBeenCalled();
    });

    it('refuses the same source and destination bin, and a zero quantity delta', () => {
      component.transferForm.patchValue({ source_bin_id: 'bin-a', destination_bin_id: 'bin-a' });
      expect(component.transferForm.controls.destination_bin_id.hasError('sameBin')).toBe(true);
      component.transferForm.patchValue({ source_bin_id: 'bin-b' });
      expect(component.transferForm.controls.destination_bin_id.hasError('sameBin')).toBe(false);

      component.adjustmentForm.patchValue({ quantity_delta: 0 });
      expect(component.adjustmentForm.controls.quantity_delta.hasError('notZero')).toBe(true);
    });
  });
});
