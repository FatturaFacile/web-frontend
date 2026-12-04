import { signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { AdrLoadApiService, CrossDockOrder, TranslateService } from '@core';
import { of, throwError } from 'rxjs';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { WmsCrossDockAdrComponent } from './wms-cross-dock-adr.component';

const translating = {
  instant: (key: string) => key,
  translate: (key: string, params?: Record<string, string | number>) => (params ? `${key} ${JSON.stringify(params)}` : key),
  currentLanguage: signal('en'),
  setLanguage: vi.fn(() => Promise.resolve({})),
};

const order = (id: string, points: number, blocked = false): CrossDockOrder => ({
  id,
  warehouse_id: 'w1',
  number: `CD-${id}`,
  inbound_reference: 'PO-1',
  outbound_reference: 'SO-1',
  status: 'planned',
  match_status: 'unmatched',
  adr: {
    has_dangerous_goods: points > 0,
    total_points: points,
    threshold: 1000,
    requires_full_adr: false,
    blocked,
    violations: [],
    warnings: [],
  },
});

describe('WmsCrossDockAdrComponent', () => {
  let fixture: ComponentFixture<WmsCrossDockAdrComponent>;
  const api = { listCrossDockOrders: vi.fn(), checkCrossDockAdr: vi.fn() };
  const element = (): HTMLElement => fixture.nativeElement as HTMLElement;

  async function create(): Promise<void> {
    fixture = TestBed.createComponent(WmsCrossDockAdrComponent);
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();
  }

  beforeEach(() => {
    vi.resetAllMocks();
    TestBed.configureTestingModule({
      providers: [
        { provide: AdrLoadApiService, useValue: api },
        { provide: TranslateService, useValue: translating },
      ],
    });
  });

  it('lists the orders with their ADR badge', async () => {
    api.listCrossDockOrders.mockReturnValue(of({ data: [order('1', 150), order('2', 0)] }));
    await create();

    expect(element().querySelectorAll('[data-test="order-row"]')).toHaveLength(2);
    expect(element().querySelectorAll('[data-test="adr-badge"]')).toHaveLength(1);
    expect(element().querySelector('[data-test="select-hint"]')).not.toBeNull();
  });

  it('shows the ADR panel of the selected order and re-checks it', async () => {
    api.listCrossDockOrders.mockReturnValue(of({ data: [order('1', 150)] }));
    api.checkCrossDockAdr.mockReturnValue(of({ data: order('1', 300, true) }));
    await create();

    element().querySelector<HTMLElement>('[data-test="order-row"]')?.click();
    fixture.detectChanges();
    expect(element().querySelector('[data-test="adr-points"]')?.textContent).toContain('150');

    element().querySelector<HTMLElement>('[data-test="recheck"]')?.click();
    fixture.detectChanges();

    expect(api.checkCrossDockAdr).toHaveBeenCalledWith('1');
    expect(element().querySelector('[data-test="adr-points"]')?.textContent).toContain('300');
    expect(element().querySelector('[data-test="adr-blocked"]')).not.toBeNull();
  });

  it('shows an error when the orders cannot be loaded', async () => {
    api.listCrossDockOrders.mockReturnValue(throwError(() => new Error('boom')));
    await create();

    expect(element().querySelector('[data-test="error"]')).not.toBeNull();
    expect(element().querySelector('[data-test="empty"]')).not.toBeNull();
  });
});
