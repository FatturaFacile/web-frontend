import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { of, throwError } from 'rxjs';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { I18nService } from '@core/i18n/i18n.service';
import { SupplierOrdersRepository } from '../../data-access/repositories/supplier-orders.repository';
import { OrderSummary } from '../../domain/orders.model';
import { httpError, i18nStub } from '../../testing/supplier-area-fixtures';
import { SupplierOrdersListPageComponent } from './supplier-orders-list.page';

function order(id: string, number: string): OrderSummary {
  return {
    id,
    orderNumber: number,
    status: 'sent',
    date: '2030-01-01',
    expectedDeliveryDate: '2030-02-01',
    currency: 'EUR',
    totalNet: 100,
    totalGross: 122,
  };
}

describe('SupplierOrdersListPageComponent', () => {
  let repository: { orders: ReturnType<typeof vi.fn> };

  async function setup(): Promise<ComponentFixture<SupplierOrdersListPageComponent>> {
    TestBed.configureTestingModule({
      imports: [SupplierOrdersListPageComponent],
      providers: [
        provideRouter([]),
        { provide: SupplierOrdersRepository, useValue: repository },
        { provide: I18nService, useValue: i18nStub() },
      ],
    });
    const fixture = TestBed.createComponent(SupplierOrdersListPageComponent);
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();
    return fixture;
  }

  beforeEach(() => {
    repository = { orders: vi.fn().mockReturnValue(of([order('o1', 'PO-1'), order('o2', 'PO-2')])) };
  });

  it('lists the orders with a link to each workspace', async () => {
    const fixture = await setup();
    const links = Array.from(fixture.nativeElement.querySelectorAll('tbody a')) as HTMLAnchorElement[];
    expect(links.map((link) => link.textContent?.trim())).toEqual(['PO-1', 'PO-2']);
    expect(links[0].getAttribute('href')).toBe('/supplier-area/orders/o1');
  });

  it('shows the empty state', async () => {
    repository.orders.mockReturnValue(of([]));
    const fixture = await setup();
    expect(fixture.nativeElement.textContent).toContain('SUPPLIER_ORDERS.WORKSPACE.NO_ORDERS');
  });

  it('shows the error state and loads again on retry', async () => {
    repository.orders.mockReturnValue(throwError(() => httpError(500)));
    const fixture = await setup();
    expect(fixture.nativeElement.textContent).toContain('SUPPLIER_AREA.ERROR.GENERIC');
    repository.orders.mockReturnValue(of([order('o1', 'PO-1')]));
    (fixture.nativeElement.querySelector('button.retry') as HTMLButtonElement).click();
    await fixture.whenStable();
    fixture.detectChanges();
    expect(fixture.nativeElement.textContent).toContain('PO-1');
  });
});
