import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { describe, expect, it, beforeEach, afterEach } from 'vitest';
import { TaxEngineService } from './tax-engine.service';

describe('TaxEngineService', () => {
  let service: TaxEngineService;
  let httpMock: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting()],
    });
    service = TestBed.inject(TaxEngineService);
    httpMock = TestBed.inject(HttpTestingController);
  });

  afterEach(() => {
    httpMock.verify();
  });

  it('resolves tax regime via POST /api/v1/tax-engine/resolve', () => {
    const mockResult = {
      regime: 'INTRA_EU_B2B_RC',
      regime_label_key: 'TAX_ENGINE.REGIME.INTRA_EU_B2B_RC',
      applied_country: 'IT',
      rate_type: 'zero_rated',
      rate_percentage: 0,
      net_amount: 1000,
      tax_amount: 0,
      gross_amount: 1000,
      uncl5305_category_code: 'AE',
      natura_iva_code: 'N3.2',
      vatex_code: 'VATEX-EU-AE',
      exemption_reason_key: 'TAX_ENGINE.EXEMPTION.INTRA_EU_RC',
      legal_notice_key: 'TAX_ENGINE.NOTICE.INTRA_EU_RC_ART138',
      legal_reference: null,
      supply_date: '2026-06-15',
      en16931_compliant: true,
    };

    service
      .resolveTax({
        seller_country: 'IT',
        buyer_country: 'DE',
        buyer_type: 'B2B',
        product_category: 'GOODS',
        supply_date: '2026-06-15',
        net_amount: 1000,
        buyer_vat_number: 'DE123456789',
      })
      .subscribe((res) => {
        expect(res.regime).toBe('INTRA_EU_B2B_RC');
        expect(res.uncl5305_category_code).toBe('AE');
        expect(res.en16931_compliant).toBe(true);
      });

    const req = httpMock.expectOne('/api/v1/tax-engine/resolve');
    expect(req.request.method).toBe('POST');
    req.flush({ success: true, message: 'OK', data: mockResult });
  });
});
