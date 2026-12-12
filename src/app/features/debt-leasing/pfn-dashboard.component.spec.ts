import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { provideNzIcons } from 'ng-zorro-antd/icon';
import { of } from 'rxjs';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { DebtLeasingApiService, TranslateService } from '@core';
import { icons } from '../../icons-provider';
import { alerts, envelope, i18nStub, pfn } from './debt-leasing.fixtures';
import { PfnDashboardComponent } from './pfn-dashboard.component';

describe('PfnDashboardComponent', () => {
  const api = { getPfn: vi.fn(), listAlerts: vi.fn() };

  async function render(): Promise<ComponentFixture<PfnDashboardComponent>> {
    const fixture = TestBed.createComponent(PfnDashboardComponent);
    await fixture.whenStable();
    await new Promise((resolve) => setTimeout(resolve, 0));
    fixture.detectChanges();
    await fixture.whenStable();
    await new Promise((resolve) => setTimeout(resolve, 0));
    fixture.detectChanges();
    return fixture;
  }

  const find = (fixture: ComponentFixture<unknown>, name: string) =>
    (fixture.nativeElement as HTMLElement).querySelector(`[data-test="${name}"]`);

  beforeEach(() => {
    Object.values(api).forEach((mock) => mock.mockReset());
    api.getPfn.mockReturnValue(of(envelope(pfn)));
    api.listAlerts.mockReturnValue(of(envelope(alerts)));
    TestBed.configureTestingModule({
      providers: [
        provideRouter([]),
        provideNzIcons(icons),
        { provide: DebtLeasingApiService, useValue: api },
        { provide: TranslateService, useValue: i18nStub() },
      ],
    });
  });

  it('shows the net financial position with the debt, cash, cost of debt and off-balance-sheet figures', async () => {
    const fixture = await render();
    const kpis = find(fixture, 'kpis')?.textContent ?? '';

    expect(api.getPfn).toHaveBeenCalledWith({});
    expect(kpis).toContain('debtLeasing.pfn.grossDebt');
    expect(kpis).toContain('220,000.00');
    expect(kpis).toContain('debtLeasing.pfn.shortTerm');
    expect(kpis).toContain('debtLeasing.pfn.longTerm');
    expect(kpis).toContain('debtLeasing.pfn.cash');
    expect(kpis).toContain('3.9000 %');
    expect(kpis).toContain('70.00 / 30.00 %');
    expect(kpis).toContain('debtLeasing.pfn.guarantees');
    expect(kpis).toContain('debtLeasing.pfn.leaseCommitments');
    expect(find(fixture, 'pfn-kpi')?.textContent).toContain('150,000.00');
  });

  it('draws one bar per maturity bucket with an accessible label and the composition of the debt', async () => {
    const fixture = await render();

    const bars = (fixture.nativeElement as HTMLElement).querySelectorAll('[data-test="ladder"] li');
    expect(bars).toHaveLength(4);
    expect(bars[0].querySelector('.bar')?.getAttribute('aria-label')).toContain(
      'debtLeasing.enum.bucket.up_to_12_months',
    );
    expect(find(fixture, 'bucket-over_five_years')).not.toBeNull();
    expect(find(fixture, 'composition-mortgages')).not.toBeNull();
    expect(find(fixture, 'composition-leasing')).not.toBeNull();
  });

  it('lists the position by currency and by institution', async () => {
    const fixture = await render();

    expect(find(fixture, 'by-currency')?.querySelectorAll('tbody tr:not([nz-table-measure-row]):not([nz-table-fixed-row])')).toHaveLength(2);
    expect(find(fixture, 'by-institution')?.textContent).toContain('Banca Esempio');
  });

  it('warns about the currencies without an exchange rate and about the open guarantee alerts', async () => {
    const fixture = await render();

    expect(find(fixture, 'unconverted')).not.toBeNull();
    expect(find(fixture, 'guarantee-alerts')).not.toBeNull();
  });

  it('reloads with the as-of date the user picks', async () => {
    const fixture = await render();
    const input = find(fixture, 'as-of') as HTMLInputElement;

    input.value = '2026-06-30';
    input.dispatchEvent(new Event('input'));
    await fixture.whenStable();
    await new Promise((resolve) => setTimeout(resolve, 0));

    expect(api.getPfn).toHaveBeenLastCalledWith({ as_of: '2026-06-30' });
  });

  it('shows no guarantee banner when nothing is open', async () => {
    api.listAlerts.mockReturnValue(of(envelope([])));

    const fixture = await render();

    expect(find(fixture, 'guarantee-alerts')).toBeNull();
  });
});
