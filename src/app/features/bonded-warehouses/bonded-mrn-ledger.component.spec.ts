import { HttpErrorResponse, provideHttpClient } from '@angular/common/http';
import { provideHttpClientTesting } from '@angular/common/http/testing';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import {
  BondedWarehousesApiService,
  InventoryApiService,
  PermissionsService,
  ProductCatalogApiService,
} from '@core';
import { of, throwError } from 'rxjs';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { BondedMrnLedgerComponent } from './bonded-mrn-ledger.component';

const envelope = <T>(data: T) => of({ success: true, message: '', data });

const refused = () =>
  throwError(() => new HttpErrorResponse({ status: 422, error: { code: 'refused' } }));

const settle = async (fixture: ComponentFixture<unknown>): Promise<void> => {
  for (let round = 0; round < 2; round++) {
    await new Promise<void>((resolve) => setTimeout(resolve, 0));
    fixture.detectChanges();
  }
};

const MRN = '26ITABCDEFGH123456';

const lot = {
  id: 'l1',
  mrn_number: MRN,
  mrn_item_number: 1,
  authorization_code: 'AUT-1',
  entry_date: '2026-02-01',
  taric_hs_code: '84713000',
  country_of_origin: 'CN',
  preferential_origin: true,
  remaining_quantity: '5',
  initial_quantity: '10',
  unit_of_measure: 'EA',
  remaining_net_weight_kg: '50',
  initial_net_weight_kg: '100',
  suspended_duty_amount: '10',
  suspended_vat_amount: '20',
  cgu_engaged_amount: '30',
  currency: null,
  status: 'Open',
  discharges: [
    {
      id: 'm1',
      discharge_date: '2026-03-01',
      usual_handling_code: 'code',
      discharge_mrn_number: MRN,
      discharged_quantity: '5',
      cgu_released_amount: '15',
    },
  ],
};

const plan = {
  summary: {
    total_quantity: 5,
    total_customs_value: 100,
    total_duty_due: 10,
    total_vat_due: 22,
    total_duty_extinguished: 0,
    total_vat_extinguished: 0,
    currency: 'EUR',
  },
  lines: [
    {
      mrn_lot_id: 'l1',
      mrn_number: MRN,
      mrn_item_number: 1,
      taric_hs_code: '84713000',
      quantity: 5,
      net_weight_kg: 50,
      released_customs_value: 100,
      duty_amount: 10,
      vat_amount: 22,
      cgu_release_amount: 32,
    },
  ],
};

