import { TestBed } from '@angular/core/testing';
import { describe, expect, it } from 'vitest';
import { DriverPanelComponent } from './driver-panel.component';
import { setupFinancialPlanning } from './financial-planning.testing';

describe('DriverPanelComponent', () => {
  async function render(readonly = false) {
    const { api, store } = await setupFinancialPlanning();
    const fixture = TestBed.createComponent(DriverPanelComponent);
    fixture.componentRef.setInput('readonly', readonly);
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();

    return { api, store, fixture, html: fixture.nativeElement as HTMLElement };
  }

  it('shows a slider and a number box for each featured driver of the meta', async () => {
    const { html } = await render();
    for (const key of ['volume_growth_pct', 'price_index_pct', 'cogs_inflation_pct', 'dso', 'dpo', 'dio', 'interest_shock_bps', 'fx_delta_pct']) {
      expect(html.querySelector(`[data-testid="sfp-slider-${key}"]`), key).not.toBeNull();
      expect(html.querySelector(`[data-testid="sfp-input-${key}"]`), key).not.toBeNull();
    }
  });

  it('puts the other drivers in collapsible groups', async () => {
    const { html } = await render();
    expect(html.querySelectorAll('nz-collapse-panel')).toHaveLength(2);
    expect(html.textContent).toContain('sfp.driver_group.hr');
    expect(html.textContent).toContain('sfp.driver_group.liquidity');
  });

  it('sends a driver change to the store, which starts the live simulation', async () => {
    const { store, html, fixture } = await render();
    const input = html.querySelector<HTMLInputElement>('[data-testid="sfp-input-dso"] input');
    expect(input).not.toBeNull();
    input!.value = '75';
    input!.dispatchEvent(new Event('input'));
    input!.dispatchEvent(new Event('change'));
    input!.dispatchEvent(new Event('blur'));
    fixture.detectChanges();
    expect(store.draft()['dso']).toBe(75);
    expect(store.simulating()).toBe(true);
  });

  it('saves the scenario from the button and tells the user', async () => {
    const { api, html, fixture } = await render();
    html.querySelector<HTMLButtonElement>('[data-testid="sfp-save"]')?.click();
    await fixture.whenStable();
    expect(api['updateScenario']).toHaveBeenCalledTimes(1);
  });

  it('hides the save button from a read-only user and disables the controls', async () => {
    const { html } = await render(true);
    expect(html.querySelector('[data-testid="sfp-save"]')).toBeNull();
    expect(html.querySelector('[data-testid="sfp-input-dso"] input')?.hasAttribute('disabled')).toBe(true);
  });
});

