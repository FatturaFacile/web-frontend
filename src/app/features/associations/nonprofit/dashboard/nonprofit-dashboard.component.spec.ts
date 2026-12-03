import { ComponentFixture, TestBed } from '@angular/core/testing';
import { FundBalances, NonProfitApiService, NonProfitDashboard } from '@core';
import { provideNzIcons } from 'ng-zorro-antd/icon';
import { of, throwError } from 'rxjs';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { icons } from '../../../../icons-provider';
import { NonProfitDashboardComponent, percentOf } from './nonprofit-dashboard.component';

const dashboard: NonProfitDashboard = {
  year: 2027,
  jurisdiction: 'IT',
  currency: 'EUR',
  members: { active: 120, voting: 95 },
  dues: { billed: '12000.00', collected: '9000.00', campaigns: 1 },
  funds: { restricted: '4000.00', unrestricted: '6000.00', total: '10000.00' },
  donations: { deductible: '3500.00', non_deductible: '150.00', count: 14 },
};

const balances: FundBalances = {
  funds: [
    {
      id: null,
      code: 'FREE',
      name: null,
      fund_type: 'unrestricted',
      is_active: true,
      target_amount: null,
      income: '6000.00',
      released: '0.00',
      balance: '6000.00',
      progress_percent: null,
    },
    {
      id: 'f-1',
      code: 'ROOF',
      name: 'Roof',
      fund_type: 'temporarily_restricted',
      is_active: true,
      target_amount: '8000.00',
      income: '4500.00',
      released: '500.00',
      balance: '4000.00',
      progress_percent: 50,
    },
  ],
  totals: { restricted: '4000.00', unrestricted: '6000.00', total: '10000.00' },
};

describe('percentOf', () => {
  it('rounds the share and keeps it between 0 and 100', () => {
    expect(percentOf('9000.00', '12000.00')).toBe(75);
    expect(percentOf('15000.00', '12000.00')).toBe(100);
    expect(percentOf('-5', '10')).toBe(0);
  });

  it('is zero when there is nothing to compare with', () => {
    expect(percentOf('10', '0')).toBe(0);
    expect(percentOf('10', 'x')).toBe(0);
  });
});

describe('NonProfitDashboardComponent', () => {
  let fixture: ComponentFixture<NonProfitDashboardComponent>;
  const api = { dashboard: vi.fn(), fundBalances: vi.fn() };

  beforeEach(async () => {
    api.dashboard.mockReset().mockReturnValue(of({ data: dashboard }));
    api.fundBalances.mockReset().mockReturnValue(of({ data: balances }));

    await TestBed.configureTestingModule({
      imports: [NonProfitDashboardComponent],
      providers: [{ provide: NonProfitApiService, useValue: api }, provideNzIcons(icons)],
    }).compileComponents();

    fixture = TestBed.createComponent(NonProfitDashboardComponent);
    fixture.detectChanges();
  });

  it('loads the dashboard and the fund balances of the current year', () => {
    const year = new Date().getFullYear();

    expect(api.dashboard).toHaveBeenCalledWith(year);
    expect(api.fundBalances).toHaveBeenCalledWith(year);
    expect(fixture.componentInstance['dashboard']()?.members.active).toBe(120);
    expect(fixture.componentInstance['funds']().length).toBe(2);
  });

  it('works out the collection rate and the share of the restricted funds', () => {
    expect(fixture.componentInstance['collectionRate']()).toBe(75);
    expect(fixture.componentInstance['restrictedShare']()).toBe(40);
    expect(fixture.componentInstance['hasNonDeductible']()).toBe(true);
  });

  it('shows one card per fund with the progress towards its target', () => {
    const component = fixture.componentInstance;

    expect(component['percent'](balances.funds[1])).toBe(50);
    expect(component['percent'](balances.funds[0])).toBe(0);
    expect(fixture.nativeElement.textContent).toContain('Roof');
  });

  it('reloads both reads when the year changes and ignores an empty year', () => {
    const component = fixture.componentInstance;
    api.dashboard.mockClear();

    component['changeYear'](null);
    expect(api.dashboard).not.toHaveBeenCalled();

    component['changeYear'](2026);
    expect(api.dashboard).toHaveBeenCalledWith(2026);
    expect(api.fundBalances).toHaveBeenLastCalledWith(2026);
  });

  it('shows an error when the dashboard cannot be read', () => {
    api.dashboard.mockReturnValue(throwError(() => new Error('down')));

    fixture.componentInstance['changeYear'](2025);

    expect(fixture.componentInstance['error']()).toBe(true);
  });
});
