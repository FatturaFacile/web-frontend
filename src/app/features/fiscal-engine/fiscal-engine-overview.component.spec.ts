import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { FiscalEngineApiService, TranslateService } from '@core';
import { of } from 'rxjs';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { FiscalEngineOverviewComponent } from './fiscal-engine-overview.component';

describe('FiscalEngineOverviewComponent', () => {
  let api: {
    listCountries: ReturnType<typeof vi.fn>;
    getVatRates: ReturnType<typeof vi.fn>;
    getStampDuty: ReturnType<typeof vi.fn>;
    getWithholding: ReturnType<typeof vi.fn>;
  };

  beforeEach(async () => {
    api = {
      listCountries: vi.fn(() => of({ success: true, message: 'ok', data: ['CH', 'IT'] })),
      getVatRates: vi.fn(() =>
        of({
          success: true,
          message: 'ok',
          data: { country: 'CH', on: '2026-01-01', rates: { standard: '8.1' } },
        }),
      ),
      getStampDuty: vi.fn(() =>
        of({
          success: true,
          message: 'ok',
          data: { due: true, amount: '2.00', threshold: '77.47', country: 'IT', on: '2026-01-01' },
        }),
      ),
      getWithholding: vi.fn(() =>
        of({
          success: true,
          message: 'ok',
          data: {
            code: '1040',
            rate: '20.00',
            gross: '1000.00',
            withheld: '200.00',
            net: '800.00',
            country: 'IT',
            on: '2026-01-01',
          },
        }),
      ),
    };

    await TestBed.configureTestingModule({
      imports: [FiscalEngineOverviewComponent],
      providers: [
        provideRouter([]),
        { provide: FiscalEngineApiService, useValue: api },
        {
          provide: TranslateService,
          useValue: { instant: (key: string) => key, translate: (key: string) => key },
        },
      ],
    }).compileComponents();
  });

  it('loads countries and VAT rates on initialization', async () => {
    const fixture = TestBed.createComponent(FiscalEngineOverviewComponent);
    fixture.detectChanges();
    await fixture.whenStable();

    expect(api.listCountries).toHaveBeenCalledTimes(1);
    expect(api.getVatRates).toHaveBeenCalledWith('CH', expect.objectContaining({ on: expect.any(String) }));
  });

  it('switches country and triggers stamp duty and withholding calculations', async () => {
    const fixture = TestBed.createComponent(FiscalEngineOverviewComponent);
    const component = fixture.componentInstance;
    fixture.detectChanges();
    await fixture.whenStable();

    component.onCountryChange('IT');
    expect(api.getVatRates).toHaveBeenCalledWith('IT', expect.objectContaining({ on: expect.any(String) }));

    component.loadVatRates();
    expect(api.getVatRates).toHaveBeenCalledTimes(3);

    (component as unknown as { stampAmount: { set: (v: string) => void } }).stampAmount.set('120.00');
    component.calculateStampDuty();
    expect(api.getStampDuty).toHaveBeenCalledWith('IT', expect.objectContaining({ amount: '120.00' }));

    (component as unknown as { withholdingCode: { set: (v: string) => void } }).withholdingCode.set('1040');
    (component as unknown as { withholdingAmount: { set: (v: string) => void } }).withholdingAmount.set('1000.00');
    component.calculateWithholding();
    expect(api.getWithholding).toHaveBeenCalledWith(
      'IT',
      expect.objectContaining({ code: '1040', amount: '1000.00' }),
    );
  });
});
