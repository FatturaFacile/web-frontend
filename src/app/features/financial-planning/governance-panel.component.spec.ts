import { TestBed } from '@angular/core/testing';
import { describe, expect, it } from 'vitest';
import { SIMULATION } from './financial-planning.fixtures';
import { setupFinancialPlanning } from './financial-planning.testing';
import { GovernancePanelComponent } from './governance-panel.component';

describe('GovernancePanelComponent', () => {
  async function render(): Promise<HTMLElement> {
    const { store } = await setupFinancialPlanning();
    const fixture = TestBed.createComponent(GovernancePanelComponent);
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();
    expect(store.simulation()).not.toBeNull();

    return fixture.nativeElement as HTMLElement;
  }

  const card = (html: HTMLElement, code: string): HTMLElement | null => html.querySelector<HTMLElement>(`[data-testid="sfp-assess-${code}"]`);

  it('shows the traffic light of every covenant with its status', async () => {
    const html = await render();
    expect(card(html, 'dscr_6m')?.dataset['status']).toBe('green');
    expect(card(html, 'dscr_12m')?.dataset['status']).toBe('amber');
    expect(card(html, 'pfn_ebitda')?.dataset['status']).toBe('red');
    expect(card(html, 'dscr_12m')?.querySelector('[data-testid="sfp-assess-status"]')?.textContent).toContain('sfp.msg.status.amber');
  });

  it('words the first warning and the first breach with the period, and shows the remedy only when not green', async () => {
    const html = await render();
    expect(card(html, 'pfn_ebitda')?.querySelector('[data-testid="sfp-assess-timing"]')?.textContent).toContain('sfp.msg.breach_from');
    expect(card(html, 'dscr_12m')?.querySelector('[data-testid="sfp-assess-timing"]')?.textContent).toContain('sfp.msg.warning_from');
    expect(card(html, 'dscr_6m')?.querySelector('[data-testid="sfp-assess-timing"]')?.textContent).toContain('sfp.msg.no_breach');
    expect(card(html, 'pfn_ebitda')?.querySelector('[data-testid="sfp-assess-remedy"]')?.textContent).toContain('sfp.assess.pfn_ebitda.remedy_red');
    expect(card(html, 'dscr_12m')?.querySelector('[data-testid="sfp-assess-remedy"]')?.textContent).toContain('sfp.assess.dscr_12m.remedy_amber');
    expect(card(html, 'dscr_6m')?.querySelector('[data-testid="sfp-assess-remedy"]')).toBeNull();
  });

  it('shows the statutory checks of the jurisdiction with the governance status', async () => {
    const html = await render();
    expect(html.querySelector('[data-testid="sfp-governance-status"]')?.textContent).toContain('sfp.msg.status.green');
    expect(html.querySelectorAll('[data-testid="sfp-governance-cards"] app-sfp-assessment-card')).toHaveLength(SIMULATION.governance.checks.length);
    expect(card(html, 'it_fiscal_debt')?.dataset['status']).toBe('amber');
  });

  it('shows the KPI strip, the solver badge, the exports and the disclaimer', async () => {
    const html = await render();
    expect(html.querySelector('[data-testid="sfp-kpi-ending_cash"]')?.textContent).toContain('122,500');
    expect(html.querySelector('[data-testid="sfp-kpi-max_pfn_ebitda"]')?.textContent).toContain('–');
    expect(html.querySelector('[data-testid="sfp-solver"]')?.textContent).toContain('sfp.scenario.balanced');
    expect(html.querySelector('[data-testid="sfp-export-pdf"]')?.textContent).toContain('sfp.action.export_pdf');
    expect(html.querySelector('[data-testid="sfp-export-excel"]')?.textContent).toContain('sfp.action.export_excel');
    expect(html.querySelector('[data-testid="sfp-disclaimer"]')).not.toBeNull();
  });
});
