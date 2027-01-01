import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { environment } from '@env';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { TEST_API_BASE_URL } from '../../../testing/api';
import { GoodsReceivingApiService } from './goods-receiving-api.service';

describe('GoodsReceivingApiService', () => {
  const originalApiBaseUrl = environment.apiBaseUrl;
  let api: GoodsReceivingApiService;
  let httpTesting: HttpTestingController;

  beforeEach(() => {
    environment.apiBaseUrl = TEST_API_BASE_URL;
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting()],
    });
    api = TestBed.inject(GoodsReceivingApiService);
    httpTesting = TestBed.inject(HttpTestingController);
  });

  afterEach(() => {
    httpTesting.verify();
    environment.apiBaseUrl = originalApiBaseUrl;
  });

  it('reads the company default tolerance from the meta block', () => {
    let result: unknown;
    api.toleranceSettings().subscribe((data) => (result = data));

    httpTesting.expectOne(`${TEST_API_BASE_URL}/goods-receipts/tolerance-settings`).flush({
      data: [],
      meta: {
        effective_tenant_default: {
          over_delivery_tolerance_pct: '5.00',
          under_delivery_tolerance_pct: 10,
          enforcement_mode: 'warn',
          source: 'built_in',
        },
      },
    });

    expect(result).toEqual({
      settings: [],
      effective_tenant_default: {
        over_delivery_tolerance_pct: 5,
        under_delivery_tolerance_pct: 10,
        enforcement_mode: 'warn',
        source: 'built_in',
      },
    });
  });
});
