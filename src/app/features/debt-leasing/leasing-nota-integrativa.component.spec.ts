import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideNzIcons } from 'ng-zorro-antd/icon';
import { of } from 'rxjs';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { DebtLeasingApiService, TranslateService } from '@core';
import { icons } from '../../icons-provider';
import { envelope, i18nStub, nota } from './debt-leasing.fixtures';
import { LeasingNotaIntegrativaComponent } from './leasing-nota-integrativa.component';
import { LeasingStore } from './leasing.store';

const saveText = vi.hoisted(() => vi.fn());

vi.mock('./debt-leasing.util', async (importOriginal) => ({
  ...(await importOriginal<typeof import('./debt-leasing.util')>()),
  saveText,
}));

describe('LeasingNotaIntegrativaComponent', () => {
  const api = { getNotaIntegrativa: vi.fn() };

  async function render(): Promise<ComponentFixture<LeasingNotaIntegrativaComponent>> {
    const fixture = TestBed.createComponent(LeasingNotaIntegrativaComponent);
    await fixture.whenStable();
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();
    return fixture;
  }

  const find = (fixture: ComponentFixture<unknown>, name: string) =>
    (fixture.nativeElement as HTMLElement).querySelector<HTMLElement>(`[data-test="${name}"]`);

  beforeEach(() => {
    saveText.mockReset();
    api.getNotaIntegrativa.mockReset();
    api.getNotaIntegrativa.mockReturnValue(of(envelope(nota)));
    TestBed.configureTestingModule({
      providers: [
        LeasingStore,
        provideNzIcons(icons),
        { provide: DebtLeasingApiService, useValue: api },
        { provide: TranslateService, useValue: i18nStub() },
      ],
    });
  });

  it('shows the patrimonial against financial method table per contract and fiscal year, with the totals', async () => {
    const fixture = await render();

    expect(api.getNotaIntegrativa).toHaveBeenCalledWith({ tax_rate_percent: '24' });
    expect(find(fixture, 'nota-contract-LEA-1')?.textContent).toContain('3.1000 %');
    expect(find(fixture, 'nota-row-LEA-1-2026')?.textContent).toContain('60,000.00');
    expect(find(fixture, 'nota-row-LEA-1-2027')?.textContent).toContain('48,000.00');
    expect(find(fixture, 'nota-total-2026')).not.toBeNull();
    expect(
      (fixture.nativeElement as HTMLElement).querySelectorAll('thead th')[1].textContent,
    ).toContain('debtLeasing.nota.col.implicit_asset_value');
  });

  it('reloads with the fiscal year and the tax rate of the user', async () => {
    const fixture = await render();
    const year = find(fixture, 'nota-year') as HTMLInputElement;
    const tax = find(fixture, 'nota-tax') as HTMLInputElement;

    year.value = '2027';
    year.dispatchEvent(new Event('input'));
    tax.value = '27.9';
    tax.dispatchEvent(new Event('input'));
    find(fixture, 'nota-refresh')?.click();
    await fixture.whenStable();

    expect(api.getNotaIntegrativa).toHaveBeenLastCalledWith({
      fiscal_year: 2027,
      tax_rate_percent: '27.9',
    });
  });

  it('exports the table as CSV with the translated headers', async () => {
    const fixture = await render();

    find(fixture, 'nota-export')?.click();

    expect(saveText).toHaveBeenCalledTimes(1);
    const [csv, filename] = saveText.mock.calls[0] as [string, string];
    const lines = csv.split('\r\n');
    expect(filename).toBe('nota-integrativa-all.csv');
    expect(lines[0]).toContain('debtLeasing.field.contractNumber,debtLeasing.nota.fiscalYear');
    expect(lines[0]).toContain('debtLeasing.nota.col.equity_effect_net');
    expect(lines[1].startsWith('LEA-1,2026,')).toBe(true);
    expect(lines).toHaveLength(1 + 2 + 2);
  });

  it('disables the export and says so when no contract is booked with the OIC 12 method', async () => {
    api.getNotaIntegrativa.mockReturnValue(of(envelope({ ...nota, contracts: [], totals: [] })));

    const fixture = await render();

    expect((find(fixture, 'nota-export') as HTMLButtonElement).disabled).toBe(true);
    expect((fixture.nativeElement as HTMLElement).textContent).toContain('debtLeasing.empty.nota');
  });
});
