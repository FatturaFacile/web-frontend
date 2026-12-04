import { TestBed } from '@angular/core/testing';
import { Router } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';
import { GoodsReceivingApiService } from '@data-access/goods-receiving/goods-receiving-api.service';
import { NzMessageService } from 'ng-zorro-antd/message';
import { of, throwError } from 'rxjs';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { messageSpy, problemError, screenProviders } from '../../../testing/supplier-portal';
import { poLine, poResult, receipt } from './goods-receiving.testing';
import { newTrackingDraft } from './goods-receiving-workbench.util';
import { GrWorkbenchPageComponent } from './gr-workbench.page';

describe('GrWorkbenchPageComponent', () => {
  const api = {
    warehouses: vi.fn(),
    locations: vi.fn(),
    poLookup: vi.fn(),
    get: vi.fn(),
    create: vi.fn(),
    update: vi.fn(),
    post: vi.fn(),
  };
  const message = messageSpy();

  async function open(url = '/new'): Promise<{ root: HTMLElement; component: GrWorkbenchPageComponent; detect: () => Promise<void> }> {
    const harness = await RouterTestingHarness.create();
    const component = await harness.navigateByUrl(url, GrWorkbenchPageComponent);
    const detect = async (): Promise<void> => {
      harness.detectChanges();
      await harness.fixture.whenStable();
      harness.detectChanges();
    };
    await detect();
    return { root: harness.routeNativeElement as HTMLElement, component, detect };
  }

  /** Types a code the way a scanner does: one key every few milliseconds. */
  function scanKeys(component: GrWorkbenchPageComponent, code: string, step = 5): void {
    [...code].forEach((key, index) => component.onScanKey({ key, timeStamp: index * step } as KeyboardEvent));
  }

  beforeEach(() => {
    vi.clearAllMocks();
    api.warehouses.mockReturnValue(of([{ id: 'w1', code: 'W1', name: 'Main' }, { id: 'w2', code: 'W2', name: 'Second' }]));
    api.locations.mockReturnValue(of([{ id: 'loc-1', code: 'A-01', path: 'A/01', zone_type: 'storage', is_quarantine: false }]));
    api.poLookup.mockReturnValue(of([poResult()]));
    api.create.mockReturnValue(of(receipt({ id: 'r-9' })));
    api.update.mockReturnValue(of(receipt({ id: 'r-1' })));
    api.post.mockReturnValue(of(receipt({ id: 'r-9', status: 'posted' })));
    TestBed.configureTestingModule({
      providers: [
        ...screenProviders(message, [
          { path: 'new', component: GrWorkbenchPageComponent },
          { path: ':id/edit', component: GrWorkbenchPageComponent },
        ]),
        { provide: GoodsReceivingApiService, useValue: api },
        { provide: NzMessageService, useValue: message },
      ],
    });
  });

  it('looks a typed order number up and fills supplier and lines', async () => {
    const { root, component, detect } = await open();

    component.scanControl.setValue('PO-2026-0001');
    component.scan();
    await detect();

    expect(api.poLookup).toHaveBeenCalledWith({ q: 'PO-2026-0001' });
    expect(root.querySelector('[data-testid="order-summary"]')?.textContent).toContain('Alfa Srl');
    expect(root.querySelectorAll('[data-testid="line-row"]')).toHaveLength(1);
  });

  it('sends a fast burst of keys as a barcode, and falls back to a text search when it matches nothing', async () => {
    api.poLookup.mockReturnValueOnce(of([])).mockReturnValueOnce(of([poResult()]));
    const { component, detect } = await open();

    scanKeys(component, 'PO20260001');
    component.scanControl.setValue('PO20260001');
    component.scan();
    await detect();

    expect(api.poLookup).toHaveBeenNthCalledWith(1, { barcode: 'PO20260001' });
    expect(api.poLookup).toHaveBeenNthCalledWith(2, { q: 'PO20260001' });
    expect(component.order()?.number).toBe('PO-2026-0001');
  });

  it('warns when no open order matches', async () => {
    api.poLookup.mockReturnValue(of([]));
    const { component } = await open();

    component.scanControl.setValue('nope');
    component.scan();

    expect(message.warning).toHaveBeenCalled();
    expect(component.order()).toBeNull();
  });

  it('lets the user choose between several matching orders', async () => {
    api.poLookup.mockReturnValue(of([poResult(), poResult({ purchase_order_id: 'po-2', po_number: 'PO-2026-0002' })]));
    const { root, component, detect } = await open();

    component.scanControl.setValue('Alfa');
    component.scan();
    await detect();

    expect(component.order()).toBeNull();
    expect(root.querySelectorAll('[data-testid="po-match"]')).toHaveLength(2);

    component.selectOrder(component.matches()[1]);
    await detect();
    expect(component.order()?.id).toBe('po-2');
    expect(component.matches()).toHaveLength(0);
  });

  it('receives all the remaining quantity of a line with one click', async () => {
    const { component } = await open();
    component.scanControl.setValue('PO-2026-0001');
    component.scan();

    component.receiveRemaining('pol-1');

    expect(component.lines()[0].receivedQuantity).toBe(100);
  });

  it('shows the live tolerance badge in the colour of the status', async () => {
    const { root, component, detect } = await open();
    component.scanControl.setValue('PO-2026-0001');
    component.scan();

    component.patchLine('pol-1', { receivedQuantity: 100 });
    await detect();
    expect(root.querySelector('[data-testid="tolerance-badge"]')?.getAttribute('data-severity')).toBe('green');

    component.patchLine('pol-1', { receivedQuantity: 120 });
    await detect();
    expect(root.querySelector('[data-testid="tolerance-badge"]')?.getAttribute('data-severity')).toBe('red');

    component.patchLine('pol-1', { receivedQuantity: 80, isFinalDelivery: true });
    await detect();
    expect(root.querySelector('[data-testid="tolerance-badge"]')?.getAttribute('data-severity')).toBe('red');

    component.patchLine('pol-1', { receivedQuantity: 90, isFinalDelivery: true });
    await detect();
    expect(root.querySelector('[data-testid="tolerance-badge"]')?.getAttribute('data-severity')).toBe('green');
  });

  it('shows the quality control icon of a line that needs it', async () => {
    api.poLookup.mockReturnValue(of([poResult({ lines: [poLine({ requires_quality_control: true })] })]));
    const { root, component, detect } = await open();
    component.scanControl.setValue('PO-2026-0001');
    component.scan();
    await detect();

    expect(root.querySelector('[data-testid="qc-icon"]')).not.toBeNull();
  });

  it('does not enable the save while the receipt is incomplete', async () => {
    const { component, detect } = await open();
    component.scanControl.setValue('PO-2026-0001');
    component.scan();
    await detect();

    expect(component.canSave()).toBe(false);
    expect(component.issues().map((issue) => issue.key)).toEqual(['GR.VALIDATION.warehouseRequired', 'GR.VALIDATION.noLines']);

    component.form.patchValue({ warehouseId: 'w1' });
    component.receiveRemaining('pol-1');
    expect(component.canSave()).toBe(true);

    component.form.patchValue({ packageCondition: 'wet' });
    expect(component.issues().map((issue) => issue.key)).toEqual(['GR.VALIDATION.packageNotesRequired']);
    component.form.patchValue({ packageConditionNotes: 'Soaked cartons' });
    expect(component.canSave()).toBe(true);
  });

  it('keeps the lot row of a lot item in step with the accepted quantity', async () => {
    api.poLookup.mockReturnValue(
      of([poResult({ lines: [poLine({ tracking_requirements: { lot_required: true, serial_required: false, expiry_required: false } })] })]),
    );
    const { component } = await open();
    component.scanControl.setValue('PO-2026-0001');
    component.scan();
    component.patchLine('pol-1', { trackingRows: [newTrackingDraft({ lotNumber: 'L1', quantity: 0 })] });

    component.patchLine('pol-1', { receivedQuantity: 40, rejectedQuantity: 5 });

    expect(component.lines()[0].trackingRows[0].quantity).toBe(35);
  });

  it('saves a draft with the payload of the contract and opens its detail', async () => {
    const { component } = await open();
    const navigate = vi.spyOn(TestBed.inject(Router), 'navigate').mockResolvedValue(true);
    component.scanControl.setValue('PO-2026-0001');
    component.scan();
    component.form.patchValue({ warehouseId: 'w1', supplierDdtNumber: 'DDT-9', packageCount: 3 });
    component.patchLine('pol-1', { receivedQuantity: 60, rejectedQuantity: 10, destinationLocationId: 'loc-1' });

    component.save(false);

    expect(api.create).toHaveBeenCalledTimes(1);
    expect(api.create).toHaveBeenCalledWith(
      expect.objectContaining({
        purchase_order_id: 'po-1',
        warehouse_id: 'w1',
        supplier_ddt_number: 'DDT-9',
        package_count: 3,
        package_condition: 'intact',
        lines: [
          {
            purchase_order_line_id: 'pol-1',
            received_quantity: 60,
            rejected_quantity: 10,
            is_final_delivery: false,
            destination_location_id: 'loc-1',
            notes: null,
            tracking: [],
          },
        ],
      }),
    );
    expect(api.post).not.toHaveBeenCalled();
    expect(message.success).toHaveBeenCalled();
    expect(navigate).toHaveBeenCalledWith(['/procurement/goods-receiving', 'r-9']);
  });

  it('saves and posts, and tells the user when the receipt waits for the buyer', async () => {
    api.post.mockReturnValue(of(receipt({ id: 'r-9', status: 'pending_tolerance_approval' })));
    const { component } = await open();
    const navigate = vi.spyOn(TestBed.inject(Router), 'navigate').mockResolvedValue(true);
    component.scanControl.setValue('PO-2026-0001');
    component.scan();
    component.form.patchValue({ warehouseId: 'w1' });
    component.patchLine('pol-1', { receivedQuantity: 120 });

    component.save(true);

    expect(api.create).toHaveBeenCalled();
    expect(api.post).toHaveBeenCalledWith('r-9');
    expect(message.warning).toHaveBeenCalled();
    expect(navigate).toHaveBeenCalledWith(['/procurement/goods-receiving', 'r-9']);
  });

  it('updates the draft instead of creating another one when a post failed and the user retries', async () => {
    api.post.mockReturnValueOnce(throwError(() => problemError(422, { code: 'receipt_has_no_lines' }))).mockReturnValueOnce(of(receipt({ id: 'r-9', status: 'posted' })));
    api.update.mockReturnValue(of(receipt({ id: 'r-9' })));
    const { component, root, detect } = await open();
    vi.spyOn(TestBed.inject(Router), 'navigate').mockResolvedValue(true);
    component.scanControl.setValue('PO-2026-0001');
    component.scan();
    component.form.patchValue({ warehouseId: 'w1' });
    component.receiveRemaining('pol-1');

    component.save(true);
    await detect();
    expect(component.receiptId()).toBe('r-9');
    expect(root.querySelector('[data-testid="problem-alert"]')).not.toBeNull();

    component.save(true);
    expect(api.create).toHaveBeenCalledTimes(1);
    expect(api.update).toHaveBeenCalledWith('r-9', expect.any(Object));
  });

  it('opens a saved draft with its quantities and the lines left empty', async () => {
    api.get.mockReturnValue(of(receipt()));
    api.poLookup.mockReturnValue(of([poResult({ lines: [poLine(), poLine({ purchase_order_line_id: 'pol-2', line_number: 2, sku: 'SKU-2' })] })]));
    const { component } = await open('/r-1/edit');

    expect(component.receiptId()).toBe('r-1');
    expect(component.lines().map((line) => [line.purchaseOrderLineId, line.receivedQuantity])).toEqual([
      ['pol-1', 100],
      ['pol-2', 0],
    ]);
    expect(component.form.controls.warehouseId.value).toBe('w1');
  });

  it('sends a receipt that is no longer a draft to its detail page', async () => {
    api.get.mockReturnValue(of(receipt({ status: 'posted' })));
    api.poLookup.mockReturnValue(of([]));
    const router = TestBed.inject(Router);
    const navigate = vi.spyOn(router, 'navigate').mockResolvedValue(true);

    await open('/r-1/edit');

    expect(navigate).toHaveBeenCalledWith(['/procurement/goods-receiving', 'r-1']);
  });
});
