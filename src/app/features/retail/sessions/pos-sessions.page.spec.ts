import { provideHttpClient } from '@angular/common/http';
import { provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { of } from 'rxjs';
import { describe, expect, it, vi } from 'vitest';
import { RetailApiService } from '@core';
import { PosSessionsComponent } from './pos-sessions.page';

function setup() {
  const session = { id: 's1', pos_terminal_id: 't1', status: 'open', opened_at: 'now', opening_float: '100.00', total_sales: '0.00', cash_difference: null };
  const api = {
    getPosSessions: vi.fn(() => of({ data: { data: [session] } })),
    getZReports: vi.fn(() => of({ data: [] })),
    getTerminals: vi.fn(() => of({ data: [{ id: 't1', name: 'Front' }] })),
    openSession: vi.fn(() => of({ data: session })),
    closeSession: vi.fn(() => of({ data: { ...session, status: 'closed' } })),
    getCashMovements: vi.fn(() => of({ data: [], summary: { expected_cash: '130.00' } })),
    createCashMovement: vi.fn(() => of({ data: {} })),
    getXReport: vi.fn(() => of({ data: { sales_count: 1, payments_by_method: { cash: '10.00' }, vat_breakdown: [], cash: { expected_cash: '110.00', counted_cash: null, variance: null } } })),
    getZReport: vi.fn(() => of({ data: { number: 'Z-1', totals: { payments_by_method: {}, vat_breakdown: [], cash: {} } } })),
  };

  TestBed.configureTestingModule({ providers: [provideHttpClient(), provideHttpClientTesting(), { provide: RetailApiService, useValue: api }] });
  const fixture = TestBed.createComponent(PosSessionsComponent);
  fixture.detectChanges();

  return { api, component: fixture.componentInstance, session };
}

describe('PosSessionsComponent', () => {
  it('opens a session with the opening float', () => {
    const { api, component } = setup();

    component.newTerminal.set('t1');
    component.newFloat.set(100);
    component.open();

    expect(api.openSession).toHaveBeenCalledWith('t1', 100);
    expect(component.openModal()).toBe(false);
  });

  it('records a cash movement and refreshes the expected cash', () => {
    const { api, component, session } = setup();

    component.openMovement(session as never);
    component.movementType.set('pay_out');
    component.movementAmount.set(20);
    component.movementReason.set('Supplier');
    component.saveMovement();

    expect(api.createCashMovement).toHaveBeenCalledWith('s1', { type: 'pay_out', amount: 20, reason: 'Supplier' });
    expect(component.drawer()?.expected_cash).toBe('130.00');
  });

  it('closes with the counted cash from the denominations and shows the Z closure', () => {
    const { api, component, session } = setup();

    component.openClose(session as never);
    component.setCount(50, 2);
    component.setCount(10, 3);
    component.setCount(0.5, 1);

    expect(component.counted()).toBe(130.5);
    expect(component.variance()).toBe(0.5);

    component.close();

    expect(api.closeSession).toHaveBeenCalledWith('s1', 130.5);
    expect(api.getZReport).toHaveBeenCalledWith('s1');
    expect(component.closing()).toBeNull();
    expect(component.reportTitle()).toBe('Z-1');
  });

  it('shows the X reading without closing', () => {
    const { api, component, session } = setup();

    component.showX(session as never);

    expect(api.getXReport).toHaveBeenCalledWith('s1');
    expect(component.reportView()?.sales_count).toBe(1);
    expect(component.paymentRows(component.reportView()!)).toEqual([['cash', '10.00']]);
  });
});
