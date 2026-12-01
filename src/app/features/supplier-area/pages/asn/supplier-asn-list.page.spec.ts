import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { of, throwError } from 'rxjs';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { I18nService } from '@core/i18n/i18n.service';
import { SupplierOrdersRepository } from '../../data-access/repositories/supplier-orders.repository';
import { httpError, i18nStub } from '../../testing/supplier-area-fixtures';
import { SupplierAsnListPageComponent } from './supplier-asn-list.page';

const ASN = {
  id: 'a1',
  asnNumber: 'ASN-1',
  status: 'DRAFT',
  order: { id: 'o1', orderNumber: 'PO-1' },
  supplierDdtNumber: 'DDT-1',
  shipDate: '2030-01-05',
  expectedArrivalDate: null,
};

describe('SupplierAsnListPageComponent', () => {
  let repository: { asns: ReturnType<typeof vi.fn> };

  async function setup(): Promise<ComponentFixture<SupplierAsnListPageComponent>> {
    TestBed.configureTestingModule({
      imports: [SupplierAsnListPageComponent],
      providers: [
        provideRouter([]),
        { provide: SupplierOrdersRepository, useValue: repository },
        { provide: I18nService, useValue: i18nStub() },
      ],
    });
    const fixture = TestBed.createComponent(SupplierAsnListPageComponent);
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();
    return fixture;
  }

  beforeEach(() => {
    repository = { asns: vi.fn().mockReturnValue(of({ items: [ASN], total: 1, perPage: 25 })) };
  });

  it('asks the first page without a filter and lists the notices', async () => {
    const fixture = await setup();
    expect(repository.asns).toHaveBeenCalledWith({ page: 1, status: null });
    expect(fixture.nativeElement.textContent).toContain('ASN-1');
    expect(fixture.nativeElement.textContent).toContain('PO-1');
  });

  it('links to the creation of a notice', async () => {
    const fixture = await setup();
    const link = fixture.nativeElement.querySelector('header a') as HTMLAnchorElement;
    expect(link.getAttribute('href')).toBe('/supplier-area/asns/new');
  });

  it('asks the server again, from page 1, when the status filter changes', async () => {
    const fixture = await setup();
    (fixture.componentInstance as unknown as { filter(status: string): void }).filter('SUBMITTED');
    await fixture.whenStable();
    expect(repository.asns).toHaveBeenLastCalledWith({ page: 1, status: 'SUBMITTED' });
  });

  it('shows no pagination for a single page', async () => {
    const fixture = await setup();
    expect(fixture.nativeElement.querySelector('nz-pagination')).toBeNull();
  });

  it('shows the empty state', async () => {
    repository.asns.mockReturnValue(of({ items: [], total: 0, perPage: 25 }));
    const fixture = await setup();
    expect(fixture.nativeElement.textContent).toContain('SUPPLIER_ORDERS.ASN.NO_ASNS');
  });

  it('shows the error state', async () => {
    repository.asns.mockReturnValue(throwError(() => httpError(500)));
    const fixture = await setup();
    expect(fixture.nativeElement.textContent).toContain('SUPPLIER_AREA.ERROR.GENERIC');
  });
});
