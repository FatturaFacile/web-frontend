import { ComponentFixture, TestBed } from '@angular/core/testing';
import { en_US, provideNzI18n } from 'ng-zorro-antd/i18n';
import { provideNzIcons } from 'ng-zorro-antd/icon';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { I18nService, AiOrchestratorApiService } from '@core';
import { icons } from '../../icons-provider';
import { AiControlPlaneComponent } from './ai-control-plane.component';
import { consumption, META, okResult, policy, translateSpy, wrap } from './ai-orchestrator.testing';

describe('AiControlPlaneComponent', () => {
  let fixture: ComponentFixture<AiControlPlaneComponent>;
  let api: Record<string, ReturnType<typeof vi.fn>>;

  const root = () => fixture.nativeElement as HTMLElement;
  const query = <T extends HTMLElement>(selector: string) => root().querySelector<T>(selector);

  async function render(policies = [policy()]): Promise<void> {
    api['listPolicies'].mockReturnValue(wrap(policies, META));
    fixture = TestBed.createComponent(AiControlPlaneComponent);
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();
  }

  beforeEach(() => {
    api = {
      listPolicies: vi.fn(),
      getConsumption: vi.fn(() => wrap(consumption())),
      savePolicy: vi.fn(() => wrap(policy())),
      setResidency: vi.fn(() =>
        wrap([policy({ data_residency_mode: 'StrictLocalOnPremiseOnly' })]),
      ),
      setBudgetCap: vi.fn(() => wrap([policy({ monthly_token_budget_cap_amount: '10.00' })])),
      testConnectivity: vi.fn(() => wrap(okResult)),
    };
    TestBed.configureTestingModule({
      providers: [
        provideNzI18n(en_US),
        provideNzIcons(icons),
        { provide: I18nService, useValue: translateSpy() },
        { provide: AiOrchestratorApiService, useValue: api },
      ],
    });
  });

  afterEach(() => {
    TestBed.resetTestingModule();
  });

  it('loads the policies and the telemetry and shows one card per capability', async () => {
    await render();

    expect(api['listPolicies']).toHaveBeenCalledTimes(1);
    expect(api['getConsumption']).toHaveBeenCalledTimes(1);
    expect(root().querySelectorAll('[data-test^="capability-"]')).toHaveLength(5);
    expect(query('[data-test="sovereignty-card"]')).not.toBeNull();
    expect(query('[data-test="kpi-tokens"]')?.textContent).toContain('5100');
  });

  it('shows the compliance indicators of the residency mode', async () => {
    await render();

    expect(query('[data-test="compliance"]')?.textContent).toContain('AI_ORCH.UI.sovereignty.nlpd');
    expect(query('[data-test="compliance"]')?.textContent).toContain(
      'AI_ORCH.UI.sovereignty.level.CloudAllowed',
    );
  });

  it('masks the personal data in the preview only while the guardrail is on', async () => {
    await render();

    expect(query('[data-test="pii-preview-ChatCopilot"]')?.textContent).toContain('[AHV_01]');
    expect(query('[data-test="pii-preview-ChatCopilot"]')?.textContent).toContain('[UID_CH_01]');

    const toggle = query<HTMLElement>('[data-test="pii-ChatCopilot"]');
    toggle?.querySelector('button')?.click();
    fixture.detectChanges();

    expect(query('[data-test="pii-preview-ChatCopilot"]')?.textContent).not.toContain('[AHV_01]');
    expect(query('[data-test="pii-preview-ChatCopilot"]')?.textContent).toContain(
      'AI_ORCH.UI.pii.off',
    );
  });

  it('runs the connection test with the values of the form and shows the latency result', async () => {
    await render();

    query<HTMLButtonElement>('[data-test="primary-test-ChatCopilot"]')?.click();
    await fixture.whenStable();
    fixture.detectChanges();

    expect(api['testConnectivity']).toHaveBeenCalledWith(
      expect.objectContaining({
        task_capability: 'ChatCopilot',
        target: 'primary',
        provider: 'LocalOllama',
        model: 'llama3.3:70b',
        endpoint_base_url: 'http://gpu01:11434',
        api_key: null,
      }),
    );
    expect(query('[data-test="test-result-ChatCopilot"]')?.textContent).toContain(
      'AI_ORCH.UI.test.ok',
    );
  });

  it('shows the diagnosis of a failed test', async () => {
    api['testConnectivity'].mockReturnValue(
      wrap({ ...okResult, ok: false, model_available: false, error_code: 'model_not_found' }),
    );
    await render();

    query<HTMLButtonElement>('[data-test="primary-test-ChatCopilot"]')?.click();
    await fixture.whenStable();
    fixture.detectChanges();

    expect(query('[data-test="test-result-ChatCopilot"]')?.textContent).toContain(
      'AI_ORCH.ERR.model_not_found',
    );
  });

  it('saves the policy of a capability with the residency mode of the company', async () => {
    await render();

    query<HTMLButtonElement>('[data-test="save-ChatCopilot"]')?.click();
    await fixture.whenStable();

    expect(api['savePolicy']).toHaveBeenCalledWith(
      'ChatCopilot',
      expect.objectContaining({
        primary_provider: 'LocalOllama',
        model_identifier: 'llama3.3:70b',
        data_residency_mode: 'CloudAllowed',
        enable_pii_scrubbing_before_cloud_call: true,
        is_active: true,
      }),
    );
  });

  it('lists no issue for a local draft under the strict mode', async () => {
    await render([policy({ data_residency_mode: 'StrictLocalOnPremiseOnly' })]);

    expect(query<HTMLButtonElement>('[data-test="save-ChatCopilot"]')?.disabled).toBe(false);

    // A capability without a policy starts local: nothing to refuse; a cloud draft would list its issues.
    expect(query('[data-test="issues-ChatCopilot"]')).toBeNull();
  });

  it('refuses to apply a stricter mode while a capability still routes to the cloud', async () => {
    await render([policy({ primary_provider: 'OpenAi', has_api_key: true })]);

    const select = query<HTMLElement>('[data-test="residency-mode"]');
    expect(select).not.toBeNull();

    const card = fixture.debugElement.query((element) => element.name === 'app-ai-sovereignty-card')
      .componentInstance as {
      selectedMode: { set: (mode: string) => void };
    };
    card.selectedMode.set('StrictLocalOnPremiseOnly');
    fixture.detectChanges();

    expect(query('[data-test="residency-conflicts"]')?.textContent).toContain('ChatCopilot');
    expect(query<HTMLButtonElement>('[data-test="residency-apply"]')?.disabled).toBe(true);
  });

  it('applies a mode that no capability contradicts', async () => {
    await render();

    const card = fixture.debugElement.query((element) => element.name === 'app-ai-sovereignty-card')
      .componentInstance as {
      selectedMode: { set: (mode: string) => void };
    };
    card.selectedMode.set('StrictLocalOnPremiseOnly');
    fixture.detectChanges();
    query<HTMLButtonElement>('[data-test="residency-apply"]')?.click();
    await fixture.whenStable();

    expect(api['setResidency']).toHaveBeenCalledWith('StrictLocalOnPremiseOnly');
  });

  it('submits the budget cap with its currency and the degrade switch', async () => {
    await render();

    const card = fixture.debugElement.query((element) => element.name === 'app-ai-sovereignty-card')
      .componentInstance as {
      cap: { set: (value: number | null) => void };
      currency: { set: (value: string) => void };
      degrade: { set: (value: boolean) => void };
    };
    card.cap.set(10);
    card.currency.set('EUR');
    card.degrade.set(false);
    fixture.detectChanges();

    query<HTMLButtonElement>('[data-test="budget-save"]')?.click();
    await fixture.whenStable();

    expect(api['setBudgetCap']).toHaveBeenCalledWith({
      monthly_token_budget_cap_amount: 10,
      budget_currency: 'EUR',
      degrade_to_local_on_budget_exceeded: false,
    });
  });

  it('shows the month spend against the cap in the budget card', async () => {
    await render();

    expect(query('[data-test="budget-usage"]')?.textContent).toContain('AI_ORCH.UI.budget.spent');
  });
});
