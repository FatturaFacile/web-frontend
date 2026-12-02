import { TestBed } from '@angular/core/testing';
import { ClmContractsApiService } from '@data-access/clm/clm-contracts-api.service';
import { of } from 'rxjs';
import { describe, expect, it, vi } from 'vitest';
import { ClmContractDetailStore } from './clm-contract-detail.store';

describe('ClmContractDetailStore', () => {
  it('loads 360 contract detail and exposes onerous Art. 1341 clauses', async () => {
    const apiMock = {
      getContractDetail: vi.fn().mockReturnValue(
        of({
          success: true,
          message: 'OK',
          data: {
            contract: {
              id: 'c-1',
              contract_number: 'CTR-2026-0001',
              title: 'Master Agreement',
              clauses: [
                { id: 'cl-1', clause_code: 'PAY-30', is_onerous_art_1341: false },
                { id: 'cl-2', clause_code: 'AUTO-RENEW', is_onerous_art_1341: true },
              ],
              obligations: [],
              versions: [],
              linked_records: [],
              signature_workflows: [],
            },
            days_until_cancellation_deadline: 25,
            radar_bucket: 'critical_30',
            financial_summary: {
              total_contract_value: '10000.0000',
              consumed_contract_value: '2500.0000',
              remaining_value: '7500.0000',
              burn_down_percentage: 25,
              currency: 'CHF',
              by_module: {},
            },
          },
        }),
      ),
    };

    TestBed.configureTestingModule({
      providers: [
        ClmContractDetailStore,
        { provide: ClmContractsApiService, useValue: apiMock },
      ],
    });

    const store = TestBed.inject(ClmContractDetailStore);
    await store.loadDetail('c-1');

    expect(store.contract()?.contract_number).toBe('CTR-2026-0001');
    expect(store.onerousClauses().map((c) => c.id)).toEqual(['cl-2']);
    expect(store.financialSummary()?.burn_down_percentage).toBe(25);
  });
});
