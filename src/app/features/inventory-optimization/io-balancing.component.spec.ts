import { ANIMATION_MODULE_TYPE, signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { I18nService, IoTransfer } from '@core';
import { IoBalancingComponent } from './io-balancing.component';
import { InventoryOptimizationStore } from './io.store';

function transfer(id: string, overrides: Partial<IoTransfer> = {}): IoTransfer {
  return {
    id,
    stock_item_id: `item-${id}`,
    sku: `SKU-${id}`,
    name: `Item ${id}`,
    source_warehouse_id: 'w1',
    source_warehouse_name: 'Lugano',
    destination_warehouse_id: 'w2',
    destination_warehouse_name: 'Milano',
    suggested_qty: 40,
    source_available_qty: 120,
    source_excess_qty: 60,
    destination_current_qty: 5,
    destination_rop: 30,
    estimated_transfer_cost: 12.5,
    estimated_po_savings: 80,
    status: 'PENDING',
    generated_transfer_order_id: null,
    generated_transfer_number: null,
    rejection_reason: null,
    approved_at: null,
    created_at: '2026-12-01T03:00:00Z',
    ...overrides,
  };
}

function fakeStore() {
  const pending = transfer('1');
  return {
    transfers: signal<IoTransfer[]>([
      pending,
      transfer('2', {
        status: 'APPROVED',
        generated_transfer_number: 'TR-0007',
      }),
      transfer('3', { status: 'REJECTED', rejection_reason: 'Stock reserved' }),
    ]),
    transfersLoading: signal(false),
    transfersMeta: signal({ current_page: 1, last_page: 1, per_page: 25, total: 3 }),
    transferFilters: signal<{ status?: string }>({}),
    selectedTransferIds: signal<string[]>(['1']),
    approvable: signal<IoTransfer[]>([pending]),
    pendingSavings: signal(80),
    busy: signal(false),
    loadTransfers: vi.fn(),
    toggleTransfer: vi.fn(),
    selectAllPending: vi.fn(),
    approveTransfer: vi.fn(),
    rejectTransfer: vi.fn(() => Promise.resolve()),
    bulkApprove: vi.fn(),
  };
}

describe('IoBalancingComponent', () => {
  let store: ReturnType<typeof fakeStore>;
  let fixture: ComponentFixture<IoBalancingComponent>;

  const root = (): HTMLElement => fixture.nativeElement as HTMLElement;
  const button = (test: string): HTMLButtonElement =>
    root().querySelector(`[data-test="${test}"]`) as HTMLButtonElement;

  beforeEach(async () => {
    store = fakeStore();
    await TestBed.configureTestingModule({
      imports: [IoBalancingComponent],
      providers: [
        { provide: ANIMATION_MODULE_TYPE, useValue: 'NoopAnimations' },
        { provide: InventoryOptimizationStore, useValue: store },
        {
          provide: I18nService,
          useValue: {
            translate: vi.fn((key: string) => key),
            instant: vi.fn((key: string) => key),
            currentLanguage: signal('en'),
          },
        },
      ],
    }).compileComponents();
    fixture = TestBed.createComponent(IoBalancingComponent);
    fixture.detectChanges();
    await fixture.whenStable();
    await new Promise((resolve) => setTimeout(resolve, 0));
    fixture.detectChanges();
  });

  it('lists the suggestions with source, destination and status', () => {
    const rows = root().querySelectorAll('tbody tr:not([nz-table-measure-row]):not([nz-table-fixed-row])');

    expect(rows).toHaveLength(3);
    expect(rows[0].textContent).toContain('SKU-1');
    expect(rows[0].textContent).toContain('Lugano');
    expect(rows[0].textContent).toContain('Milano');
    expect(rows[0].textContent).toContain('MEIO.V.status_PENDING');
    expect(rows[1].textContent).toContain('MEIO.UI.balancing.transferOrder');
    expect(rows[2].textContent).toContain('Stock reserved');
  });

  it('offers approve and reject on the pending suggestions only', () => {
    expect(button('approve-1')).not.toBeNull();
    expect(button('reject-1')).not.toBeNull();
    expect(button('approve-2')).toBeNull();
    expect(button('reject-3')).toBeNull();
  });

  it('approves one suggestion and all the selected ones', () => {
    button('approve-1').click();
    button('bulk-approve').click();

    expect(store.approveTransfer).toHaveBeenCalledWith('1');
    expect(store.bulkApprove).toHaveBeenCalledTimes(1);
  });

  it('disables the bulk approval when nothing can be approved', () => {
    store.approvable.set([]);
    fixture.detectChanges();

    expect(button('bulk-approve').disabled).toBe(true);
  });

  it('shows the savings of the pending suggestions', () => {
    expect(root().querySelector('[data-test="total-savings"]')?.textContent).toContain(
      'MEIO.UI.balancing.totalSavings',
    );
  });

  it('rejects with the reason typed in the dialog', async () => {
    button('reject-1').click();
    fixture.detectChanges();
    await fixture.whenStable();
    await new Promise((resolve) => setTimeout(resolve, 0));
    fixture.detectChanges();

    const reason = document.body.querySelector('[data-test="reject-reason"]') as HTMLTextAreaElement;
    expect(reason).not.toBeNull();
    reason.value = 'Customer cancelled';
    reason.dispatchEvent(new Event('input'));

    const page = fixture.componentInstance as unknown as { confirmReject(): Promise<void> };
    await page.confirmReject();

    expect(store.rejectTransfer).toHaveBeenCalledWith('1', 'Customer cancelled');
  });

  it('does nothing when the rejection is confirmed without a selected suggestion', async () => {
    const page = fixture.componentInstance as unknown as { confirmReject(): Promise<void> };
    await page.confirmReject();

    expect(store.rejectTransfer).not.toHaveBeenCalled();
  });
});
