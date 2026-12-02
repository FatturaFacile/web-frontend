import { TestBed } from '@angular/core/testing';
import { Router } from '@angular/router';
import { OrderCollaborationApiService } from '@data-access/supplier-portal/order-collaboration-api.service';
import { of, throwError } from 'rxjs';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { bodyRows, messageSpy, pageOf, problemError, screenProviders, settle } from '../../../../testing/supplier-portal';
import { AsnListPageComponent } from './asn-list.page';

const asn = (patch: Record<string, unknown> = {}) => ({
  id: 'a-1',
  asnNumber: 'ASN-1',
  status: 'SUBMITTED',
  supplierName: 'Alfa Srl',
  purchaseOrderNumber: 'PO-1',
  supplierDdtNumber: 'DDT-9',
  supplierDdtDate: '2028-03-01',
  expectedArrivalDate: '2028-03-05',
  units: [{ id: 'u-1' }, { id: 'u-2' }],
  lines: [],
  ...patch,
});

describe('AsnListPageComponent', () => {
  const api = { asns: vi.fn(), lookup: vi.fn() };

  beforeEach(() => {
    vi.clearAllMocks();
    api.asns.mockReturnValue(of(pageOf([asn()])));
    TestBed.configureTestingModule({ providers: [...screenProviders(messageSpy()), { provide: OrderCollaborationApiService, useValue: api }] });
  });

  it('lists the incoming notices with their number of units and a link to the detail', async () => {
    const fixture = TestBed.createComponent(AsnListPageComponent);
    await settle(fixture);

    const [row] = bodyRows(fixture.nativeElement);
    expect(row.textContent).toContain('ASN-1');
    expect(row.textContent).toContain('DDT-9');
    expect(row.querySelectorAll('td')[5].textContent?.trim()).toBe('2');
    expect(row.querySelector('a')?.getAttribute('href')).toBe('/supplier-portal/order-collaboration/asns/a-1');
  });

  it('sends the trimmed filters', async () => {
    const fixture = TestBed.createComponent(AsnListPageComponent);
    await settle(fixture);

    fixture.componentInstance.filters.patchValue({ status: 'RECEIVING', ddt: ' DDT-9 ', sscc: ' 3061 ' });
    fixture.componentInstance.load(2);

    expect(api.asns).toHaveBeenLastCalledWith({ status: 'RECEIVING', ddt: 'DDT-9', sscc: '3061', page: 2, perPage: 25 });
  });

  it('shows the empty state without notices', async () => {
    api.asns.mockReturnValue(of(pageOf([])));
    const fixture = TestBed.createComponent(AsnListPageComponent);
    await settle(fixture);

    expect((fixture.nativeElement as HTMLElement).textContent).toContain('SUPPLIER_ORDERS.ASN.NO_ASNS');
  });

  it('does not look up an empty code', async () => {
    const fixture = TestBed.createComponent(AsnListPageComponent);
    await settle(fixture);

    fixture.componentInstance.lookupCode.setValue('   ');
    fixture.componentInstance.lookup();

    expect(api.lookup).not.toHaveBeenCalled();
  });

  it('opens the notice of a scanned pallet with the SSCC in the query', async () => {
    api.lookup.mockReturnValue(of({ asnId: 'a-7', receivable: true, logisticUnit: { sscc: '306141410000000014' }, lines: [] }));
    const fixture = TestBed.createComponent(AsnListPageComponent);
    await settle(fixture);
    const navigate = vi.spyOn(TestBed.inject(Router), 'navigate').mockResolvedValue(true);

    fixture.componentInstance.lookupCode.setValue(' 306141410000000014 ');
    fixture.componentInstance.lookup();

    expect(api.lookup).toHaveBeenCalledWith('306141410000000014');
    expect(navigate).toHaveBeenCalledWith(['/supplier-portal/order-collaboration/asns', 'a-7'], { queryParams: { sscc: '306141410000000014' } });
  });

  it('stays on the list and shows the problem when no notice matches', async () => {
    api.lookup.mockReturnValue(throwError(() => problemError(404, { code: 'ASN_NOT_FOUND' })));
    const fixture = TestBed.createComponent(AsnListPageComponent);
    await settle(fixture);
    const navigate = vi.spyOn(TestBed.inject(Router), 'navigate').mockResolvedValue(true);

    fixture.componentInstance.lookupCode.setValue('nope');
    fixture.componentInstance.lookup();
    await settle(fixture);

    expect(navigate).not.toHaveBeenCalled();
    expect((fixture.nativeElement as HTMLElement).querySelector('[data-testid="problem-alert"]')).not.toBeNull();
  });
});
