import { TestBed } from '@angular/core/testing';
import { of, throwError } from 'rxjs';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { InventoryPeriodClosing, InventoryPeriodClosingApiService, InventoryValuationApiService } from '@core';
import { httpError, inventoryTestProviders } from '../shared/inventory-valuation.testing';
import { PeriodClosingComponent } from './period-closing.component';

const CLOSING: InventoryPeriodClosing = {
  id: 'c-1',
  warehouse_id: 'w-1',
  warehouse: { id: 'w-1', code: 'WH1', name: 'Chiasso' },
  period: '2026-11',
  period_start: '2026-11-01',
  period_end: '2026-11-30',
  status: 'closed',
  accounting_standard: 'kmu',
  version: 1,
  items_count: 2,
  total_quantity: '10.0000',
  total_valuation: '50.00',
  ledger: { inventory_balance: '0.00', adjustment: '50.00', journal_entry_id: 'j-1' },
  closed_by: null,
  closed_at: '2026-12-01T02:30:00Z',
  reopened_by: null,
  reopened_at: null,
  reopen_reason: null,
  lines: null,
};

describe('PeriodClosingComponent', () => {
  let closings: Record<string, ReturnType<typeof vi.fn>>;

  beforeEach(() => {
    vi.useFakeTimers();
    closings = {
      list: vi.fn(() => of({ success: true, message: '', data: [CLOSING], meta: { total: 1 } })),
      get: vi.fn(() => of({ ...CLOSING, lines: [{ stock_item_id: 'i-1', sku: 'SKU-1', name: 'Vite', valuation_method: 'fifo', quantity_on_hand: '10.0000', unit_cost: '5.0000', total_valuation: '50.00' }] })),
      close: vi.fn(() => of([CLOSING])),
      reopen: vi.fn(() => of({ ...CLOSING, status: 'reopened' })),
    };
    TestBed.configureTestingModule({
      imports: [PeriodClosingComponent],
      providers: [
        ...inventoryTestProviders(),
        { provide: InventoryPeriodClosingApiService, useValue: closings },
        { provide: InventoryValuationApiService, useValue: { listWarehouses: vi.fn(() => of([{ id: 'w-1', name: 'Chiasso' }])) } },
      ],
    });
  });

  afterEach(() => vi.useRealTimers());

  function render() {
    const fixture = TestBed.createComponent(PeriodClosingComponent);
    fixture.detectChanges();
    vi.advanceTimersByTime(1);
    fixture.detectChanges();
    return fixture;
  }

  it('lists the closings with status, standard and ledger adjustment', () => {
    const rows = (render().nativeElement as HTMLElement).querySelectorAll('tbody tr');

    expect(rows.length).toBe(1);
    expect(rows[0].textContent).toContain('2026-11');
    expect(rows[0].textContent).toContain('INVENTORY.PERIOD_CLOSING.STATUS_CLOSED');
    expect(rows[0].textContent).toContain('INVENTORY.PERIOD_CLOSING.STANDARD_KMU');
    expect(rows[0].textContent).toContain('50.00');
  });

  it('closes the picked month, optionally for one warehouse, and reloads the list', () => {
    const fixture = render();
    const component = fixture.componentInstance;

    component.closeMonth.set(new Date(2026, 10, 15));
    component.closeWarehouseId.set('w-1');
    expect(component.closePeriod()).toBe('2026-11');
    component.closePeriodNow();
    fixture.detectChanges();
    vi.advanceTimersByTime(400);

    expect(closings['close']).toHaveBeenCalledWith({ period: '2026-11', warehouse_id: 'w-1' });
    expect(closings['list'].mock.calls.length).toBeGreaterThan(1);
  });

  it('shows the server message when the close is refused', () => {
    closings['close'] = vi.fn(() => throwError(() => httpError(422, { message: 'Period 2026-12 has not ended yet and cannot be closed.' })));
    const fixture = render();
    const component = fixture.componentInstance;

    component.closeMonth.set(new Date(2026, 11, 1));
    component.closePeriodNow();

    expect(component.closeError()).toContain('has not ended');
  });

  it('does not close without a month', () => {
    const component = render().componentInstance;

    component.closePeriodNow();

    expect(closings['close']).not.toHaveBeenCalled();
  });

  it('reopens only with a reason of at least five characters', () => {
    const component = render().componentInstance;

    component.startReopen(CLOSING);
    component.reopenReason.set('abc');
    component.confirmReopen();
    expect(closings['reopen']).not.toHaveBeenCalled();

    component.reopenReason.set(' Late supplier invoice ');
    component.confirmReopen();
    expect(closings['reopen']).toHaveBeenCalledWith('c-1', 'Late supplier invoice');
    expect(component.reopenTarget()).toBeNull();
  });

  it('keeps the reopen form and shows the reason when the API refuses', () => {
    closings['reopen'] = vi.fn(() => throwError(() => httpError(422, { message: 'Period 2026-12 of the same warehouse is closed after 2026-11: reopen it first.' })));
    const component = render().componentInstance;

    component.startReopen(CLOSING);
    component.reopenReason.set('Correct the older month');
    component.confirmReopen();

    expect(component.reopenTarget()).not.toBeNull();
    expect(component.reopenError()).toContain('reopen it first');
  });

  it('loads the valuation lines of a closing', () => {
    const component = render().componentInstance;

    component.showLines(CLOSING);

    expect(closings['get']).toHaveBeenCalledWith('c-1');
    expect(component.detail()?.lines?.[0].sku).toBe('SKU-1');
    component.closeLines();
    expect(component.detail()).toBeNull();
  });

  it('hides the close and reopen actions when the list is forbidden', () => {
    closings['list'] = vi.fn(() => throwError(() => httpError(403)));
    const fixture = render();

    expect((fixture.nativeElement as HTMLElement).textContent).not.toContain('INVENTORY.PERIOD_CLOSING.CLOSE_ACTION');
  });
});
