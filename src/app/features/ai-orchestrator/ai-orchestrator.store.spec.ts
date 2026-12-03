import { HttpErrorResponse } from '@angular/common/http';
import { TestBed } from '@angular/core/testing';
import { AiOrchestratorApiService } from '@core';
import { throwError } from 'rxjs';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { AiControlPlaneStore } from './ai-orchestrator.store';
import { consumption, META, okResult, policy, wrap } from './ai-orchestrator.testing';
import { toPayload, newDraft } from './ai-orchestrator.util';

const problem = (detail: string, status = 422) =>
  throwError(() => new HttpErrorResponse({ status, error: { code: 'x', detail } }));

describe('AiControlPlaneStore', () => {
  let api: Record<string, ReturnType<typeof vi.fn>>;
  let store: InstanceType<typeof AiControlPlaneStore>;

  beforeEach(() => {
    api = {
      listPolicies: vi.fn(() => wrap([policy()], META)),
      getConsumption: vi.fn(() => wrap(consumption())),
      savePolicy: vi.fn((capability: string) =>
        wrap(policy({ task_capability: capability as 'ChatCopilot', model_identifier: 'saved' })),
      ),
      setResidency: vi.fn(() =>
        wrap([policy({ data_residency_mode: 'StrictLocalOnPremiseOnly' })]),
      ),
      setBudgetCap: vi.fn(() => wrap([policy({ monthly_token_budget_cap_amount: '10.00' })])),
      testConnectivity: vi.fn(() => wrap(okResult)),
    };
    TestBed.configureTestingModule({
      providers: [AiControlPlaneStore, { provide: AiOrchestratorApiService, useValue: api }],
    });
    store = TestBed.inject(AiControlPlaneStore);
  });

  it('loads the policies with the provider catalogue', async () => {
    await store.loadPolicies();

    expect(store.policies()).toHaveLength(1);
    expect(store.providers().map((entry) => entry.provider)).toContain('LocalVllm');
    expect(store.byCapability().get('ChatCopilot')?.model_identifier).toBe('llama3.3:70b');
    expect(store.budgetCap()).toBe('250.00');
    expect(store.loading()).toBe(false);
  });

  it('falls back to the five capabilities and the open mode before anything is loaded', () => {
    expect(store.capabilities()).toHaveLength(5);
    expect(store.residencyMode()).toBe('CloudAllowed');
    expect(store.budgetCurrency()).toBe('CHF');
  });

  it('reports a failed load with the text of the API', async () => {
    api['listPolicies'].mockReturnValueOnce(problem('Server says no', 500));

    await store.loadPolicies();

    expect(store.feedback()).toEqual({
      type: 'error',
      key: 'AI_ORCH.UI.toast.loadFailed',
      text: 'Server says no',
    });
    store.dismissFeedback();
    expect(store.feedback()).toBeNull();
  });

  it('saves a policy, replaces it in the list and forgets its old test', async () => {
    await store.loadPolicies();
    await store.testConnection({ task_capability: 'ChatCopilot' });
    expect(store.tests()['ChatCopilot']).toBeDefined();

    const saved = await store.savePolicy(
      'ChatCopilot',
      toPayload(newDraft('ChatCopilot'), 'CloudAllowed'),
    );

    expect(saved).toBe(true);
    expect(store.policies()).toHaveLength(1);
    expect(store.policies()[0].model_identifier).toBe('saved');
    expect(store.tests()['ChatCopilot']).toBeUndefined();
    expect(store.feedback()?.key).toBe('AI_ORCH.UI.toast.policySaved');
    expect(store.saving()).toBeNull();
  });

  it('adds the policy of a capability that had none', async () => {
    await store.loadPolicies();

    await store.savePolicy(
      'DocumentVisionOcr',
      toPayload(newDraft('DocumentVisionOcr'), 'CloudAllowed'),
    );

    expect(store.policies().map((entry) => entry.task_capability)).toEqual([
      'ChatCopilot',
      'DocumentVisionOcr',
    ]);
  });

  it('keeps the refusal of the API when a save fails', async () => {
    api['savePolicy'].mockReturnValueOnce(problem('Residency blocks it', 403));

    const saved = await store.savePolicy(
      'ChatCopilot',
      toPayload(newDraft('ChatCopilot'), 'CloudAllowed'),
    );

    expect(saved).toBe(false);
    expect(store.feedback()).toEqual({
      type: 'error',
      key: 'AI_ORCH.UI.toast.policyFailed',
      text: 'Residency blocks it',
    });
    expect(store.saving()).toBeNull();
  });

  it('applies the residency mode to every policy', async () => {
    await store.loadPolicies();

    expect(await store.setResidency('StrictLocalOnPremiseOnly')).toBe(true);

    expect(api['setResidency']).toHaveBeenCalledWith('StrictLocalOnPremiseOnly');
    expect(store.residencyMode()).toBe('StrictLocalOnPremiseOnly');
  });

  it('keeps the mode and shows the conflict when the API refuses it', async () => {
    await store.loadPolicies();
    api['setResidency'].mockReturnValueOnce(problem('ChatCopilot still uses a cloud provider'));

    expect(await store.setResidency('StrictLocalOnPremiseOnly')).toBe(false);

    expect(store.feedback()?.text).toBe('ChatCopilot still uses a cloud provider');
    expect(store.policies()[0].data_residency_mode).toBe('CloudAllowed');
  });

  it('saves the budget and reloads the telemetry', async () => {
    await store.setBudget({
      monthly_token_budget_cap_amount: 10,
      budget_currency: 'CHF',
      degrade_to_local_on_budget_exceeded: true,
    });

    expect(api['setBudgetCap']).toHaveBeenCalled();
    expect(api['getConsumption']).toHaveBeenCalledTimes(1);
    expect(store.budgetCap()).toBe('10.00');
    expect(store.feedback()?.key).toBe('AI_ORCH.UI.toast.budgetSaved');
  });

  it('keeps the outcome of a connection test per capability', async () => {
    const outcome = await store.testConnection({ task_capability: 'DocumentVisionOcr' });

    expect(outcome).toEqual({ kind: 'result', result: okResult });
    expect(store.tests()['DocumentVisionOcr']).toEqual(outcome);
    expect(store.testing()).toBeNull();
  });

  it('keeps a refused test as a refusal with the text of the API', async () => {
    api['testConnectivity'].mockReturnValueOnce(problem('Nothing may leave', 403));

    const outcome = await store.testConnection({ task_capability: 'ChatCopilot' });

    expect(outcome).toEqual({ kind: 'refused', text: 'Nothing may leave' });
  });

  it('loads the telemetry and reports a failure', async () => {
    await store.loadTelemetry();
    expect(store.consumption()?.totals.total_tokens).toBe(5100);
    expect(store.residencyMode()).toBe('CloudAllowed');

    api['getConsumption'].mockReturnValueOnce(problem('down', 500));
    await store.loadTelemetry();
    expect(store.feedback()?.key).toBe('AI_ORCH.UI.toast.telemetryFailed');
  });
});
