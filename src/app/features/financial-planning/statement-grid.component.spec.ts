import { ComponentFixture, TestBed } from '@angular/core/testing';
import { of } from 'rxjs';
import { describe, expect, it } from 'vitest';
import { month, SIMULATION } from './financial-planning.fixtures';
import { setupFinancialPlanning } from './financial-planning.testing';
import { StatementGridComponent } from './statement-grid.component';

describe('StatementGridComponent', () => {
  async function render(): Promise<{ fixture: ComponentFixture<StatementGridComponent>; html: HTMLElement; api: Awaited<ReturnType<typeof setupFinancialPlanning>>['api']; store: Awaited<ReturnType<typeof setupFinancialPlanning>>['store'] }> {
    const { api, store } = await setupFinancialPlanning();
    const fixture = TestBed.createComponent(StatementGridComponent);
    fixture.detectChanges();
    await fixture.whenStable();
    await new Promise((resolve) => setTimeout(resolve, 0));
    fixture.detectChanges();

    return { fixture, html: fixture.nativeElement as HTMLElement, api, store };
  }

  const headers = (html: HTMLElement): string[] => [...html.querySelectorAll('thead th')].map((cell) => (cell.textContent ?? '').trim());
  const labels = (html: HTMLElement): string[] => [...html.querySelectorAll('tbody tr:not([nz-table-measure-row]):not([nz-table-fixed-row]) td:first-child')].map((cell) => (cell.textContent ?? '').trim());
  const choose = async (fixture: ComponentFixture<StatementGridComponent>, html: HTMLElement, group: string, index: number): Promise<void> => {
    html.querySelectorAll<HTMLElement>(`[data-testid="${group}"] label`)[index].click();
    fixture.detectChanges();
    await fixture.whenStable();
    await new Promise((resolve) => setTimeout(resolve, 0));
    fixture.detectChanges();
  };

  it('starts with the annual income statement', async () => {
    const { html } = await render();
    expect(headers(html)).toEqual(['sfp.view.line', 'Y1', 'Y2']);
    expect(labels(html)[0]).toContain('sfp.line.income.revenue');
  });

  it('toggles to the monthly columns', async () => {
    const { fixture, html } = await render();
    await choose(fixture, html, 'sfp-periodicity', 0);
    expect(headers(html)).toEqual(['sfp.view.line', '2027-01', '2027-02', '2027-03']);
  });

  it('switches the statement and keeps the sections of the balance sheet', async () => {
    const { fixture, html } = await render();
    await choose(fixture, html, 'sfp-statement-kind', 1);
    expect(labels(html).some((label) => label.includes('sfp.stmt.section.assets'))).toBe(true);
    expect(labels(html).some((label) => label.includes('sfp.line.balance.check'))).toBe(true);
    await choose(fixture, html, 'sfp-statement-kind', 2);
    expect(labels(html).some((label) => label.includes('sfp.stmt.section.financing'))).toBe(true);
  });

  it('collapses the rows under a section', async () => {
    const { fixture, html } = await render();
    await choose(fixture, html, 'sfp-statement-kind', 1);
    const before = labels(html).length;
    html.querySelector<HTMLButtonElement>('tbody .toggle')?.click();
    fixture.detectChanges();
    expect(labels(html).length).toBe(before - 6);
  });

  it('shows the balance check badge green when every month balances', async () => {
    const { html } = await render();
    const badge = html.querySelector('[data-testid="sfp-balance-badge"]');
    expect(badge?.textContent).toContain('sfp.scenario.balanced');
    expect(badge?.textContent).not.toContain('sfp.scenario.unbalanced');
  });

  it('shows the badge red when a month does not balance', async () => {
    const { api, store, fixture, html } = await render();
    const broken = { ...SIMULATION, months: [month(1, '2027-01', { check: 12.5 })] };
    api['simulate'].mockImplementation(() => of({ success: true, message: 'ok', data: broken }));
    store.simulateNow();
    await new Promise((resolve) => setTimeout(resolve, 10));
    fixture.detectChanges();
    expect(html.querySelector('[data-testid="sfp-balance-badge"]')?.textContent).toContain('sfp.scenario.unbalanced');
  });

  it('shows the delta and the percentage against a second scenario in variance mode', async () => {
    const { fixture, html, api } = await render();
    const other = { ...SIMULATION, annual: SIMULATION.annual.map((year) => ({ ...year, income: { ...year.income, revenue: 1000000 } })) };
    api['simulate'].mockImplementation(() => of({ success: true, message: 'ok', data: other }));
    html.querySelector<HTMLElement>('[data-testid="sfp-variance-toggle"] button')?.click();
    await fixture.whenStable();
    await new Promise((resolve) => setTimeout(resolve, 0));
    await new Promise((resolve) => setTimeout(resolve, 10));
    fixture.detectChanges();
    const revenueRow = html.querySelector('tbody tr:not([nz-table-measure-row]):not([nz-table-fixed-row])');
    expect(revenueRow?.textContent).toContain('200,000.00');
    expect(revenueRow?.textContent).toContain('20.0 %');
  });
});
