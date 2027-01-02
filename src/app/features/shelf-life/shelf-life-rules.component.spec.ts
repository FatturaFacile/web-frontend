import { TestBed } from '@angular/core/testing';
import { PermissionsService, ResourceApiService, ShelfLifeApiService } from '@core';
import { ResourceLookupService } from '@shared/ui/resource-panel/resource-lookup.service';
import { of } from 'rxjs';
import { describe, expect, it, vi } from 'vitest';
import { inventoryTestProviders } from '../inventory/shared/inventory-valuation.testing';
import { ShelfLifeRulesComponent } from './shelf-life-rules.component';

describe('ShelfLifeRulesComponent', () => {
  it('asks for the rules once, and once more when the customer changes', async () => {
    const listRules = vi.fn(() =>
      of({ data: [], meta: { current_page: 1, last_page: 1, per_page: 20, total: 0 } }),
    );
    TestBed.configureTestingModule({
      imports: [ShelfLifeRulesComponent],
      providers: [
        ...inventoryTestProviders(),
        { provide: ShelfLifeApiService, useValue: { listRules } },
        { provide: PermissionsService, useValue: { canWrite: () => true, canRead: () => true } },
        { provide: ResourceLookupService, useValue: { options: () => of([]) } },
        { provide: ResourceApiService, useValue: { list: () => of({ rows: [], total: 0, raw: null }) } },
      ],
    });
    const fixture = TestBed.createComponent(ShelfLifeRulesComponent);

    fixture.detectChanges();
    await fixture.whenStable();

    expect(listRules).toHaveBeenCalledTimes(1);

    fixture.componentRef.setInput('customerId', 'c-1');
    fixture.detectChanges();
    await fixture.whenStable();

    expect(listRules).toHaveBeenCalledTimes(2);
    expect(listRules).toHaveBeenLastCalledWith(expect.objectContaining({ customer_id: 'c-1' }));
  });
});
