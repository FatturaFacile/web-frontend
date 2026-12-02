import { provideHttpClient } from '@angular/common/http';
import { provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { en_US, provideNzI18n } from 'ng-zorro-antd/i18n';
import { provideNzIcons } from 'ng-zorro-antd/icon';
import { of } from 'rxjs';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { BranchPnl, MultiBranchApiService } from '@core';
import { icons } from '../../icons-provider';
import { MultiBranchPnlComponent } from './multi-branch-pnl.component';

const figures = (revenue: number, cogs: number, expenses: number) => ({
  revenue,
  transport_surcharges: 0,
  cogs,
  direct_expenses: expenses,
  gross_margin: revenue - cogs,
  gross_margin_pct: 0,
  net_margin: revenue - cogs - expenses,
  net_margin_pct:
    revenue === 0 ? 0 : Math.round(((revenue - cogs - expenses) / revenue) * 1000) / 10,
});

const pnl: BranchPnl = {
  period: { from: '2026-01-01', to: '2026-12-31' },
  rows: [
    { branch_id: 'b1', branch_code: 'IT-MIL', name: 'Milano', ...figures(1000, 400, 100) },
    { branch_id: 'b2', branch_code: 'IT-ROM', name: 'Roma', ...figures(500, 200, 400) },
  ],
  consolidated: figures(1500, 600, 500),
};

describe('MultiBranchPnlComponent', () => {
  const getProfitAndLoss = vi.fn();
  const listBranches = vi.fn();

  beforeEach(() => {
    vi.clearAllMocks();
    getProfitAndLoss.mockReturnValue(of({ success: true, message: '', data: pnl }));
    listBranches.mockReturnValue(of({ success: true, message: '', data: [] }));
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        provideNzI18n(en_US),
        provideNzIcons(icons),
        {
          provide: MultiBranchApiService,
          useValue: { getProfitAndLoss, listBranches, getContext: vi.fn() },
        },
      ],
    });
  });

  it('loads the P&L of the period and compares the branches with the consolidated total', async () => {
    const fixture = TestBed.createComponent(MultiBranchPnlComponent);
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();

    expect(getProfitAndLoss).toHaveBeenCalled();
    const el = fixture.nativeElement as HTMLElement;
    expect(el.querySelector('[data-test="pnl-row-IT-MIL"]')).not.toBeNull();
    expect(el.querySelector('[data-test="pnl-row-IT-ROM"]')).not.toBeNull();
    expect(el.querySelector('[data-test="total-revenue"]')?.textContent?.trim()).toBe('1,500.00');
    expect(el.querySelector('[data-test="total-net-margin"]')?.textContent?.trim()).toBe('400.00');
  });

  it('sends the period and the chosen branches', async () => {
    const fixture = TestBed.createComponent(MultiBranchPnlComponent);
    const component = fixture.componentInstance;
    component['from'] = '2026-04-01';
    component['to'] = '2026-06-30';
    component['branchIds'] = ['b2'];

    await component['reload']();

    expect(getProfitAndLoss).toHaveBeenLastCalledWith({
      from: '2026-04-01',
      to: '2026-06-30',
      branch_ids: ['b2'],
    });
  });

  it('scales the bars against the largest figure', async () => {
    const fixture = TestBed.createComponent(MultiBranchPnlComponent);
    fixture.detectChanges();
    await fixture.whenStable();
    const component = fixture.componentInstance;

    expect(component['width'](1000)).toBe(100);
    expect(component['width'](500)).toBe(50);
  });
});
