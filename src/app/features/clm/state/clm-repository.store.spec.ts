import { TestBed } from '@angular/core/testing';
import { ClmContractsApiService } from '@data-access/clm/clm-contracts-api.service';
import { of } from 'rxjs';
import { describe, expect, it, vi } from 'vitest';
import { ClmRepositoryStore } from './clm-repository.store';

describe('ClmRepositoryStore', () => {
  it('loads contracts and cancellation radar counts and toggles radar bucket filter', async () => {
    const apiMock = {
      listContracts: vi.fn().mockReturnValue(
        of({
          success: true,
          message: 'OK',
          data: [],
          meta: { current_page: 1, last_page: 1, per_page: 25, total: 0 },
        }),
      ),
      getCancellationRadar: vi.fn().mockReturnValue(
        of({
          success: true,
          message: 'OK',
          data: {
            as_of: '2026-06-01',
            overdue_obligations_count: 2,
            buckets: {
              critical_30: { count: 3, total_value: '1000.00', contracts: [] },
              warning_60: { count: 1, total_value: '500.00', contracts: [] },
              watch_90: { count: 4, total_value: '2000.00', contracts: [] },
              overdue_or_auto_renewed: { count: 0, total_value: '0.00', contracts: [] },
            },
          },
        }),
      ),
    };

    TestBed.configureTestingModule({
      providers: [
        ClmRepositoryStore,
        { provide: ClmContractsApiService, useValue: apiMock },
      ],
    });

    const store = TestBed.inject(ClmRepositoryStore);
    await store.loadAll();

    expect(store.criticalCount()).toBe(3);
    expect(store.warningCount()).toBe(1);
    expect(store.watchCount()).toBe(4);
    expect(store.overdueObligationsCount()).toBe(2);

    await store.toggleRadarBucket('critical_30');
    expect(store.activeRadarBucket()).toBe('critical_30');
    await store.toggleRadarBucket('critical_30');
    expect(store.activeRadarBucket()).toBe('');
  });
});
