import { Component, input, model } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { describe, expect, it } from 'vitest';
import { setupFinancialPlanning } from './financial-planning.testing';
import { PlanCommandCenterComponent } from './plan-command-center.component';
import { PlanWizardComponent } from './plan-wizard.component';

@Component({ selector: 'app-sfp-plan-wizard', template: '' })
class WizardStubComponent {
  readonly open = model(false);
}

@Component({ selector: 'app-host', imports: [PlanCommandCenterComponent], template: '<app-sfp-command-center [readonly]="readonly()" />' })
class HostComponent {
  readonly readonly = input(false);
}

describe('PlanCommandCenterComponent', () => {
  async function render(readonly = false) {
    const { api, store } = await setupFinancialPlanning();
    TestBed.overrideComponent(PlanCommandCenterComponent, { remove: { imports: [PlanWizardComponent] }, add: { imports: [WizardStubComponent] } });
    const fixture = TestBed.createComponent(HostComponent);
    fixture.componentRef.setInput('readonly', readonly);
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();

    return { api, store, fixture, html: fixture.nativeElement as HTMLElement };
  }

  it('shows the selected plan, its regime and the three preset scenarios named by key', async () => {
    const { html } = await render();
    expect(html.querySelector('[data-testid="sfp-jurisdiction"]')?.textContent).toContain('sfp.jurisdiction.IT_OIC');
    expect(html.querySelector('[data-testid="sfp-scenario-base"]')?.textContent).toContain('sfp.scenario.base');
    expect(html.querySelector('[data-testid="sfp-scenario-optimistic"]')?.textContent).toContain('sfp.scenario.optimistic');
    expect(html.querySelector('[data-testid="sfp-scenario-stress"]')?.textContent).toContain('sfp.scenario.stress');
  });

  it('describes the active preset with its dictionary text', async () => {
    const { html } = await render();
    expect(html.textContent).toContain('sfp.scenario.desc.base');
  });

  it('switches the scenario from the tabs', async () => {
    const { html, store, fixture } = await render();
    html.querySelector<HTMLElement>('[data-testid="sfp-scenario-stress"]')?.click();
    fixture.detectChanges();
    expect(store.scenarioId()).toBe('sc-stress');
  });

  it('turns the compare all mode on and loads the comparison', async () => {
    const { html, api, store, fixture } = await render();
    html.querySelector<HTMLButtonElement>('[data-testid="sfp-compare-all"]')?.click();
    await fixture.whenStable();
    expect(store.compareMode()).toBe(true);
    expect(api['compare']).toHaveBeenCalledTimes(1);
  });

  it('offers the delete only for a custom scenario', async () => {
    const { html, store, fixture } = await render();
    expect(html.querySelector('[data-testid="sfp-delete-scenario"]')).toBeNull();
    await store.createScenario('Cost cut', 'sc-base');
    fixture.detectChanges();
    expect(html.querySelector('[data-testid="sfp-scenario-custom"]')?.textContent).toContain('Cost cut');
    expect(html.querySelector('[data-testid="sfp-delete-scenario"]')).not.toBeNull();
  });

  it('hides the creation and delete actions from a read-only user', async () => {
    const { html } = await render(true);
    expect(html.querySelector('[data-testid="sfp-new-plan"]')).toBeNull();
    expect(html.querySelector('[data-testid="sfp-new-scenario"]')).toBeNull();
    expect(html.querySelector('[data-testid="sfp-delete-plan"]')).toBeNull();
  });
});
