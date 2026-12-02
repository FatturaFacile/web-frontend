import { provideHttpClient } from '@angular/common/http';
import { provideHttpClientTesting } from '@angular/common/http/testing';
import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { en_US, provideNzI18n } from 'ng-zorro-antd/i18n';
import { provideNzIcons } from 'ng-zorro-antd/icon';
import { of, throwError } from 'rxjs';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { Art36Settlement, AuthStore, MultiBranchApiService } from '@core';
import { icons } from '../../icons-provider';
import { MultiBranchArt36SettlementComponent } from './multi-branch-art36-settlement.component';

const settlement: Art36Settlement = {
  year: 2026,
  period_type: 'quarterly',
  period: 2,
  period_from: '2026-04-01',
  period_to: '2026-06-30',
  activities: [
    {
      activity_id: 'a1',
      activity_code: 'MAIN',
      ateco_code: '47.11',
      description: 'Retail',
      regime_type: 'Mandatory_Art36_Co2_4',
      is_main_activity: true,
      settlement: {
        vp2_sales_taxable: 1000,
        vp3_purchases_taxable: 400,
        vp4_output_vat: 220,
        vp5_input_vat_registered: 88,
        pro_rata_pct: 100,
        vp5_input_vat_deducted: 88,
        input_vat_not_deductible: 0,
        vp6_period_balance: 132,
        vp7_debit_carried_forward: 0,
        vp8_credit_carried_forward: 0,
        balance: 132,
      },
    },
    {
      activity_id: 'a2',
      activity_code: 'EXEMPT',
      ateco_code: null,
      description: 'Exempt',
      regime_type: 'Optional_Art36_Co3',
      is_main_activity: false,
      settlement: {
        vp2_sales_taxable: 0,
        vp3_purchases_taxable: 100,
        vp4_output_vat: 0,
        vp5_input_vat_registered: 22,
        pro_rata_pct: 50,
        vp5_input_vat_deducted: 11,
        input_vat_not_deductible: 11,
        vp6_period_balance: -11,
        vp7_debit_carried_forward: 0,
        vp8_credit_carried_forward: 0,
        balance: -11,
      },
    },
  ],
  consolidated: {
    vp: {
      vp2_sales_taxable: 1000,
      vp3_purchases_taxable: 500,
      vp4_output_vat: 220,
      vp5_input_vat_deducted: 99,
      vp6_period_balance: 121,
      vp7_debit_carried_forward: 0,
      vp8_credit_carried_forward: 0,
      vp11_interest: 1.21,
      vp14_vat_due: 122.21,
      vp14_vat_credit: 0,
    },
    f24: {
      tax_code: '6032',
      period_type: 'quarterly',
      period: 2,
      amount_due: 122.21,
      amount_credit: 0,
      carried_forward_debit: 0,
      payable: true,
    },
  },
};

describe('MultiBranchArt36SettlementComponent', () => {
  const getSettlement = vi.fn();
  const jurisdiction = signal<'IT' | 'CH'>('IT');

  beforeEach(() => {
    vi.clearAllMocks();
    jurisdiction.set('IT');
    getSettlement.mockReturnValue(of({ success: true, message: '', data: settlement }));
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        provideNzI18n(en_US),
        provideNzIcons(icons),
        { provide: MultiBranchApiService, useValue: { getSettlement } },
        { provide: AuthStore, useValue: { activeJurisdiction: jurisdiction } },
      ],
    });
  });

  it('calculates the period and shows the ledger of every activity, the Quadro VP and the F24', async () => {
    const fixture = TestBed.createComponent(MultiBranchArt36SettlementComponent);
    fixture.detectChanges();
    const component = fixture.componentInstance;
    component['year'] = 2026;
    component['periodType'] = 'quarterly';
    component['period'] = 2;

    await component['calculate']();
    fixture.detectChanges();

    expect(getSettlement).toHaveBeenCalledWith({
      year: 2026,
      period_type: 'quarterly',
      period: 2,
      opening_credit: 0,
    });
    const el = fixture.nativeElement as HTMLElement;
    expect(el.querySelector('[data-test="ledger-row-MAIN"]')).not.toBeNull();
    expect(el.querySelector('[data-test="ledger-row-EXEMPT"]')).not.toBeNull();
    expect(el.querySelector('[data-test="vp-vp4_output_vat"]')?.textContent?.trim()).toBe('220.00');
    expect(el.querySelector('[data-test="f24-tax-code"]')?.textContent?.trim()).toBe('6032');
    expect(el.querySelector('[data-test="f24-amount-due"]')?.textContent?.trim()).toBe('122.21');
  });

  it('shows the API refusal when the settlement cannot be calculated', async () => {
    getSettlement.mockReturnValue(throwError(() => ({ error: { detail: 'No activities' } })));
    const fixture = TestBed.createComponent(MultiBranchArt36SettlementComponent);
    fixture.detectChanges();

    await fixture.componentInstance['calculate']();
    fixture.detectChanges();

    expect(fixture.componentInstance['store'].settlement()).toBeNull();
    expect(fixture.componentInstance['store'].loading()).toBe(false);
  });

  it('offers only the months or the quarters of the chosen period type', () => {
    const fixture = TestBed.createComponent(MultiBranchArt36SettlementComponent);
    const component = fixture.componentInstance;

    component['periodType'] = 'monthly';
    expect(component['periods']()).toHaveLength(12);
    component['periodType'] = 'quarterly';
    component['period'] = 4;
    component['onTypeChange']();
    expect(component['periods']()).toEqual([1, 2, 3, 4]);
  });

  it('is not applicable to a Swiss company', () => {
    jurisdiction.set('CH');
    const fixture = TestBed.createComponent(MultiBranchArt36SettlementComponent);
    fixture.detectChanges();

    expect(
      (fixture.nativeElement as HTMLElement).querySelector('[data-test="not-applicable"]'),
    ).not.toBeNull();
    expect(
      (fixture.nativeElement as HTMLElement).querySelector('[data-test="calculate"]'),
    ).toBeNull();
  });
});