describe('BondedMrnLedgerComponent', () => {
  const createApi = () => ({
    listAuthorizations: vi.fn(() =>
      envelope([
        { id: 'a1', code: 'AUT-1', regime_type: 'CustomsWarehouse_Private' },
        { id: 'a2', code: 'IVA', regime_type: 'VatDepot_Art50Bis' },
      ]),
    ),
    listMrnLots: vi.fn(() => envelope([lot])),
    getMrnLot: vi.fn(() => envelope(lot)),
    registerInboundMrn: vi.fn(() => envelope(lot)),
    simulateDischarge: vi.fn(() => envelope(plan)),
    executeDischarge: vi.fn(() => envelope(plan)),
    exportDataset: vi.fn(() => of(new Blob(['data']))),
  });

  let api: ReturnType<typeof createApi>;
  let fixture: ComponentFixture<BondedMrnLedgerComponent>;
  let component: BondedMrnLedgerComponent;

  beforeEach(async () => {
    api = createApi();
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        provideRouter([]),
        { provide: BondedWarehousesApiService, useValue: api },
        { provide: InventoryApiService, useValue: { getWarehouses: () => envelope([]) } },
        { provide: ProductCatalogApiService, useValue: { listProducts: () => envelope([]) } },
        { provide: PermissionsService, useValue: { canWrite: () => true, canRead: () => true } },
      ],
    });
    fixture = TestBed.createComponent(BondedMrnLedgerComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
    await settle(fixture);
  });

  afterEach(() => vi.restoreAllMocks());

  it('lists the lots and opens the movements of one', async () => {
    expect(fixture.nativeElement.textContent).toContain(MRN);
    expect(component['customsAuthorizations']().map((item) => item.id)).toEqual(['a1']);

    await component['openDetail'](lot as never);
    await settle(fixture);

    expect(component['store'].detail()?.id).toBe('l1');
  });

  it('filters, pages and exports the ledger', async () => {
    const click = vi
      .spyOn(HTMLAnchorElement.prototype, 'click')
      .mockImplementation(() => undefined);
    component['mrn'] = ' 26it ';
    component['origin'] = 'cn';
    component['hasBalance'] = true;

    component['page'](3);
    await settle(fixture);
    expect(api.listMrnLots).toHaveBeenLastCalledWith(
      expect.objectContaining({ mrn: '26IT', origin: 'CN', has_balance: true, page: 3 }),
    );

    await component['exportFile']('csv');
    expect(click).toHaveBeenCalledTimes(1);
    expect(component['formError']()).toBeNull();
    api.exportDataset.mockReturnValueOnce(refused());
    await component['exportFile']('pdf');
    expect(component['formError']()).not.toBeNull();
  });

  it('registers an inbound MRN for the chosen product', async () => {
    component['openInbound']();
    await component['submitInbound']();
    expect(api.registerInboundMrn).not.toHaveBeenCalled();

    component['inboundProduct'].set('pr1');
    component['inboundForm'].patchValue({
      authorization_id: 'a1',
      mrn_number: ' 26it abcdefgh123456 ',
      taric_hs_code: '84713000',
      country_of_origin: 'cn',
      preferential_origin: true,
      preferential_agreement_code: 'EUR.1',
      initial_quantity: 10,
      initial_net_weight_kg: 100,
    });
    await settle(fixture);
    await component['submitInbound']();

    expect(api.registerInboundMrn).toHaveBeenCalledWith(
      expect.objectContaining({
        mrn_number: MRN,
        country_of_origin: 'CN',
        preferential_agreement_code: 'EUR.1',
        initial_gross_weight_kg: 100,
      }),
    );
    expect(component['inboundOpen']()).toBe(false);
    expect(component['notice']()).toBe('bondedWarehouses.message.inboundRegistered');
  });

  it('simulates and executes a first-in first-out discharge', async () => {
    component['openDischarge']();
    expect(component['canSubmitDischarge']()).toBe(false);
    component['dischargeForm'].patchValue({
      authorization_id: 'a1',
      quantity: 5,
      discharge_mrn_number: '26it abcdefgh123456',
    });
    component['dischargeProduct'].set('pr1');
    await settle(fixture);
    expect(component['openLots']().length).toBe(1);
    expect(component['canSubmitDischarge']()).toBe(true);

    await component['simulate']();
    await settle(fixture);
    expect(api.simulateDischarge).toHaveBeenCalledWith(
      expect.objectContaining({
        product_id: 'pr1',
        quantity: 5,
        allocations: [],
        discharge_mrn_number: MRN,
      }),
    );
    await component['execute']();
    expect(component['notice']()).toBe('bondedWarehouses.message.dischargeExecuted');

    api.executeDischarge.mockReturnValueOnce(refused());
    await component['execute']();
    expect(component['formError']()).not.toBeNull();
    component['closeDischarge']();
    expect(component['store'].plan()).toBeNull();
  });

  it('allocates specific lots for a usual handling', async () => {
    component['openDischarge']();
    component['dischargeForm'].patchValue({
      authorization_id: 'a1',
      discharge_type: 'UsualHandling_Annex71_03',
      allocation_method: 'Specific_MRN',
    });
    await settle(fixture);
    expect(component['canSubmitDischarge']()).toBe(false);

    component['dischargeForm'].patchValue({
      usual_handling_code: component['usualHandlings'][0],
      usual_handling_notes: 'Relabelled',
    });
    component['addAllocation']();
    component['allocations'].at(0).patchValue({ mrn_lot_id: 'l1', quantity: 2 });
    await settle(fixture);
    expect(component['canSubmitDischarge']()).toBe(true);
    await component['simulate']();

    expect(api.simulateDischarge).toHaveBeenCalledWith(
      expect.objectContaining({
        product_id: null,
        quantity: null,
        allocations: [{ mrn_lot_id: 'l1', quantity: 2 }],
        discharge_mrn_number: null,
        usual_handling_notes: 'Relabelled',
      }),
    );
    component['removeAllocation'](1);
    component['removeAllocation'](0);
    expect(component['allocations'].length).toBe(1);

    component['dischargeForm'].controls.authorization_id.setValue('');
    await settle(fixture);
    expect(component['openLots']()).toEqual([]);
  });
});
