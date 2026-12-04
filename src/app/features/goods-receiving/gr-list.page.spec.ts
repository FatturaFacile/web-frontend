import { TestBed } from '@angular/core/testing';
import { Router } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';
import { GoodsReceivingApiService } from '@data-access/goods-receiving/goods-receiving-api.service';
import { NzMessageService } from 'ng-zorro-antd/message';
import { of, throwError } from 'rxjs';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { bodyRows, messageSpy, pageOf, problemError, screenProviders } from '../../../testing/supplier-portal';
import { NO_ABILITIES, receipt } from './goods-receiving.testing';
import { GrListPageComponent } from './gr-list.page';

describe('GrListPageComponent', () => {
  const api = { list: vi.fn(), warehouses: vi.fn(), suppliers: vi.fn(), post: vi.fn(), voucherPdf: vi.fn() };
  const message = messageSpy();

  async function open(url = '/receipts'): Promise<{ root: HTMLElement; component: GrListPageComponent; detect: () => Promise<void> }> {
    const harness = await RouterTestingHarness.create();
    const component = await harness.navigateByUrl(url, GrListPageComponent);
    const detect = async (): Promise<void> => {
      harness.detectChanges();
      await harness.fixture.whenStable();
      harness.detectChanges();
    };
    await detect();
    return { root: harness.routeNativeElement as HTMLElement, component, detect };
  }

  const action = (row: HTMLElement, name: string): HTMLElement | null => row.querySelector(`[data-testid="action-${name}"]`);

  beforeEach(() => {
    vi.clearAllMocks();
    api.list.mockReturnValue(of(pageOf([receipt()])));
    api.warehouses.mockReturnValue(of([{ id: 'w1', code: 'W1', name: 'Main' }]));
    api.suppliers.mockReturnValue(of([{ id: 'sup-1', code: 'ALFA', name: 'Alfa Srl' }]));
    api.post.mockReturnValue(of(receipt({ status: 'posted' })));
    api.voucherPdf.mockReturnValue(of(new Blob(['%PDF'], { type: 'application/pdf' })));
    TestBed.configureTestingModule({
      providers: [
        ...screenProviders(message, [{ path: 'receipts', component: GrListPageComponent }]),
        { provide: GoodsReceivingApiService, useValue: api },
        { provide: NzMessageService, useValue: message },
      ],
    });
  });

  it('lists the receipts with their status tag', async () => {
    const { root } = await open();

    const [row] = bodyRows(root);
    expect(row.textContent).toContain('GR-2026-0001');
    expect(row.textContent).toContain('PO-2026-0001');
    expect(row.textContent).toContain('Alfa Srl');
    expect(row.querySelector('[data-testid="status-tag"]')?.textContent).toContain('GR.STATUS.draft');
    expect(api.list).toHaveBeenCalledWith(expect.objectContaining({ page: 1, per_page: 25 }));
  });

  it('shows the empty state without receipts', async () => {
    api.list.mockReturnValue(of(pageOf([])));
    const { root } = await open();

    expect(root.textContent).toContain('GR.LIST.EMPTY');
  });

  it('turns the filters into the API query and into query params', async () => {
    const { component } = await open();
    const navigate = vi.spyOn(TestBed.inject(Router), 'navigate').mockResolvedValue(true);

    component.filters.patchValue({
      receiptNumber: ' GR-1 ',
      poNumber: 'PO-7',
      ddtNumber: 'DDT-3',
      supplierId: 'sup-1',
      warehouseId: 'w1',
      arrival: [new Date(2026, 11, 1), new Date(2026, 11, 31)],
      status: 'pending_tolerance_approval',
      packageCondition: 'damaged',
    });
    component.load(2);

    const expected = {
      receipt_number: 'GR-1',
      po_number: 'PO-7',
      supplier_ddt_number: 'DDT-3',
      supplier_id: 'sup-1',
      warehouse_id: 'w1',
      status: 'pending_tolerance_approval',
      package_condition: 'damaged',
      arrival_from: '2026-12-01',
      arrival_to: '2026-12-31',
      page: 2,
      per_page: 25,
    };
    expect(api.list).toHaveBeenLastCalledWith(expected);
    const { per_page: _perPage, ...queryParams } = expected;
    expect(navigate).toHaveBeenLastCalledWith([], expect.objectContaining({ queryParams, replaceUrl: true }));
  });

  it('restores the filters from the query string', async () => {
    const { component } = await open('/receipts?po_number=PO-7&status=posted&arrival_from=2026-12-01&arrival_to=2026-12-31&page=3');

    expect(component.filters.controls.poNumber.value).toBe('PO-7');
    expect(component.filters.controls.status.value).toBe('posted');
    expect(api.list).toHaveBeenLastCalledWith(
      expect.objectContaining({ po_number: 'PO-7', status: 'posted', arrival_from: '2026-12-01', arrival_to: '2026-12-31', page: 3 }),
    );
  });

  it('resets the filters', async () => {
    const { component } = await open();
    component.filters.patchValue({ poNumber: 'PO-7', status: 'posted' });

    component.reset();

    expect(component.filters.controls.poNumber.value).toBe('');
    expect(component.filters.controls.status.value).toBeNull();
    expect(api.list).toHaveBeenLastCalledWith(expect.objectContaining({ page: 1, po_number: '' }));
  });

  it('offers every action to a draft the user may update, post and download', async () => {
    const { root } = await open();

    const [row] = bodyRows(root);
    expect(action(row, 'view')?.getAttribute('href')).toBe('/procurement/goods-receiving/r-1');
    expect(action(row, 'edit')?.getAttribute('href')).toBe('/procurement/goods-receiving/r-1/edit');
    expect(action(row, 'post')).not.toBeNull();
    expect(action(row, 'voucher')).not.toBeNull();
    expect(action(row, 'approve')).toBeNull();
  });

  it('offers only the view when the abilities are missing', async () => {
    api.list.mockReturnValue(of(pageOf([receipt({ abilities: NO_ABILITIES })])));
    const { root } = await open();

    const [row] = bodyRows(root);
    expect(action(row, 'view')).not.toBeNull();
    expect(action(row, 'edit')).toBeNull();
    expect(action(row, 'post')).toBeNull();
    expect(action(row, 'voucher')).toBeNull();
    expect(action(row, 'approve')).toBeNull();
  });

  it('offers the approval of a receipt waiting for the buyer, and no edit or post', async () => {
    api.list.mockReturnValue(of(pageOf([receipt({ status: 'pending_tolerance_approval' })])));
    const { root } = await open();

    const [row] = bodyRows(root);
    expect(action(row, 'approve')).not.toBeNull();
    expect(action(row, 'edit')).toBeNull();
    expect(action(row, 'post')).toBeNull();
  });

  it('hides the approval from a user who may not approve', async () => {
    const abilities = { ...receipt().abilities, approve_tolerance: false };
    api.list.mockReturnValue(of(pageOf([receipt({ status: 'pending_tolerance_approval', abilities })])));
    const { root } = await open();

    expect(action(bodyRows(root)[0], 'approve')).toBeNull();
  });

  it('posts a draft, tells the result and reloads the list', async () => {
    const { component } = await open();
    api.list.mockClear();

    component.post(receipt());

    expect(api.post).toHaveBeenCalledWith('r-1');
    expect(message.success).toHaveBeenCalled();
    expect(api.list).toHaveBeenCalledTimes(1);
  });

  it('warns when the post leaves the receipt waiting for the buyer', async () => {
    api.post.mockReturnValue(of(receipt({ status: 'pending_tolerance_approval' })));
    const { component } = await open();

    component.post(receipt());

    expect(message.warning).toHaveBeenCalled();
  });

  it('shows the problem of a failed post', async () => {
    api.post.mockReturnValue(throwError(() => problemError(422, { code: 'receipt_not_draft' })));
    const { component, root, detect } = await open();

    component.post(receipt());
    await detect();

    expect(root.querySelector('[data-testid="problem-alert"]')).not.toBeNull();
  });

  it('downloads the voucher PDF through the authenticated client', async () => {
    const createUrl = vi.fn(() => 'blob:voucher');
    Object.defineProperty(URL, 'createObjectURL', { value: createUrl, configurable: true, writable: true });
    Object.defineProperty(URL, 'revokeObjectURL', { value: vi.fn(), configurable: true, writable: true });
    const click = vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => undefined);
    const { component } = await open();

    component.downloadVoucher(receipt());

    expect(api.voucherPdf).toHaveBeenCalledWith('r-1');
    expect(createUrl).toHaveBeenCalled();
    expect(click).toHaveBeenCalled();
    click.mockRestore();
  });
});
